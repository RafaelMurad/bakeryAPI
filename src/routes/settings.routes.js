const express = require('express');
const router = express.Router();
const { getDB } = require('../config/database');
const { toObjectId } = require('../utils/helpers');
const { authenticate, authorize, hasPermission, PERMISSIONS } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// ==================== Categories ====================

const categorySchema = Joi.object({
  name: Joi.string().required(),
  slug: Joi.string(),
  type: Joi.string().valid('product', 'rawMaterial', 'expense').required(),
  description: Joi.string(),
  parentId: Joi.string(),
  image: Joi.string(),
  sortOrder: Joi.number(),
  isActive: Joi.boolean()
});

// Get all categories
router.get('/categories',
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { type } = req.query;
    const query = { isActive: { $ne: false } };
    if (type) query.type = type;

    const categories = await db.collection('categories')
      .find(query)
      .sort({ sortOrder: 1, name: 1 })
      .toArray();

    res.json({ success: true, data: categories });
  })
);

// Create category
router.post('/categories',
  authenticate,
  hasPermission(PERMISSIONS.SETTINGS_UPDATE),
  validate(categorySchema),
  asyncHandler(async (req, res) => {
    const db = getDB();
    const category = {
      ...req.body,
      slug: req.body.slug || req.body.name.toLowerCase().replace(/\s+/g, '-'),
      parentId: req.body.parentId ? toObjectId(req.body.parentId) : null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection('categories').insertOne(category);
    category._id = result.insertedId;

    res.status(201).json({ success: true, data: category });
  })
);

// Update category
router.put('/categories/:id',
  authenticate,
  hasPermission(PERMISSIONS.SETTINGS_UPDATE),
  asyncHandler(async (req, res) => {
    const db = getDB();
    const updateData = { ...req.body, updatedAt: new Date() };
    if (req.body.parentId) updateData.parentId = toObjectId(req.body.parentId);

    const result = await db.collection('categories').findOneAndUpdate(
      { _id: toObjectId(req.params.id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    res.json({ success: true, data: result });
  })
);

// Delete category
router.delete('/categories/:id',
  authenticate,
  hasPermission(PERMISSIONS.SETTINGS_UPDATE),
  asyncHandler(async (req, res) => {
    const db = getDB();
    await db.collection('categories').updateOne(
      { _id: toObjectId(req.params.id) },
      { $set: { isActive: false, deletedAt: new Date() } }
    );

    res.json({ success: true, message: 'Category deleted' });
  })
);

// ==================== Locations ====================

const locationSchema = Joi.object({
  name: Joi.string().required(),
  code: Joi.string().required(),
  type: Joi.string().valid('store', 'warehouse', 'kitchen'),
  address: Joi.object({
    street: Joi.string(),
    city: Joi.string(),
    state: Joi.string(),
    zipCode: Joi.string(),
    country: Joi.string()
  }),
  phone: Joi.string(),
  email: Joi.string().email(),
  manager: Joi.string(),
  operatingHours: Joi.array().items(Joi.object({
    day: Joi.string(),
    open: Joi.string(),
    close: Joi.string(),
    isClosed: Joi.boolean()
  })),
  settings: Joi.object({
    taxRate: Joi.number().min(0).max(100),
    currency: Joi.string(),
    timezone: Joi.string()
  }),
  isActive: Joi.boolean()
});

// Get all locations
router.get('/locations',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDB();
    const locations = await db.collection('locations')
      .find({ isActive: { $ne: false } })
      .toArray();

    res.json({ success: true, data: locations });
  })
);

// Get location by ID
router.get('/locations/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDB();
    const location = await db.collection('locations').findOne({
      _id: toObjectId(req.params.id)
    });

    res.json({ success: true, data: location });
  })
);

// Create location
router.post('/locations',
  authenticate,
  authorize('admin'),
  validate(locationSchema),
  asyncHandler(async (req, res) => {
    const db = getDB();
    const location = {
      ...req.body,
      manager: req.body.manager ? toObjectId(req.body.manager) : null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection('locations').insertOne(location);
    location._id = result.insertedId;

    res.status(201).json({ success: true, data: location });
  })
);

// Update location
router.put('/locations/:id',
  authenticate,
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const db = getDB();
    const updateData = { ...req.body, updatedAt: new Date() };
    if (req.body.manager) updateData.manager = toObjectId(req.body.manager);

    const result = await db.collection('locations').findOneAndUpdate(
      { _id: toObjectId(req.params.id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    res.json({ success: true, data: result });
  })
);

// ==================== System Settings ====================

// Get all settings
router.get('/',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { category } = req.query;
    const query = {};
    if (category) query.category = category;

    // Non-admins can only see public settings
    if (req.user.role !== 'admin') {
      query.isPublic = true;
    }

    const settings = await db.collection('settings').find(query).toArray();

    // Convert to key-value object
    const settingsObj = {};
    for (const s of settings) {
      settingsObj[s.key] = s.value;
    }

    res.json({ success: true, data: settingsObj });
  })
);

// Get setting by key
router.get('/key/:key',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDB();
    const setting = await db.collection('settings').findOne({ key: req.params.key });

    res.json({ success: true, data: setting?.value || null });
  })
);

// Update setting
router.put('/key/:key',
  authenticate,
  hasPermission(PERMISSIONS.SETTINGS_UPDATE),
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { value, category, description, isPublic } = req.body;

    const result = await db.collection('settings').findOneAndUpdate(
      { key: req.params.key },
      {
        $set: {
          value,
          category,
          description,
          isPublic,
          updatedBy: toObjectId(req.user.id),
          updatedAt: new Date()
        },
        $setOnInsert: {
          key: req.params.key,
          createdAt: new Date()
        }
      },
      { upsert: true, returnDocument: 'after' }
    );

    res.json({ success: true, data: result });
  })
);

// Bulk update settings
router.put('/',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const db = getDB();
    const { settings } = req.body;

    const operations = Object.entries(settings).map(([key, value]) => ({
      updateOne: {
        filter: { key },
        update: {
          $set: {
            value,
            updatedBy: toObjectId(req.user.id),
            updatedAt: new Date()
          },
          $setOnInsert: { key, createdAt: new Date() }
        },
        upsert: true
      }
    }));

    await db.collection('settings').bulkWrite(operations);

    res.json({ success: true, message: 'Settings updated successfully' });
  })
);

module.exports = router;
