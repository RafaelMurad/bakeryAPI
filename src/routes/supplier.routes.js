const express = require('express');
const router = express.Router();
const supplierService = require('../services/supplier.service');
const { authenticate, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi, schemas } = require('../middleware/validate');

// Validation schemas
const createSupplierSchema = Joi.object({
  name: Joi.string().required(),
  code: Joi.string(),
  contactName: Joi.string(),
  email: schemas.email,
  phone: schemas.phone,
  address: schemas.address,
  taxId: Joi.string(),
  paymentTerms: Joi.string().valid('COD', 'NET15', 'NET30', 'NET60'),
  leadTime: Joi.number().min(0),
  minimumOrder: Joi.number().min(0),
  categories: Joi.array().items(Joi.string()),
  rating: Joi.number().min(0).max(5),
  notes: Joi.string(),
  bankDetails: Joi.object({
    bankName: Joi.string(),
    accountNumber: Joi.string(),
    routingNumber: Joi.string()
  })
});

const createPOSchema = Joi.object({
  supplierId: Joi.string().required(),
  locationId: Joi.string(),
  items: Joi.array().items(Joi.object({
    materialId: Joi.string().required(),
    name: Joi.string().required(),
    sku: Joi.string(),
    quantity: Joi.number().positive().required(),
    unit: Joi.string(),
    unitCost: Joi.number().positive().required(),
    notes: Joi.string()
  })).min(1).required(),
  tax: Joi.number().min(0),
  shipping: Joi.number().min(0),
  discount: Joi.number().min(0),
  expectedDate: Joi.date(),
  notes: Joi.string()
});

const receiveItemsSchema = Joi.object({
  items: Joi.array().items(Joi.object({
    materialId: Joi.string().required(),
    quantity: Joi.number().positive().required(),
    batchNumber: Joi.string(),
    expiryDate: Joi.date()
  })).min(1).required()
});

// ==================== Suppliers ====================

// Get all suppliers
router.get('/',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await supplierService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get supplier by ID
router.get('/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const supplier = await supplierService.getById(req.params.id);
    res.json({ success: true, data: supplier });
  })
);

// Create supplier
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_CREATE),
  validate(createSupplierSchema),
  asyncHandler(async (req, res) => {
    const supplier = await supplierService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: supplier });
  })
);

// Update supplier
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  asyncHandler(async (req, res) => {
    const supplier = await supplierService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: supplier });
  })
);

// Delete supplier
router.delete('/:id',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_DELETE),
  asyncHandler(async (req, res) => {
    await supplierService.delete(req.params.id, req.user?.id);
    res.json({ success: true, message: 'Supplier deleted successfully' });
  })
);

// ==================== Purchase Orders ====================

// Get all purchase orders
router.get('/purchase-orders/list',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await supplierService.getPurchaseOrders(req.query);
    res.json({ success: true, ...result });
  })
);

// Get purchase order by ID
router.get('/purchase-orders/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const po = await supplierService.getPurchaseOrderById(req.params.id);
    res.json({ success: true, data: po });
  })
);

// Create purchase order
router.post('/purchase-orders',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_CREATE),
  validate(createPOSchema),
  asyncHandler(async (req, res) => {
    const po = await supplierService.createPurchaseOrder(req.body, req.user?.id);
    res.status(201).json({ success: true, data: po });
  })
);

// Update purchase order status
router.patch('/purchase-orders/:id/status',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    const po = await supplierService.updatePurchaseOrderStatus(req.params.id, status, req.user?.id);
    res.json({ success: true, data: po });
  })
);

// Receive purchase order items
router.post('/purchase-orders/:id/receive',
  authenticate,
  hasPermission(PERMISSIONS.INVENTORY_UPDATE),
  validate(receiveItemsSchema),
  asyncHandler(async (req, res) => {
    const po = await supplierService.receivePurchaseOrder(req.params.id, req.body.items, req.user?.id);
    res.json({ success: true, data: po });
  })
);

module.exports = router;
