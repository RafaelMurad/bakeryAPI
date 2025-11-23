const { getDB } = require('../config/database');
const { toObjectId, generateOrderNumber, buildPaginationResponse, roundTo } = require('../utils/helpers');
const { NotFoundError, BadRequestError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

class OrderService {
  constructor() {
    this.collection = 'orders';
  }

  /**
   * Get all orders with filtering
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      status,
      paymentStatus,
      customerId,
      locationId,
      type,
      startDate,
      endDate,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = filters;

    const query = {};

    if (search) {
      query.$or = [
        { orderNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { customerPhone: { $regex: search, $options: 'i' } }
      ];
    }

    if (status) query.status = status;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (customerId) query.customerId = toObjectId(customerId);
    if (locationId) query.locationId = toObjectId(locationId);
    if (type) query.type = type;

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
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
   * Get order by ID
   */
  async getById(id) {
    const db = getDB();
    const order = await db.collection(this.collection).findOne({
      _id: toObjectId(id)
    });

    if (!order) {
      throw new NotFoundError('Order not found');
    }

    // Enrich with customer data if exists
    if (order.customerId) {
      order.customer = await db.collection('customers').findOne({
        _id: order.customerId
      });
    }

    return order;
  }

  /**
   * Get order by order number
   */
  async getByOrderNumber(orderNumber) {
    const db = getDB();
    const order = await db.collection(this.collection).findOne({ orderNumber });

    if (!order) {
      throw new NotFoundError('Order not found');
    }

    return order;
  }

  /**
   * Create a new order
   */
  async create(data, userId) {
    const db = getDB();

    // Process items and calculate totals
    const items = await this.processOrderItems(data.items);
    const calculations = this.calculateOrderTotals(items, data);

    const order = {
      orderNumber: generateOrderNumber(),
      type: data.type || 'pos',
      status: data.status || 'pending',
      customerId: data.customerId ? toObjectId(data.customerId) : null,
      customerName: data.customerName || null,
      customerPhone: data.customerPhone || null,
      customerEmail: data.customerEmail || null,
      locationId: data.locationId ? toObjectId(data.locationId) : null,
      items,
      ...calculations,
      paymentMethod: data.paymentMethod || null,
      paymentStatus: data.paymentStatus || 'pending',
      paidAmount: data.paidAmount || 0,
      changeGiven: 0,
      deliveryAddress: data.deliveryAddress || null,
      deliveryDate: data.deliveryDate ? new Date(data.deliveryDate) : null,
      deliveryTime: data.deliveryTime || null,
      notes: data.notes || '',
      source: data.source || 'walk-in',
      loyaltyPointsEarned: 0,
      loyaltyPointsUsed: data.loyaltyPointsUsed || 0,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Calculate loyalty points
    if (order.customerId) {
      order.loyaltyPointsEarned = Math.floor(order.total);
    }

    // If fully paid
    if (data.paidAmount >= order.total) {
      order.paymentStatus = 'paid';
      order.paidAmount = order.total;
      order.changeGiven = roundTo(data.paidAmount - order.total, 2);
    }

    const result = await db.collection(this.collection).insertOne(order);
    order._id = result.insertedId;

    // Update customer stats
    if (order.customerId) {
      await this.updateCustomerStats(order.customerId, order);
    }

    logger.info(`Created order: ${order.orderNumber}`);
    return order;
  }

  /**
   * Update an order
   */
  async update(id, data, userId) {
    const db = getDB();

    const existing = await this.getById(id);

    // Don't allow updating completed/cancelled orders
    if (['completed', 'cancelled'].includes(existing.status) && !data.forceUpdate) {
      throw new ConflictError('Cannot modify completed or cancelled orders');
    }

    const updateData = { ...data, updatedAt: new Date() };

    // Recalculate if items changed
    if (data.items) {
      updateData.items = await this.processOrderItems(data.items);
      const calculations = this.calculateOrderTotals(
        updateData.items,
        { ...existing, ...data }
      );
      Object.assign(updateData, calculations);
    }

    // Convert ObjectIds
    if (data.customerId) updateData.customerId = toObjectId(data.customerId);
    if (data.locationId) updateData.locationId = toObjectId(data.locationId);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    logger.info(`Updated order: ${result.orderNumber}`);
    return result;
  }

  /**
   * Update order status
   */
  async updateStatus(id, status, userId) {
    const db = getDB();

    const validStatuses = ['pending', 'confirmed', 'preparing', 'ready', 'delivered', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      throw new BadRequestError(`Invalid status: ${status}`);
    }

    const updateData = { status, updatedAt: new Date() };

    if (status === 'completed') {
      updateData.completedAt = new Date();
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Order not found');
    }

    logger.info(`Order ${result.orderNumber} status changed to ${status}`);
    return result;
  }

  /**
   * Process payment for order
   */
  async processPayment(id, paymentData, userId) {
    const db = getDB();

    const order = await this.getById(id);

    if (order.paymentStatus === 'paid') {
      throw new ConflictError('Order is already paid');
    }

    const paidAmount = order.paidAmount + paymentData.amount;
    const isPaid = paidAmount >= order.total;

    const updateData = {
      paymentMethod: paymentData.method || order.paymentMethod,
      paidAmount: roundTo(paidAmount, 2),
      paymentStatus: isPaid ? 'paid' : 'partial',
      changeGiven: isPaid ? roundTo(paidAmount - order.total, 2) : 0,
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    // Create accounting transaction
    if (isPaid) {
      const accountingService = require('./accounting.service');
      await accountingService.recordSale(result, userId);
    }

    logger.info(`Payment processed for order ${result.orderNumber}`);
    return result;
  }

  /**
   * Refund an order
   */
  async refund(id, refundData, userId) {
    const db = getDB();

    const order = await this.getById(id);

    if (order.paymentStatus === 'refunded') {
      throw new ConflictError('Order is already refunded');
    }

    const refundAmount = refundData.amount || order.paidAmount;

    if (refundAmount > order.paidAmount) {
      throw new BadRequestError('Refund amount cannot exceed paid amount');
    }

    const isFullRefund = refundAmount === order.paidAmount;

    const updateData = {
      paymentStatus: isFullRefund ? 'refunded' : 'partial',
      paidAmount: roundTo(order.paidAmount - refundAmount, 2),
      status: isFullRefund ? 'cancelled' : order.status,
      refundAmount,
      refundReason: refundData.reason || '',
      refundedAt: new Date(),
      refundedBy: userId ? toObjectId(userId) : null,
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    // Create refund transaction
    const accountingService = require('./accounting.service');
    await accountingService.recordRefund(result, refundAmount, userId);

    logger.info(`Refund processed for order ${result.orderNumber}: ${refundAmount}`);
    return result;
  }

  /**
   * Process order items
   */
  async processOrderItems(items) {
    const db = getDB();
    const processed = [];

    for (const item of items) {
      const product = await db.collection('products').findOne({
        _id: toObjectId(item.productId)
      });

      if (!product) {
        throw new NotFoundError(`Product not found: ${item.productId}`);
      }

      let unitPrice = item.unitPrice || product.price;
      let modifiersTotal = 0;

      // Handle variant pricing
      if (item.variant && product.variants) {
        const variant = product.variants.find(v => v.name === item.variant);
        if (variant) {
          unitPrice = variant.price;
        }
      }

      // Handle modifiers
      const modifiers = [];
      if (item.modifiers && product.modifiers) {
        for (const modName of item.modifiers) {
          const mod = product.modifiers.find(m => m.name === modName);
          if (mod) {
            modifiers.push({ name: mod.name, price: mod.price });
            modifiersTotal += mod.price;
          }
        }
      }

      const quantity = item.quantity || 1;
      const discount = item.discount || 0;
      const priceWithModifiers = unitPrice + modifiersTotal;
      const subtotal = priceWithModifiers * quantity;
      const tax = product.taxable ? roundTo(subtotal * (product.taxRate / 100), 2) : 0;
      const total = roundTo(subtotal - discount + tax, 2);

      processed.push({
        productId: product._id,
        name: product.name,
        sku: product.sku,
        quantity,
        unitPrice: roundTo(priceWithModifiers, 2),
        discount: roundTo(discount, 2),
        tax,
        total,
        variant: item.variant || null,
        modifiers,
        notes: item.notes || ''
      });
    }

    return processed;
  }

  /**
   * Calculate order totals
   */
  calculateOrderTotals(items, orderData) {
    const subtotal = items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
    const itemsDiscount = items.reduce((sum, item) => sum + item.discount, 0);
    const taxAmount = items.reduce((sum, item) => sum + item.tax, 0);

    let discountAmount = itemsDiscount;

    // Order-level discount
    if (orderData.discountValue) {
      if (orderData.discountType === 'percentage') {
        discountAmount += roundTo(subtotal * (orderData.discountValue / 100), 2);
      } else {
        discountAmount += orderData.discountValue;
      }
    }

    // Loyalty points discount
    if (orderData.loyaltyPointsUsed) {
      discountAmount += orderData.loyaltyPointsUsed * 0.01; // 1 point = $0.01
    }

    const deliveryFee = orderData.deliveryFee || 0;
    const tip = orderData.tip || 0;

    const total = roundTo(subtotal - discountAmount + taxAmount + deliveryFee + tip, 2);

    return {
      subtotal: roundTo(subtotal, 2),
      discountType: orderData.discountType || null,
      discountValue: orderData.discountValue || 0,
      discountAmount: roundTo(discountAmount, 2),
      taxAmount: roundTo(taxAmount, 2),
      deliveryFee: roundTo(deliveryFee, 2),
      tip: roundTo(tip, 2),
      total: Math.max(0, total)
    };
  }

  /**
   * Update customer statistics
   */
  async updateCustomerStats(customerId, order) {
    const db = getDB();

    await db.collection('customers').updateOne(
      { _id: customerId },
      {
        $inc: {
          totalOrders: 1,
          totalSpent: order.total,
          loyaltyPoints: order.loyaltyPointsEarned - order.loyaltyPointsUsed
        },
        $set: { lastOrderDate: new Date() }
      }
    );
  }

  /**
   * Get order statistics
   */
  async getStats(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const match = {};
    if (locationId) match.locationId = toObjectId(locationId);
    if (startDate || endDate) {
      match.createdAt = {};
      if (startDate) match.createdAt.$gte = new Date(startDate);
      if (endDate) match.createdAt.$lte = new Date(endDate);
    }

    const stats = await db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$total' },
          avgOrderValue: { $avg: '$total' },
          totalTax: { $sum: '$taxAmount' },
          totalDiscount: { $sum: '$discountAmount' },
          completedOrders: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
          },
          cancelledOrders: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] }
          }
        }
      }
    ]).toArray();

    return stats[0] || {
      totalOrders: 0,
      totalRevenue: 0,
      avgOrderValue: 0,
      totalTax: 0,
      totalDiscount: 0,
      completedOrders: 0,
      cancelledOrders: 0
    };
  }

  /**
   * Get top selling products
   */
  async getTopProducts(limit = 10, filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const match = { status: { $ne: 'cancelled' } };
    if (locationId) match.locationId = toObjectId(locationId);
    if (startDate || endDate) {
      match.createdAt = {};
      if (startDate) match.createdAt.$gte = new Date(startDate);
      if (endDate) match.createdAt.$lte = new Date(endDate);
    }

    return db.collection(this.collection).aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.total' }
        }
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: limit }
    ]).toArray();
  }
}

module.exports = new OrderService();
