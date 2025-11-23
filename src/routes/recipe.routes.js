const express = require('express');
const router = express.Router();
const recipeService = require('../services/recipe.service');
const { authenticate, optionalAuth, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const createRecipeSchema = Joi.object({
  name: Joi.string().required(),
  productId: Joi.string(),
  description: Joi.string(),
  yield: Joi.number().positive().required(),
  yieldUnit: Joi.string(),
  prepTime: Joi.number().min(0),
  cookTime: Joi.number().min(0),
  ingredients: Joi.array().items(Joi.object({
    materialId: Joi.string().required(),
    quantity: Joi.number().positive().required(),
    unit: Joi.string(),
    notes: Joi.string()
  })).min(1).required(),
  instructions: Joi.array().items(Joi.object({
    step: Joi.number().positive().required(),
    description: Joi.string().required(),
    duration: Joi.number().min(0),
    temperature: Joi.number(),
    temperatureUnit: Joi.string().valid('C', 'F')
  }))
});

// Get all recipes
router.get('/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const result = await recipeService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get recipe by ID
router.get('/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const recipe = await recipeService.getById(req.params.id);
    res.json({ success: true, data: recipe });
  })
);

// Get recipe by product ID
router.get('/product/:productId',
  asyncHandler(async (req, res) => {
    const recipe = await recipeService.getByProductId(req.params.productId);
    res.json({ success: true, data: recipe });
  })
);

// Create recipe
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_CREATE),
  validate(createRecipeSchema),
  asyncHandler(async (req, res) => {
    const recipe = await recipeService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: recipe });
  })
);

// Update recipe
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_UPDATE),
  asyncHandler(async (req, res) => {
    const recipe = await recipeService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: recipe });
  })
);

// Delete recipe
router.delete('/:id',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_DELETE),
  asyncHandler(async (req, res) => {
    await recipeService.delete(req.params.id, req.user?.id);
    res.json({ success: true, message: 'Recipe deleted successfully' });
  })
);

// Check ingredient availability
router.get('/:id/availability',
  authenticate,
  asyncHandler(async (req, res) => {
    const quantity = parseInt(req.query.quantity) || 1;
    const availability = await recipeService.checkAvailability(req.params.id, quantity);
    res.json({ success: true, data: availability });
  })
);

// Deduct ingredients (for production)
router.post('/:id/produce',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  asyncHandler(async (req, res) => {
    const quantity = req.body.quantity || 1;
    const result = await recipeService.deductIngredients(req.params.id, quantity, req.user?.id);
    res.json({ success: true, data: result });
  })
);

// Scale recipe
router.get('/:id/scale',
  asyncHandler(async (req, res) => {
    const targetYield = parseInt(req.query.yield) || 1;
    const recipe = await recipeService.getById(req.params.id);
    const scaled = recipeService.scaleRecipe(recipe, targetYield);
    res.json({ success: true, data: scaled });
  })
);

// Duplicate recipe
router.post('/:id/duplicate',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_CREATE),
  asyncHandler(async (req, res) => {
    const duplicate = await recipeService.duplicate(req.params.id, req.body.name, req.user?.id);
    res.status(201).json({ success: true, data: duplicate });
  })
);

module.exports = router;
