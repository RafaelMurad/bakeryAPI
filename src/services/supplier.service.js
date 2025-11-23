const { getDB } = require('../config/database');
const { toObjectId, generateId, buildPaginationResponse, roundTo } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

class SupplierService {
  constructor() {
    this.collection = 'suppliers';
    this.poCollection = 'purchaseOrders';
  }

  /**
   * Get all suppliers with filtering
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      sortBy = 'name',
      sortOrder = 'asc'
    } = filters;

    const query = { isActive: { $ne: false } };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { contactName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } }
      ];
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
   * Get supplier by ID
   */
  async getById(id) {
    const db = getDB();
    const supplier = await db.collection(this.collection).findOne({
      _id: toObjectId(id),
      isActive: { $ne: false }
    });

    if (!supplier) {
      throw new NotFoundError('Supplier not found');
    }

    return supplier;
  }

  /**
   * Create a supplier
   */
  async create(data, userId) {
    const db = getDB();

    const supplier = {
      code: data.code || generateId('SUP'),
      name: data.name,
      contactName: data.contactName || '',
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || {},
      taxId: data.taxId || null,
      paymentTerms: data.paymentTerms || 'NET30',
      leadTime: data.leadTime || 7,
      minimumOrder: data.minimumOrder || 0,
      categories: data.categories ? data.categories.map(id => toObjectId(id)) : [],
      rating: data.rating || 0,
      notes: data.notes || '',
      bankDetails: data.bankDetails || {},
      totalOrders: 0,
      totalSpent: 0,
      lastOrderDate: null,
      isActive: true,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(supplier);
    supplier._id = result.insertedId;

    logger.info(`Created supplier: ${supplier.name} (${supplier.code})`);
    return supplier;
  }

  /**
   * Update a supplier
   */
  async update(id, data, userId) {
    const db = getDB();

    const updateData = { ...data, updatedAt: new Date() };

    if (data.categories) {
      updateData.categories = data.categories.map(id => toObjectId(id));
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id), isActive: { $ne: false } },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Supplier not found');
    }

