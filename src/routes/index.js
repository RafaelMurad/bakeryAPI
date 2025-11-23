const express = require('express');
const router = express.Router();

// Import route modules
const authRoutes = require('./auth.routes');
const inventoryRoutes = require('./inventory.routes');
const productRoutes = require('./product.routes');
const recipeRoutes = require('./recipe.routes');
const orderRoutes = require('./order.routes');
const customerRoutes = require('./customer.routes');
const supplierRoutes = require('./supplier.routes');
const accountingRoutes = require('./accounting.routes');
const invoiceRoutes = require('./invoice.routes');
const analyticsRoutes = require('./analytics.routes');
const settingsRoutes = require('./settings.routes');

// API version prefix
const API_VERSION = '/api/v1';

// Health check
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'BakeryOS API is running',
    version: '2.0.0',
    timestamp: new Date().toISOString()
  });
});

// Mount routes
router.use(`${API_VERSION}/auth`, authRoutes);
router.use(`${API_VERSION}/inventory`, inventoryRoutes);
router.use(`${API_VERSION}/products`, productRoutes);
router.use(`${API_VERSION}/recipes`, recipeRoutes);
router.use(`${API_VERSION}/orders`, orderRoutes);
router.use(`${API_VERSION}/customers`, customerRoutes);
router.use(`${API_VERSION}/suppliers`, supplierRoutes);
router.use(`${API_VERSION}/accounting`, accountingRoutes);
router.use(`${API_VERSION}/invoices`, invoiceRoutes);
router.use(`${API_VERSION}/analytics`, analyticsRoutes);
router.use(`${API_VERSION}/settings`, settingsRoutes);

// Legacy routes compatibility (v1 raw materials)
router.use(`${API_VERSION}/rawMaterials`, inventoryRoutes);

module.exports = router;
