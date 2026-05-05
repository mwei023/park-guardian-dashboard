import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { MapPin, Settings, LogOut } from 'lucide-react';

export const SystemSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [settings, setSettings] = useState({
    speedLimit: 50,
    breachThreshold: 100,
    mqttBrokerUrl: 'mqtt://127.0.0.1:1883',
    alertEmailRecipients: '',
    proximityDistance: 500
  });
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    // In production, this would save to backend
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <Settings className="w-6 h-6 text-emerald-500" />
          <h1 className="text-2xl font-bold text-white">System Settings</h1>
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
      <div className="max-w-3xl mx-auto px-6 py-8">
        {saved && (
          <div className="mb-6 p-4 bg-emerald-900/30 border border-emerald-700 rounded-lg text-emerald-200">
            ✓ Settings saved successfully
          </div>
        )}

        <div className="bg-slate-800 border border-slate-700 rounded-lg p-8 space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Speed Limit (km/h)</label>
            <input
              type="number"
              value={settings.speedLimit}
              onChange={(e) => setSettings({ ...settings, speedLimit: parseInt(e.target.value) })}
              className="w-full bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
            />
            <p className="text-xs text-slate-500 mt-1">Maximum allowed speed in park</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Breach Threshold (meters)</label>
            <input
              type="number"
              value={settings.breachThreshold}
              onChange={(e) => setSettings({ ...settings, breachThreshold: parseInt(e.target.value) })}
              className="w-full bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
            />
            <p className="text-xs text-slate-500 mt-1">How far outside boundary triggers breach alert</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Proximity Distance (meters)</label>
            <input
              type="number"
              value={settings.proximityDistance}
              onChange={(e) => setSettings({ ...settings, proximityDistance: parseInt(e.target.value) })}
              className="w-full bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
            />
            <p className="text-xs text-slate-500 mt-1">Distance to warn before reaching boundary</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">MQTT Broker URL</label>
            <input
              type="text"
              value={settings.mqttBrokerUrl}
              onChange={(e) => setSettings({ ...settings, mqttBrokerUrl: e.target.value })}
              className="w-full bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white font-mono text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Alert Email Recipients</label>
            <textarea
              value={settings.alertEmailRecipients}
              onChange={(e) => setSettings({ ...settings, alertEmailRecipients: e.target.value })}
              placeholder="email1@example.com, email2@example.com"
              className="w-full bg-slate-700 border border-slate-600 rounded px-4 py-2 text-white"
              rows={3}
            />
          </div>

          <button
            onClick={handleSave}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 rounded-lg transition"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
};
