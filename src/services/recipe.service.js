const { getDB } = require('../config/database');
const { toObjectId, buildPaginationResponse, roundTo } = require('../utils/helpers');
const { NotFoundError, BadRequestError, InsufficientStockError } = require('../utils/errors');
const logger = require('../utils/logger');

class RecipeService {
  constructor() {
    this.collection = 'recipes';
  }

  /**
   * Get all recipes with filtering
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      productId,
      sortBy = 'name',
      sortOrder = 'asc'
    } = filters;

    const query = { isActive: { $ne: false } };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    if (productId) query.productId = toObjectId(productId);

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
   * Get recipe by ID
   */
  async getById(id) {
    const db = getDB();
    const recipe = await db.collection(this.collection).findOne({
      _id: toObjectId(id),
      isActive: { $ne: false }
    });

    if (!recipe) {
      throw new NotFoundError('Recipe not found');
    }

    // Enrich with current material data
    for (const ingredient of recipe.ingredients) {
      if (ingredient.materialId) {
        const material = await db.collection('rawMaterials').findOne({
          _id: ingredient.materialId
        });
        if (material) {
          ingredient.currentStock = material.quantity;
          ingredient.currentCost = material.costPerUnit;
        }
      }
    }

    return recipe;
  }

  /**
   * Get recipe by product ID
   */
  async getByProductId(productId) {
    const db = getDB();
    const recipe = await db.collection(this.collection).findOne({
      productId: toObjectId(productId),
      isActive: { $ne: false }
    });

    return recipe;
  }

  /**
   * Create a new recipe
   */
  async create(data, userId) {
    const db = getDB();

    // Validate and enrich ingredients
    const ingredients = await this.enrichIngredients(data.ingredients || []);

    // Calculate costs
    const totalCost = ingredients.reduce((sum, ing) => sum + (ing.cost || 0), 0);
    const costPerUnit = data.yield > 0 ? totalCost / data.yield : totalCost;

    const recipe = {
      productId: data.productId ? toObjectId(data.productId) : null,
      name: data.name,
      description: data.description || '',
      yield: data.yield || 1,
      yieldUnit: data.yieldUnit || 'unit',
      prepTime: data.prepTime || 0,
      cookTime: data.cookTime || 0,
      totalTime: (data.prepTime || 0) + (data.cookTime || 0),
      ingredients,
      instructions: data.instructions || [],
      totalCost: roundTo(totalCost, 2),
      costPerUnit: roundTo(costPerUnit, 2),
      version: 1,
      isActive: true,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(recipe);
    recipe._id = result.insertedId;

    // Link recipe to product if productId provided
    if (recipe.productId) {
      await db.collection('products').updateOne(
        { _id: recipe.productId },
        { $set: { recipeId: recipe._id, cost: costPerUnit, updatedAt: new Date() } }
      );
    }

    logger.info(`Created recipe: ${recipe.name}`);
    return recipe;
  }

  /**
   * Update a recipe
   */
  async update(id, data, userId) {
    const db = getDB();

    const existing = await this.getById(id);
    const updateData = { ...data, updatedAt: new Date() };

    // Reprocess ingredients if changed
    if (data.ingredients) {
      updateData.ingredients = await this.enrichIngredients(data.ingredients);
      const totalCost = updateData.ingredients.reduce((sum, ing) => sum + (ing.cost || 0), 0);
      const yield_ = data.yield !== undefined ? data.yield : existing.yield;
      updateData.totalCost = roundTo(totalCost, 2);
      updateData.costPerUnit = roundTo(yield_ > 0 ? totalCost / yield_ : totalCost, 2);
    }

    // Recalculate total time
    if (data.prepTime !== undefined || data.cookTime !== undefined) {
      updateData.totalTime = (data.prepTime || existing.prepTime || 0) + (data.cookTime || existing.cookTime || 0);
    }

    // Increment version
    updateData.version = (existing.version || 1) + 1;

    if (data.productId) updateData.productId = toObjectId(data.productId);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Recipe not found');
    }

    // Update product cost if linked
    if (result.productId) {
      await db.collection('products').updateOne(
        { _id: result.productId },
        { $set: { cost: result.costPerUnit, updatedAt: new Date() } }
      );
    }

    logger.info(`Updated recipe: ${result.name}`);
    return result;
  }

