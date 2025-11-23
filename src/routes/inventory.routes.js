const express = require('express');
const router = express.Router();
const inventoryService = require('../services/inventory.service');
const { authenticate, optionalAuth, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const createMaterialSchema = Joi.object({
  name: Joi.string().required(),
  sku: Joi.string(),
  description: Joi.string(),
  categoryId: Joi.string(),
  unit: Joi.string().required(),
  quantity: Joi.number().min(0),
  minQuantity: Joi.number().min(0),
  maxQuantity: Joi.number().min(0),
  reorderPoint: Joi.number().min(0),
  reorderQuantity: Joi.number().min(0),
  costPerUnit: Joi.number().min(0).required(),
  supplierId: Joi.string(),
  locationId: Joi.string(),
  expiryTracking: Joi.boolean()
});

const stockOperationSchema = Joi.object({
  quantity: Joi.number().positive().required(),
  reason: Joi.string(),
  notes: Joi.string(),
  batchNumber: Joi.string(),
  expiryDate: Joi.date(),
  costPerUnit: Joi.number().min(0),
  supplierId: Joi.string(),
  referenceType: Joi.string(),
  referenceId: Joi.string()
});

const adjustStockSchema = Joi.object({
  newQuantity: Joi.number().min(0).required(),
  reason: Joi.string().required(),
  notes: Joi.string()
});

const transferStockSchema = Joi.object({
  quantity: Joi.number().positive().required(),
  toLocationId: Joi.string().required(),
  reason: Joi.string(),
  notes: Joi.string()
});

// Get all raw materials
router.get('/',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const result = await inventoryService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get low stock items
router.get('/low-stock',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const items = await inventoryService.getLowStockItems(req.query.locationId);
    res.json({ success: true, data: items });
  })
);

// Get stock value summary
router.get('/value',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const summary = await inventoryService.getStockValue(req.query.locationId);
    res.json({ success: true, data: summary });
  })
);

// Get inventory transactions
router.get('/transactions',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const result = await inventoryService.getTransactions(req.query);
    res.json({ success: true, ...result });
  })
);

// Get single raw material
router.get('/:id',
  optionalAuth,
  asyncHandler(async (req, res) => {
    const material = await inventoryService.getById(req.params.id);
    res.json({ success: true, data: material });
  })
);

// Create raw material
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_CREATE),
  validate(createMaterialSchema),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: material });
  })
);

// Update raw material
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: material });
  })
);

// Delete raw material
router.delete('/:id',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_DELETE),
  asyncHandler(async (req, res) => {
    await inventoryService.delete(req.params.id, req.user?.id);
    res.json({ success: true, message: 'Material deleted successfully' });
  })
);

// Receive stock
router.post('/:id/receive',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  validate(stockOperationSchema),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.receiveStock(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: material });
  })
);

// Issue stock
router.post('/:id/issue',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  validate(stockOperationSchema),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.issueStock(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: material });
  })
);

// Adjust stock
router.post('/:id/adjust',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  validate(adjustStockSchema),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.adjustStock(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: material });
  })
);

// Record waste
router.post('/:id/waste',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  validate(stockOperationSchema),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.recordWaste(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: material });
  })
);

// Transfer stock
router.post('/:id/transfer',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  validate(transferStockSchema),
  asyncHandler(async (req, res) => {
    const material = await inventoryService.transferStock(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: material });
  })
);

// Legacy: Update raw materials (request endpoint from v1)
router.put('/:id/request',
  authenticate,
  asyncHandler(async (req, res) => {
    const { quantity, user } = req.body;
    const material = await inventoryService.issueStock(req.params.id, {
      quantity,
      reason: `Requested by ${user}`
    }, req.user?.id);
    res.json({ success: true, data: material });
  })
);

module.exports = router;
