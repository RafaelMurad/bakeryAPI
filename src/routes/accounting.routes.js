const express = require('express');
const router = express.Router();
const accountingService = require('../services/accounting.service');
const { authenticate, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const createTransactionSchema = Joi.object({
  type: Joi.string().valid('income', 'expense', 'transfer').required(),
  category: Joi.string().required(),
  subcategory: Joi.string(),
  description: Joi.string().required(),
  amount: Joi.number().positive().required(),
  tax: Joi.number().min(0),
  date: Joi.date(),
  paymentMethod: Joi.string().valid('cash', 'card', 'bank', 'check', 'other'),
  reference: Joi.string(),
  referenceType: Joi.string(),
  referenceId: Joi.string(),
  locationId: Joi.string(),
  accountId: Joi.string(),
  attachments: Joi.array().items(Joi.string()),
  tags: Joi.array().items(Joi.string()),
  isRecurring: Joi.boolean(),
  recurringSchedule: Joi.object({
    frequency: Joi.string().valid('daily', 'weekly', 'monthly', 'yearly'),
    interval: Joi.number().positive(),
    nextDate: Joi.date(),
    endDate: Joi.date()
  })
});

// Get all transactions
router.get('/transactions',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_VIEW),
  asyncHandler(async (req, res) => {
    const result = await accountingService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get expense categories
router.get('/categories/expense',
  authenticate,
  asyncHandler(async (req, res) => {
    const categories = accountingService.getExpenseCategories();
    res.json({ success: true, data: categories });
  })
);

// Get income categories
router.get('/categories/income',
  authenticate,
  asyncHandler(async (req, res) => {
    const categories = accountingService.getIncomeCategories();
    res.json({ success: true, data: categories });
  })
);

// Get summary
router.get('/summary',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_VIEW),
  asyncHandler(async (req, res) => {
    const summary = await accountingService.getSummary(req.query);
    res.json({ success: true, data: summary });
  })
);

// Get category breakdown
router.get('/breakdown/:type',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_VIEW),
  asyncHandler(async (req, res) => {
    const breakdown = await accountingService.getCategoryBreakdown(req.params.type, req.query);
    res.json({ success: true, data: breakdown });
  })
);

// Get daily report
router.get('/reports/daily',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_REPORTS),
  asyncHandler(async (req, res) => {
    const { date, locationId } = req.query;
    const report = await accountingService.getDailyReport(date, locationId);
    res.json({ success: true, data: report });
  })
);

// Get monthly report
router.get('/reports/monthly',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_REPORTS),
  asyncHandler(async (req, res) => {
    const { year, month, locationId } = req.query;
    const y = parseInt(year) || new Date().getFullYear();
    const m = parseInt(month) || new Date().getMonth() + 1;
    const report = await accountingService.getMonthlyReport(y, m, locationId);
    res.json({ success: true, data: report });
  })
);

// Get profit/loss statement
router.get('/reports/profit-loss',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_REPORTS),
  asyncHandler(async (req, res) => {
    const report = await accountingService.getProfitLossStatement(req.query);
    res.json({ success: true, data: report });
  })
);

// Get cash flow
router.get('/reports/cash-flow',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_REPORTS),
  asyncHandler(async (req, res) => {
    const report = await accountingService.getCashFlow(req.query);
    res.json({ success: true, data: report });
  })
);

// Get daily trend
router.get('/reports/trend',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_REPORTS),
  asyncHandler(async (req, res) => {
    const { startDate, endDate, locationId } = req.query;
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();
    const trend = await accountingService.getDailyTrend(start, end, locationId);
    res.json({ success: true, data: trend });
  })
);

// Get transaction by ID
router.get('/transactions/:id',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_VIEW),
  asyncHandler(async (req, res) => {
    const transaction = await accountingService.getById(req.params.id);
    res.json({ success: true, data: transaction });
  })
);

// Create transaction
router.post('/transactions',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_CREATE),
  validate(createTransactionSchema),
  asyncHandler(async (req, res) => {
    const transaction = await accountingService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: transaction });
  })
);

// Record expense (shortcut)
router.post('/expense',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_CREATE),
  asyncHandler(async (req, res) => {
    const transaction = await accountingService.recordExpense(req.body, req.user?.id);
    res.status(201).json({ success: true, data: transaction });
  })
);

// Update transaction
router.put('/transactions/:id',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_UPDATE),
  asyncHandler(async (req, res) => {
    const transaction = await accountingService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: transaction });
  })
);

// Delete transaction
router.delete('/transactions/:id',
  authenticate,
  hasPermission(PERMISSIONS.ACCOUNTING_DELETE),
  asyncHandler(async (req, res) => {
    await accountingService.delete(req.params.id, req.user?.id);
    res.json({ success: true, message: 'Transaction deleted successfully' });
  })
);

module.exports = router;
