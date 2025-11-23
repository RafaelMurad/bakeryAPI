const { getDB } = require('../config/database');
const { toObjectId, generateId, buildPaginationResponse, roundTo, parseDateRange } = require('../utils/helpers');
const { NotFoundError, BadRequestError } = require('../utils/errors');
const { startOfDay, endOfDay, startOfMonth, endOfMonth, startOfYear, format, subDays, subMonths } = require('date-fns');
const logger = require('../utils/logger');

class AccountingService {
  constructor() {
    this.collection = 'accountingTransactions';
  }

  /**
   * Get all transactions with filtering
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 50,
      search,
      type,
      category,
      locationId,
      startDate,
      endDate,
      sortBy = 'date',
      sortOrder = 'desc'
    } = filters;

    const query = {};

    if (search) {
      query.$or = [
        { description: { $regex: search, $options: 'i' } },
        { transactionNumber: { $regex: search, $options: 'i' } },
        { reference: { $regex: search, $options: 'i' } }
      ];
    }

    if (type) query.type = type;
    if (category) query.category = category;
    if (locationId) query.locationId = toObjectId(locationId);

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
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
   * Get transaction by ID
   */
  async getById(id) {
    const db = getDB();
    const transaction = await db.collection(this.collection).findOne({
      _id: toObjectId(id)
    });

    if (!transaction) {
      throw new NotFoundError('Transaction not found');
    }

    return transaction;
  }

