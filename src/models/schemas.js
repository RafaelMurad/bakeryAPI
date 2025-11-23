/**
 * BakeryOS Database Schemas
 * These schemas define the structure for all collections
 */

const { ObjectId } = require('mongodb');

/**
 * User Schema - Staff/Admin management
 */
const UserSchema = {
  _id: ObjectId,
  email: String,           // unique
  password: String,        // hashed
  firstName: String,
  lastName: String,
  phone: String,
  role: String,            // 'admin' | 'manager' | 'cashier' | 'baker' | 'viewer'
  permissions: [String],   // granular permissions
  locationIds: [ObjectId], // assigned locations
  isActive: Boolean,
  avatar: String,
  lastLogin: Date,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Location Schema - Multi-store support
 */
const LocationSchema = {
  _id: ObjectId,
  name: String,
  code: String,            // unique, e.g., 'MAIN', 'BRANCH-01'
  type: String,            // 'store' | 'warehouse' | 'kitchen'
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  phone: String,
  email: String,
  manager: ObjectId,       // ref: users
  operatingHours: [{
    day: String,           // 'monday' to 'sunday'
    open: String,          // '08:00'
    close: String,         // '18:00'
    isClosed: Boolean
  }],
  settings: {
    taxRate: Number,
    currency: String,
    timezone: String
  },
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Category Schema - Product/Material categorization
 */
const CategorySchema = {
  _id: ObjectId,
  name: String,
  slug: String,
  type: String,            // 'product' | 'rawMaterial' | 'expense'
  description: String,
  parentId: ObjectId,      // for sub-categories
  image: String,
  sortOrder: Number,
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Raw Material Schema - Ingredients inventory
 */
const RawMaterialSchema = {
  _id: ObjectId,
  sku: String,             // unique
  name: String,
  description: String,
  categoryId: ObjectId,
  unit: String,            // 'kg' | 'g' | 'l' | 'ml' | 'unit' | 'dozen'
  quantity: Number,        // current stock
  minQuantity: Number,     // low stock alert threshold
  maxQuantity: Number,     // max capacity
  reorderPoint: Number,    // when to reorder
  reorderQuantity: Number, // how much to reorder
  costPerUnit: Number,
  supplierId: ObjectId,
  locationId: ObjectId,
  expiryTracking: Boolean,
  batches: [{
    batchNumber: String,
    quantity: Number,
    costPerUnit: Number,
    expiryDate: Date,
    receivedDate: Date,
    supplierId: ObjectId
  }],
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Product Schema - Finished goods for sale
 */
const ProductSchema = {
  _id: ObjectId,
  sku: String,             // unique
  name: String,
  description: String,
  categoryId: ObjectId,
  type: String,            // 'baked' | 'beverage' | 'packaged' | 'other'
  price: Number,           // selling price
  cost: Number,            // calculated from recipe
  margin: Number,          // profit margin %
  taxable: Boolean,
  taxRate: Number,
  images: [String],
  unit: String,
  quantity: Number,        // current stock (for packaged items)
  minQuantity: Number,
  trackInventory: Boolean, // false for made-to-order
  recipeId: ObjectId,
  variants: [{
    name: String,          // 'Small', 'Large'
    sku: String,
    price: Number,
    cost: Number
  }],
  modifiers: [{
    name: String,          // 'Extra Frosting'
    price: Number,
    cost: Number
  }],
  allergens: [String],
  nutritionInfo: {
    calories: Number,
    fat: Number,
    carbs: Number,
    protein: Number,
    sodium: Number
  },
  isActive: Boolean,
  isFeatured: Boolean,
  availableAt: [ObjectId], // location IDs
  createdAt: Date,
  updatedAt: Date
};

/**
 * Recipe Schema - Product ingredients and instructions
 */
const RecipeSchema = {
  _id: ObjectId,
  productId: ObjectId,
  name: String,
  description: String,
  yield: Number,           // number of items produced
  yieldUnit: String,
  prepTime: Number,        // minutes
  cookTime: Number,        // minutes
  totalTime: Number,
  ingredients: [{
    materialId: ObjectId,  // ref: rawMaterials
    name: String,          // snapshot
    quantity: Number,
    unit: String,
    cost: Number,          // calculated
    notes: String
  }],
  instructions: [{
    step: Number,
    description: String,
    duration: Number,      // minutes
    temperature: Number,   // for baking
    temperatureUnit: String
  }],
  totalCost: Number,       // sum of ingredients
  costPerUnit: Number,     // totalCost / yield
  version: Number,
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Customer Schema - CRM
 */
const CustomerSchema = {
  _id: ObjectId,
  customerNumber: String,
  type: String,            // 'individual' | 'business'
  name: String,
  companyName: String,
  email: String,
  phone: String,
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  billingAddress: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  taxId: String,           // for business customers
  loyaltyPoints: Number,
  loyaltyTier: String,     // 'bronze' | 'silver' | 'gold' | 'platinum'
  tags: [String],
  notes: String,
  preferences: {
    allergies: [String],
    favorites: [ObjectId], // product IDs
    preferredContact: String
  },
  totalOrders: Number,
  totalSpent: Number,
  lastOrderDate: Date,
  creditLimit: Number,
  balance: Number,         // outstanding balance
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Supplier Schema - Vendor management
 */
const SupplierSchema = {
  _id: ObjectId,
  code: String,
  name: String,
  contactName: String,
  email: String,
  phone: String,
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  taxId: String,
  paymentTerms: String,    // 'NET30' | 'NET60' | 'COD'
  leadTime: Number,        // days
  minimumOrder: Number,
  categories: [ObjectId],  // material categories they supply
  rating: Number,          // 1-5
  notes: String,
  bankDetails: {
    bankName: String,
    accountNumber: String,
    routingNumber: String
  },
  totalOrders: Number,
  totalSpent: Number,
  lastOrderDate: Date,
  isActive: Boolean,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Purchase Order Schema - Ordering from suppliers
 */
const PurchaseOrderSchema = {
  _id: ObjectId,
  poNumber: String,        // unique
  supplierId: ObjectId,
  locationId: ObjectId,
  status: String,          // 'draft' | 'pending' | 'approved' | 'ordered' | 'partial' | 'received' | 'cancelled'
  items: [{
    materialId: ObjectId,
    name: String,
    sku: String,
    quantity: Number,
    unit: String,
    unitCost: Number,
    totalCost: Number,
    receivedQuantity: Number,
    notes: String
  }],
  subtotal: Number,
  tax: Number,
  shipping: Number,
  discount: Number,
  total: Number,
  expectedDate: Date,
  receivedDate: Date,
  notes: String,
  approvedBy: ObjectId,
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Order Schema - Sales orders
 */
const OrderSchema = {
  _id: ObjectId,
  orderNumber: String,     // unique
  type: String,            // 'pos' | 'online' | 'phone' | 'catering'
  status: String,          // 'pending' | 'confirmed' | 'preparing' | 'ready' | 'delivered' | 'completed' | 'cancelled'
  customerId: ObjectId,
  customerName: String,    // for walk-ins
  customerPhone: String,
  customerEmail: String,
  locationId: ObjectId,
  items: [{
    productId: ObjectId,
    name: String,
    sku: String,
    quantity: Number,
    unitPrice: Number,
    discount: Number,
    tax: Number,
    total: Number,
    variant: String,
    modifiers: [{
      name: String,
      price: Number
    }],
    notes: String
  }],
  subtotal: Number,
  discountType: String,    // 'percentage' | 'fixed'
  discountValue: Number,
  discountAmount: Number,
  taxAmount: Number,
  deliveryFee: Number,
  tip: Number,
  total: Number,
  paymentMethod: String,   // 'cash' | 'card' | 'online' | 'credit'
  paymentStatus: String,   // 'pending' | 'partial' | 'paid' | 'refunded'
  paidAmount: Number,
  changeGiven: Number,
  deliveryAddress: {
    street: String,
    city: String,
    state: String,
    zipCode: String
  },
  deliveryDate: Date,
  deliveryTime: String,
  notes: String,
  source: String,          // 'walk-in' | 'app' | 'website' | 'phone'
  loyaltyPointsEarned: Number,
  loyaltyPointsUsed: Number,
  createdBy: ObjectId,
  completedAt: Date,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Invoice Schema - Billing
 */
const InvoiceSchema = {
  _id: ObjectId,
  invoiceNumber: String,   // unique
  orderId: ObjectId,
  customerId: ObjectId,
  locationId: ObjectId,
  status: String,          // 'draft' | 'sent' | 'paid' | 'partial' | 'overdue' | 'cancelled' | 'refunded'
  issueDate: Date,
  dueDate: Date,
  items: [{
    description: String,
    quantity: Number,
    unitPrice: Number,
    discount: Number,
    tax: Number,
    total: Number
  }],
  subtotal: Number,
  discountAmount: Number,
  taxAmount: Number,
  total: Number,
  paidAmount: Number,
  balance: Number,
  payments: [{
    amount: Number,
    method: String,
    reference: String,
    date: Date,
    notes: String
  }],
  terms: String,
  notes: String,
  footer: String,
  template: String,        // template ID for PDF
  pdfUrl: String,
  sentAt: Date,
  paidAt: Date,
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Accounting Transaction Schema - Revenue & Expenses
 */
const AccountingTransactionSchema = {
  _id: ObjectId,
  transactionNumber: String,
  type: String,            // 'income' | 'expense' | 'transfer'
  category: String,        // 'sales' | 'refund' | 'purchase' | 'salary' | 'rent' | 'utilities' | 'supplies' | 'marketing' | 'maintenance' | 'other'
  subcategory: String,
  description: String,
  amount: Number,
  tax: Number,
  total: Number,
  date: Date,
  paymentMethod: String,
  reference: String,       // invoice/PO number
  referenceType: String,   // 'order' | 'invoice' | 'purchaseOrder' | 'manual'
  referenceId: ObjectId,
  locationId: ObjectId,
  accountId: String,       // for double-entry bookkeeping
  attachments: [String],
  tags: [String],
  isRecurring: Boolean,
  recurringSchedule: {
    frequency: String,     // 'daily' | 'weekly' | 'monthly' | 'yearly'
    interval: Number,
    nextDate: Date,
    endDate: Date
  },
  approvedBy: ObjectId,
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Inventory Transaction Schema - Stock movements
 */
const InventoryTransactionSchema = {
  _id: ObjectId,
  type: String,            // 'receipt' | 'issue' | 'adjustment' | 'transfer' | 'waste' | 'return'
  materialId: ObjectId,
  productId: ObjectId,     // for finished goods
  materialName: String,
  quantity: Number,
  previousQuantity: Number,
  newQuantity: Number,
  unit: String,
  costPerUnit: Number,
  totalCost: Number,
  reason: String,
  batchNumber: String,
  expiryDate: Date,
  fromLocationId: ObjectId,
  toLocationId: ObjectId,
  referenceType: String,   // 'purchaseOrder' | 'order' | 'production' | 'manual'
  referenceId: ObjectId,
  notes: String,
  createdBy: ObjectId,
  createdAt: Date
};

/**
 * Production Batch Schema - Manufacturing
 */
const ProductionBatchSchema = {
  _id: ObjectId,
  batchNumber: String,
  productId: ObjectId,
  recipeId: ObjectId,
  locationId: ObjectId,
  status: String,          // 'scheduled' | 'in-progress' | 'completed' | 'cancelled'
  scheduledDate: Date,
  startedAt: Date,
  completedAt: Date,
  plannedQuantity: Number,
  actualQuantity: Number,
  wasteQuantity: Number,
  materialsUsed: [{
    materialId: ObjectId,
    name: String,
    plannedQuantity: Number,
    actualQuantity: Number,
    unit: String,
    cost: Number
  }],
  totalCost: Number,
  costPerUnit: Number,
  notes: String,
  qualityCheck: {
    passed: Boolean,
    checkedBy: ObjectId,
    checkedAt: Date,
    notes: String
  },
  assignedTo: ObjectId,
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
};

/**
 * Settings Schema - System configuration
 */
const SettingsSchema = {
  _id: ObjectId,
  key: String,             // unique
  value: Object,           // flexible value type
  category: String,        // 'general' | 'invoice' | 'tax' | 'loyalty' | 'notification'
  description: String,
  isPublic: Boolean,       // visible to all users
  updatedBy: ObjectId,
  updatedAt: Date
};

/**
 * Audit Log Schema - Activity tracking
 */
const AuditLogSchema = {
  _id: ObjectId,
  action: String,          // 'create' | 'update' | 'delete' | 'login' | 'export'
  entity: String,          // collection name
  entityId: ObjectId,
  userId: ObjectId,
  userName: String,
  changes: {
    before: Object,
    after: Object
  },
  ipAddress: String,
  userAgent: String,
  createdAt: Date
};

module.exports = {
  UserSchema,
  LocationSchema,
  CategorySchema,
  RawMaterialSchema,
  ProductSchema,
  RecipeSchema,
  CustomerSchema,
  SupplierSchema,
  PurchaseOrderSchema,
  OrderSchema,
  InvoiceSchema,
  AccountingTransactionSchema,
  InventoryTransactionSchema,
  ProductionBatchSchema,
  SettingsSchema,
  AuditLogSchema
};
