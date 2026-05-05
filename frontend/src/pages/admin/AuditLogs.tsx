import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { MapPin, FileText, LogOut } from 'lucide-react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

interface AuditLog {
  id: string;
  userId: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  changes?: any;
  createdAt: string;
}

export const AuditLogsPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_BASE}/api/audit-logs`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setLogs(response.data);
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  const downloadLogs = () => {
    const csv = [
      ['Time', 'User ID', 'Action', 'Resource', 'Resource ID'].join(','),
      ...logs.map(l =>
        [
          new Date(l.createdAt).toISOString(),
          l.userId || '—',
          l.action,
          l.resourceType || '—',
          l.resourceId || '—'
        ].join(',')
      )
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <FileText className="w-6 h-6 text-emerald-500" />
          <h1 className="text-2xl font-bold text-white">Audit Log</h1>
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
        {/* Export Button */}
        <button
          onClick={downloadLogs}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold mb-6"
        >
          Export as CSV
        </button>

        {/* Logs Table */}
        {loading ? (
          <div className="text-center text-slate-400 py-8">Loading audit logs...</div>
        ) : (
          <div className="bg-slate-800 rounded-lg border border-slate-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-700 border-b border-slate-600">
                <tr>
                  <th className="px-6 py-3 text-left font-semibold text-slate-300">Time</th>
                  <th className="px-6 py-3 text-left font-semibold text-slate-300">User ID</th>
                  <th className="px-6 py-3 text-left font-semibold text-slate-300">Action</th>
                  <th className="px-6 py-3 text-left font-semibold text-slate-300">Resource</th>
                  <th className="px-6 py-3 text-left font-semibold text-slate-300">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-700/50 transition">
                    <td className="px-6 py-4 text-slate-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-white font-mono text-xs">
                      {log.userId ? log.userId.substring(0, 8) : '—'}
                    </td>
                    <td className="px-6 py-4 text-white uppercase text-xs">
                      <span className="px-2 py-1 bg-blue-900/30 text-blue-400 rounded">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-400">
                      {log.resourceType || '—'}
                    </td>
                    <td className="px-6 py-4">
                      {log.resourceId && (
                        <code className="text-xs bg-slate-700 px-2 py-1 rounded text-slate-300">
                          {log.resourceId.substring(0, 16)}...
                        </code>
                      )}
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
