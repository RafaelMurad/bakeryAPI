import { useState, useEffect } from 'react';
import { orders } from '../services/api';
import { format } from 'date-fns';
import { PlusIcon, EyeIcon } from '@heroicons/react/24/outline';

const statusColors = {
  pending: 'badge-warning',
  confirmed: 'badge-info',
  preparing: 'badge-info',
  ready: 'badge-success',
  completed: 'badge-success',
  cancelled: 'badge-danger',
};

export default function Orders() {
  const [ordersList, setOrdersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: '', page: 1 });

  useEffect(() => {
    loadOrders();
  }, [filters]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const response = await orders.getAll(filters);
      setOrdersList(response.data || []);
    } catch (error) {
      console.error('Failed to load orders:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Orders</h2>
        <button className="btn btn-primary flex items-center gap-2">
          <PlusIcon className="h-5 w-5" />
          New Order
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4 flex gap-4">
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="input max-w-xs"
        >
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="preparing">Preparing</option>
          <option value="ready">Ready</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Orders table */}
      <div className="card overflow-hidden">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Total</th>
                <th>Status</th>
                <th>Date</th>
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
              ) : ordersList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-gray-500">
                    No orders found
                  </td>
                </tr>
              ) : (
                ordersList.map((order) => (
                  <tr key={order._id}>
                    <td className="font-medium">{order.orderNumber}</td>
                    <td>{order.customerName || 'Walk-in'}</td>
                    <td>{order.items?.length || 0} items</td>
                    <td className="font-medium">${order.total?.toFixed(2)}</td>
                    <td>
                      <span className={`badge ${statusColors[order.status]}`}>
                        {order.status}
                      </span>
                    </td>
                    <td>{format(new Date(order.createdAt), 'MMM d, HH:mm')}</td>
                    <td>
                      <button className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                        <EyeIcon className="h-5 w-5 text-gray-500" />
                      </button>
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
