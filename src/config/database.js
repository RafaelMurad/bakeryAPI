const { MongoClient } = require('mongodb');
const logger = require('../utils/logger');

let db = null;
let client = null;

const config = {
  uri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
  dbName: process.env.MONGODB_DBNAME || 'bakeryos',
  options: {
    maxPoolSize: 10,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  }
};

async function connectDB() {
  if (db) return db;

  try {
    client = new MongoClient(config.uri, config.options);
    await client.connect();
    db = client.db(config.dbName);

    logger.info(`Connected to MongoDB: ${config.dbName}`);

    // Create indexes
    await createIndexes(db);

    return db;
  } catch (error) {
    logger.error('MongoDB connection error:', error);
    throw error;
  }
}

async function createIndexes(db) {
  try {
    // Users indexes
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    await db.collection('users').createIndex({ role: 1 });

    // Products indexes
    await db.collection('products').createIndex({ sku: 1 }, { unique: true });
    await db.collection('products').createIndex({ category: 1 });
    await db.collection('products').createIndex({ name: 'text' });
    await db.collection('products').createIndex({ isActive: 1 });

    // Raw materials indexes
    await db.collection('rawMaterials').createIndex({ sku: 1 }, { unique: true });
    await db.collection('rawMaterials').createIndex({ name: 'text' });
    await db.collection('rawMaterials').createIndex({ quantity: 1 });

    // Recipes indexes
    await db.collection('recipes').createIndex({ productId: 1 });

    // Orders indexes
    await db.collection('orders').createIndex({ orderNumber: 1 }, { unique: true });
    await db.collection('orders').createIndex({ customerId: 1 });
    await db.collection('orders').createIndex({ status: 1 });
    await db.collection('orders').createIndex({ createdAt: -1 });
    await db.collection('orders').createIndex({ locationId: 1 });

    // Invoices indexes
    await db.collection('invoices').createIndex({ invoiceNumber: 1 }, { unique: true });
    await db.collection('invoices').createIndex({ customerId: 1 });
    await db.collection('invoices').createIndex({ status: 1 });
    await db.collection('invoices').createIndex({ dueDate: 1 });

    // Customers indexes
    await db.collection('customers').createIndex({ email: 1 }, { sparse: true });
    await db.collection('customers').createIndex({ phone: 1 }, { sparse: true });
    await db.collection('customers').createIndex({ name: 'text' });

    // Suppliers indexes
    await db.collection('suppliers').createIndex({ email: 1 }, { sparse: true });
    await db.collection('suppliers').createIndex({ name: 'text' });

    // Transactions (accounting) indexes
    await db.collection('accountingTransactions').createIndex({ type: 1 });
    await db.collection('accountingTransactions').createIndex({ category: 1 });
    await db.collection('accountingTransactions').createIndex({ date: -1 });
    await db.collection('accountingTransactions').createIndex({ locationId: 1 });

    // Inventory transactions indexes
    await db.collection('inventoryTransactions').createIndex({ materialId: 1 });
    await db.collection('inventoryTransactions').createIndex({ type: 1 });
    await db.collection('inventoryTransactions').createIndex({ createdAt: -1 });

    // Production indexes
    await db.collection('productionBatches').createIndex({ productId: 1 });
    await db.collection('productionBatches').createIndex({ status: 1 });
    await db.collection('productionBatches').createIndex({ scheduledDate: 1 });

    // Locations indexes
    await db.collection('locations').createIndex({ code: 1 }, { unique: true });

    logger.info('Database indexes created successfully');
  } catch (error) {
    logger.warn('Error creating indexes:', error.message);
  }
}

function getDB() {
  if (!db) {
    throw new Error('Database not connected. Call connectDB() first.');
  }
  return db;
}

async function closeDB() {
  if (client) {
    await client.close();
    db = null;
    client = null;
    logger.info('MongoDB connection closed');
  }
}

module.exports = {
  connectDB,
  getDB,
  closeDB,
  config
};
