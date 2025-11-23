const express = require('express');
const router = express.Router();
const customerService = require('../services/customer.service');
const { authenticate, optionalAuth, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi, schemas } = require('../middleware/validate');

// Validation schemas
const createCustomerSchema = Joi.object({
  name: Joi.string().required(),
  type: Joi.string().valid('individual', 'business'),
  companyName: Joi.string(),
  email: schemas.email,
  phone: schemas.phone,
  address: schemas.address,
  billingAddress: schemas.address,
  taxId: Joi.string(),
  tags: Joi.array().items(Joi.string()),
  notes: Joi.string(),
  preferences: Joi.object({
    allergies: Joi.array().items(Joi.string()),
    preferredContact: Joi.string().valid('email', 'phone', 'sms')
  }),
  creditLimit: Joi.number().min(0)
});

const loyaltySchema = Joi.object({
  points: Joi.number().integer().required(),
  reason: Joi.string().required()
});

// Get all customers
router.get('/',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const result = await customerService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get customer statistics
router.get('/stats',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const stats = await customerService.getStats();
    res.json({ success: true, data: stats });
  })
);

// Get top customers
router.get('/top',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 10;
    const sortBy = req.query.sortBy || 'totalSpent';
    const customers = await customerService.getTopCustomers(limit, sortBy);
    res.json({ success: true, data: customers });
  })
);

// Search customers
router.get('/search',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const customers = await customerService.search(req.query.q, parseInt(req.query.limit) || 10);
    res.json({ success: true, data: customers });
  })
);

// Find customer by contact
router.get('/find',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const { email, phone } = req.query;
    const customer = await customerService.findByContact(email, phone);
    res.json({ success: true, data: customer });
  })
);

// Get customer by ID
router.get('/:id',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const customer = await customerService.getById(req.params.id);
    res.json({ success: true, data: customer });
  })
);

// Get customer order history
router.get('/:id/orders',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_VIEW),
  asyncHandler(async (req, res) => {
    const limit = parseInt(req.query.limit) || 20;
    const orders = await customerService.getOrderHistory(req.params.id, limit);
    res.json({ success: true, data: orders });
  })
);

// Create customer
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_CREATE),
  validate(createCustomerSchema),
  asyncHandler(async (req, res) => {
    const customer = await customerService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: customer });
  })
);

// Update customer
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_UPDATE),
  asyncHandler(async (req, res) => {
    const customer = await customerService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: customer });
  })
);

// Delete customer
router.delete('/:id',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_DELETE),
  asyncHandler(async (req, res) => {
    await customerService.delete(req.params.id, req.user?.id);
    res.json({ success: true, message: 'Customer deleted successfully' });
  })
);

// Add loyalty points
router.post('/:id/loyalty/add',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_UPDATE),
  validate(loyaltySchema),
  asyncHandler(async (req, res) => {
    const { points, reason } = req.body;
    const customer = await customerService.addLoyaltyPoints(req.params.id, points, reason);
    res.json({ success: true, data: customer });
  })
);

// Redeem loyalty points
router.post('/:id/loyalty/redeem',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_UPDATE),
  validate(loyaltySchema),
  asyncHandler(async (req, res) => {
    const { points, reason } = req.body;
    const customer = await customerService.redeemLoyaltyPoints(req.params.id, points, reason);
    res.json({ success: true, data: customer });
  })
);

// Update customer balance
router.post('/:id/balance',
  authenticate,
  hasPermission(PERMISSIONS.CUSTOMERS_UPDATE),
  asyncHandler(async (req, res) => {
    const { amount, reason } = req.body;
    const customer = await customerService.updateBalance(req.params.id, amount, reason);
    res.json({ success: true, data: customer });
  })
);

module.exports = router;
