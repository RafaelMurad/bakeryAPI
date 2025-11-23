const Joi = require('joi');
const { ObjectId } = require('mongodb');

/**
 * Custom Joi extension for MongoDB ObjectId
 */
const JoiObjectId = Joi.extend((joi) => ({
  type: 'objectId',
  base: joi.string(),
  messages: {
    'objectId.invalid': '{{#label}} must be a valid ObjectId'
  },
  validate(value, helpers) {
    if (!ObjectId.isValid(value)) {
      return { value, errors: helpers.error('objectId.invalid') };
    }
    return { value };
  }
}));

/**
 * Validation middleware factory
 */
function validate(schema, property = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const details = error.details.map(d => ({
        field: d.path.join('.'),
        message: d.message.replace(/"/g, '')
      }));

      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details
        }
      });
    }

    req[property] = value;
    next();
  };
}

// Common validation schemas
const schemas = {
  // Pagination
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sortBy: Joi.string(),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc')
  }),

  // Date range
  dateRange: Joi.object({
    startDate: Joi.date().iso(),
    endDate: Joi.date().iso().min(Joi.ref('startDate'))
  }),

  // ID parameter
  idParam: Joi.object({
    id: JoiObjectId.objectId().required()
  }),

  // Address
  address: Joi.object({
    street: Joi.string().max(200),
    city: Joi.string().max(100),
    state: Joi.string().max(100),
    zipCode: Joi.string().max(20),
    country: Joi.string().max(100)
  }),

  // Money amount
  amount: Joi.number().precision(2).min(0),

  // Email
  email: Joi.string().email().lowercase().trim(),

  // Phone
  phone: Joi.string().pattern(/^[+]?[\d\s\-().]+$/).max(20)
};

module.exports = {
  validate,
  Joi: JoiObjectId,
  schemas
};
