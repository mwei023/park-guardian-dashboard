import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { MapPin, AlertCircle, CheckCircle, Mail } from 'lucide-react';

export const VerifyEmailPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { verifyEmail, resendVerificationToken, loading } = useAuth();
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (token.length !== 6) {
      setError('Verification token must be 6 characters');
      return;
    }

    try {
      await verifyEmail(email, token);
      setSuccess(true);
      setTimeout(() => {
        navigate('/pending-approval');
      }, 2000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Verification failed');
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      await resendVerificationToken(email);
      setCountdown(60);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to resend token');
    }
  };

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center px-4">
        <div className="text-center">
          <CheckCircle className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
          <h2 className="text-3xl font-bold text-white mb-2">Email Verified!</h2>
          <p className="text-slate-400">Redirecting to account approval...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-700 px-6 py-4">
        <div className="flex items-center gap-2">
          <MapPin className="w-6 h-6 text-emerald-500" />
          <span className="font-bold text-xl">TerraPath</span>
        </div>
      </header>

      {/* Verification Form */}
      <div className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-slate-800 border border-slate-700 rounded-lg p-8">
            <div className="flex justify-center mb-6">
              <Mail className="w-12 h-12 text-emerald-500" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2 text-center">Verify Email</h2>
            <p className="text-slate-400 mb-6 text-center">
              We've sent a 6-digit code to {email}
            </p>

            {error && (
              <div className="mb-6 p-4 bg-red-900/30 border border-red-700 rounded-lg flex gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                <p className="text-red-200 text-sm">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Verification Code</label>
                <input
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value.toUpperCase())}
                  maxLength={6}
                  placeholder="000000"
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg py-2 px-4 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 text-center text-2xl tracking-widest"
                />
              </div>

              <button
                type="submit"
                disabled={loading || token.length !== 6}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-600 text-white font-semibold py-2 rounded-lg transition"
              >
                {loading ? 'Verifying...' : 'Verify Email'}
              </button>
            </form>

            <p className="text-center text-slate-400 mt-6">
              Didn't receive code?{' '}
              <button
                onClick={handleResend}
                disabled={countdown > 0}
                className="text-emerald-500 hover:text-emerald-400 font-semibold disabled:text-slate-500"
              >
                {countdown > 0 ? `Resend in ${countdown}s` : 'Resend'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
