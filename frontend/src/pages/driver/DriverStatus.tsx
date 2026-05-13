import React, { useEffect, useMemo, useState } from 'react';
import { io, Socket } from 'socket.io-client';

import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AlertTriangle, LogOut, MessageSquare, Zap } from 'lucide-react';

import { MapContainer, Marker, Polygon, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { PARK_BOUNDARY } from '../../data/parkBoundary';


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
  const [socketMessageSoundEnabled] = useState(true);

  const socketRef = React.useRef<Socket | null>(null);





  useEffect(() => {
    let cancelled = false;

    // realtime warden→driver messages
    try {
      const socketUrl = `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}`;
      const socket = io(socketUrl, { transports: ['websocket'] });
      socketRef.current = socket;

      socket.on('driver_message', (payload) => {


        // backend emits { ...notification, driverId }
        const currentDriverId = localStorage.getItem('driverId');
        if (currentDriverId && payload?.driverId && String(payload.driverId) !== String(currentDriverId)) return;

        const incoming: DriverMessage = {
          id: String(payload.id),
          title: payload.title,
          message: payload.message,
          timestamp: payload.createdAt || new Date().toISOString(),
          isRead: false,
        };


        setMessages(prev => [incoming, ...prev]);

        if (socketMessageSoundEnabled) {
          try {
            const audio = new Audio('/audio/alert.mp3');
            void audio.play();
          } catch {
            // ignore audio errors (autoplay restrictions)
          }
        }
      });

      socket.on('connect_error', () => {
        // ignore
      });
    } catch {
      // ignore
    }


    const loadInbox = async () => {
      try {
        const token = localStorage.getItem('accessToken');
        const resp = await fetch(`${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/driver-messages`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!cancelled) {
          setMessages(data);
        }
      } catch {
        // ignore
      }
    };

    loadInbox();
    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [socketMessageSoundEnabled]);



  const [holdDuration, setHoldDuration] = useState(0);

  // TODO: connect driver UI to real telemetry (MQTT via DashboardContext)
  // For now, keep simulation fallback until wiring is implemented.
  useEffect(() => {
    // Mock telemetry so the driver screen is screenshot-able
    const interval = setInterval(() => {
      setSpeed(Math.floor(Math.random() * 70) + 20);

      // Flip fence status occasionally
      setInsideBoundary(Math.random() > 0.25);

      // Occasionally inject a mock warden message (if none recently)
      if (Math.random() > 0.6) {
        setMessages(prev => {
          const mock: DriverMessage = {
            id: `mock-${Date.now()}`,
            message: 'Mock: Please slow down and follow instructions from the warden.',
            timestamp: new Date().toISOString(),
            isRead: false,
          };
          return [mock, ...prev].slice(0, 10);
        });
      }
    }, 3000);
    return () => clearInterval(interval);
  }, []);



  // SOS payload: hardware publish to MQTT park/vehicles/{id}/sos
  // Backend listens and emits `alert` + `position_update` with sosActive.
  const [vehicleId] = useState(() => localStorage.getItem('vehicleId') || 'VH-1');

  const postSosFallback = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      await fetch(`${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/sos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ vehicleId }),
      });
    } catch {
      // ignore
    }
  };

  const handleSosPress = async () => {
    setSosPressed(true);
    setHoldDuration(0);

    // If you later connect a hardware bridge in this page, publish there.
    // For now: call REST fallback.
    await postSosFallback();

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

  const speedTier: 'green' | 'amber' | 'red' =
    speed < 40 ? 'green' : speed <= speedLimit ? 'amber' : 'red';

  const speedLabel =
    speedTier === 'green' ? 'OK' : speedTier === 'amber' ? 'Near limit' : 'Over limit';

  const speedPercent = (speed / 80) * 100;

  const parkCenter = useMemo<[number, number]>(() => {
    // PARK_BOUNDARY points are [lat,lng] (see lib/boundaryUtils)
    const lats = PARK_BOUNDARY.map((c: [number, number]) => c[0]);
    const lngs = PARK_BOUNDARY.map((c: [number, number]) => c[1]);
    if (!lats.length || !lngs.length) return [-1.45, 35.45];
    return [
      (Math.min(...lats) + Math.max(...lats)) / 2,
      (Math.min(...lngs) + Math.max(...lngs)) / 2,
    ];
  }, []);

  // Fix Leaflet default marker icons
  const iconDefault = L.Icon.Default.prototype;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (iconDefault as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  });

  // Driver position: use boundary-center as placeholder until telemetry wiring
  const driverPos = parkCenter;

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
            speedTier === 'red' ? 'text-red-500' : speedTier === 'amber' ? 'text-amber-500' : 'text-emerald-500'
          }`}>
            {speed}
          </div>
          <div className="text-slate-400 text-lg">km/h (limit: {speedLimit} km/h)</div>
          <div className={`text-sm font-semibold mt-1 ${
            speedTier === 'red' ? 'text-red-400' : speedTier === 'amber' ? 'text-amber-400' : 'text-emerald-400'
          }`}>
            {speedLabel}
          </div>


          {/* Speed Gauge */}
          <div className="w-64 h-2 bg-slate-700 rounded-full mt-6 overflow-hidden mx-auto">
            <div
              className={`h-full transition ${
                speedTier === 'red'
                  ? 'bg-red-500'
                  : speedTier === 'amber'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(speedPercent, 100)}%` }}
            />

          </div>
        </div>

        {/* Status Indicators */}
        <div className="grid grid-cols-2 gap-6 mb-6 w-full max-w-md">

          {/* Fence Indicator */}
          <div
            className={`p-6 rounded-lg border-2 text-center ${
              insideBoundary
                ? 'border-emerald-500 bg-emerald-900/20'
                : 'border-red-500 bg-red-900/20'
            }`}
          >
            <div
              className={`text-3xl font-extrabold tracking-wide ${insideBoundary ? 'text-emerald-500' : 'text-red-500'} animate-pulse`}
            >
              {insideBoundary ? 'INSIDE' : 'OUTSIDE'}

            </div>
            <div className="text-slate-300 text-xs mt-2">
              Fence status
            </div>
          </div>

          {/* Speed Tier Quick Indicator */}
          <div
            className={`p-6 rounded-lg border-2 text-center ${
              speedTier === 'red'
                ? 'border-red-500 bg-red-900/20'
                : speedTier === 'amber'
                ? 'border-amber-500 bg-amber-900/20'
                : 'border-emerald-500 bg-emerald-900/20'
            }`}
          >
            <div
              className={`text-3xl font-bold ${
                speedTier === 'red'
                  ? 'text-red-500'
                  : speedTier === 'amber'
                  ? 'text-amber-500'
                  : 'text-emerald-500'
              }`}
            >
              {speedTier === 'green' ? '✓' : '⚠'}
            </div>
            <div className="text-slate-300 text-sm mt-2">
              {speedTier === 'red' ? 'Over 50' : speedTier === 'amber' ? '40–50' : 'Below 40'}
            </div>
          </div>
        </div>


        {/* Mini Leaflet Map */}
        <div className="w-full max-w-md mb-6">
          <div className="text-xs font-mono text-slate-400 mb-2">Boundary map</div>
        <div className="h-40 w-full rounded-xl overflow-hidden border border-slate-800">
            <MapContainer center={parkCenter} zoom={12} className="h-full w-full" scrollWheelZoom={false} zoomControl={false}>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />
              <Polygon positions={PARK_BOUNDARY} pathOptions={{ color: insideBoundary ? '#10b981' : '#ef4444', weight: 3, fillOpacity: 0.02, dashArray: '10 6' }} />
              <Marker position={driverPos} />
            </MapContainer>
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
            <h3 className="font-semibold text-white">Warden messages</h3>
          </div>

          <div className="space-y-2">
            {messages.map(msg => (
              <button
                key={msg.id}
                type="button"
                onClick={async () => {
                  // mark read on tap
                  try {
                    const token = localStorage.getItem('accessToken');
                    await fetch(`${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/driver-messages/${msg.id}/read`, {
                      method: 'PATCH',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                      },
                    });
                  } catch {
                    // ignore
                  }

                  setMessages(prev => prev.map(m => (m.id === msg.id ? { ...m, isRead: true } : m)));
                }}
                className={`text-left w-full p-3 rounded-lg border transition ${
                  msg.isRead
                    ? 'bg-blue-900/10 border-blue-700/40 opacity-70'
                    : 'bg-blue-900/20 border-blue-700 hover:bg-blue-900/30'
                }`}
              >
                <p className={`text-white text-sm ${msg.isRead ? 'line-through' : ''}`}>{msg.message}</p>
                <p className="text-slate-500 text-xs mt-1">{msg.timestamp}</p>
              </button>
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
