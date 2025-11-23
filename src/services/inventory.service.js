const { getDB } = require('../config/database');
const { toObjectId, generateSKU, buildPaginationResponse, roundTo } = require('../utils/helpers');
const { NotFoundError, InsufficientStockError, BadRequestError } = require('../utils/errors');
const logger = require('../utils/logger');

class InventoryService {
  constructor() {
    this.collection = 'rawMaterials';
    this.transactionsCollection = 'inventoryTransactions';
  }

  /**
   * Get all raw materials with filtering and pagination
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      categoryId,
      supplierId,
      locationId,
      lowStock,
      sortBy = 'name',
      sortOrder = 'asc'
    } = filters;

    const query = { isActive: { $ne: false } };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } }
      ];
    }

    if (categoryId) query.categoryId = toObjectId(categoryId);
    if (supplierId) query.supplierId = toObjectId(supplierId);
    if (locationId) query.locationId = toObjectId(locationId);
    if (lowStock === 'true' || lowStock === true) {
      query.$expr = { $lte: ['$quantity', '$minQuantity'] };
    }

    const skip = (page - 1) * limit;
    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [data, total] = await Promise.all([
      db.collection(this.collection)
        .find(query)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .toArray(),
      db.collection(this.collection).countDocuments(query)
    ]);

    return buildPaginationResponse(data, page, limit, total);
  }

  /**
   * Get a single raw material by ID
   */
  async getById(id) {
    const db = getDB();
    const material = await db.collection(this.collection).findOne({
      _id: toObjectId(id),
      isActive: { $ne: false }
    });

    if (!material) {
      throw new NotFoundError('Raw material not found');
    }

    return material;
  }