  /**
   * Create a transaction
   */
  async create(data, userId) {
    const db = getDB();

    const transaction = {
      transactionNumber: generateId('TXN'),
      type: data.type, // 'income' | 'expense' | 'transfer'
      category: data.category,
      subcategory: data.subcategory || null,
      description: data.description,
      amount: roundTo(data.amount, 2),
      tax: data.tax ? roundTo(data.tax, 2) : 0,
      total: roundTo((data.amount || 0) + (data.tax || 0), 2),
      date: data.date ? new Date(data.date) : new Date(),
      paymentMethod: data.paymentMethod || 'cash',
      reference: data.reference || null,
      referenceType: data.referenceType || 'manual',
      referenceId: data.referenceId ? toObjectId(data.referenceId) : null,
      locationId: data.locationId ? toObjectId(data.locationId) : null,
      accountId: data.accountId || null,
      attachments: data.attachments || [],
      tags: data.tags || [],
      isRecurring: data.isRecurring || false,
      recurringSchedule: data.recurringSchedule || null,
      approvedBy: data.approvedBy ? toObjectId(data.approvedBy) : null,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(transaction);
    transaction._id = result.insertedId;

    logger.info(`Created transaction: ${transaction.transactionNumber} - ${transaction.type} - ${transaction.amount}`);
    return transaction;
  }

  /**
   * Update a transaction
   */
  async update(id, data, userId) {
    const db = getDB();

    const updateData = { ...data, updatedAt: new Date() };

    if (data.amount !== undefined || data.tax !== undefined) {
      const existing = await this.getById(id);
      const amount = data.amount !== undefined ? data.amount : existing.amount;
      const tax = data.tax !== undefined ? data.tax : existing.tax;
      updateData.total = roundTo(amount + tax, 2);
    }

    if (data.locationId) updateData.locationId = toObjectId(data.locationId);
    if (data.referenceId) updateData.referenceId = toObjectId(data.referenceId);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    if (!result) {
      throw new NotFoundError('Transaction not found');
    }

    logger.info(`Updated transaction: ${result.transactionNumber}`);
    return result;
  }

  /**
   * Delete a transaction
   */
  async delete(id, userId) {
    const db = getDB();

    const result = await db.collection(this.collection).findOneAndDelete({
      _id: toObjectId(id)
    });

    if (!result) {
      throw new NotFoundError('Transaction not found');
    }

    logger.info(`Deleted transaction: ${result.transactionNumber}`);
    return { success: true };
  }

  /**
   * Record a sale from order
   */
  async recordSale(order, userId) {
    return this.create({
      type: 'income',
      category: 'sales',
      description: `Sale - Order ${order.orderNumber}`,
      amount: order.total - order.taxAmount,
      tax: order.taxAmount,
      paymentMethod: order.paymentMethod,
      reference: order.orderNumber,
      referenceType: 'order',
      referenceId: order._id,
      locationId: order.locationId
    }, userId);
  }

  /**
   * Record a refund
   */
  async recordRefund(order, amount, userId) {
    return this.create({
      type: 'expense',
      category: 'refund',
      description: `Refund - Order ${order.orderNumber}`,
      amount: amount,
      paymentMethod: order.paymentMethod,
      reference: order.orderNumber,
      referenceType: 'order',
      referenceId: order._id,
      locationId: order.locationId
    }, userId);
  }

  /**
   * Record an expense
   */
  async recordExpense(data, userId) {
    return this.create({
      type: 'expense',
      ...data
    }, userId);
  }

  /**
   * Get summary for a period
   */
  async getSummary(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const match = {};
    if (locationId) match.locationId = toObjectId(locationId);
    if (startDate || endDate) {
      match.date = {};
      if (startDate) match.date.$gte = new Date(startDate);
      if (endDate) match.date.$lte = new Date(endDate);
    }

    const result = await db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: '$type',
          total: { $sum: '$total' },
          count: { $sum: 1 }
        }
      }
    ]).toArray();

    const summary = {
      income: 0,
      expense: 0,
      incomeCount: 0,
      expenseCount: 0
    };

    for (const item of result) {
      if (item._id === 'income') {
        summary.income = item.total;
        summary.incomeCount = item.count;
      } else if (item._id === 'expense') {
        summary.expense = item.total;
        summary.expenseCount = item.count;
      }
    }

    summary.profit = roundTo(summary.income - summary.expense, 2);
    summary.profitMargin = summary.income > 0
      ? roundTo((summary.profit / summary.income) * 100, 2)
      : 0;

    return summary;
  }

  /**
   * Get breakdown by category
   */
  async getCategoryBreakdown(type, filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const match = { type };
    if (locationId) match.locationId = toObjectId(locationId);
    if (startDate || endDate) {
      match.date = {};
      if (startDate) match.date.$gte = new Date(startDate);
      if (endDate) match.date.$lte = new Date(endDate);
    }

    return db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: '$category',
          total: { $sum: '$total' },
          count: { $sum: 1 }
        }
      },
      { $sort: { total: -1 } }
    ]).toArray();
  }

  /**
   * Get daily report
   */
  async getDailyReport(date, locationId = null) {
    const targetDate = date ? new Date(date) : new Date();
    const start = startOfDay(targetDate);
    const end = endOfDay(targetDate);

    const filters = { startDate: start, endDate: end };
    if (locationId) filters.locationId = locationId;

    const [summary, incomeByCategory, expenseByCategory] = await Promise.all([
      this.getSummary(filters),
      this.getCategoryBreakdown('income', filters),
      this.getCategoryBreakdown('expense', filters)
    ]);

    return {
      date: format(targetDate, 'yyyy-MM-dd'),
      ...summary,
      incomeByCategory,
      expenseByCategory
    };
  }

  /**
   * Get monthly report
   */
  async getMonthlyReport(year, month, locationId = null) {
    const targetDate = new Date(year, month - 1, 1);
    const start = startOfMonth(targetDate);
    const end = endOfMonth(targetDate);

    const filters = { startDate: start, endDate: end };
    if (locationId) filters.locationId = locationId;

    const [summary, dailyTrend] = await Promise.all([
      this.getSummary(filters),
      this.getDailyTrend(start, end, locationId)
    ]);

    return {
      month: format(targetDate, 'yyyy-MM'),
      ...summary,
      dailyTrend
    };
  }

  /**
   * Get daily trend for a period
   */
  async getDailyTrend(startDate, endDate, locationId = null) {
    const db = getDB();

    const match = {
      date: { $gte: startDate, $lte: endDate }
    };
    if (locationId) match.locationId = toObjectId(locationId);

    return db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            type: '$type'
          },
          total: { $sum: '$total' }
        }
      },
      {
        $group: {
          _id: '$_id.date',
          income: {
            $sum: { $cond: [{ $eq: ['$_id.type', 'income'] }, '$total', 0] }
          },
          expense: {
            $sum: { $cond: [{ $eq: ['$_id.type', 'expense'] }, '$total', 0] }
          }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          date: '$_id',
          income: 1,
          expense: 1,
          profit: { $subtract: ['$income', '$expense'] }
        }
      }
    ]).toArray();
  }

  /**
   * Get profit/loss statement
   */
  async getProfitLossStatement(filters = {}) {
    const { startDate, endDate, locationId } = filters;

    const [incomeByCategory, expenseByCategory] = await Promise.all([
      this.getCategoryBreakdown('income', filters),
      this.getCategoryBreakdown('expense', filters)
    ]);

    const totalIncome = incomeByCategory.reduce((sum, c) => sum + c.total, 0);
    const totalExpense = expenseByCategory.reduce((sum, c) => sum + c.total, 0);

    return {
      period: {
        start: startDate,
        end: endDate
      },
      revenue: {
        items: incomeByCategory,
        total: roundTo(totalIncome, 2)
      },
      expenses: {
        items: expenseByCategory,
        total: roundTo(totalExpense, 2)
      },
      grossProfit: roundTo(totalIncome - totalExpense, 2),
      profitMargin: totalIncome > 0
        ? roundTo(((totalIncome - totalExpense) / totalIncome) * 100, 2)
        : 0
    };
  }

  /**
   * Get cash flow
   */
  async getCashFlow(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const match = {};
    if (locationId) match.locationId = toObjectId(locationId);
    if (startDate || endDate) {
      match.date = {};
      if (startDate) match.date.$gte = new Date(startDate);
      if (endDate) match.date.$lte = new Date(endDate);
    }

    return db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: '$paymentMethod',
          income: {
            $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$total', 0] }
          },
          expense: {
            $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$total', 0] }
          }
        }
      },
      {
        $project: {
          method: '$_id',
          income: 1,
          expense: 1,
          net: { $subtract: ['$income', '$expense'] }
        }
      }
    ]).toArray();
  }

  /**
   * Expense categories
   */
  getExpenseCategories() {
    return [
      { id: 'purchase', name: 'Raw Materials / Purchases' },
      { id: 'salary', name: 'Salaries & Wages' },
      { id: 'rent', name: 'Rent & Lease' },
      { id: 'utilities', name: 'Utilities (Electric, Water, Gas)' },
      { id: 'supplies', name: 'Operating Supplies' },
      { id: 'marketing', name: 'Marketing & Advertising' },
      { id: 'maintenance', name: 'Repairs & Maintenance' },
      { id: 'insurance', name: 'Insurance' },
      { id: 'tax', name: 'Taxes & Licenses' },
      { id: 'delivery', name: 'Delivery & Shipping' },
      { id: 'equipment', name: 'Equipment & Tools' },
      { id: 'professional', name: 'Professional Services' },
      { id: 'other', name: 'Other Expenses' }
    ];
  }

  /**
   * Income categories
   */
  getIncomeCategories() {
    return [
      { id: 'sales', name: 'Product Sales' },
      { id: 'catering', name: 'Catering Services' },
      { id: 'delivery', name: 'Delivery Fees' },
      { id: 'tips', name: 'Tips' },
      { id: 'other', name: 'Other Income' }
    ];
  }
}

module.exports = new AccountingService();
