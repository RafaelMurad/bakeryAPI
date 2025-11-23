import { useState, useEffect } from 'react';
import { customers } from '../services/api';
import { PlusIcon, UserIcon } from '@heroicons/react/24/outline';

const tierColors = {
  bronze: 'bg-amber-100 text-amber-800',
  silver: 'bg-gray-100 text-gray-800',
  gold: 'bg-yellow-100 text-yellow-800',
  platinum: 'bg-purple-100 text-purple-800',
};

export default function Customers() {
  const [customersList, setCustomersList] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const [customersRes, statsRes] = await Promise.all([
        customers.getAll(),
        customers.getStats(),
      ]);
      setCustomersList(customersRes.data || []);
      setStats(statsRes.data);
    } catch (error) {
      console.error('Failed to load customers:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Customers</h2>
        <button className="btn btn-primary flex items-center gap-2">
          <PlusIcon className="h-5 w-5" />
          Add Customer
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="stat-card">
          <p className="stat-label">Total Customers</p>
          <p className="stat-value">{stats?.totalCustomers || 0}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Loyalty Points</p>
          <p className="stat-value">{(stats?.totalLoyaltyPoints || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Outstanding Balance</p>
          <p className="stat-value">${(stats?.totalOutstandingBalance || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Avg. Order Value</p>
          <p className="stat-value">${(stats?.avgOrderValue || 0).toFixed(2)}</p>
        </div>
      </div>

      {/* Customers table */}
      <div className="card overflow-hidden">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Contact</th>
                <th>Total Orders</th>
                <th>Total Spent</th>
                <th>Loyalty Tier</th>
                <th>Points</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
                  </td>
                </tr>
              ) : customersList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-gray-500">
                    No customers found
                  </td>
                </tr>
              ) : (
                customersList.map((customer) => (
                  <tr key={customer._id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                          <UserIcon className="h-5 w-5 text-primary-600" />
                        </div>
                        <div>
                          <p className="font-medium">{customer.name}</p>
                          <p className="text-sm text-gray-500">{customer.customerNumber}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <p>{customer.email || '-'}</p>
                      <p className="text-sm text-gray-500">{customer.phone || '-'}</p>
                    </td>
                    <td>{customer.totalOrders || 0}</td>
                    <td>${(customer.totalSpent || 0).toLocaleString()}</td>
                    <td>
                      <span className={`badge ${tierColors[customer.loyaltyTier] || 'bg-gray-100'}`}>
                        {customer.loyaltyTier || 'Bronze'}
                      </span>
                    </td>
                    <td>{(customer.loyaltyPoints || 0).toLocaleString()}</td>
                    <td>
                      <button className="btn btn-secondary text-sm">View</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