  /**
   * Delete a recipe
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
      throw new NotFoundError('Recipe not found');
    }

    logger.info(`Deleted recipe: ${result.name}`);
    return { success: true };
  }

  /**
   * Enrich ingredients with material data
   */
  async enrichIngredients(ingredients) {
    const db = getDB();
    const enriched = [];

    for (const ing of ingredients) {
      const material = await db.collection('rawMaterials').findOne({
        _id: toObjectId(ing.materialId)
      });

      if (!material) {
        throw new BadRequestError(`Material not found: ${ing.materialId}`);
      }

      enriched.push({
        materialId: material._id,
        name: material.name,
        quantity: ing.quantity,
        unit: ing.unit || material.unit,
        cost: roundTo(ing.quantity * material.costPerUnit, 2),
        notes: ing.notes || ''
      });
    }

    return enriched;
  }

  /**
   * Check if ingredients are available for production
   */
  async checkAvailability(recipeId, quantity = 1) {
    const recipe = await this.getById(recipeId);
    const db = getDB();
    const availability = [];
    let canProduce = true;

    for (const ingredient of recipe.ingredients) {
      const material = await db.collection('rawMaterials').findOne({
        _id: ingredient.materialId
      });

      const required = ingredient.quantity * quantity;
      const available = material ? material.quantity : 0;
      const sufficient = available >= required;

      if (!sufficient) canProduce = false;

      availability.push({
        materialId: ingredient.materialId,
        name: ingredient.name,
        required,
        available,
        sufficient,
        shortage: sufficient ? 0 : required - available,
        unit: ingredient.unit
      });
    }

    return {
      canProduce,
      requestedQuantity: quantity,
      ingredients: availability
    };
  }

  /**
   * Deduct ingredients for production
   */
  async deductIngredients(recipeId, quantity = 1, userId) {
    const recipe = await this.getById(recipeId);
    const db = getDB();
    const inventoryService = require('./inventory.service');

    // First check availability
    const availability = await this.checkAvailability(recipeId, quantity);

    if (!availability.canProduce) {
      throw new InsufficientStockError('Insufficient ingredients for production', {
        shortages: availability.ingredients.filter(i => !i.sufficient)
      });
    }

    // Deduct each ingredient
    const deductions = [];

    for (const ingredient of recipe.ingredients) {
      const deductQuantity = ingredient.quantity * quantity;

      await inventoryService.issueStock(
        ingredient.materialId.toString(),
        {
          quantity: deductQuantity,
          reason: `Production: ${recipe.name} x${quantity}`,
          referenceType: 'production',
          referenceId: recipeId
        },
        userId
      );

      deductions.push({
        materialId: ingredient.materialId,
        name: ingredient.name,
        quantity: deductQuantity,
        unit: ingredient.unit
      });
    }

    return {
      recipeId,
      recipeName: recipe.name,
      producedQuantity: quantity,
      deductions
    };
  }

  /**
   * Scale recipe
   */
  scaleRecipe(recipe, targetYield) {
    const scaleFactor = targetYield / recipe.yield;

    return {
      ...recipe,
      yield: targetYield,
      ingredients: recipe.ingredients.map(ing => ({
        ...ing,
        quantity: roundTo(ing.quantity * scaleFactor, 3),
        cost: roundTo(ing.cost * scaleFactor, 2)
      })),
      totalCost: roundTo(recipe.totalCost * scaleFactor, 2)
    };
  }

  /**
   * Duplicate recipe
   */
  async duplicate(id, newName, userId) {
    const original = await this.getById(id);

    const duplicate = {
      ...original,
      _id: undefined,
      name: newName || `${original.name} (Copy)`,
      productId: null,
      version: 1,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const db = getDB();
    const result = await db.collection(this.collection).insertOne(duplicate);
    duplicate._id = result.insertedId;

    logger.info(`Duplicated recipe: ${original.name} -> ${duplicate.name}`);
    return duplicate;
  }
}

module.exports = new RecipeService();
