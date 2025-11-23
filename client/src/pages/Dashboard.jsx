import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import {
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  ShoppingCartIcon,
  CurrencyDollarIcon,
  CubeIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';
import { analytics, orders, inventory } from '../services/api';
import { format } from 'date-fns';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

function StatCard({ title, value, change, changeType, icon: Icon, link }) {
  const isPositive = changeType === 'positive';

  return (
    <Link to={link || '#'} className="stat-card hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between">
        <div className="p-2 bg-primary-50 dark:bg-primary-900/30 rounded-lg">
          <Icon className="h-6 w-6 text-primary-600 dark:text-primary-400" />
        </div>
        {change !== undefined && (
          <div className={`flex items-center gap-1 ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
            {isPositive ? (
              <ArrowTrendingUpIcon className="h-4 w-4" />
            ) : (
              <ArrowTrendingDownIcon className="h-4 w-4" />
            )}
            <span className="text-sm font-medium">{Math.abs(change)}%</span>
          </div>
        )}
      </div>
      <div className="mt-4">
        <p className="stat-value">{value}</p>
        <p className="stat-label">{title}</p>
      </div>
    </Link>
  );
}

function AlertCard({ type, count, message, link }) {
  const colors = {
    warning: 'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/20 dark:border-yellow-800',
    danger: 'bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800',
  };

  return (
    <Link
      to={link}
      className={`flex items-center gap-3 p-4 rounded-lg border ${colors[type]} hover:opacity-80 transition-opacity`}
    >
      <ExclamationTriangleIcon className={`h-8 w-8 ${type === 'danger' ? 'text-red-500' : 'text-yellow-500'}`} />
      <div>
        <p className="font-semibold text-gray-900 dark:text-white">{count} {message}</p>
        <p className="text-sm text-gray-500 dark:text-gray-400">Click to view details</p>
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const [period, setPeriod] = useState('today');
  const [dashboardData, setDashboardData] = useState(null);
  const [salesTrend, setSalesTrend] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [period]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [dashboard, salesData, productsData] = await Promise.all([
        analytics.getDashboard({ period }),
        analytics.getSales({ groupBy: 'day' }),
        orders.getTopProducts({ limit: 5 }),
      ]);

      setDashboardData(dashboard.data);
      setSalesTrend(salesData.data?.trend || []);
      setTopProducts(productsData.data || []);
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const salesChartData = {
    labels: salesTrend.map(d => format(new Date(d._id), 'MMM d')),
    datasets: [
      {
        label: 'Revenue',
        data: salesTrend.map(d => d.revenue),
        borderColor: 'rgb(237, 119, 18)',
        backgroundColor: 'rgba(237, 119, 18, 0.1)',
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const topProductsChartData = {
    labels: topProducts.map(p => p.name?.substring(0, 15) || 'Unknown'),
    datasets: [
      {
        data: topProducts.map(p => p.totalQuantity),
        backgroundColor: [
          'rgba(237, 119, 18, 0.8)',
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(139, 92, 246, 0.8)',
        ],
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        grid: {
          color: 'rgba(0, 0, 0, 0.05)',
        },
      },
      x: {
        grid: {
          display: false,
        },
      },
    },
  };

  if (loading && !dashboardData) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  const { sales = {}, profit = {}, expenses = 0, alerts = {} } = dashboardData || {};

  return (
    <div className="space-y-6">
      {/* Period selector */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h2>
        <div className="flex gap-2">
          {['today', 'week', 'month'].map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                period === p
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total Revenue"
          value={`$${(sales.totalRevenue || 0).toLocaleString()}`}
          change={sales.changePercent}
          changeType={sales.changePercent >= 0 ? 'positive' : 'negative'}
          icon={CurrencyDollarIcon}
          link="/accounting"
        />
        <StatCard
          title="Orders"
          value={sales.totalOrders || 0}
          icon={ShoppingCartIcon}
          link="/orders"
        />
        <StatCard
          title="Profit"
          value={`$${(profit.value || 0).toLocaleString()}`}
          change={profit.margin}
          changeType={profit.margin >= 0 ? 'positive' : 'negative'}
          icon={ArrowTrendingUpIcon}
          link="/accounting"
        />
        <StatCard
          title="Avg. Order Value"
          value={`$${(sales.avgOrderValue || 0).toFixed(2)}`}
          icon={ShoppingCartIcon}
          link="/orders"
        />
      </div>

      {/* Alerts */}
      {(alerts.lowStock > 0 || alerts.pendingOrders > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alerts.lowStock > 0 && (
            <AlertCard
              type="warning"
              count={alerts.lowStock}
              message="items are low in stock"
              link="/inventory?lowStock=true"
            />
          )}
          {alerts.pendingOrders > 0 && (
            <AlertCard
              type="danger"
              count={alerts.pendingOrders}
              message="orders pending"
              link="/orders?status=pending"
            />
          )}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales trend */}
        <div className="lg:col-span-2 card p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Sales Trend</h3>
          <div className="h-72">
            <Line data={salesChartData} options={chartOptions} />
          </div>
        </div>

        {/* Top products */}
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Top Products</h3>
          <div className="h-72 flex items-center justify-center">
            {topProducts.length > 0 ? (
              <Doughnut
                data={topProductsChartData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: {
                        boxWidth: 12,
                        padding: 8,
                      },
                    },
                  },
                }}
              />
            ) : (
              <p className="text-gray-500 dark:text-gray-400">No sales data yet</p>
            )}
          </div>
        </div>
      </div>

      {/* Recent orders / Quick actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-4">
            <Link to="/orders/new" className="btn btn-primary text-center">
              New Order
            </Link>
            <Link to="/products/new" className="btn btn-secondary text-center">
              Add Product
            </Link>
            <Link to="/inventory" className="btn btn-secondary text-center">
              Stock Check
            </Link>
            <Link to="/accounting" className="btn btn-secondary text-center">
              Record Expense
            </Link>
          </div>
        </div>

        <div className="card p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Today's Summary</h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Total Sales</span>
              <span className="font-semibold text-gray-900 dark:text-white">
                ${(sales.totalRevenue || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Expenses</span>
              <span className="font-semibold text-red-600">
                ${(expenses || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between items-center pt-4 border-t border-gray-200 dark:border-gray-700">
              <span className="text-gray-600 dark:text-gray-400">Net Profit</span>
              <span className={`font-semibold ${profit.value >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                ${(profit.value || 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
