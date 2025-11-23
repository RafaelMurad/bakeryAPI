const { getDB } = require('../config/database');
const { toObjectId, roundTo } = require('../utils/helpers');
const { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subDays, subMonths, format, eachDayOfInterval } = require('date-fns');

class AnalyticsService {
  /**
   * Get dashboard summary
   */
  async getDashboardSummary(locationId = null, period = 'today') {
    const db = getDB();
    const dateRange = this.getDateRange(period);

    const match = {
      createdAt: { $gte: dateRange.start, $lte: dateRange.end }
    };
    if (locationId) match.locationId = toObjectId(locationId);

    // Get orders stats
    const orderStats = await db.collection('orders').aggregate([
      { $match: { ...match, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$total' },
          avgOrderValue: { $avg: '$total' }
        }
      }
    ]).toArray();

    // Get previous period for comparison
    const prevDateRange = this.getDateRange(period, true);
    const prevMatch = {
      createdAt: { $gte: prevDateRange.start, $lte: prevDateRange.end }
    };
    if (locationId) prevMatch.locationId = toObjectId(locationId);

    const prevOrderStats = await db.collection('orders').aggregate([
      { $match: { ...prevMatch, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: '$total' }
        }
      }
    ]).toArray();

    // Get low stock count
    const lowStockCount = await db.collection('rawMaterials').countDocuments({
      isActive: { $ne: false },
      $expr: { $lte: ['$quantity', '$minQuantity'] }
    });

    // Get pending orders
    const pendingOrders = await db.collection('orders').countDocuments({
      status: { $in: ['pending', 'confirmed', 'preparing'] }
    });

    // Get today's expenses
    const expenseMatch = {
      type: 'expense',
      date: { $gte: dateRange.start, $lte: dateRange.end }
    };
    if (locationId) expenseMatch.locationId = toObjectId(locationId);

    const expenseStats = await db.collection('accountingTransactions').aggregate([
      { $match: expenseMatch },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]).toArray();

    const current = orderStats[0] || { totalOrders: 0, totalRevenue: 0, avgOrderValue: 0 };
    const previous = prevOrderStats[0] || { totalOrders: 0, totalRevenue: 0 };
    const expenses = expenseStats[0]?.total || 0;

