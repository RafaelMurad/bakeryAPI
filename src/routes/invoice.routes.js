const express = require('express');
const router = express.Router();
const invoiceService = require('../services/invoice.service');
const { authenticate, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const createInvoiceSchema = Joi.object({
  orderId: Joi.string(),
  customerId: Joi.string(),
  locationId: Joi.string(),
  items: Joi.array().items(Joi.object({
    description: Joi.string().required(),
    quantity: Joi.number().positive().required(),
    unitPrice: Joi.number().positive().required(),
    discount: Joi.number().min(0),
    tax: Joi.number().min(0)
  })).min(1).required(),
  issueDate: Joi.date(),
  dueDate: Joi.date(),
  terms: Joi.string().valid('COD', 'NET15', 'NET30', 'NET60'),
  notes: Joi.string(),
  footer: Joi.string(),
  template: Joi.string()
});

const paymentSchema = Joi.object({
  amount: Joi.number().positive().required(),
  method: Joi.string().valid('cash', 'card', 'bank', 'check', 'other'),
  reference: Joi.string(),
  date: Joi.date(),
  notes: Joi.string()
});

// Get all invoices
router.get('/',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_VIEW),
  asyncHandler(async (req, res) => {
    const result = await invoiceService.getAll(req.query);
    res.json({ success: true, ...result });
  })
);

// Get invoice statistics
router.get('/stats',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_VIEW),
  asyncHandler(async (req, res) => {
    const stats = await invoiceService.getStats(req.query);
    res.json({ success: true, data: stats });
  })
);

// Get overdue invoices
router.get('/overdue',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_VIEW),
  asyncHandler(async (req, res) => {
    const invoices = await invoiceService.getOverdue();
    res.json({ success: true, data: invoices });
  })
);

// Get invoice by ID
router.get('/:id',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_VIEW),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.getById(req.params.id);
    res.json({ success: true, data: invoice });
  })
);

// Get invoice by number
router.get('/number/:invoiceNumber',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_VIEW),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.getByNumber(req.params.invoiceNumber);
    res.json({ success: true, data: invoice });
  })
);

// Get invoice PDF
router.get('/:id/pdf',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_VIEW),
  asyncHandler(async (req, res) => {
    const pdfBuffer = await invoiceService.generatePDF(req.params.id);
    const invoice = await invoiceService.getById(req.params.id);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Invoice-${invoice.invoiceNumber}.pdf`);
    res.send(pdfBuffer);
  })
);

// Create invoice
router.post('/',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_CREATE),
  validate(createInvoiceSchema),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.create(req.body, req.user?.id);
    res.status(201).json({ success: true, data: invoice });
  })
);

// Create invoice from order
router.post('/from-order/:orderId',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_CREATE),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.createFromOrder(req.params.orderId, req.user?.id);
    res.status(201).json({ success: true, data: invoice });
  })
);

// Update invoice
router.put('/:id',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_UPDATE),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.update(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: invoice });
  })
);

// Send invoice
router.post('/:id/send',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_UPDATE),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.send(req.params.id, req.user?.id);
    res.json({ success: true, data: invoice, message: 'Invoice sent successfully' });
  })
);

// Record payment
router.post('/:id/payment',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_UPDATE),
  validate(paymentSchema),
  asyncHandler(async (req, res) => {
    const invoice = await invoiceService.recordPayment(req.params.id, req.body, req.user?.id);
    res.json({ success: true, data: invoice });
  })
);

// Cancel invoice
router.post('/:id/cancel',
  authenticate,
  hasPermission(PERMISSIONS.INVOICES_DELETE),
  asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const invoice = await invoiceService.cancel(req.params.id, reason, req.user?.id);
    res.json({ success: true, data: invoice });
  })
);

module.exports = router;
