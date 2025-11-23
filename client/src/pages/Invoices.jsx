import { useState, useEffect } from 'react';
import { invoices } from '../services/api';
import { PlusIcon, DocumentArrowDownIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { format } from 'date-fns';

const statusColors = {
  draft: 'badge-info',
  sent: 'badge-warning',
  paid: 'badge-success',
  partial: 'badge-warning',
  overdue: 'badge-danger',
  cancelled: 'badge-danger',
};

export default function Invoices() {
  const [invoicesList, setInvoicesList] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadInvoices();
  }, []);

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const [invoicesRes, statsRes] = await Promise.all([
        invoices.getAll(),
        invoices.getStats(),
      ]);
      setInvoicesList(invoicesRes.data || []);
      setStats(statsRes.data);
    } catch (error) {
      console.error('Failed to load invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Invoices</h2>
        <button className="btn btn-primary flex items-center gap-2">
          <PlusIcon className="h-5 w-5" />
          Create Invoice
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="stat-card">
          <p className="stat-label">Total Invoices</p>
          <p className="stat-value">{stats?.totalInvoices || 0}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Total Amount</p>
          <p className="stat-value">${(stats?.totalAmount || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Outstanding</p>
          <p className="stat-value text-yellow-600">${(stats?.totalOutstanding || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Overdue</p>
          <p className="stat-value text-red-600">{stats?.overdueCount || 0}</p>
        </div>
      </div>

      {/* Invoices table */}
      <div className="card overflow-hidden">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Customer</th>
                <th>Issue Date</th>
                <th>Due Date</th>
                <th>Total</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
                  </td>
                </tr>
              ) : invoicesList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-gray-500">
                    No invoices found
                  </td>
                </tr>
              ) : (
                invoicesList.map((invoice) => (
                  <tr key={invoice._id}>
                    <td className="font-medium">{invoice.invoiceNumber}</td>
                    <td>{invoice.customer?.name || 'N/A'}</td>
                    <td>{format(new Date(invoice.issueDate), 'MMM d, yyyy')}</td>
                    <td>{format(new Date(invoice.dueDate), 'MMM d, yyyy')}</td>
                    <td className="font-medium">${invoice.total?.toFixed(2)}</td>
                    <td className={invoice.balance > 0 ? 'text-red-600' : 'text-green-600'}>
                      ${invoice.balance?.toFixed(2)}
                    </td>
                    <td>
                      <span className={`badge ${statusColors[invoice.status]}`}>
                        {invoice.status}
                      </span>
                    </td>
                    <td>
                      <div className="flex gap-1">
                        <button className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg" title="Download PDF">
                          <DocumentArrowDownIcon className="h-4 w-4 text-gray-500" />
                        </button>
                        {invoice.status === 'draft' && (
                          <button className="p-2 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded-lg" title="Send">
                            <PaperAirplaneIcon className="h-4 w-4 text-blue-500" />
                          </button>
                        )}
                      </div>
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
