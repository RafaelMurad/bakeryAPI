const express = require('express');
const router = express.Router();
const productService = require('../services/product.service');
const { authenticate, optionalAuth, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const createProductSchema = Joi.object({
  name: Joi.string().required(),
  sku: Joi.string(),
  description: Joi.string(),
  categoryId: Joi.string(),
  type: Joi.string().valid('baked', 'beverage', 'packaged', 'other'),
  price: Joi.number().positive().required(),
  cost: Joi.number().min(0),
  taxable: Joi.boolean(),
  taxRate: Joi.number().min(0).max(100),
  images: Joi.array().items(Joi.string()),
  unit: Joi.string(),
  quantity: Joi.number().min(0),
  minQuantity: Joi.number().min(0),
  trackInventory: Joi.boolean(),
  recipeId: Joi.string(),
  variants: Joi.array().items(Joi.object({
    name: Joi.string().required(),
    sku: Joi.string(),
    price: Joi.number().positive().required(),
    cost: Joi.number().min(0)
  })),
  modifiers: Joi.array().items(Joi.object({
    name: Joi.string().required(),
    price: Joi.number().min(0).required(),
    cost: Joi.number().min(0)
  })),
  allergens: Joi.array().items(Joi.string()),
  nutritionInfo: Joi.object(),
  isActive: Joi.boolean(),
  isFeatured: Joi.boolean(),
  availableAt: Joi.array().items(Joi.string())
});

// Get all products
router.get('/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const result = await productService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get featured products
router.get('/featured',
  asyncHandler(async (req, res) => {
    const products = await productService.getFeatured(parseInt(req.query.limit) || 10);
    res.json({ success: true, data: products });
  })
);

// Get product statistics
router.get('/stats',
  authenticate,
  asyncHandler(async (req, res) => {
    const stats = await productService.getStats();
    res.json({ success: true, data: stats });
  })
);

// Search products
router.get('/search',
  asyncHandler(async (req, res) => {
    const products = await productService.search(req.query.q, parseInt(req.query.limit) || 20);
    res.json({ success: true, data: products });
  })
);

// Get products by category
router.get('/category/:categoryId',
  asyncHandler(async (req, res) => {
    const products = await productService.getByCategory(
      req.params.categoryId,
      req.query.includeSubcategories === 'true'
    );
    res.json({ success: true, data: products });
  })
);

// Get single product
router.get('/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const product = await productService.getById(req.params.id);
    res.json({ success: true, data: product });
  })
);

// Get product by SKU
router.get('/sku/:sku',
  asyncHandler(async (req, res) => {
    const product = await productService.getBySKU(req.params.sku);
    res.json({ success: true, data: product });
  })
);

// Create product
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_CREATE),
  validate(createProductSchema),
  asyncHandler(async (req, res) => {
    const product = await productService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: product });
  })
);

// Update product
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_UPDATE),
  asyncHandler(async (req, res) => {
    const product = await productService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: product });
  })
);

// Delete product
router.delete('/:id',
  authenticate,
  hasPermission(PERMISSIONS.PRODUCTS_DELETE),
  asyncHandler(async (req, res) => {
    await productService.delete(req.params.id, req.user?.id);
    res.json({ success: true, message: 'Product deleted successfully' });
  })
);

// Calculate cost from recipe
router.post('/:id/calculate-cost',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await productService.calculateCostFromRecipe(req.params.id);
    res.json({ success: true, data: result });
  })
);

module.exports = router;
