const express = require('express');
const router = express.Router();
const analyticsService = require('../services/analytics.service');
const { authenticate, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

// Dashboard summary
router.get('/dashboard',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const { locationId, period } = req.query;
    const summary = await analyticsService.getDashboardSummary(locationId, period || 'today');
    res.json({ success: true, data: summary });
  })
);

// Sales analytics
router.get('/sales',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const analytics = await analyticsService.getSalesAnalytics(req.query);
    res.json({ success: true, data: analytics });
  })
);

// Product performance
router.get('/products',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const analytics = await analyticsService.getProductAnalytics(req.query);
    res.json({ success: true, data: analytics });
  })
);

// Inventory analytics
router.get('/inventory',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const { locationId } = req.query;
    const analytics = await analyticsService.getInventoryAnalytics(locationId);
    res.json({ success: true, data: analytics });
  })
);

// Customer analytics
router.get('/customers',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const analytics = await analyticsService.getCustomerAnalytics(req.query);
    res.json({ success: true, data: analytics });
  })
);

// Hourly sales distribution
router.get('/hourly-sales',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const data = await analyticsService.getHourlySales(req.query);
    res.json({ success: true, data });
  })
);

// Day of week sales distribution
router.get('/daily-sales',
  authenticate,
  hasPermission(PERMISSIONS.REPORTS_VIEW),
  asyncHandler(async (req, res) => {
    const data = await analyticsService.getDayOfWeekSales(req.query);
    res.json({ success: true, data });
  })
);

module.exports = router;
