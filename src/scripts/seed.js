require('dotenv').config();
const bcrypt = require('bcryptjs');
const { MongoClient, ObjectId } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.MONGODB_DBNAME || 'bakeryos';

async function seed() {
  console.log('🌱 Starting database seed...');

  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    const db = client.db(DB_NAME);

    // Clear existing data
    console.log('Clearing existing data...');
    await Promise.all([
      db.collection('users').deleteMany({}),
      db.collection('categories').deleteMany({}),
      db.collection('rawMaterials').deleteMany({}),
      db.collection('products').deleteMany({}),
      db.collection('recipes').deleteMany({}),
      db.collection('customers').deleteMany({}),
      db.collection('suppliers').deleteMany({}),
      db.collection('orders').deleteMany({}),
      db.collection('invoices').deleteMany({}),
      db.collection('accountingTransactions').deleteMany({}),
      db.collection('inventoryTransactions').deleteMany({}),
      db.collection('locations').deleteMany({}),
      db.collection('settings').deleteMany({}),
    ]);

    // Create admin user
    console.log('Creating admin user...');
    const hashedPassword = await bcrypt.hash('password123', 10);
    const adminUser = {
      _id: new ObjectId(),
      email: 'admin@bakery.com',
      password: hashedPassword,
      firstName: 'Admin',
      lastName: 'User',
      role: 'admin',
      permissions: [],
      locationIds: [],
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.collection('users').insertOne(adminUser);

    // Create categories
    console.log('Creating categories...');
    const categories = [
      { _id: new ObjectId(), name: 'Breads', slug: 'breads', type: 'product', isActive: true },
      { _id: new ObjectId(), name: 'Pastries', slug: 'pastries', type: 'product', isActive: true },
      { _id: new ObjectId(), name: 'Cakes', slug: 'cakes', type: 'product', isActive: true },
      { _id: new ObjectId(), name: 'Beverages', slug: 'beverages', type: 'product', isActive: true },
      { _id: new ObjectId(), name: 'Flour & Grains', slug: 'flour-grains', type: 'rawMaterial', isActive: true },
      { _id: new ObjectId(), name: 'Dairy', slug: 'dairy', type: 'rawMaterial', isActive: true },
      { _id: new ObjectId(), name: 'Sweeteners', slug: 'sweeteners', type: 'rawMaterial', isActive: true },
      { _id: new ObjectId(), name: 'Fats & Oils', slug: 'fats-oils', type: 'rawMaterial', isActive: true },
    ];
    await db.collection('categories').insertMany(categories);

    // Create raw materials
    console.log('Creating raw materials...');
    const rawMaterials = [
      { _id: new ObjectId(), sku: 'MAT-FLR001', name: 'All-Purpose Flour', categoryId: categories[4]._id, unit: 'kg', quantity: 100, minQuantity: 20, costPerUnit: 1.50, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-FLR002', name: 'Bread Flour', categoryId: categories[4]._id, unit: 'kg', quantity: 50, minQuantity: 15, costPerUnit: 2.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-FLR003', name: 'Whole Wheat Flour', categoryId: categories[4]._id, unit: 'kg', quantity: 30, minQuantity: 10, costPerUnit: 2.50, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-DAI001', name: 'Butter (Unsalted)', categoryId: categories[5]._id, unit: 'kg', quantity: 25, minQuantity: 5, costPerUnit: 8.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-DAI002', name: 'Whole Milk', categoryId: categories[5]._id, unit: 'l', quantity: 40, minQuantity: 10, costPerUnit: 1.20, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-DAI003', name: 'Heavy Cream', categoryId: categories[5]._id, unit: 'l', quantity: 15, minQuantity: 5, costPerUnit: 4.50, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-DAI004', name: 'Eggs', categoryId: categories[5]._id, unit: 'dozen', quantity: 50, minQuantity: 10, costPerUnit: 3.50, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-SWT001', name: 'Granulated Sugar', categoryId: categories[6]._id, unit: 'kg', quantity: 80, minQuantity: 20, costPerUnit: 1.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-SWT002', name: 'Brown Sugar', categoryId: categories[6]._id, unit: 'kg', quantity: 25, minQuantity: 8, costPerUnit: 1.80, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-SWT003', name: 'Honey', categoryId: categories[6]._id, unit: 'kg', quantity: 10, minQuantity: 3, costPerUnit: 12.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-FAT001', name: 'Vegetable Oil', categoryId: categories[7]._id, unit: 'l', quantity: 20, minQuantity: 5, costPerUnit: 3.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-OTH001', name: 'Active Dry Yeast', categoryId: categories[4]._id, unit: 'kg', quantity: 5, minQuantity: 1, costPerUnit: 15.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-OTH002', name: 'Salt', categoryId: categories[4]._id, unit: 'kg', quantity: 10, minQuantity: 2, costPerUnit: 0.80, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-OTH003', name: 'Vanilla Extract', categoryId: categories[6]._id, unit: 'l', quantity: 2, minQuantity: 0.5, costPerUnit: 45.00, isActive: true },
      { _id: new ObjectId(), sku: 'MAT-OTH004', name: 'Cocoa Powder', categoryId: categories[6]._id, unit: 'kg', quantity: 8, minQuantity: 2, costPerUnit: 18.00, isActive: true },
    ];
    await db.collection('rawMaterials').insertMany(rawMaterials.map(m => ({ ...m, createdAt: new Date(), updatedAt: new Date() })));

    // Create products
    console.log('Creating products...');
    const products = [
      { _id: new ObjectId(), sku: 'PRD-BRD001', name: 'Sourdough Loaf', categoryId: categories[0]._id, type: 'baked', price: 6.50, cost: 2.80, taxable: true, taxRate: 0, isActive: true, isFeatured: true },
      { _id: new ObjectId(), sku: 'PRD-BRD002', name: 'French Baguette', categoryId: categories[0]._id, type: 'baked', price: 4.00, cost: 1.50, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-BRD003', name: 'Whole Wheat Bread', categoryId: categories[0]._id, type: 'baked', price: 5.50, cost: 2.20, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-BRD004', name: 'Ciabatta Roll', categoryId: categories[0]._id, type: 'baked', price: 2.50, cost: 0.90, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-PST001', name: 'Butter Croissant', categoryId: categories[1]._id, type: 'baked', price: 3.50, cost: 1.20, taxable: true, taxRate: 0, isActive: true, isFeatured: true },
      { _id: new ObjectId(), sku: 'PRD-PST002', name: 'Chocolate Croissant', categoryId: categories[1]._id, type: 'baked', price: 4.00, cost: 1.50, taxable: true, taxRate: 0, isActive: true, isFeatured: true },
      { _id: new ObjectId(), sku: 'PRD-PST003', name: 'Almond Danish', categoryId: categories[1]._id, type: 'baked', price: 4.50, cost: 1.80, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-PST004', name: 'Cinnamon Roll', categoryId: categories[1]._id, type: 'baked', price: 4.00, cost: 1.40, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-PST005', name: 'Apple Turnover', categoryId: categories[1]._id, type: 'baked', price: 3.75, cost: 1.30, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-CAK001', name: 'Chocolate Cake (Slice)', categoryId: categories[2]._id, type: 'baked', price: 5.50, cost: 2.00, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-CAK002', name: 'Carrot Cake (Slice)', categoryId: categories[2]._id, type: 'baked', price: 5.00, cost: 1.80, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-CAK003', name: 'Cheesecake (Slice)', categoryId: categories[2]._id, type: 'baked', price: 6.00, cost: 2.50, taxable: true, taxRate: 0, isActive: true, isFeatured: true },
      { _id: new ObjectId(), sku: 'PRD-BEV001', name: 'Espresso', categoryId: categories[3]._id, type: 'beverage', price: 2.50, cost: 0.50, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-BEV002', name: 'Cappuccino', categoryId: categories[3]._id, type: 'beverage', price: 4.00, cost: 0.80, taxable: true, taxRate: 0, isActive: true },
      { _id: new ObjectId(), sku: 'PRD-BEV003', name: 'Latte', categoryId: categories[3]._id, type: 'beverage', price: 4.50, cost: 0.90, taxable: true, taxRate: 0, isActive: true },
    ];
    await db.collection('products').insertMany(products.map(p => ({ ...p, createdAt: new Date(), updatedAt: new Date() })));

    // Create customers
    console.log('Creating customers...');
    const customers = [
      { _id: new ObjectId(), customerNumber: 'CUST-001', name: 'John Smith', type: 'individual', email: 'john@example.com', phone: '555-0101', loyaltyPoints: 250, loyaltyTier: 'bronze', totalOrders: 8, totalSpent: 125.50, isActive: true },
      { _id: new ObjectId(), customerNumber: 'CUST-002', name: 'Sarah Johnson', type: 'individual', email: 'sarah@example.com', phone: '555-0102', loyaltyPoints: 1500, loyaltyTier: 'silver', totalOrders: 25, totalSpent: 450.00, isActive: true },
      { _id: new ObjectId(), customerNumber: 'CUST-003', name: 'Office Supplies Inc', type: 'business', companyName: 'Office Supplies Inc', email: 'orders@officesupplies.com', phone: '555-0103', loyaltyPoints: 5500, loyaltyTier: 'gold', totalOrders: 50, totalSpent: 2500.00, isActive: true },
      { _id: new ObjectId(), customerNumber: 'CUST-004', name: 'Maria Garcia', type: 'individual', email: 'maria@example.com', phone: '555-0104', loyaltyPoints: 800, loyaltyTier: 'bronze', totalOrders: 12, totalSpent: 189.00, isActive: true },
      { _id: new ObjectId(), customerNumber: 'CUST-005', name: 'Local Cafe', type: 'business', companyName: 'Local Cafe', email: 'manager@localcafe.com', phone: '555-0105', loyaltyPoints: 12000, loyaltyTier: 'platinum', totalOrders: 100, totalSpent: 8500.00, isActive: true },
    ];
    await db.collection('customers').insertMany(customers.map(c => ({ ...c, createdAt: new Date(), updatedAt: new Date() })));

    // Create suppliers
    console.log('Creating suppliers...');
    const suppliers = [
      { _id: new ObjectId(), code: 'SUP-001', name: 'Premium Flour Co', contactName: 'Bob Miller', email: 'orders@premiumflour.com', phone: '555-1001', paymentTerms: 'NET30', leadTime: 3, isActive: true },
      { _id: new ObjectId(), code: 'SUP-002', name: 'Dairy Fresh', contactName: 'Alice Chen', email: 'sales@dairyfresh.com', phone: '555-1002', paymentTerms: 'NET15', leadTime: 1, isActive: true },
      { _id: new ObjectId(), code: 'SUP-003', name: 'Sweet Supplies', contactName: 'Tom Wilson', email: 'orders@sweetsupplies.com', phone: '555-1003', paymentTerms: 'NET30', leadTime: 5, isActive: true },
    ];
    await db.collection('suppliers').insertMany(suppliers.map(s => ({ ...s, createdAt: new Date(), updatedAt: new Date() })));

    // Create some sample orders
    console.log('Creating sample orders...');
    const orders = [];
    const now = new Date();

    for (let i = 0; i < 20; i++) {
      const orderDate = new Date(now);
      orderDate.setDate(orderDate.getDate() - Math.floor(Math.random() * 30));

      const selectedProducts = products.slice(0, Math.floor(Math.random() * 5) + 1);
      const items = selectedProducts.map(p => ({
        productId: p._id,
        name: p.name,
        sku: p.sku,
        quantity: Math.floor(Math.random() * 3) + 1,
        unitPrice: p.price,
        discount: 0,
        tax: 0,
        total: p.price * (Math.floor(Math.random() * 3) + 1),
      }));

      const subtotal = items.reduce((sum, item) => sum + item.total, 0);

      orders.push({
        _id: new ObjectId(),
        orderNumber: `ORD-${String(i + 1).padStart(5, '0')}`,
        type: 'pos',
        status: ['completed', 'completed', 'completed', 'pending', 'preparing'][Math.floor(Math.random() * 5)],
        customerId: customers[Math.floor(Math.random() * customers.length)]._id,
        items,
        subtotal,
        discountAmount: 0,
        taxAmount: 0,
        total: subtotal,
        paymentMethod: ['cash', 'card'][Math.floor(Math.random() * 2)],
        paymentStatus: 'paid',
        paidAmount: subtotal,
        createdBy: adminUser._id,
        createdAt: orderDate,
        updatedAt: orderDate,
      });
    }
    await db.collection('orders').insertMany(orders);

    // Create accounting transactions from orders
    console.log('Creating accounting transactions...');
    const transactions = orders.map(order => ({
      _id: new ObjectId(),
      transactionNumber: `TXN-${order.orderNumber.split('-')[1]}`,
      type: 'income',
      category: 'sales',
      description: `Sale - ${order.orderNumber}`,
      amount: order.total,
      tax: 0,
      total: order.total,
      date: order.createdAt,
      paymentMethod: order.paymentMethod,
      reference: order.orderNumber,
      referenceType: 'order',
      referenceId: order._id,
      createdAt: order.createdAt,
      updatedAt: order.createdAt,
    }));
    await db.collection('accountingTransactions').insertMany(transactions);

    // Create settings
    console.log('Creating default settings...');
    const defaultSettings = [
      { key: 'business', value: { name: 'BakeryOS Demo', address: '123 Main Street', city: 'Anytown', phone: '555-0000', email: 'info@bakeryos.demo' }, category: 'general', isPublic: true },
      { key: 'currency', value: { code: 'USD', symbol: '$', position: 'before' }, category: 'general', isPublic: true },
      { key: 'tax', value: { enabled: true, rate: 8.5, inclusive: false }, category: 'tax', isPublic: true },
      { key: 'loyalty', value: { enabled: true, pointsPerDollar: 1, pointValue: 0.01 }, category: 'loyalty', isPublic: true },
      { key: 'invoice', value: { terms: 'NET30', footer: 'Thank you for your business!' }, category: 'invoice', isPublic: true },
    ];
    await db.collection('settings').insertMany(defaultSettings.map(s => ({ ...s, createdAt: new Date(), updatedAt: new Date() })));

    console.log('✅ Seed completed successfully!');
    console.log('\n📋 Summary:');
    console.log(`   - 1 admin user (admin@bakery.com / password123)`);
    console.log(`   - ${categories.length} categories`);
    console.log(`   - ${rawMaterials.length} raw materials`);
    console.log(`   - ${products.length} products`);
    console.log(`   - ${customers.length} customers`);
    console.log(`   - ${suppliers.length} suppliers`);
    console.log(`   - ${orders.length} sample orders`);
    console.log(`   - ${transactions.length} accounting transactions`);

  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  } finally {
    await client.close();
    process.exit(0);
  }
}

seed();
