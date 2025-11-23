import { useState, useEffect } from 'react';
import { settings } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import toast from 'react-hot-toast';

export default function Settings() {
  const { user, updateUser } = useAuth();
  const { darkMode, toggleDarkMode } = useTheme();
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('general');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const [catRes, locRes] = await Promise.all([
        settings.getCategories(),
        settings.getLocations(),
      ]);
      setCategories(catRes.data || []);
      setLocations(locRes.data || []);
    } catch (error) {
      console.error('Failed to load settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'general', name: 'General' },
    { id: 'categories', name: 'Categories' },
    { id: 'locations', name: 'Locations' },
    { id: 'profile', name: 'Profile' },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Settings</h2>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700">
        <nav className="flex gap-4">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                activeTab === tab.id
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.name}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content */}
      <div className="card p-6">
        {activeTab === 'general' && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">General Settings</h3>

            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900 dark:text-white">Dark Mode</p>
                <p className="text-sm text-gray-500">Toggle dark/light theme</p>
              </div>
              <button
                onClick={toggleDarkMode}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  darkMode ? 'bg-primary-600' : 'bg-gray-200'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    darkMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'categories' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Categories</h3>
              <button className="btn btn-primary text-sm">Add Category</button>
            </div>
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {categories.map((cat) => (
                <div key={cat._id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium">{cat.name}</p>
                    <p className="text-sm text-gray-500">{cat.type}</p>
                  </div>
                  <button className="text-sm text-primary-600 hover:text-primary-700">Edit</button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'locations' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Locations</h3>
              <button className="btn btn-primary text-sm">Add Location</button>
            </div>
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {locations.length === 0 ? (
                <p className="py-4 text-gray-500">No locations configured</p>
              ) : (
                locations.map((loc) => (
                  <div key={loc._id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium">{loc.name}</p>
                      <p className="text-sm text-gray-500">{loc.code} - {loc.type}</p>
                    </div>
                    <button className="text-sm text-primary-600 hover:text-primary-700">Edit</button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'profile' && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Profile Settings</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="label">First Name</label>
                <input type="text" defaultValue={user?.firstName} className="input" />
              </div>
              <div>
                <label className="label">Last Name</label>
                <input type="text" defaultValue={user?.lastName} className="input" />
              </div>
              <div>
                <label className="label">Email</label>
                <input type="email" defaultValue={user?.email} className="input" disabled />
              </div>
              <div>
                <label className="label">Phone</label>
                <input type="tel" defaultValue={user?.phone} className="input" />
              </div>
            </div>

            <button className="btn btn-primary">Save Changes</button>
          </div>
        )}
      </div>
    </div>
  );
}
