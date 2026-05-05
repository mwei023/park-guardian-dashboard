import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { MapPin, Clock, AlertCircle } from 'lucide-react';

export const PendingApprovalPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  useEffect(() => {
    // Check if user is verified and approved
    if (!user) {
      navigate('/login');
      return;
    }

    if (user.isApproved) {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-700 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <MapPin className="w-6 h-6 text-emerald-500" />
          <span className="font-bold text-xl text-white">TerraPath</span>
        </div>
        <button
          onClick={handleLogout}
          className="text-slate-400 hover:text-white transition"
        >
          Log Out
        </button>
      </header>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <div className="bg-slate-800 border border-slate-700 rounded-lg p-8">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <Clock className="w-16 h-16 text-blue-500 animate-spin" />
              </div>
            </div>

            <h2 className="text-3xl font-bold text-white mb-3">Pending Approval</h2>
            <p className="text-slate-400 mb-6">
              Your account has been created successfully and is awaiting approval from a park administrator.
            </p>

            <div className="bg-blue-900/30 border border-blue-700 rounded-lg p-4 mb-6">
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                <div className="text-left">
                  <p className="font-semibold text-blue-200 mb-1">What happens next?</p>
                  <ul className="text-blue-100 text-sm space-y-1">
                    <li>✓ Email verified</li>
                    <li>⏳ Awaiting warden approval (typically 1-2 hours)</li>
                    <li>📧 You'll receive an email once approved</li>
                    <li>👤 Role: <span className="font-semibold capitalize">{user?.role}</span></li>
                  </ul>
                </div>
              </div>
            </div>

            <p className="text-slate-400 text-sm mb-6">
              Account Details:<br />
              <span className="text-white font-semibold">{user?.email}</span>
            </p>

            <div className="space-y-3">
              <button
                onClick={() => window.location.reload()}
                className="w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg transition"
              >
                Refresh Status
              </button>
              <button
                onClick={handleLogout}
                className="w-full px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg transition"
              >
                Log Out
              </button>
            </div>
          </div>

          <p className="text-slate-500 text-sm mt-8">
            Contact your park administrator if you don't receive approval within 24 hours.
          </p>
        </div>
      </div>
    </div>
  );
};
