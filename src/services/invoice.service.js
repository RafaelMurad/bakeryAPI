const { getDB } = require('../config/database');
const { toObjectId, generateInvoiceNumber, buildPaginationResponse, roundTo } = require('../utils/helpers');
const { NotFoundError, BadRequestError, ConflictError } = require('../utils/errors');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

class InvoiceService {
  constructor() {
    this.collection = 'invoices';
  }

  /**
   * Get all invoices with filtering
   */
  async getAll(filters = {}) {
    const db = getDB();
    const {
      page = 1,
      limit = 20,
      search,
      status,
      customerId,
      locationId,
      startDate,
      endDate,
      overdue,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = filters;

    const query = {};

    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } }
      ];
    }

    if (status) query.status = status;
    if (customerId) query.customerId = toObjectId(customerId);
    if (locationId) query.locationId = toObjectId(locationId);

    if (startDate || endDate) {
      query.issueDate = {};
      if (startDate) query.issueDate.$gte = new Date(startDate);
      if (endDate) query.issueDate.$lte = new Date(endDate);
    }

    if (overdue === 'true' || overdue === true) {
      query.status = { $in: ['sent', 'partial'] };
      query.dueDate = { $lt: new Date() };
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
   * Get invoice by ID
   */
  async getById(id) {
    const db = getDB();
    const invoice = await db.collection(this.collection).findOne({
      _id: toObjectId(id)
    });

    if (!invoice) {
      throw new NotFoundError('Invoice not found');
    }

    // Enrich with customer data
    if (invoice.customerId) {
      invoice.customer = await db.collection('customers').findOne({
        _id: invoice.customerId
      });
    }

    return invoice;
  }

  /**
   * Get invoice by number
   */
  async getByNumber(invoiceNumber) {
    const db = getDB();
    const invoice = await db.collection(this.collection).findOne({ invoiceNumber });

    if (!invoice) {
      throw new NotFoundError('Invoice not found');
    }

    return invoice;
  }

  /**
   * Create an invoice
   */
  async create(data, userId) {
    const db = getDB();

    // Calculate totals
    const items = data.items.map(item => ({
      description: item.description,
      quantity: item.quantity || 1,
      unitPrice: roundTo(item.unitPrice, 2),
      discount: roundTo(item.discount || 0, 2),
      tax: roundTo(item.tax || 0, 2),
      total: roundTo((item.quantity || 1) * item.unitPrice - (item.discount || 0) + (item.tax || 0), 2)
    }));

    const subtotal = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
    const discountAmount = items.reduce((sum, item) => sum + item.discount, 0);
    const taxAmount = items.reduce((sum, item) => sum + item.tax, 0);
    const total = roundTo(subtotal - discountAmount + taxAmount, 2);

    const invoice = {
      invoiceNumber: generateInvoiceNumber(),
      orderId: data.orderId ? toObjectId(data.orderId) : null,
      customerId: data.customerId ? toObjectId(data.customerId) : null,
      locationId: data.locationId ? toObjectId(data.locationId) : null,
      status: 'draft',
      issueDate: data.issueDate ? new Date(data.issueDate) : new Date(),
      dueDate: data.dueDate ? new Date(data.dueDate) : this.calculateDueDate(data.terms),
      items,
      subtotal: roundTo(subtotal, 2),
      discountAmount: roundTo(discountAmount, 2),
      taxAmount: roundTo(taxAmount, 2),
      total,
      paidAmount: 0,
      balance: total,
      payments: [],
      terms: data.terms || 'NET30',
      notes: data.notes || '',
      footer: data.footer || '',
      template: data.template || 'default',
      pdfUrl: null,
      sentAt: null,
      paidAt: null,
      createdBy: userId ? toObjectId(userId) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const result = await db.collection(this.collection).insertOne(invoice);
    invoice._id = result.insertedId;

    logger.info(`Created invoice: ${invoice.invoiceNumber}`);
    return invoice;
  }

  /**
   * Create invoice from order
   */
  async createFromOrder(orderId, userId) {
    const db = getDB();

    const order = await db.collection('orders').findOne({
      _id: toObjectId(orderId)
    });

    if (!order) {
      throw new NotFoundError('Order not found');
    }

    // Check if invoice already exists
    const existing = await db.collection(this.collection).findOne({
      orderId: order._id
    });

    if (existing) {
      throw new ConflictError('Invoice already exists for this order');
    }

    const items = order.items.map(item => ({
      description: item.name + (item.variant ? ` (${item.variant})` : ''),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
      tax: item.tax,
      total: item.total
    }));

    return this.create({
      orderId: order._id,
      customerId: order.customerId,
      locationId: order.locationId,
      items,
      notes: order.notes
    }, userId);
  }

  /**
   * Update an invoice
   */
  async update(id, data, userId) {
    const db = getDB();

    const existing = await this.getById(id);

    // Don't allow updating paid/cancelled invoices
    if (['paid', 'cancelled', 'refunded'].includes(existing.status)) {
      throw new ConflictError('Cannot modify paid, cancelled, or refunded invoices');
    }

    const updateData = { ...data, updatedAt: new Date() };

    // Recalculate if items changed
    if (data.items) {
      const items = data.items.map(item => ({
        description: item.description,
        quantity: item.quantity || 1,
        unitPrice: roundTo(item.unitPrice, 2),
        discount: roundTo(item.discount || 0, 2),
        tax: roundTo(item.tax || 0, 2),
        total: roundTo((item.quantity || 1) * item.unitPrice - (item.discount || 0) + (item.tax || 0), 2)
      }));

      updateData.items = items;
      updateData.subtotal = roundTo(items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0), 2);
      updateData.discountAmount = roundTo(items.reduce((sum, item) => sum + item.discount, 0), 2);
      updateData.taxAmount = roundTo(items.reduce((sum, item) => sum + item.tax, 0), 2);
      updateData.total = roundTo(updateData.subtotal - updateData.discountAmount + updateData.taxAmount, 2);
      updateData.balance = roundTo(updateData.total - existing.paidAmount, 2);
    }

    if (data.customerId) updateData.customerId = toObjectId(data.customerId);
    if (data.locationId) updateData.locationId = toObjectId(data.locationId);
    if (data.dueDate) updateData.dueDate = new Date(data.dueDate);

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      { $set: updateData },
      { returnDocument: 'after' }
    );

    logger.info(`Updated invoice: ${result.invoiceNumber}`);
    return result;
  }

  /**
   * Send invoice
   */
  async send(id, userId) {
    const db = getDB();

    const invoice = await this.getById(id);

    if (invoice.status !== 'draft') {
      throw new ConflictError('Only draft invoices can be sent');
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $set: {
          status: 'sent',
          sentAt: new Date(),
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    );

    logger.info(`Invoice sent: ${result.invoiceNumber}`);
    return result;
  }

  /**
   * Record payment
   */
  async recordPayment(id, paymentData, userId) {
    const db = getDB();

    const invoice = await this.getById(id);

    if (['paid', 'cancelled', 'refunded'].includes(invoice.status)) {
      throw new ConflictError('Cannot add payment to this invoice');
    }

    const payment = {
      amount: roundTo(paymentData.amount, 2),
      method: paymentData.method || 'cash',
      reference: paymentData.reference || '',
      date: paymentData.date ? new Date(paymentData.date) : new Date(),
      notes: paymentData.notes || ''
    };

    const newPaidAmount = roundTo(invoice.paidAmount + payment.amount, 2);
    const newBalance = roundTo(invoice.total - newPaidAmount, 2);
    const isPaid = newBalance <= 0;

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $push: { payments: payment },
        $set: {
          paidAmount: newPaidAmount,
          balance: Math.max(0, newBalance),
          status: isPaid ? 'paid' : 'partial',
          paidAt: isPaid ? new Date() : null,
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    );

    // Update customer balance if applicable
    if (invoice.customerId) {
      await db.collection('customers').updateOne(
        { _id: invoice.customerId },
        { $inc: { balance: -payment.amount } }
      );
    }

    logger.info(`Payment recorded for invoice ${result.invoiceNumber}: ${payment.amount}`);
    return result;
  }

  /**
   * Cancel invoice
   */
  async cancel(id, reason, userId) {
    const db = getDB();

    const invoice = await this.getById(id);

    if (['paid', 'refunded'].includes(invoice.status)) {
      throw new ConflictError('Cannot cancel paid or refunded invoices');
    }

    const result = await db.collection(this.collection).findOneAndUpdate(
      { _id: toObjectId(id) },
      {
        $set: {
          status: 'cancelled',
          cancelReason: reason,
          cancelledAt: new Date(),
          cancelledBy: userId ? toObjectId(userId) : null,
          updatedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    );

    logger.info(`Invoice cancelled: ${result.invoiceNumber}`);
    return result;
  }

  /**
   * Generate PDF
   */
  async generatePDF(id) {
    const invoice = await this.getById(id);
    const db = getDB();

    // Get business settings
    const settings = await db.collection('settings').findOne({ key: 'business' });
    const business = settings?.value || {};

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks = [];

      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(20).text(business.name || 'BakeryOS', { align: 'left' });
      doc.fontSize(10).text(business.address || '', { align: 'left' });
      doc.text(business.phone || '', { align: 'left' });
      doc.text(business.email || '', { align: 'left' });

      doc.moveDown();

      // Invoice title
      doc.fontSize(24).text('INVOICE', { align: 'right' });
      doc.fontSize(10).text(`#${invoice.invoiceNumber}`, { align: 'right' });
      doc.text(`Date: ${invoice.issueDate.toLocaleDateString()}`, { align: 'right' });
      doc.text(`Due: ${invoice.dueDate.toLocaleDateString()}`, { align: 'right' });

      doc.moveDown(2);

      // Customer info
      if (invoice.customer) {
        doc.fontSize(12).text('Bill To:', { underline: true });
        doc.fontSize(10).text(invoice.customer.name || '');
        doc.text(invoice.customer.companyName || '');
        doc.text(invoice.customer.address?.street || '');
        doc.text(`${invoice.customer.address?.city || ''}, ${invoice.customer.address?.state || ''} ${invoice.customer.address?.zipCode || ''}`);
        doc.text(invoice.customer.email || '');
      }

      doc.moveDown(2);

      // Items table header
      const tableTop = doc.y;
      doc.fontSize(10).font('Helvetica-Bold');
      doc.text('Description', 50, tableTop);
      doc.text('Qty', 280, tableTop, { width: 50, align: 'center' });
      doc.text('Price', 330, tableTop, { width: 70, align: 'right' });
      doc.text('Total', 400, tableTop, { width: 100, align: 'right' });

      doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

      // Items
      let y = tableTop + 25;
      doc.font('Helvetica');

      for (const item of invoice.items) {
        doc.text(item.description, 50, y, { width: 220 });
        doc.text(item.quantity.toString(), 280, y, { width: 50, align: 'center' });
        doc.text(`$${item.unitPrice.toFixed(2)}`, 330, y, { width: 70, align: 'right' });
        doc.text(`$${item.total.toFixed(2)}`, 400, y, { width: 100, align: 'right' });
        y += 20;
      }

      doc.moveTo(50, y).lineTo(550, y).stroke();
      y += 20;

      // Totals
      doc.text('Subtotal:', 350, y);
      doc.text(`$${invoice.subtotal.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
      y += 15;

      if (invoice.discountAmount > 0) {
        doc.text('Discount:', 350, y);
        doc.text(`-$${invoice.discountAmount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
        y += 15;
      }

      if (invoice.taxAmount > 0) {
        doc.text('Tax:', 350, y);
        doc.text(`$${invoice.taxAmount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
        y += 15;
      }

      doc.font('Helvetica-Bold');
      doc.text('Total:', 350, y);
      doc.text(`$${invoice.total.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
      y += 20;

      if (invoice.paidAmount > 0) {
        doc.font('Helvetica');
        doc.text('Paid:', 350, y);
        doc.text(`$${invoice.paidAmount.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
        y += 15;

        doc.font('Helvetica-Bold');
        doc.text('Balance Due:', 350, y);
        doc.text(`$${invoice.balance.toFixed(2)}`, 450, y, { width: 100, align: 'right' });
      }

      // Notes
      if (invoice.notes) {
        doc.moveDown(3);
        doc.font('Helvetica').fontSize(10);
        doc.text('Notes:', { underline: true });
        doc.text(invoice.notes);
      }

      // Footer
      if (invoice.footer) {
        doc.moveDown(2);
        doc.fontSize(8).text(invoice.footer, { align: 'center' });
      }

      // Terms
      doc.moveDown();
      doc.fontSize(8).text(`Payment Terms: ${invoice.terms}`, { align: 'center' });

      doc.end();
    });
  }

  /**
   * Calculate due date from terms
   */
  calculateDueDate(terms = 'NET30') {
    const dueDate = new Date();
    const days = parseInt(terms.replace(/\D/g, '')) || 30;
    dueDate.setDate(dueDate.getDate() + days);
    return dueDate;
  }

  /**
   * Get overdue invoices
   */
  async getOverdue() {
    const db = getDB();

    return db.collection(this.collection).find({
      status: { $in: ['sent', 'partial'] },
      dueDate: { $lt: new Date() }
    }).sort({ dueDate: 1 }).toArray();
  }

  /**
   * Get invoice statistics
   */
  async getStats(filters = {}) {
    const db = getDB();
    const { locationId, startDate, endDate } = filters;

    const match = {};
    if (locationId) match.locationId = toObjectId(locationId);
    if (startDate || endDate) {
      match.issueDate = {};
      if (startDate) match.issueDate.$gte = new Date(startDate);
      if (endDate) match.issueDate.$lte = new Date(endDate);
    }

    const stats = await db.collection(this.collection).aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalInvoices: { $sum: 1 },
          totalAmount: { $sum: '$total' },
          totalPaid: { $sum: '$paidAmount' },
          totalOutstanding: { $sum: '$balance' },
          draftCount: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
          sentCount: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
          paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
          overdueCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$status', ['sent', 'partial']] },
                    { $lt: ['$dueDate', new Date()] }
                  ]
                },
                1,
                0
              ]
            }
          }
        }
      }
    ]).toArray();

    return stats[0] || {
      totalInvoices: 0,
      totalAmount: 0,
      totalPaid: 0,
      totalOutstanding: 0,
      draftCount: 0,
      sentCount: 0,
      paidCount: 0,
      overdueCount: 0
    };
  }
}

module.exports = new InvoiceService();
