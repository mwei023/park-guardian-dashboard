import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polygon } from 'react-leaflet';
import { Icon } from 'leaflet';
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

const PARK_BOUNDARY = [
  [36.8219, -1.2921],
  [36.8250, -1.2900],
  [36.8240, -1.2850],
  [36.8200, -1.2870],
  [36.8219, -1.2921]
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

const socket = io('http://localhost:3001');

function App() {
  const [vehicles, setVehicles] = useState<Map<string, Vehicle>>(new Map());
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    socket.on('position_update', (data: any) => {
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
        <MapContainer center={[-1.2885, 36.8225]} zoom={15} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="&copy; OpenStreetMap contributors"
          />
          <Polygon positions={PARK_BOUNDARY} color="blue" weight={2} fillOpacity={0.2} />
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