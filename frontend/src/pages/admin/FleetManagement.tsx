import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { MapPin, Truck, Plus, LogOut } from 'lucide-react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

interface Vehicle {
  id: number;
  trackerId: string;
  name: string;
  vehicleType: string;
  driverId?: string;
  colour?: string;
  lastPositionUpdate?: string;
}

export const FleetManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ trackerId: '', name: '', vehicleType: '', colour: '' });

  useEffect(() => {
    fetchVehicles();
  }, []);

  const fetchVehicles = async () => {
    try {
      const response = await axios.get(`${API_BASE}/api/vehicles`);
      setVehicles(response.data);
    } catch (err) {
      console.error('Failed to fetch vehicles:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('accessToken');
      await axios.post(`${API_BASE}/api/vehicles`, formData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setFormData({ trackerId: '', name: '', vehicleType: '', colour: '' });
      setShowForm(false);
      fetchVehicles();
    } catch (err) {
      console.error('Failed to add vehicle:', err);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <Truck className="w-6 h-6 text-emerald-500" />
          <h1 className="text-2xl font-bold text-white">Fleet Management</h1>
        </div>
        <button
          onClick={() => { logout(); navigate('/login'); }}
          className="flex items-center gap-2 text-slate-400 hover:text-white"
        >
          <LogOut className="w-5 h-5" />
          Log Out
        </button>
      </header>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Add Vehicle Button */}
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold mb-6"
        >
          <Plus className="w-5 h-5" />
          Add Vehicle
        </button>

        {/* Add Vehicle Form */}
        {showForm && (
          <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 mb-8">
            <form onSubmit={handleAddVehicle} className="grid grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="Tracker ID"
                value={formData.trackerId}
                onChange={(e) => setFormData({ ...formData, trackerId: e.target.value })}
                required
                className="bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
              />
              <input
                type="text"
                placeholder="Vehicle Name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                className="bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
              />
              <input
                type="text"
                placeholder="Vehicle Type (Jeep, Truck, etc)"
                value={formData.vehicleType}
                onChange={(e) => setFormData({ ...formData, vehicleType: e.target.value })}
                required
                className="bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
              />
              <input
                type="text"
                placeholder="Colour"
                value={formData.colour}
                onChange={(e) => setFormData({ ...formData, colour: e.target.value })}
                className="bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
              />
              <button
                type="submit"
                className="col-span-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 rounded"
              >
                Register Vehicle
              </button>
            </form>
          </div>
        )}

        {/* Vehicles Table */}
        {loading ? (
          <div className="text-center text-slate-400 py-8">Loading vehicles...</div>
        ) : (
          <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-700 border-b border-slate-600">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Tracker ID</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Name</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Type</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Colour</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Last Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {vehicles.map(v => (
                  <tr key={v.id} className="hover:bg-slate-700/50 transition">
                    <td className="px-6 py-4 text-white font-mono text-sm">{v.trackerId}</td>
                    <td className="px-6 py-4 text-white">{v.name}</td>
                    <td className="px-6 py-4 text-slate-400">{v.vehicleType}</td>
                    <td className="px-6 py-4">
                      {v.colour && <div className="w-6 h-6 rounded border border-slate-500" style={{ backgroundColor: v.colour }} />}
                    </td>
                    <td className="px-6 py-4 text-slate-400 text-sm">
                      {v.lastPositionUpdate ? new Date(v.lastPositionUpdate).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
