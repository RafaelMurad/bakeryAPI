import { useState, useEffect } from 'react';
import { inventory } from '../services/api';
import { PlusIcon, ArrowDownTrayIcon, ArrowUpTrayIcon } from '@heroicons/react/24/outline';

export default function Inventory() {
  const [materials, setMaterials] = useState([]);
  const [stockValue, setStockValue] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadInventory();
  }, []);

  const loadInventory = async () => {
    setLoading(true);
    try {
      const [materialsRes, valueRes] = await Promise.all([
        inventory.getAll(),
        inventory.getStockValue(),
      ]);
      setMaterials(materialsRes.data || []);
      setStockValue(valueRes.data);
    } catch (error) {
      console.error('Failed to load inventory:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStockStatus = (material) => {
    if (material.quantity <= 0) return { label: 'Out of Stock', class: 'badge-danger' };
    if (material.quantity <= material.minQuantity) return { label: 'Low Stock', class: 'badge-warning' };
    return { label: 'In Stock', class: 'badge-success' };
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Inventory</h2>
        <button className="btn btn-primary flex items-center gap-2">
          <PlusIcon className="h-5 w-5" />
          Add Material
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="stat-card">
          <p className="stat-label">Total Items</p>
          <p className="stat-value">{stockValue?.totalItems || 0}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Stock Value</p>
          <p className="stat-value">${(stockValue?.totalValue || 0).toLocaleString()}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Low Stock Items</p>
          <p className="stat-value text-yellow-600">{stockValue?.lowStockCount || 0}</p>
        </div>
        <div className="stat-card">
          <p className="stat-label">Out of Stock</p>
          <p className="stat-value text-red-600">{stockValue?.outOfStockItems || 0}</p>
        </div>
      </div>

      {/* Materials table */}
      <div className="card overflow-hidden">
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Material</th>
                <th>SKU</th>
                <th>Quantity</th>
                <th>Min Qty</th>
                <th>Unit Cost</th>
                <th>Total Value</th>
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
              ) : materials.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-gray-500">
                    No materials found
                  </td>
                </tr>
              ) : (
                materials.map((material) => {
                  const status = getStockStatus(material);
                  return (
                    <tr key={material._id}>
                      <td className="font-medium">{material.name}</td>
                      <td className="text-gray-500">{material.sku}</td>
                      <td>{material.quantity} {material.unit}</td>
                      <td>{material.minQuantity} {material.unit}</td>
                      <td>${material.costPerUnit?.toFixed(2)}</td>
                      <td>${(material.quantity * material.costPerUnit).toFixed(2)}</td>
                      <td>
                        <span className={`badge ${status.class}`}>{status.label}</span>
                      </td>
                      <td>
                        <div className="flex gap-1">
                          <button className="p-2 hover:bg-green-100 dark:hover:bg-green-900/30 rounded-lg" title="Receive Stock">
                            <ArrowDownTrayIcon className="h-4 w-4 text-green-600" />
                          </button>
                          <button className="p-2 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg" title="Issue Stock">
                            <ArrowUpTrayIcon className="h-4 w-4 text-red-600" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