    return {
      period,
      dateRange: {
        start: dateRange.start,
        end: dateRange.end
      },
      sales: {
        totalOrders: current.totalOrders,
        totalRevenue: roundTo(current.totalRevenue, 2),
        avgOrderValue: roundTo(current.avgOrderValue || 0, 2),
        changePercent: this.calculateChange(current.totalRevenue, previous.totalRevenue)
      },
      profit: {
        value: roundTo(current.totalRevenue - expenses, 2),
        margin: current.totalRevenue > 0
          ? roundTo(((current.totalRevenue - expenses) / current.totalRevenue) * 100, 2)
          : 0
      },
      expenses: roundTo(expenses, 2),
      alerts: {
        lowStock: lowStockCount,
        pendingOrders
      }
    };
  }

  /**
   * Get sales analytics
   */
  async getSalesAnalytics(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate, groupBy = 'day' } = filters;

    const start = startDate ? new Date(startDate) : subDays(new Date(), 30);
    const end = endDate ? new Date(endDate) : new Date();

    const match = {
      createdAt: { $gte: start, $lte: end },
      status: { $ne: 'cancelled' }
    };
    if (locationId) match.locationId = toObjectId(locationId);

    const dateFormat = groupBy === 'month' ? '%Y-%m' : groupBy === 'week' ? '%Y-W%V' : '%Y-%m-%d';

    const salesByPeriod = await db.collection('orders').aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: dateFormat, date: '$createdAt' } },
          orders: { $sum: 1 },
          revenue: { $sum: '$total' },
          items: { $sum: { $size: '$items' } }
        }
      },
      { $sort: { _id: 1 } }
    ]).toArray();

    const salesByPaymentMethod = await db.collection('orders').aggregate([
      { $match: match },
      {
        $group: {
          _id: '$paymentMethod',
          count: { $sum: 1 },
          total: { $sum: '$total' }
        }
      }
    ]).toArray();

    const salesByType = await db.collection('orders').aggregate([
      { $match: match },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 },
          total: { $sum: '$total' }
        }
      }
    ]).toArray();

    return {
      period: { start, end },
      trend: salesByPeriod,
      byPaymentMethod: salesByPaymentMethod,
      byType: salesByType,
      summary: {
        totalOrders: salesByPeriod.reduce((sum, p) => sum + p.orders, 0),
        totalRevenue: roundTo(salesByPeriod.reduce((sum, p) => sum + p.revenue, 0), 2),
        totalItems: salesByPeriod.reduce((sum, p) => sum + p.items, 0)
      }
    };
  }

  /**
   * Get product performance analytics
   */
  async getProductAnalytics(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate, limit = 20 } = filters;

    const start = startDate ? new Date(startDate) : subDays(new Date(), 30);
    const end = endDate ? new Date(endDate) : new Date();

    const match = {
      createdAt: { $gte: start, $lte: end },
      status: { $ne: 'cancelled' }
    };
    if (locationId) match.locationId = toObjectId(locationId);

    // Top selling products
    const topProducts = await db.collection('orders').aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.total' },
          orderCount: { $sum: 1 }
        }
      },
      { $sort: { totalQuantity: -1 } },
      { $limit: limit }
    ]).toArray();

    // Revenue by category
    const revenueByCategory = await db.collection('orders').aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          localField: 'items.productId',
          foreignField: '_id',
          as: 'product'
        }
      },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'categories',
          localField: 'product.categoryId',
          foreignField: '_id',
          as: 'category'
        }
      },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$category._id',
          name: { $first: '$category.name' },
          revenue: { $sum: '$items.total' },
          quantity: { $sum: '$items.quantity' }
        }
      },
      { $sort: { revenue: -1 } }
    ]).toArray();

    return {
      period: { start, end },
      topProducts,
      revenueByCategory,
      lowPerformers: topProducts.slice(-5).reverse()
    };
  }

  /**
   * Get inventory analytics
   */
  async getInventoryAnalytics(locationId = null) {
    const db = getDB();

    const match = { isActive: { $ne: false } };
    if (locationId) match.locationId = toObjectId(locationId);

    // Stock summary
    const stockSummary = await db.collection('rawMaterials').aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalItems: { $sum: 1 },
          totalValue: { $sum: { $multiply: ['$quantity', '$costPerUnit'] } },
          lowStockItems: {
            $sum: { $cond: [{ $lte: ['$quantity', '$minQuantity'] }, 1, 0] }
          },
          outOfStockItems: {
            $sum: { $cond: [{ $lte: ['$quantity', 0] }, 1, 0] }
          }
        }
      }
    ]).toArray();

    // Stock by category
    const stockByCategory = await db.collection('rawMaterials').aggregate([
      { $match: match },
      {
        $lookup: {
          from: 'categories',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'category'
        }
      },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$category._id',
          name: { $first: '$category.name' },
          itemCount: { $sum: 1 },
          totalValue: { $sum: { $multiply: ['$quantity', '$costPerUnit'] } }
        }
      },
      { $sort: { totalValue: -1 } }
    ]).toArray();

    // Recent stock movements
    const recentMovements = await db.collection('inventoryTransactions')
      .find()
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();

    // Low stock items
    const lowStockItems = await db.collection('rawMaterials')
      .find({
        ...match,
        $expr: { $lte: ['$quantity', '$minQuantity'] }
      })
      .sort({ quantity: 1 })
      .limit(20)
      .toArray();

    return {
      summary: stockSummary[0] || {
        totalItems: 0,
        totalValue: 0,
        lowStockItems: 0,
        outOfStockItems: 0
      },
      byCategory: stockByCategory,
      recentMovements,
      lowStockItems
    };
  }

  /**
   * Get customer analytics
   */
  async getCustomerAnalytics(filters = {}) {
    const db = getDB();
    const { startDate, endDate } = filters;

    const start = startDate ? new Date(startDate) : subDays(new Date(), 30);
    const end = endDate ? new Date(endDate) : new Date();

    // New customers
    const newCustomers = await db.collection('customers').countDocuments({
      createdAt: { $gte: start, $lte: end },
      isActive: { $ne: false }
    });

    // Customer segments
    const customerSegments = await db.collection('customers').aggregate([
      { $match: { isActive: { $ne: false } } },
      {
        $group: {
          _id: '$loyaltyTier',
          count: { $sum: 1 },
          totalSpent: { $sum: '$totalSpent' },
          avgOrders: { $avg: '$totalOrders' }
        }
      }
    ]).toArray();

    // Top customers
    const topCustomers = await db.collection('customers')
      .find({ isActive: { $ne: false } })
      .sort({ totalSpent: -1 })
      .limit(10)
      .project({ name: 1, totalSpent: 1, totalOrders: 1, loyaltyTier: 1 })
      .toArray();

    // Repeat customer rate
    const totalCustomers = await db.collection('customers').countDocuments({
      isActive: { $ne: false }
    });
    const repeatCustomers = await db.collection('customers').countDocuments({
      isActive: { $ne: false },
      totalOrders: { $gt: 1 }
    });

    return {
      newCustomers,
      totalCustomers,
      repeatRate: totalCustomers > 0
        ? roundTo((repeatCustomers / totalCustomers) * 100, 2)
        : 0,
      segments: customerSegments,
      topCustomers
    };
  }

  /**
   * Get hourly sales distribution
   */
  async getHourlySales(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const start = startDate ? new Date(startDate) : subDays(new Date(), 7);
    const end = endDate ? new Date(endDate) : new Date();

    const match = {
      createdAt: { $gte: start, $lte: end },
      status: { $ne: 'cancelled' }
    };
    if (locationId) match.locationId = toObjectId(locationId);

    return db.collection('orders').aggregate([
      { $match: match },
      {
        $group: {
          _id: { $hour: '$createdAt' },
          orders: { $sum: 1 },
          revenue: { $sum: '$total' }
        }
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          hour: '$_id',
          orders: 1,
          revenue: { $round: ['$revenue', 2] }
        }
      }
    ]).toArray();
  }

  /**
   * Get day of week sales distribution
   */
  async getDayOfWeekSales(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const start = startDate ? new Date(startDate) : subDays(new Date(), 30);
    const end = endDate ? new Date(endDate) : new Date();

    const match = {
      createdAt: { $gte: start, $lte: end },
      status: { $ne: 'cancelled' }
    };
    if (locationId) match.locationId = toObjectId(locationId);

    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const result = await db.collection('orders').aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dayOfWeek: '$createdAt' },
          orders: { $sum: 1 },
          revenue: { $sum: '$total' }
        }
      },
      { $sort: { _id: 1 } }
    ]).toArray();

    return result.map(r => ({
      day: days[r._id - 1],
      dayNumber: r._id,
      orders: r.orders,
      revenue: roundTo(r.revenue, 2)
    }));
  }

  /**
   * Calculate percentage change
   */
  calculateChange(current, previous) {
    if (previous === 0) return current > 0 ? 100 : 0;
    return roundTo(((current - previous) / previous) * 100, 2);
  }

  /**
   * Get date range for period
   */
  getDateRange(period, previous = false) {
    const now = new Date();
    let start, end;

    switch (period) {
      case 'today':
        start = startOfDay(now);
        end = endOfDay(now);
        if (previous) {
          start = startOfDay(subDays(now, 1));
          end = endOfDay(subDays(now, 1));
        }
        break;
      case 'week':
        start = startOfWeek(now);
        end = endOfWeek(now);
        if (previous) {
          start = startOfWeek(subDays(now, 7));
          end = endOfWeek(subDays(now, 7));
        }
        break;
      case 'month':
        start = startOfMonth(now);
        end = endOfMonth(now);
        if (previous) {
          start = startOfMonth(subMonths(now, 1));
          end = endOfMonth(subMonths(now, 1));
        }
        break;
      default:
        start = startOfDay(now);
        end = endOfDay(now);
    }

    return { start, end };
  }
}

module.exports = new AnalyticsService();
