import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polygon } from 'react-leaflet';
import { Icon, LatLngTuple } from 'leaflet';
import io from 'socket.io-client';
import 'leaflet/dist/leaflet.css';

// Fix for default marker icons in Leaflet with Vite
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const defaultIcon = new Icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});

const PARK_BOUNDARY: LatLngTuple[] = [
  [-1.0, 35.0],     // NW corner
  [-1.0, 36.0],     // NE corner
  [-1.9, 36.0],     // SE corner
  [-1.9, 35.0],     // SW corner
  [-1.0, 35.0]      // Close polygon
];

interface Vehicle {
  id: string;
  lat: number;
  lng: number;
  speed: number;
  heading: number;
  lastUpdate: string;
}

interface Alert {
  vehicleId: string;
  message: string;
  timestamp: string;
}

// Get backend URL from environment or use default
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';
const socket = io(BACKEND_URL);

function App() {
  const [vehicles, setVehicles] = useState<Map<string, Vehicle>>(new Map());
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    socket.on('position_update', (data: Vehicle) => {
      setVehicles(prev => {
        const newMap = new Map(prev);
        newMap.set(data.vehicleId, {
          id: data.vehicleId,
          lat: data.lat,
          lng: data.lng,
          speed: data.speed,
          heading: data.heading,
          lastUpdate: new Date().toISOString()
        });
        return newMap;
      });
    });

    socket.on('alert', (alert: Alert) => {
      setAlerts(prev => [alert, ...prev].slice(0, 10));
      // Play a beep sound (optional)
      new Audio('/beep.mp3').play().catch(e => console.log('no audio'));
    });

    return () => {
      socket.off('position_update');
      socket.off('alert');
    };
  }, []);

  return (
    <div style={{ display: 'flex', height: '100vh' }}>
      {/* Sidebar with alerts */}
      <div style={{ width: '300px', background: '#1e1e2f', color: 'white', padding: '1rem', overflowY: 'auto' }}>
        <h2>🚨 Live Alerts</h2>
        {alerts.length === 0 && <p>No alerts</p>}
        {alerts.map((a, i) => (
          <div key={i} style={{ background: '#ff4444', margin: '0.5rem 0', padding: '0.5rem', borderRadius: '4px' }}>
            <strong>{a.vehicleId}</strong><br />
            {a.message}<br />
            <small>{new Date(a.timestamp).toLocaleTimeString()}</small>
          </div>
        ))}
      </div>

      {/* Map */}
      <div style={{ flex: 1 }}>
        <MapContainer center={[-1.45, 35.45]} zoom={11} bounds={[[-1.9, 35.0], [-1.0, 36.0]]} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          {/* Park boundary - RED for high visibility */}
          <Polygon 
            positions={PARK_BOUNDARY} 
            color="#dc2626" 
            weight={3} 
            fillOpacity={0.08}
            dashArray="5 5"
          />
          {/* Park entrance/exit gates */}
          {[
            { name: 'Sekenani Gate', lat: -1.80, lng: 35.30, type: 'entrance' },
            { name: 'Talek Gate', lat: -1.58, lng: 35.65, type: 'entrance' },
            { name: 'Oloololo Gate', lat: -1.95, lng: 35.45, type: 'exit' },
            { name: 'Keekorok Gate', lat: -1.22, lng: 35.90, type: 'entrance' }
          ].map((gate) => (
            <Marker 
              key={gate.name} 
              position={[gate.lat, gate.lng]}
              icon={new Icon({
                iconUrl: gate.type === 'entrance' 
                  ? 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiMyMmM1NWUiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS13aWR0aD0iMiIvPjwvc3ZnPg==' 
                  : 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNlZjQ0NDQiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS13aWR0aD0iMiIvPjwvc3ZnPg==',
                shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
                iconSize: [24, 24],
                iconAnchor: [12, 12],
                popupAnchor: [0, -12]
              })}
            >
              <Popup>
                <b>{gate.name}</b><br />
                Type: {gate.type === 'entrance' ? '🟢 Entrance' : '🔴 Exit'}<br />
                Coordinates: {gate.lat.toFixed(4)}, {gate.lng.toFixed(4)}
              </Popup>
            </Marker>
          ))}
          {Array.from(vehicles.values()).map(vehicle => (
            <Marker key={vehicle.id} position={[vehicle.lat, vehicle.lng]} icon={defaultIcon}>
              <Popup>
                <b>{vehicle.id}</b><br />
                Speed: {vehicle.speed.toFixed(1)} km/h<br />
                Last update: {new Date(vehicle.lastUpdate).toLocaleTimeString()}
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}

export default App;