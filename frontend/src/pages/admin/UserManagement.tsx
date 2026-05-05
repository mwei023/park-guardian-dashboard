import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import axios from 'axios';
import { MapPin, Users, ChevronLeft, CheckCircle, X, Shield, Ban } from 'lucide-react';

const API_BASE = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

interface User {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isVerified: boolean;
  isApproved: boolean;
  isSuspended: boolean;
  createdAt: string;
}

export const UserManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const token = localStorage.getItem('accessToken');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const response = await axios.get(`${API_BASE}/api/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUsers(response.data);
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (userId: string) => {
    try {
      await axios.patch(`${API_BASE}/api/users/${userId}/approve`, { approved: true }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      loadUsers();
    } catch (err) {
      console.error('Failed to approve user:', err);
    }
  };

  const handleReject = async (userId: string) => {
    try {
      await axios.patch(`${API_BASE}/api/users/${userId}/approve`, { approved: false }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      loadUsers();
    } catch (err) {
      console.error('Failed to reject user:', err);
    }
  };

  const handleSuspend = async (userId: string, suspend: boolean) => {
    try {
      await axios.patch(`${API_BASE}/api/users/${userId}/suspend`, { suspended: suspend }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      loadUsers();
    } catch (err) {
      console.error('Failed to suspend user:', err);
    }
  };

  const filteredUsers = users.filter(u => {
    if (filter === 'pending') return !u.isApproved;
    if (filter === 'approved') return u.isApproved;
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Header */}
      <header className="border-b border-slate-700 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/dashboard')} className="hover:opacity-75">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div className="flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-500" />
            <h1 className="text-2xl font-bold">User Management</h1>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Filters */}
        <div className="flex gap-4 mb-8">
          {['all', 'pending', 'approved'].map(f => (
            <button
              key={f}
              onClick={() => setFilter(f as any)}
              className={`px-4 py-2 rounded-lg font-semibold capitalize transition ${
                filter === f
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Users Table */}
        {loading ? (
          <div className="text-center py-12">Loading...</div>
        ) : (
          <div className="bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-700">
                <tr>
                  <th className="px-6 py-3 text-left">Name</th>
                  <th className="px-6 py-3 text-left">Email</th>
                  <th className="px-6 py-3 text-left">Role</th>
                  <th className="px-6 py-3 text-left">Status</th>
                  <th className="px-6 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700">
                {filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-slate-700/50">
                    <td className="px-6 py-4">{u.fullName}</td>
                    <td className="px-6 py-4 text-slate-400">{u.email}</td>
                    <td className="px-6 py-4">
                      <span className="px-3 py-1 bg-blue-900/50 text-blue-200 rounded-full text-sm">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        {!u.isApproved && <span className="text-yellow-500 text-sm">⏳ Pending</span>}
                        {u.isApproved && <span className="text-emerald-500 text-sm">✓ Approved</span>}
                        {u.isSuspended && <span className="text-red-500 text-sm">🚫 Suspended</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        {!u.isApproved && (
                          <>
                            <button
                              onClick={() => handleApprove(u.id)}
                              className="p-1 hover:bg-emerald-600/20 rounded"
                              title="Approve"
                            >
                              <CheckCircle className="w-5 h-5 text-emerald-500" />
                            </button>
                            <button
                              onClick={() => handleReject(u.id)}
                              className="p-1 hover:bg-red-600/20 rounded"
                              title="Reject"
                            >
                              <X className="w-5 h-5 text-red-500" />
                            </button>
                          </>
                        )}
                        {u.isApproved && (
                          <button
                            onClick={() => handleSuspend(u.id, !u.isSuspended)}
                            className="p-1 hover:bg-red-600/20 rounded"
                            title={u.isSuspended ? 'Reactivate' : 'Suspend'}
                          >
                            <Ban className={`w-5 h-5 ${u.isSuspended ? 'text-red-500' : 'text-slate-500'}`} />
                          </button>
                        )}
                      </div>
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