  /**
   * Create a new raw material
   */
  async create(data, userId) {
    const db = getDB();

    const material = {
      ...data,
      sku: data.sku || generateSKU(data.categoryId ? 'MAT' : 'GEN'),
      quantity: data.quantity || 0,
      minQuantity: data.minQuantity || 0,
      maxQuantity: data.maxQuantity || null,
      reorderPoint: data.reorderPoint || data.minQuantity || 0,
      reorderQuantity: data.reorderQuantity || 0,
      costPerUnit: data.costPerUnit || 0,
      categoryId: data.categoryId ? toObjectId(data.categoryId) : null,
      supplierId: data.supplierId ? toObjectId(data.supplierId) : null,
      locationId: data.locationId ? toObjectId(data.locationId) : null,
      batches: [],
      isActive: true,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(material);
    material._id = result.insertedId;

    logger.info(`Created raw material: ${material.name} (${material.sku})`);
    return material;
  }

  /**
   * Update a raw material
   */
  async update(id, data, userId) {
    const db = getDB();

    const updateData = { ...data, updatedAt: new Date() };

    // Convert ObjectIds
    if (data.categoryId) updateData.categoryId = toObjectId(data.categoryId);
    if (data.supplierId) updateData.supplierId = toObjectId(data.supplierId);
    if (data.locationId) updateData.locationId = toObjectId(data.locationId);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id), isActive: { $ne: false } },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Raw material not found');
    }

    logger.info(`Updated raw material: ${result.name}`);
    return result;
  }

  /**
   * Soft delete a raw material
   */
  async delete(id, userId) {
    const db = getDB();

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $set: {
          isActive: false,
          deletedAt: new Date(),
          deletedBy: userId ? toObjectId(userId) : null
        }
      },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Raw material not found');
    }

    logger.info(`Deleted raw material: ${result.name}`);
    return { success: true };
  }

  /**
   * Receive stock (add inventory)
   */
  async receiveStock(id, data, userId) {
    const db = getDB();

    const material = await this.getById(id);
    const previousQuantity = material.quantity;
    const newQuantity = previousQuantity + data.quantity;

    // Update quantity
    await db.collection(this.collection).updateOne(
      { _id: toObjectId(id) },
      {
        $inc: { quantity: data.quantity },
        $set: { updatedAt: new Date() },
        $push: {
          batches: {
            batchNumber: data.batchNumber || `BTH-${Date.now()}`,
            quantity: data.quantity,
            costPerUnit: data.costPerUnit || material.costPerUnit,
            expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
            receivedDate: new Date(),
            supplierId: data.supplierId ? toObjectId(data.supplierId) : material.supplierId
          }
        }
      }
    );

    // Record transaction
    await this.recordTransaction({
      type: 'receipt',
      materialId: toObjectId(id),
      materialName: material.name,
      quantity: data.quantity,
      previousQuantity,
      newQuantity,
      unit: material.unit,
      costPerUnit: data.costPerUnit || material.costPerUnit,
      totalCost: data.quantity * (data.costPerUnit || material.costPerUnit),
      reason: data.reason || 'Stock receipt',
      batchNumber: data.batchNumber,
      referenceType: data.referenceType || 'manual',
      referenceId: data.referenceId ? toObjectId(data.referenceId) : null,
      notes: data.notes,
      createdBy: userId ? toObjectId(userId) : null
    });

    return this.getById(id);
  }

  /**
   * Issue stock (remove inventory)
   */
  async issueStock(id, data, userId) {
    const db = getDB();

    const material = await this.getById(id);
    const previousQuantity = material.quantity;

    if (previousQuantity < data.quantity) {
      throw new InsufficientStockError(
        `Insufficient stock for ${material.name}. Available: ${previousQuantity}, Requested: ${data.quantity}`,
        { available: previousQuantity, requested: data.quantity }
      );
    }

    const newQuantity = previousQuantity - data.quantity;

    // Update quantity
    await db.collection(this.collection).updateOne(
      { _id: toObjectId(id) },
      {
        $inc: { quantity: -data.quantity },
        $set: { updatedAt: new Date() }
      }
    );

    // Record transaction
    await this.recordTransaction({
      type: 'issue',
      materialId: toObjectId(id),
      materialName: material.name,
      quantity: -data.quantity,
      previousQuantity,
      newQuantity,
      unit: material.unit,
      costPerUnit: material.costPerUnit,
      totalCost: data.quantity * material.costPerUnit,
      reason: data.reason || 'Stock issued',
      referenceType: data.referenceType || 'manual',
      referenceId: data.referenceId ? toObjectId(data.referenceId) : null,
      notes: data.notes,
      createdBy: userId ? toObjectId(userId) : null
    });

    return this.getById(id);
  }

  /**
   * Adjust stock (correction)
   */
  async adjustStock(id, data, userId) {
    const db = getDB();

    const material = await this.getById(id);
    const previousQuantity = material.quantity;
    const newQuantity = data.newQuantity;
    const adjustment = newQuantity - previousQuantity;

    // Update quantity
    await db.collection(this.collection).updateOne(
      { _id: toObjectId(id) },
      {
        $set: {
          quantity: newQuantity,
          updatedAt: new Date()
        }
      }
    );

    // Record transaction
    await this.recordTransaction({
      type: 'adjustment',
      materialId: toObjectId(id),
      materialName: material.name,
      quantity: adjustment,
      previousQuantity,
      newQuantity,
      unit: material.unit,
      costPerUnit: material.costPerUnit,
      totalCost: Math.abs(adjustment) * material.costPerUnit,
      reason: data.reason || 'Stock adjustment',
      notes: data.notes,
      createdBy: userId ? toObjectId(userId) : null
    });

    return this.getById(id);
  }

  /**
   * Record waste
   */
  async recordWaste(id, data, userId) {
    const material = await this.getById(id);

    if (material.quantity < data.quantity) {
      throw new InsufficientStockError('Cannot record waste greater than available stock');
    }

    const db = getDB();
    const previousQuantity = material.quantity;
    const newQuantity = previousQuantity - data.quantity;

    await db.collection(this.collection).updateOne(
      { _id: toObjectId(id) },
      {
        $inc: { quantity: -data.quantity },
        $set: { updatedAt: new Date() }
      }
    );

    await this.recordTransaction({
      type: 'waste',
      materialId: toObjectId(id),
      materialName: material.name,
      quantity: -data.quantity,
      previousQuantity,
      newQuantity,
      unit: material.unit,
      costPerUnit: material.costPerUnit,
      totalCost: data.quantity * material.costPerUnit,
      reason: data.reason || 'Waste',
      notes: data.notes,
      createdBy: userId ? toObjectId(userId) : null
    });

    return this.getById(id);
  }

  /**
   * Transfer stock between locations
   */
  async transferStock(id, data, userId) {
    const db = getDB();

    const material = await this.getById(id);

    if (material.quantity < data.quantity) {
      throw new InsufficientStockError('Insufficient stock for transfer');
    }

    // Reduce from source
    await db.collection(this.collection).updateOne(
      { _id: toObjectId(id) },
      { $inc: { quantity: -data.quantity }, $set: { updatedAt: new Date() } }
    );

    // Add to destination or create new
    const destMaterial = await db.collection(this.collection).findOne({
      sku: material.sku,
      locationId: toObjectId(data.toLocationId),
      isActive: { $ne: false }
    });

    if (destMaterial) {
      await db.collection(this.collection).updateOne(
        { _id: destMaterial._id },
        { $inc: { quantity: data.quantity }, $set: { updatedAt: new Date() } }
      );
    } else {
      await this.create({
        ...material,
        _id: undefined,
        locationId: data.toLocationId,
        quantity: data.quantity
      }, userId);
    }

    // Record transaction
    await this.recordTransaction({
      type: 'transfer',
      materialId: toObjectId(id),
      materialName: material.name,
      quantity: -data.quantity,
      previousQuantity: material.quantity,
      newQuantity: material.quantity - data.quantity,
      unit: material.unit,
      costPerUnit: material.costPerUnit,
      totalCost: data.quantity * material.costPerUnit,
      fromLocationId: material.locationId,
      toLocationId: toObjectId(data.toLocationId),
      reason: data.reason || 'Stock transfer',
      notes: data.notes,
      createdBy: userId ? toObjectId(userId) : null
    });

    return this.getById(id);
  }

  /**
   * Get low stock items
   */
  async getLowStockItems(locationId = null) {
    const db = getDB();

    const query = {
      isActive: { $ne: false },
      $expr: { $lte: ['$quantity', '$minQuantity'] }
    };

    if (locationId) {
      query.locationId = toObjectId(locationId);
    }

    return db.collection(this.collection).find(query).toArray();
  }

  /**
   * Get stock value summary
   */
  async getStockValue(locationId = null) {
    const db = getDB();

    const match = { isActive: { $ne: false } };
    if (locationId) match.locationId = toObjectId(locationId);

    const result = await db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalItems: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          totalValue: { $sum: { $multiply: ['$quantity', '$costPerUnit'] } },
          lowStockCount: {
            $sum: { $cond: [{ $lte: ['$quantity', '$minQuantity'] }, 1, 0] }
          }
        }
      }
    ]).toArray();

    return result[0] || {
      totalItems: 0,
      totalQuantity: 0,
      totalValue: 0,
      lowStockCount: 0
    };
  }

  /**
   * Get inventory transactions
   */
  async getTransactions(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 50,
      materialId,
      type,
      startDate,
      endDate
    } = filters;

    const query = {};

    if (materialId) query.materialId = toObjectId(materialId);
    if (type) query.type = type;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      db.collection(this.transactionsCollection)
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .toArray(),
      db.collection(this.transactionsCollection).countDocuments(query)
    ]);

    return buildPaginationResponse(data, page, limit, total);
  }

  /**
   * Record an inventory transaction
   */
  async recordTransaction(data) {
    const db = getDB();
    const transaction = {
      ...data,
      createdAt: new Date()
    };

    await db.collection(this.transactionsCollection).insertOne(transaction);
    return transaction;
  }
}

module.exports = new InventoryService();
