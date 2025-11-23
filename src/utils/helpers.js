const { ObjectId } = require('mongodb');
const { v4: uuidv4 } = require('uuid');

/**
 * Generate a unique ID with prefix
 */
function generateId(prefix = '') {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return prefix ? `${prefix}-${timestamp}${random}`.toUpperCase() : `${timestamp}${random}`.toUpperCase();
}

/**
 * Generate order number
 */
function generateOrderNumber() {
  const date = new Date();
  const dateStr = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `ORD-${dateStr}-${random}`;
}

/**
 * Generate invoice number
 */
function generateInvoiceNumber() {
  const date = new Date();
  const dateStr = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
  const random = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `INV-${dateStr}-${random}`;
}

/**
 * Generate SKU
 */
function generateSKU(category = 'GEN') {
  const prefix = category.substring(0, 3).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefix}-${random}`;
}

/**
 * Convert string to ObjectId safely
 */
function toObjectId(id) {
  if (id instanceof ObjectId) return id;
  if (ObjectId.isValid(id)) return new ObjectId(id);
  throw new Error(`Invalid ObjectId: ${id}`);
}

/**
 * Sanitize object for database (remove undefined values)
 */
function sanitizeForDB(obj) {
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Calculate percentage
 */
function calculatePercentage(value, total) {
  if (total === 0) return 0;
  return Math.round((value / total) * 100 * 100) / 100;
}

/**
 * Round to decimal places
 */
function roundTo(num, decimals = 2) {
  return Math.round(num * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

/**
 * Format currency
 */
function formatCurrency(amount, currency = 'USD', locale = 'en-US') {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency
  }).format(amount);
}

/**
 * Parse date range for queries
 */
function parseDateRange(startDate, endDate) {
  const query = {};
  if (startDate) {
    query.$gte = new Date(startDate);
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    query.$lte = end;
  }
  return Object.keys(query).length ? query : null;
}

/**
 * Build pagination response
 */
function buildPaginationResponse(data, page, limit, total) {
  return {
    data,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1
    }
  };
}

/**
 * Sleep utility for async operations
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = {
  generateId,
  generateOrderNumber,
  generateInvoiceNumber,
  generateSKU,
  toObjectId,
  sanitizeForDB,
  calculatePercentage,
  roundTo,
  formatCurrency,
  parseDateRange,
  buildPaginationResponse,
  sleep
};
