const express = require('express');
const router = express.Router();
const authService = require('../services/auth.service');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');
const { validate, Joi } = require('../middleware/validate');

// Validation schemas
const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  firstName: Joi.string().required(),
  lastName: Joi.string().required(),
  phone: Joi.string(),
  role: Joi.string().valid('admin', 'manager', 'cashier', 'baker', 'viewer'),
  locationIds: Joi.array().items(Joi.string())
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(8).required()
});

// Register new user (admin only or first user)
router.post('/register',
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.register(req.body);
    res.status(201).json({ success: true, data: result });
  })
);

// Login
router.post('/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const result = await authService.login(email, password);
    res.json({ success: true, data: result });
  })
);

// Get current user profile
router.get('/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await authService.getProfile(req.user.id);
    res.json({ success: true, data: user });
  })
);

// Update current user profile
router.put('/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await authService.updateProfile(req.user.id, req.body);
    res.json({ success: true, data: user });
  })
);

// Change password
router.post('/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    await authService.changePassword(req.user.id, currentPassword, newPassword);
    res.json({ success: true, message: 'Password changed successfully' });
  })
);

// Get all users (admin/manager only)
router.get('/users',
  authenticate,
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const users = await authService.getUsers(req.query);
    res.json({ success: true, data: users });
  })
);

// Get user by ID
router.get('/users/:id',
  authenticate,
  authorize('admin', 'manager'),
  asyncHandler(async (req, res) => {
    const user = await authService.getUserById(req.params.id);
    res.json({ success: true, data: user });
  })
);

// Update user
router.put('/users/:id',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const user = await authService.updateUser(req.params.id, req.body, req.user.id);
    res.json({ success: true, data: user });
  })
);

// Deactivate user
router.post('/users/:id/deactivate',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const user = await authService.deactivateUser(req.params.id, req.user.id);
    res.json({ success: true, data: user });
  })
);

// Activate user
router.post('/users/:id/activate',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const user = await authService.activateUser(req.params.id);
    res.json({ success: true, data: user });
  })
);

// Reset user password (admin only)
router.post('/users/:id/reset-password',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    await authService.resetPassword(req.params.id, req.body.newPassword, req.user.id);
    res.json({ success: true, message: 'Password reset successfully' });
  })
);

module.exports = router;
