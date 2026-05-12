import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AlertTriangle, LogOut, MessageSquare, Zap } from 'lucide-react';

type DriverMessage = {
  id: string;
  title?: string;
  message: string;
  timestamp: string;
  isRead?: boolean;
};

export const DriverStatusPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [speed, setSpeed] = useState(42);
  const [speedLimit, setSpeedLimit] = useState(50);
  const [insideBoundary, setInsideBoundary] = useState(true);
  const [sosPressed, setSosPressed] = useState(false);
  const [messages, setMessages] = useState<DriverMessage[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadInbox = async () => {
      try {
        // AuthContext configures axios baseURL; keep it simple for now.
        const token = localStorage.getItem('accessToken');
        const resp = await fetch(`${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/driver-messages`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!cancelled) setMessages(data);
      } catch {
        // ignore
      }
    };
    loadInbox();
    return () => {
      cancelled = true;
    };
  }, []);

  const [holdDuration, setHoldDuration] = useState(0);

  // Simulate speed changes
  useEffect(() => {
    const interval = setInterval(() => {
      setSpeed(Math.floor(Math.random() * 70) + 20);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSosPress = () => {
    setSosPressed(true);
    setHoldDuration(0);
    setTimeout(() => setSosPressed(false), 3000);
  };

  const handleSosHold = () => {
    const interval = setInterval(() => {
      setHoldDuration(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          handleSosPress();
          return 0;
        }
        return prev + 2;
      });
    }, 30);
  };

  const speedStatus = speed > speedLimit ? 'warning' : 'normal';
  const speedPercent = (speed / 80) * 100;

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Minimal Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-4 py-3 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-emerald-500" />
          <span className="font-bold text-white">Driver Mode</span>
        </div>
        <button
          onClick={() => { logout(); navigate('/login'); }}
          className="p-2 text-slate-400 hover:text-white"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      {/* Main Display */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        {/* Speed Display - Large and Prominent */}
        <div className="text-center mb-12">
          <div className={`text-9xl font-bold font-mono mb-4 transition ${
            speedStatus === 'warning' ? 'text-red-500' : 'text-emerald-500'
          }`}>
            {speed}
          </div>
          <div className="text-slate-400 text-lg">km/h (limit: {speedLimit} km/h)</div>

          {/* Speed Gauge */}
          <div className="w-64 h-2 bg-slate-700 rounded-full mt-6 overflow-hidden mx-auto">
            <div
              className={`h-full transition ${speedStatus === 'warning' ? 'bg-red-500' : 'bg-emerald-500'}`}
              style={{ width: `${Math.min(speedPercent, 100)}%` }}
            />
          </div>
        </div>

        {/* Status Indicators */}
        <div className="grid grid-cols-2 gap-6 mb-12 w-full max-w-md">
          {/* Boundary Status */}
          <div className={`p-6 rounded-lg border-2 text-center ${
            insideBoundary
              ? 'border-emerald-500 bg-emerald-900/20'
              : 'border-red-500 bg-red-900/20'
          }`}>
            <div className={`text-3xl font-bold ${insideBoundary ? 'text-emerald-500' : 'text-red-500'}`}>
              {insideBoundary ? '✓' : '⚠'}
            </div>
            <div className="text-slate-300 text-sm mt-2">
              {insideBoundary ? 'Inside Boundary' : 'Outside Boundary'}
            </div>
          </div>

          {/* Speed Status */}
          <div className={`p-6 rounded-lg border-2 text-center ${
            speedStatus === 'warning'
              ? 'border-red-500 bg-red-900/20'
              : 'border-emerald-500 bg-emerald-900/20'
          }`}>
            <div className={`text-3xl font-bold ${speedStatus === 'warning' ? 'text-red-500' : 'text-emerald-500'}`}>
              {speedStatus === 'warning' ? '⚠' : '✓'}
            </div>
            <div className="text-slate-300 text-sm mt-2">
              {speedStatus === 'warning' ? 'Speeding' : 'Normal'}
            </div>
          </div>
        </div>

        {/* SOS Button */}
        <div className="mb-12 w-full max-w-md">
          <button
            onMouseDown={handleSosHold}
            onTouchStart={handleSosHold}


            onMouseUp={() => setHoldDuration(0)}
            onTouchEnd={() => setHoldDuration(0)}
            className={`w-full h-32 rounded-full font-bold text-lg transition transform ${
              sosPressed
                ? 'bg-red-600 scale-95 text-white'
                : holdDuration > 0
                ? `bg-red-${Math.min(Math.floor(holdDuration / 10) * 100 + 500, 900)} scale-105 text-white`
                : 'bg-red-500 hover:bg-red-600 text-white hover:scale-110'
            }`}
          >
            <div className="flex flex-col items-center justify-center h-full">
              <AlertTriangle className="w-8 h-8 mb-2" />
              {sosPressed ? 'SOS SENT!' : holdDuration > 0 ? `HOLD... ${Math.floor(holdDuration)}%` : 'SOS\nHOLD TO SEND'}
            </div>
          </button>
          <p className="text-xs text-slate-500 mt-2 text-center">Hold button for 3 seconds to trigger emergency</p>
        </div>

        {/* Messages Panel */}
        {messages.length > 0 && (
          <div className="w-full max-w-md">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-white">Recent Messages</h3>
            </div>
            <div className="space-y-2">
              {messages.map(msg => (
                <div
                  key={msg.id}
                  className="p-3 bg-blue-900/20 border border-blue-700 rounded-lg"
                >
                  <p className="text-white text-sm">{msg.message}</p>
                  <p className="text-slate-500 text-xs mt-1">{msg.timestamp}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="bg-slate-800 border-t border-slate-700 px-4 py-3 text-center text-slate-400 text-xs">
        Connected • Last signal: 2 seconds ago
      </footer>
    </div>
  );
};
