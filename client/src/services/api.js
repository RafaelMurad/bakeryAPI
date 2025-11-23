import axios from 'axios';
import toast from 'react-hot-toast';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor for auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.error?.message || 'An error occurred';

    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    toast.error(message);
    return Promise.reject(error);
  }
);

// Auth
export const auth = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  getProfile: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/me', data),
  changePassword: (data) => api.post('/auth/change-password', data),
};

// Analytics
export const analytics = {
  getDashboard: (params) => api.get('/analytics/dashboard', { params }),
  getSales: (params) => api.get('/analytics/sales', { params }),
  getProducts: (params) => api.get('/analytics/products', { params }),
  getInventory: (params) => api.get('/analytics/inventory', { params }),
  getCustomers: (params) => api.get('/analytics/customers', { params }),
  getHourlySales: (params) => api.get('/analytics/hourly-sales', { params }),
};

// Inventory
export const inventory = {
  getAll: (params) => api.get('/inventory', { params }),
  getById: (id) => api.get(`/inventory/${id}`),
  create: (data) => api.post('/inventory', data),
  update: (id, data) => api.put(`/inventory/${id}`, data),
  delete: (id) => api.delete(`/inventory/${id}`),
  receiveStock: (id, data) => api.post(`/inventory/${id}/receive`, data),
  issueStock: (id, data) => api.post(`/inventory/${id}/issue`, data),
  adjustStock: (id, data) => api.post(`/inventory/${id}/adjust`, data),
  recordWaste: (id, data) => api.post(`/inventory/${id}/waste`, data),
  getLowStock: () => api.get('/inventory/low-stock'),
  getStockValue: () => api.get('/inventory/value'),
  getTransactions: (params) => api.get('/inventory/transactions', { params }),
};

// Products
export const products = {
  getAll: (params) => api.get('/products', { params }),
  getById: (id) => api.get(`/products/${id}`),
  create: (data) => api.post('/products', data),
  update: (id, data) => api.put(`/products/${id}`, data),
  delete: (id) => api.delete(`/products/${id}`),
  getFeatured: () => api.get('/products/featured'),
  getStats: () => api.get('/products/stats'),
};

// Recipes
export const recipes = {
  getAll: (params) => api.get('/recipes', { params }),
  getById: (id) => api.get(`/recipes/${id}`),
  create: (data) => api.post('/recipes', data),
  update: (id, data) => api.put(`/recipes/${id}`, data),
  delete: (id) => api.delete(`/recipes/${id}`),
  checkAvailability: (id, quantity) => api.get(`/recipes/${id}/availability`, { params: { quantity } }),
  produce: (id, quantity) => api.post(`/recipes/${id}/produce`, { quantity }),
  scale: (id, targetYield) => api.get(`/recipes/${id}/scale`, { params: { yield: targetYield } }),
};

// Orders
export const orders = {
  getAll: (params) => api.get('/orders', { params }),
  getById: (id) => api.get(`/orders/${id}`),
  create: (data) => api.post('/orders', data),
  update: (id, data) => api.put(`/orders/${id}`, data),
  updateStatus: (id, status) => api.patch(`/orders/${id}/status`, { status }),
  processPayment: (id, data) => api.post(`/orders/${id}/payment`, data),
  refund: (id, data) => api.post(`/orders/${id}/refund`, data),
  getStats: (params) => api.get('/orders/stats', { params }),
  getTopProducts: (params) => api.get('/orders/top-products', { params }),
};

// Customers
export const customers = {
  getAll: (params) => api.get('/customers', { params }),
  getById: (id) => api.get(`/customers/${id}`),
  create: (data) => api.post('/customers', data),
  update: (id, data) => api.put(`/customers/${id}`, data),
  delete: (id) => api.delete(`/customers/${id}`),
  getOrders: (id, limit) => api.get(`/customers/${id}/orders`, { params: { limit } }),
  addLoyaltyPoints: (id, data) => api.post(`/customers/${id}/loyalty/add`, data),
  redeemLoyaltyPoints: (id, data) => api.post(`/customers/${id}/loyalty/redeem`, data),
  getStats: () => api.get('/customers/stats'),
  getTop: (params) => api.get('/customers/top', { params }),
};

// Suppliers
export const suppliers = {
  getAll: (params) => api.get('/suppliers', { params }),
  getById: (id) => api.get(`/suppliers/${id}`),
  create: (data) => api.post('/suppliers', data),
  update: (id, data) => api.put(`/suppliers/${id}`, data),
  delete: (id) => api.delete(`/suppliers/${id}`),
  getPurchaseOrders: (params) => api.get('/suppliers/purchase-orders/list', { params }),
  createPurchaseOrder: (data) => api.post('/suppliers/purchase-orders', data),
  receivePurchaseOrder: (id, items) => api.post(`/suppliers/purchase-orders/${id}/receive`, { items }),
};

// Accounting
export const accounting = {
  getTransactions: (params) => api.get('/accounting/transactions', { params }),
  getById: (id) => api.get(`/accounting/transactions/${id}`),
  create: (data) => api.post('/accounting/transactions', data),
  update: (id, data) => api.put(`/accounting/transactions/${id}`, data),
  delete: (id) => api.delete(`/accounting/transactions/${id}`),
  recordExpense: (data) => api.post('/accounting/expense', data),
  getSummary: (params) => api.get('/accounting/summary', { params }),
  getBreakdown: (type, params) => api.get(`/accounting/breakdown/${type}`, { params }),
  getDailyReport: (params) => api.get('/accounting/reports/daily', { params }),
  getMonthlyReport: (params) => api.get('/accounting/reports/monthly', { params }),
  getProfitLoss: (params) => api.get('/accounting/reports/profit-loss', { params }),
  getCashFlow: (params) => api.get('/accounting/reports/cash-flow', { params }),
  getExpenseCategories: () => api.get('/accounting/categories/expense'),
  getIncomeCategories: () => api.get('/accounting/categories/income'),
};

// Invoices
export const invoices = {
  getAll: (params) => api.get('/invoices', { params }),
  getById: (id) => api.get(`/invoices/${id}`),
  create: (data) => api.post('/invoices', data),
  createFromOrder: (orderId) => api.post(`/invoices/from-order/${orderId}`),
  update: (id, data) => api.put(`/invoices/${id}`, data),
  send: (id) => api.post(`/invoices/${id}/send`),
  recordPayment: (id, data) => api.post(`/invoices/${id}/payment`, data),
  cancel: (id, reason) => api.post(`/invoices/${id}/cancel`, { reason }),
  getPDF: (id) => api.get(`/invoices/${id}/pdf`, { responseType: 'blob' }),
  getOverdue: () => api.get('/invoices/overdue'),
  getStats: (params) => api.get('/invoices/stats', { params }),
};

// Settings
export const settings = {
  getAll: (params) => api.get('/settings', { params }),
  get: (key) => api.get(`/settings/key/${key}`),
  update: (key, data) => api.put(`/settings/key/${key}`, data),
  bulkUpdate: (settings) => api.put('/settings', { settings }),
  getCategories: (type) => api.get('/settings/categories', { params: { type } }),
  createCategory: (data) => api.post('/settings/categories', data),
  updateCategory: (id, data) => api.put(`/settings/categories/${id}`, data),
  deleteCategory: (id) => api.delete(`/settings/categories/${id}`),
  getLocations: () => api.get('/settings/locations'),
  createLocation: (data) => api.post('/settings/locations', data),
  updateLocation: (id, data) => api.put(`/settings/locations/${id}`, data),
};

export default api;
