import { useState, useEffect } from 'react';
import { accounting } from '../services/api';
import { PlusIcon, ArrowTrendingUpIcon, ArrowTrendingDownIcon } from '@heroicons/react/24/outline';
import { format } from 'date-fns';

export default function Accounting() {
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAccounting();
  }, []);

  const loadAccounting = async () => {
    setLoading(true);
    try {
      const [transRes, summaryRes] = await Promise.all([
        accounting.getTransactions({ limit: 50 }),
        accounting.getSummary(),
      ]);
      setTransactions(transRes.data || []);
      setSummary(summaryRes.data);
    } catch (error) {
      console.error('Failed to load accounting:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Accounting</h2>
        <button className="btn btn-primary flex items-center gap-2">
          <PlusIcon className="h-5 w-5" />
          Record Transaction
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="stat-card">
          <div className="flex items-center gap-2">
            <ArrowTrendingUpIcon className="h-5 w-5 text-green-500" />
            <p className="stat-label">Income</p>
          </div>
          <p className="stat-value text-green-600">${(summary?.income || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <div className="flex items-center gap-2">
            <ArrowTrendingDownIcon className="h-5 w-5 text-red-500" />
            <p className="stat-label">Expenses</p>
          </div>
          <p className="stat-value text-red-600">${(summary?.expense || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Net Profit</p>
          <p className={`stat-value ${(summary?.profit || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            ${(summary?.profit || 0).toLocaleString()}
          </p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Profit Margin</p>
          <p className="stat-value">{summary?.profitMargin || 0}%</p>
        </div>
      </div>

      {/* Transactions table */}
      <div className="card overflow-hidden">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600 mx-auto"></div>
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-gray-500">
                    No transactions found
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx._id}>
                    <td>{format(new Date(tx.date), 'MMM d, yyyy')}</td>
                    <td className="font-medium">{tx.description}</td>
                    <td className="capitalize">{tx.category}</td>
                    <td>
                      <span className={`badge ${tx.type === 'income' ? 'badge-success' : 'badge-danger'}`}>
                        {tx.type}
                      </span>
                    </td>
                    <td className={`font-medium ${tx.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                      {tx.type === 'income' ? '+' : '-'}${tx.total?.toFixed(2)}
                    </td>
                    <td className="text-gray-500">{tx.reference || '-'}</td>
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