    logger.info(`Updated supplier: ${result.name}`);
    return result;
  }

  /**
   * Delete a supplier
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
      throw new NotFoundError('Supplier not found');
    }

    logger.info(`Deleted supplier: ${result.name}`);
    return { success: true };
  }

  // ==================== Purchase Orders ====================

  /**
   * Get all purchase orders
   */
  async getPurchaseOrders(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      status,
      supplierId,
      locationId,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = filters;

    const query = {};

    if (status) query.status = status;
    if (supplierId) query.supplierId = toObjectId(supplierId);
    if (locationId) query.locationId = toObjectId(locationId);

    const skip = (page - 1) * limit;
    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [data, total] = await Promise.all([
      db.collection(this.poCollection)
        .find(query)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .toArray(),
      db.collection(this.poCollection).countDocuments(query)
    ]);

    return buildPaginationResponse(data, page, limit, total);
  }

  /**
   * Get purchase order by ID
   */
  async getPurchaseOrderById(id) {
    const db = getDB();
    const po = await db.collection(this.poCollection).findOne({
      _id: toObjectId(id)
    });

    if (!po) {
      throw new NotFoundError('Purchase order not found');
    }

    // Enrich with supplier data
    if (po.supplierId) {
      po.supplier = await this.getById(po.supplierId);
    }

    return po;
  }

  /**
   * Create purchase order
   */
  async createPurchaseOrder(data, userId) {
    const db = getDB();

    // Calculate totals
    const items = data.items.map(item => ({
      materialId: toObjectId(item.materialId),
      name: item.name,
      sku: item.sku || '',
      quantity: item.quantity,
      unit: item.unit || 'unit',
      unitCost: roundTo(item.unitCost, 2),
      totalCost: roundTo(item.quantity * item.unitCost, 2),
      receivedQuantity: 0,
      notes: item.notes || ''
    }));

    const subtotal = items.reduce((sum, item) => sum + item.totalCost, 0);
    const tax = data.tax || 0;
    const shipping = data.shipping || 0;
    const discount = data.discount || 0;
    const total = roundTo(subtotal + tax + shipping - discount, 2);

    const po = {
      poNumber: generateId('PO'),
      supplierId: toObjectId(data.supplierId),
      locationId: data.locationId ? toObjectId(data.locationId) : null,
      status: 'draft',
      items,
      subtotal: roundTo(subtotal, 2),
      tax: roundTo(tax, 2),
      shipping: roundTo(shipping, 2),
      discount: roundTo(discount, 2),
      total,
      expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
      receivedDate: null,
      notes: data.notes || '',
      approvedBy: null,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.poCollection).insertOne(po);
    po._id = result.insertedId;

    logger.info(`Created purchase order: ${po.poNumber}`);
    return po;
  }

  /**
   * Update purchase order status
   */
  async updatePurchaseOrderStatus(id, status, userId) {
    const db = getDB();

    const validStatuses = ['draft', 'pending', 'approved', 'ordered', 'partial', 'received', 'cancelled'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status: ${status}`);
    }

    const updateData = { status, updatedAt: new Date() };

    if (status === 'approved') {
      updateData.approvedBy = userId ? toObjectId(userId) : null;
    }

    const result = await db.collection(this.poCollection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Purchase order not found');
    }

    logger.info(`Purchase order ${result.poNumber} status changed to ${status}`);
    return result;
  }

  /**
   * Receive purchase order items
   */
  async receivePurchaseOrder(id, receivedItems, userId) {
    const db = getDB();
    const inventoryService = require('./inventory.service');

    const po = await this.getPurchaseOrderById(id);

    if (!['ordered', 'partial'].includes(po.status)) {
      throw new Error('Can only receive ordered or partially received POs');
    }

    let allReceived = true;

    // Process each received item
    for (const received of receivedItems) {
      const poItem = po.items.find(
        item => item.materialId.toString() === received.materialId
      );

      if (!poItem) continue;

      const newReceived = poItem.receivedQuantity + received.quantity;

      // Update PO item
      await db.collection(this.poCollection).updateOne(
        { _id: po._id, 'items.materialId': toObjectId(received.materialId) },
        {
          $set: {
            'items.$.receivedQuantity': newReceived,
            updatedAt: new Date()
          }
        }
      );

      // Add to inventory
      await inventoryService.receiveStock(received.materialId, {
        quantity: received.quantity,
        costPerUnit: poItem.unitCost,
        batchNumber: received.batchNumber,
        expiryDate: received.expiryDate,
        referenceType: 'purchaseOrder',
        referenceId: po._id,
        supplierId: po.supplierId
      }, userId);

      if (newReceived < poItem.quantity) {
        allReceived = false;
      }
    }

    // Check if all items received
    const updatedPO = await this.getPurchaseOrderById(id);
    const totalExpected = updatedPO.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalReceived = updatedPO.items.reduce((sum, i) => sum + i.receivedQuantity, 0);

    const newStatus = totalReceived >= totalExpected ? 'received' : 'partial';

    await db.collection(this.poCollection).updateOne(
      { _id: po._id },
      {
        $set: {
          status: newStatus,
          receivedDate: newStatus === 'received' ? new Date() : null,
          updatedAt: new Date()
        }
      }
    );

    // Update supplier stats
    if (newStatus === 'received') {
      await db.collection(this.collection).updateOne(
        { _id: po.supplierId },
        {
          $inc: { totalOrders: 1, totalSpent: po.total },
          $set: { lastOrderDate: new Date() }
        }
      );

      // Record expense
      const accountingService = require('./accounting.service');
      await accountingService.create({
        type: 'expense',
        category: 'purchase',
        description: `Purchase Order ${po.poNumber}`,
        amount: po.total,
        reference: po.poNumber,
        referenceType: 'purchaseOrder',
        referenceId: po._id,
        locationId: po.locationId
      }, userId);
    }

    return this.getPurchaseOrderById(id);
  }
}

module.exports = new SupplierService();
