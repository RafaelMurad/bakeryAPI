const bcrypt = require('bcryptjs');
const { getDB } = require('../config/database');
const { generateToken, ROLE_PERMISSIONS } = require('../middleware/auth');
const { toObjectId } = require('../utils/helpers');
const { UnauthorizedError, BadRequestError, NotFoundError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

const SALT_ROUNDS = 10;

class AuthService {
  constructor() {
    this.collection = 'users';
  }

  /**
   * Register a new user
   */
  async register(data) {
    const db = getDB();

    // Check if email exists
    const existing = await db.collection(this.collection).findOne({
      email: data.email.toLowerCase()
    });

    if (existing) {
      throw new ConflictError('Email already registered');
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(data.password, SALT_ROUNDS);

    const user = {
      email: data.email.toLowerCase(),
      password: hashedPassword,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone || null,
      role: data.role || 'viewer',
      permissions: data.permissions || ROLE_PERMISSIONS[data.role || 'viewer'] || [],
      locationIds: data.locationIds ? data.locationIds.map(id => toObjectId(id)) : [],
      isActive: true,
      avatar: null,
      lastLogin: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(user);
    user._id = result.insertedId;

    // Generate token
    const token = generateToken(user);

    // Remove password from response
    delete user.password;

    logger.info(`User registered: ${user.email}`);

    return {
      user,
      token
    };
  }

  /**
   * Login user
   */
  async login(email, password) {
    const db = getDB();

    const user = await db.collection(this.collection).findOne({
      email: email.toLowerCase()
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Account is inactive');
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    // Update last login
    await db.collection(this.collection).updateOne(
      { _id: user._id },
      { $set: { lastLogin: new Date() } }
    );

    // Generate token
    const token = generateToken(user);

    // Remove password from response
    delete user.password;

    logger.info(`User logged in: ${user.email}`);

    return {
      user,
      token
    };
  }

  /**
   * Get user by ID
   */
  async getUserById(id) {
    const db = getDB();

    const user = await db.collection(this.collection).findOne({
      _id: toObjectId(id)
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    delete user.password;
    return user;
  }

  /**
   * Get all users
   */
  async getUsers(filters = {}) {
    const db = getDB();
    const { role, isActive, locationId } = filters;

    const query = {};
    if (role) query.role = role;
    if (isActive !== undefined) query.isActive = isActive;
    if (locationId) query.locationIds = toObjectId(locationId);

    const users = await db.collection(this.collection)
      .find(query)
      .project({ password: 0 })
      .toArray();

    return users;
  }

  /**
   * Update user
   */
  async updateUser(id, data, currentUserId) {
    const db = getDB();

    const updateData = { ...data, updatedAt: new Date() };

    // Don't allow password update through this method
    delete updateData.password;

    if (data.locationIds) {
      updateData.locationIds = data.locationIds.map(id => toObjectId(id));
    }

    // Update permissions if role changed
    if (data.role && !data.permissions) {
      updateData.permissions = ROLE_PERMISSIONS[data.role] || [];
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    if (!result) {
      throw new NotFoundError('User not found');
    }

    logger.info(`User updated: ${result.email}`);
    return result;
  }

  /**
   * Change password
   */
  async changePassword(userId, currentPassword, newPassword) {
    const db = getDB();

    const user = await db.collection(this.collection).findOne({
      _id: toObjectId(userId)
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.password);

    if (!isValid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);

    await db.collection(this.collection).updateOne(
      { _id: user._id },
      {
        $set: {
          password: hashedPassword,
          updatedAt: new Date()
        }
      }
    );

    logger.info(`Password changed for user: ${user.email}`);
    return { success: true };
  }

  /**
   * Deactivate user
   */
  async deactivateUser(id, currentUserId) {
    const db = getDB();

    // Prevent self-deactivation
    if (id === currentUserId) {
      throw new BadRequestError('Cannot deactivate your own account');
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $set: {
          isActive: false,
          deactivatedAt: new Date(),
          deactivatedBy: toObjectId(currentUserId),
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    if (!result) {
      throw new NotFoundError('User not found');
    }

    logger.info(`User deactivated: ${result.email}`);
    return result;
  }

  /**
   * Activate user
   */
  async activateUser(id) {
    const db = getDB();

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $set: {
          isActive: true,
          updatedAt: new Date()
        },
        $unset: {
          deactivatedAt: '',
          deactivatedBy: ''
        }
      },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    if (!result) {
      throw new NotFoundError('User not found');
    }

    logger.info(`User activated: ${result.email}`);
    return result;
  }

  /**
   * Reset password (admin function)
   */
  async resetPassword(userId, newPassword, adminId) {
    const db = getDB();

    const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(userId) },
      {
        $set: {
          password: hashedPassword,
          passwordResetAt: new Date(),
          passwordResetBy: toObjectId(adminId),
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    if (!result) {
      throw new NotFoundError('User not found');
    }

    logger.info(`Password reset for user: ${result.email} by admin`);
    return { success: true };
  }

  /**
   * Get current user profile
   */
  async getProfile(userId) {
    return this.getUserById(userId);
  }

  /**
   * Update current user profile
   */
  async updateProfile(userId, data) {
    const db = getDB();

    // Only allow certain fields to be updated
    const allowedFields = ['firstName', 'lastName', 'phone', 'avatar'];
    const updateData = { updatedAt: new Date() };

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(userId) },
      { $set: updateData },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    if (!result) {
      throw new NotFoundError('User not found');
    }

    return result;
  }
}

module.exports = new AuthService();
