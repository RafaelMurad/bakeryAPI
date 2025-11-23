const { getDB } = require('../config/database');
const { toObjectId, generateId, buildPaginationResponse } = require('../utils/helpers');
const { NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');

class CustomerService {
  constructor() {
    this.collection = 'customers';
  }

  /**
   * Get all customers with filtering
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      type,
      loyaltyTier,
      hasBalance,
      sortBy = 'name',
      sortOrder = 'asc'
    } = filters;

    const query = { isActive: { $ne: false } };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { customerNumber: { $regex: search, $options: 'i' } }
      ];
    }

    if (type) query.type = type;
    if (loyaltyTier) query.loyaltyTier = loyaltyTier;
    if (hasBalance === 'true' || hasBalance === true) {
      query.balance = { $gt: 0 };
    }

    const skip = (page - 1) * limit;
    const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [data, total] = await Promise.all([
      db.collection(this.collection)
        .find(query)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .toArray(),
      db.collection(this.collection).countDocuments(query)
    ]);

    return buildPaginationResponse(data, page, limit, total);
  }

  /**
   * Get customer by ID
   */
  async getById(id) {
    const db = getDB();
    const customer = await db.collection(this.collection).findOne({
      _id: toObjectId(id),
      isActive: { $ne: false }
    });

    if (!customer) {
      throw new NotFoundError('Customer not found');
    }

    return customer;
  }

  /**
   * Get customer by email or phone
   */
  async findByContact(email, phone) {
    const db = getDB();
    const query = { isActive: { $ne: false } };

    if (email && phone) {
      query.$or = [{ email }, { phone }];
    } else if (email) {
      query.email = email;
    } else if (phone) {
      query.phone = phone;
    } else {
      return null;
    }

    return db.collection(this.collection).findOne(query);
  }

  /**
   * Create a new customer
   */
  async create(data, userId) {
    const db = getDB();

    const customer = {
      customerNumber: generateId('CUST'),
      type: data.type || 'individual',
      name: data.name,
      companyName: data.companyName || null,
      email: data.email || null,
      phone: data.phone || null,
      address: data.address || {},
      billingAddress: data.billingAddress || data.address || {},
      taxId: data.taxId || null,
      loyaltyPoints: data.loyaltyPoints || 0,
      loyaltyTier: this.calculateLoyaltyTier(0),
      tags: data.tags || [],
      notes: data.notes || '',
      preferences: {
        allergies: data.preferences?.allergies || [],
        favorites: [],
        preferredContact: data.preferences?.preferredContact || 'email'
      },
      totalOrders: 0,
      totalSpent: 0,
      lastOrderDate: null,
      creditLimit: data.creditLimit || 0,
      balance: 0,
      isActive: true,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(customer);
    customer._id = result.insertedId;

    logger.info(`Created customer: ${customer.name} (${customer.customerNumber})`);
    return customer;
  }

  /**
   * Update a customer
   */
  async update(id, data, userId) {
    const db = getDB();

    const updateData = { ...data, updatedAt: new Date() };

    // Recalculate loyalty tier if points changed
    if (data.loyaltyPoints !== undefined) {
      updateData.loyaltyTier = this.calculateLoyaltyTier(data.loyaltyPoints);
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id), isActive: { $ne: false } },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Customer not found');
    }

    logger.info(`Updated customer: ${result.name}`);
    return result;
  }

  /**
   * Delete a customer (soft delete)
   */
  async delete(id, userId) {
    const db = getDB();

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $set: {
          isActive: false,
          deletedAt: new Date(),
          deletedBy: userId ? toObjectId(userId) : null
        }
      },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Customer not found');
    }

    logger.info(`Deleted customer: ${result.name}`);
    return { success: true };
  }

  /**
   * Add loyalty points
   */
  async addLoyaltyPoints(id, points, reason = '') {
    const db = getDB();

    const customer = await this.getById(id);
    const newPoints = customer.loyaltyPoints + points;
    const newTier = this.calculateLoyaltyTier(newPoints);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $inc: { loyaltyPoints: points },
        $set: { loyaltyTier: newTier, updatedAt: new Date() },
        $push: {
          loyaltyHistory: {
            points,
            reason,
            balance: newPoints,
            date: new Date()
          }
        }
      },
      { returnDocument: 'after' }
    );

    return result;
  }

  /**
   * Redeem loyalty points
   */
  async redeemLoyaltyPoints(id, points, reason = '') {
    const customer = await this.getById(id);

    if (customer.loyaltyPoints < points) {
      throw new Error('Insufficient loyalty points');
    }

    return this.addLoyaltyPoints(id, -points, reason);
  }

  /**
   * Update customer balance
   */
  async updateBalance(id, amount, reason = '') {
    const db = getDB();

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $inc: { balance: amount },
        $set: { updatedAt: new Date() },
        $push: {
          balanceHistory: {
            amount,
            reason,
            date: new Date()
          }
        }
      },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Customer not found');
    }

    return result;
  }

  /**
   * Get customer order history
   */
  async getOrderHistory(id, limit = 20) {
    const db = getDB();

    return db.collection('orders')
      .find({ customerId: toObjectId(id) })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
  }

  /**
   * Get customer statistics
   */
  async getStats() {
    const db = getDB();

    const stats = await db.collection(this.collection).aggregate([
      { $match: { isActive: { $ne: false } } },
      {
        $group: {
          _id: null,
          totalCustomers: { $sum: 1 },
          totalLoyaltyPoints: { $sum: '$loyaltyPoints' },
          totalOutstandingBalance: { $sum: '$balance' },
          avgOrderValue: { $avg: { $cond: [{ $gt: ['$totalOrders', 0] }, { $divide: ['$totalSpent', '$totalOrders'] }, 0] } },
          byTier: { $push: '$loyaltyTier' }
        }
      }
    ]).toArray();

    return stats[0] || {
      totalCustomers: 0,
      totalLoyaltyPoints: 0,
      totalOutstandingBalance: 0,
      avgOrderValue: 0
    };
  }

  /**
   * Calculate loyalty tier based on points
   */
  calculateLoyaltyTier(points) {
    if (points >= 10000) return 'platinum';
    if (points >= 5000) return 'gold';
    if (points >= 1000) return 'silver';
    return 'bronze';
  }

  /**
   * Get top customers
   */
  async getTopCustomers(limit = 10, sortBy = 'totalSpent') {
    const db = getDB();

    return db.collection(this.collection)
      .find({ isActive: { $ne: false } })
      .sort({ [sortBy]: -1 })
      .limit(limit)
      .toArray();
  }

  /**
   * Search customers
   */
  async search(query, limit = 10) {
    const db = getDB();

    return db.collection(this.collection).find({
      $text: { $search: query },
      isActive: { $ne: false }
    }, {
      score: { $meta: 'textScore' }
    }).sort({
      score: { $meta: 'textScore' }
    }).limit(limit).toArray();
  }
}

module.exports = new CustomerService();
