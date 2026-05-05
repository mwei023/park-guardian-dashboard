import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { MapPin, BarChart3, LogOut } from 'lucide-react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

interface Report {
  id: string;
  reportType: string;
  generatedAt: string;
  reportData: any;
}

export const ReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_BASE}/api/reports`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setReports(response.data);
    } catch (err) {
      console.error('Failed to fetch reports:', err);
    } finally {
      setLoading(false);
    }
  };

  const generateBreachReport = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      await axios.post(
        `${API_BASE}/api/reports/breaches`,
        { date: selectedDate },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      fetchReports();
    } catch (err) {
      console.error('Failed to generate report:', err);
    }
  };

  const downloadCSV = (report: Report) => {
    const csv = JSON.stringify(report.reportData, null, 2);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report-${report.id}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <BarChart3 className="w-6 h-6 text-emerald-500" />
          <h1 className="text-2xl font-bold text-white">Reports & Analytics</h1>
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
        {/* Generate Report Section */}
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 mb-8">
          <h2 className="text-lg font-semibold text-white mb-4">Generate Daily Breach Report</h2>
          <div className="flex gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Date</label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
              />
            </div>
            <button
              onClick={generateBreachReport}
              className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold"
            >
              Generate
            </button>
          </div>
        </div>

        {/* Reports List */}
        {loading ? (
          <div className="text-center text-slate-400 py-8">Loading reports...</div>
        ) : (
          <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-700 border-b border-slate-600">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Report Type</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Generated</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Data Summary</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-300">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {reports.map(r => (
                  <tr key={r.id} className="hover:bg-slate-700/50 transition">
                    <td className="px-6 py-4 text-white capitalize">{r.reportType.replace(/_/g, ' ')}</td>
                    <td className="px-6 py-4 text-slate-400 text-sm">
                      {new Date(r.generatedAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-slate-400 text-sm">
                      {JSON.stringify(r.reportData).substring(0, 50)}...
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => downloadCSV(r)}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded"
                      >
                        Export CSV
                      </button>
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
