import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Shield, Zap, Users } from 'lucide-react';

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white">
      {/* Header */}
      <header className="border-b border-slate-700">
        <div className="max-w-7xl mx-auto px-4 py-6 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <img
              src="/logo_circular_512.png"
              alt="TerraPath Logo"
              className="w-10 h-10 object-contain"
            />
            <h1 className="text-3xl font-bold">TerraPath</h1>
          </div>

          <div className="flex gap-4">
            <button
              onClick={() => navigate('/login')}
              className="px-6 py-2 text-slate-300 hover:text-white transition"
            >
              Log In
            </button>

            <button
              onClick={() => navigate('/register')}
              className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 rounded-lg transition font-semibold"
            >
              Sign Up
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 py-20 text-center">
        <h2 className="text-5xl font-bold mb-6">
          Military-Grade Park Guardian Dashboard
        </h2>

        <p className="text-xl text-slate-400 mb-8 max-w-3xl mx-auto">
          Real-time vehicle tracking, geofencing, and emergency response for protected areas.
          Keep your park safe with precision technology.
        </p>

        <button
          onClick={() => navigate('/register')}
          className="px-8 py-4 bg-emerald-600 hover:bg-emerald-700 rounded-lg text-lg font-semibold transition"
        >
          Get Started Now
        </button>
      </section>

      {/* Features */}
      <section className="bg-slate-800/50 py-20">
        <div className="max-w-7xl mx-auto px-4">
          <h3 className="text-3xl font-bold text-center mb-12">
            Powerful Features
          </h3>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="p-6 border border-slate-700 rounded-lg hover:border-emerald-500 transition">
              <Zap className="w-12 h-12 text-emerald-500 mb-4" />

              <h4 className="font-bold mb-2">
                Real-Time Tracking
              </h4>

              <p className="text-slate-400">
                Live vehicle positions with sub-meter accuracy via MQTT
              </p>
            </div>

            <div className="p-6 border border-slate-700 rounded-lg hover:border-emerald-500 transition">
              <Shield className="w-12 h-12 text-emerald-500 mb-4" />

              <h4 className="font-bold mb-2">
                Smart Geofencing
              </h4>

              <p className="text-slate-400">
                Automatic alerts when vehicles breach protected zones
              </p>
            </div>

            <div className="p-6 border border-slate-700 rounded-lg hover:border-emerald-500 transition">
              <Users className="w-12 h-12 text-emerald-500 mb-4" />

              <h4 className="font-bold mb-2">
                Role-Based Access
              </h4>

              <p className="text-slate-400">
                Rangers, wardens, drivers, and admins with specific permissions
              </p>
            </div>

            <div className="p-6 border border-slate-700 rounded-lg hover:border-emerald-500 transition">
              <MapPin className="w-12 h-12 text-emerald-500 mb-4" />

              <h4 className="font-bold mb-2">
                Emergency Response
              </h4>

              <p className="text-slate-400">
                SOS button and instant driver notifications
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-700 text-center py-6 text-slate-400">
        <p>&copy; 2026 TerraPath. Park Guardian Technology.</p>
      </footer>
    </div>
  );
};