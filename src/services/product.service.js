const { getDB } = require('../config/database');
const { toObjectId, generateSKU, buildPaginationResponse, roundTo } = require('../utils/helpers');
const { NotFoundError, BadRequestError } = require('../utils/errors');
const logger = require('../utils/logger');

class ProductService {
  constructor() {
    this.collection = 'products';
  }

  /**
   * Get all products with filtering and pagination
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      categoryId,
      type,
      minPrice,
      maxPrice,
      isActive,
      isFeatured,
      locationId,
      sortBy = 'name',
      sortOrder = 'asc'
    } = filters;

    const query = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    if (categoryId) query.categoryId = toObjectId(categoryId);
    if (type) query.type = type;
    if (isActive !== undefined) query.isActive = isActive === 'true' || isActive === true;
    if (isFeatured !== undefined) query.isFeatured = isFeatured === 'true' || isFeatured === true;
    if (locationId) query.availableAt = toObjectId(locationId);

    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = parseFloat(minPrice);
      if (maxPrice) query.price.$lte = parseFloat(maxPrice);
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
   * Get a single product by ID
   */
  async getById(id) {
    const db = getDB();
    const product = await db.collection(this.collection).findOne({
      _id: toObjectId(id)
    });

    if (!product) {
      throw new NotFoundError('Product not found');
    }

    // Get recipe if exists
    if (product.recipeId) {
      product.recipe = await db.collection('recipes').findOne({
        _id: product.recipeId
      });
    }

    return product;
  }

  /**
   * Get product by SKU
   */
  async getBySKU(sku) {
    const db = getDB();
    const product = await db.collection(this.collection).findOne({ sku });

    if (!product) {
      throw new NotFoundError('Product not found');
    }

    return product;
  }

  /**
   * Create a new product
   */
  async create(data, userId) {
    const db = getDB();

    const product = {
      sku: data.sku || generateSKU(data.type || 'PRD'),
      name: data.name,
      description: data.description || '',
      categoryId: data.categoryId ? toObjectId(data.categoryId) : null,
      type: data.type || 'baked',
      price: roundTo(data.price, 2),
      cost: data.cost ? roundTo(data.cost, 2) : 0,
      margin: data.price && data.cost ? roundTo(((data.price - data.cost) / data.price) * 100, 2) : 0,
      taxable: data.taxable !== false,
      taxRate: data.taxRate || 0,
      images: data.images || [],
      unit: data.unit || 'unit',
      quantity: data.quantity || 0,
      minQuantity: data.minQuantity || 0,
      trackInventory: data.trackInventory || false,
      recipeId: data.recipeId ? toObjectId(data.recipeId) : null,
      variants: data.variants || [],
      modifiers: data.modifiers || [],
      allergens: data.allergens || [],
      nutritionInfo: data.nutritionInfo || {},
      isActive: data.isActive !== false,
      isFeatured: data.isFeatured || false,
      availableAt: data.availableAt ? data.availableAt.map(id => toObjectId(id)) : [],
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(product);
    product._id = result.insertedId;

    logger.info(`Created product: ${product.name} (${product.sku})`);
    return product;
  }

  /**
   * Update a product
   */
  async update(id, data, userId) {
    const db = getDB();

    const updateData = { ...data, updatedAt: new Date() };

    // Convert ObjectIds
    if (data.categoryId) updateData.categoryId = toObjectId(data.categoryId);
    if (data.recipeId) updateData.recipeId = toObjectId(data.recipeId);
    if (data.availableAt) updateData.availableAt = data.availableAt.map(id => toObjectId(id));

    // Recalculate margin if price or cost changed
    if (data.price !== undefined || data.cost !== undefined) {
      const current = await this.getById(id);
      const price = data.price !== undefined ? data.price : current.price;
      const cost = data.cost !== undefined ? data.cost : current.cost;
      updateData.margin = price && cost ? roundTo(((price - cost) / price) * 100, 2) : 0;
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Product not found');
    }

    logger.info(`Updated product: ${result.name}`);
    return result;
  }

  /**
   * Delete a product (soft delete)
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
      throw new NotFoundError('Product not found');
    }

    logger.info(`Deleted product: ${result.name}`);
    return { success: true };
  }

  /**
   * Update product stock
   */
  async updateStock(id, quantity, operation = 'set') {
    const db = getDB();

    const updateOp = operation === 'set'
      ? { $set: { quantity, updatedAt: new Date() } }
      : { $inc: { quantity }, $set: { updatedAt: new Date() } };

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id), trackInventory: true },
      updateOp,
      { returnDocument: 'after' }
    );

    return result;
  }

  /**
   * Get products by category
   */
  async getByCategory(categoryId, includeSubcategories = false) {
    const db = getDB();

    let categoryIds = [toObjectId(categoryId)];

    if (includeSubcategories) {
      const subcategories = await db.collection('categories').find({
        parentId: toObjectId(categoryId)
      }).toArray();
      categoryIds.push(...subcategories.map(c => c._id));
    }

    return db.collection(this.collection).find({
      categoryId: { $in: categoryIds },
      isActive: true
    }).toArray();
  }

  /**
   * Get featured products
   */
  async getFeatured(limit = 10) {
    const db = getDB();

    return db.collection(this.collection).find({
      isFeatured: true,
      isActive: true
    }).limit(limit).toArray();
  }

  /**
   * Search products
   */
  async search(query, limit = 20) {
    const db = getDB();

    return db.collection(this.collection).find({
      $text: { $search: query },
      isActive: true
    }, {
      score: { $meta: 'textScore' }
    }).sort({
      score: { $meta: 'textScore' }
    }).limit(limit).toArray();
  }

  /**
   * Get product statistics
   */
  async getStats() {
    const db = getDB();

    const stats = await db.collection(this.collection).aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          avgPrice: { $avg: '$price' },
          avgCost: { $avg: '$cost' },
          avgMargin: { $avg: '$margin' },
          byType: { $push: '$type' }
        }
      }
    ]).toArray();

    return stats[0] || {
      totalProducts: 0,
      avgPrice: 0,
      avgCost: 0,
      avgMargin: 0
    };
  }

  /**
   * Calculate product cost from recipe
   */
  async calculateCostFromRecipe(productId) {
    const db = getDB();
    const product = await this.getById(productId);

    if (!product.recipeId) {
      throw new BadRequestError('Product has no recipe');
    }

    const recipe = await db.collection('recipes').findOne({
      _id: product.recipeId
    });

    if (!recipe) {
      throw new NotFoundError('Recipe not found');
    }

    let totalCost = 0;

    for (const ingredient of recipe.ingredients) {
      const material = await db.collection('rawMaterials').findOne({
        _id: ingredient.materialId
      });

      if (material) {
        totalCost += ingredient.quantity * material.costPerUnit;
      }
    }

    const costPerUnit = recipe.yield > 0 ? totalCost / recipe.yield : totalCost;

    // Update product cost
    await this.update(productId, { cost: costPerUnit });

    return {
      totalCost,
      yield: recipe.yield,
      costPerUnit
    };
  }
}

module.exports = new ProductService();
