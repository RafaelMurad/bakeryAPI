const express = require('express');
const router = express.Router();
const orderService = require('../services/order.service');
const { authenticate, optionalAuth, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const createOrderSchema = Joi.object({
  type: Joi.string().valid('pos', 'online', 'phone', 'catering'),
  customerId: Joi.string(),
  customerName: Joi.string(),
  customerPhone: Joi.string(),
  customerEmail: Joi.string().email(),
  locationId: Joi.string(),
  items: Joi.array().items(Joi.object({
    productId: Joi.string().required(),
    quantity: Joi.number().positive().required(),
    unitPrice: Joi.number().min(0),
    discount: Joi.number().min(0),
    variant: Joi.string(),
    modifiers: Joi.array().items(Joi.string()),
    notes: Joi.string()
  })).min(1).required(),
  discountType: Joi.string().valid('percentage', 'fixed'),
  discountValue: Joi.number().min(0),
  deliveryFee: Joi.number().min(0),
  tip: Joi.number().min(0),
  paymentMethod: Joi.string().valid('cash', 'card', 'online', 'credit'),
  paymentStatus: Joi.string().valid('pending', 'partial', 'paid'),
  paidAmount: Joi.number().min(0),
  deliveryAddress: Joi.object(),
  deliveryDate: Joi.date(),
  deliveryTime: Joi.string(),
  notes: Joi.string(),
  source: Joi.string(),
  loyaltyPointsUsed: Joi.number().min(0)
});

const paymentSchema = Joi.object({
  amount: Joi.number().positive().required(),
  method: Joi.string().valid('cash', 'card', 'online', 'credit')
});

const refundSchema = Joi.object({
  amount: Joi.number().positive(),
  reason: Joi.string().required()
});

// Get all orders
router.get('/',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_VIEW),
  asyncHandler(async (req, res) => {
    const result = await orderService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get order statistics
router.get('/stats',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_VIEW),
  asyncHandler(async (req, res) => {
    const stats = await orderService.getStats(req.query);
    res.json({ success: true, data: stats });
  })
);

// Get top selling products
router.get('/top-products',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_VIEW),
  asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 10;
    const products = await orderService.getTopProducts(limit, req.query);
    res.json({ success: true, data: products });
  })
);

// Get order by ID
router.get('/:id',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_VIEW),
  asyncHandler(async (req, res) => {
    const order = await orderService.getById(req.params.id);
    res.json({ success: true, data: order });
  })
);

// Get order by order number
router.get('/number/:orderNumber',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_VIEW),
  asyncHandler(async (req, res) => {
    const order = await orderService.getByOrderNumber(req.params.orderNumber);
    res.json({ success: true, data: order });
  })
);

// Create order
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_CREATE),
  validate(createOrderSchema),
  asyncHandler(async (req, res) => {
    const order = await orderService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: order });
  })
);

// Update order
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_UPDATE),
  asyncHandler(async (req, res) => {
    const order = await orderService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: order });
  })
);

// Update order status
router.patch('/:id/status',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_UPDATE),
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    const order = await orderService.updateStatus(req.params.id, status, req.user?.id);
    res.json({ success: true, data: order });
  })
);

// Process payment
router.post('/:id/payment',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_UPDATE),
  validate(paymentSchema),
  asyncHandler(async (req, res) => {
    const order = await orderService.processPayment(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: order });
  })
);

// Refund order
router.post('/:id/refund',
  authenticate,
  hasPermission(PERMISSIONS.ORDERS_REFUND),
  validate(refundSchema),
  asyncHandler(async (req, res) => {
    const order = await orderService.refund(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: order });
  })
);

module.exports = router;
