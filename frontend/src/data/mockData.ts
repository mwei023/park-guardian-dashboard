import { Vehicle, Alert, Geofence } from '@/types/dashboard';

// ✅ Maasai Mara National Reserve (Kenya) - consistent with backend
const PARK_CENTER = { lat: -1.45, lng: 35.45 };

// Park entrance and exit gates
export interface ParkGate {
  id: string;
  name: string;
  lat: number;
  lng: number;
  type: 'entrance' | 'exit';
  region: string;
}

export const parkGates: ParkGate[] = [
  { id: 'G_SEKENANI', name: 'Sekenani Gate', lat: -1.80, lng: 35.30, type: 'entrance', region: 'South' },
  { id: 'G_TALEK', name: 'Talek Gate', lat: -1.58, lng: 35.65, type: 'entrance', region: 'East' },
  { id: 'G_OLOOLOLO', name: 'Oloololo Gate', lat: -1.95, lng: 35.45, type: 'exit', region: 'Southwest' },
  { id: 'G_KEEKOROK', name: 'Keekorok Gate', lat: -1.22, lng: 35.90, type: 'entrance', region: 'Northeast' },
];

export const mockVehicles: Vehicle[] = [
  { id: 'V001', name: 'Ranger Alpha', status: 'normal', lat: -1.51, lng: 35.19, speed: 35, heading: 90, lastUpdate: new Date().toISOString(), online: true, driver: 'John M.', type: 'Jeep' },
  { id: 'V002', name: 'Patrol Bravo', status: 'normal', lat: -1.48, lng: 35.22, speed: 20, heading: 180, lastUpdate: new Date().toISOString(), online: true, driver: 'Sarah K.', type: 'Truck' },
  { id: 'V003', name: 'Scout Charlie', status: 'warning', lat: -1.55, lng: 35.17, speed: 0, heading: 0, lastUpdate: new Date(Date.now() - 300000).toISOString(), online: true, driver: 'Mike R.', type: 'ATV' },
  { id: 'V004', name: 'Unit Delta', status: 'normal', lat: -1.45, lng: 35.25, speed: 45, heading: 270, lastUpdate: new Date().toISOString(), online: true, driver: 'Lisa T.', type: 'Jeep' },
  { id: 'V005', name: 'Rescue Echo', status: 'alert', lat: -1.58, lng: 35.21, speed: 0, heading: 45, lastUpdate: new Date().toISOString(), online: true, driver: 'David W.', type: 'Ambulance' },
  { id: 'V006', name: 'Patrol Fox', status: 'normal', lat: -1.42, lng: 35.18, speed: 28, heading: 135, lastUpdate: new Date().toISOString(), online: false, driver: 'Emma S.', type: 'Jeep' },
  { id: 'V007', name: 'Tracker Golf', status: 'normal', lat: -1.53, lng: 35.26, speed: 15, heading: 315, lastUpdate: new Date().toISOString(), online: true, driver: 'Chris L.', type: 'ATV' },
  { id: 'V008', name: 'Supply Hotel', status: 'normal', lat: -1.46, lng: 35.14, speed: 40, heading: 60, lastUpdate: new Date(Date.now() - 600000).toISOString(), online: false, driver: 'Amy B.', type: 'Truck' },
];

export const mockAlerts: Alert[] = [
  { id: 'A001', vehicleId: 'V005', vehicleName: 'Rescue Echo', type: 'sos', message: 'Emergency SOS triggered - vehicle stopped in restricted zone', severity: 'critical', timestamp: new Date(Date.now() - 120000).toISOString(), acknowledged: false, resolved: false },
  { id: 'A002', vehicleId: 'V003', vehicleName: 'Scout Charlie', type: 'maintenance', message: 'Low fuel warning - 15% remaining', severity: 'high', timestamp: new Date(Date.now() - 300000).toISOString(), acknowledged: false, resolved: false },
  { id: 'A003', vehicleId: 'V004', vehicleName: 'Unit Delta', type: 'speed', message: 'Speed limit exceeded: 45 km/h in 30 km/h zone', severity: 'medium', timestamp: new Date(Date.now() - 600000).toISOString(), acknowledged: true, resolved: false },
  { id: 'A004', vehicleId: 'V002', vehicleName: 'Patrol Bravo', type: 'geofence', message: 'Approaching geofence boundary - Northern Sector', severity: 'low', timestamp: new Date(Date.now() - 900000).toISOString(), acknowledged: true, resolved: true },
  { id: 'A005', vehicleId: 'V001', vehicleName: 'Ranger Alpha', type: 'warning', message: 'Unusual route deviation detected', severity: 'medium', timestamp: new Date(Date.now() - 1800000).toISOString(), acknowledged: false, resolved: false },
];

export const mockGeofences: Geofence[] = [
  {
    id: 'G001', name: 'Northern Patrol Zone',
    coordinates: [[-1.40, 35.12], [-1.40, 35.32], [-1.55, 35.32], [-1.55, 35.12]],
  },
  {
    id: 'G002', name: 'Southern Reserve',
    coordinates: [[-1.53, 35.14], [-1.53, 35.28], [-1.70, 35.28], [-1.70, 35.14]],
  },
  {
    id: 'G003', name: 'Restricted Wildlife Area',
    coordinates: [[-1.47, 35.18], [-1.47, 35.25], [-1.60, 35.25], [-1.60, 35.18]],
    color: '#ef4444',
  },
];

export const PARK_BOUNDS = PARK_CENTER;

// Simulate movement
export function simulateVehicleMovement(vehicle: Vehicle): Vehicle {
  const jitter = () => (Math.random() - 0.5) * 0.002;
  const speedJitter = Math.floor((Math.random() - 0.5) * 10);
  return {
    ...vehicle,
    lat: vehicle.lat + jitter(),
    lng: vehicle.lng + jitter(),
    speed: Math.max(0, Math.min(80, vehicle.speed + speedJitter)),
    lastUpdate: new Date().toISOString(),
  };
}

let alertCounter = 6;
const alertMessages = [
  { type: 'speed' as const, message: 'Speed limit exceeded in patrol zone', severity: 'medium' as const },
  { type: 'geofence' as const, message: 'Vehicle exited designated area', severity: 'high' as const },
  { type: 'warning' as const, message: 'Engine temperature above normal', severity: 'medium' as const },
  { type: 'maintenance' as const, message: 'Scheduled maintenance overdue', severity: 'low' as const },
];

export function generateRandomAlert(vehicles: Vehicle[]): Alert | null {
  if (Math.random() > 0.3) return null;
  const onlineVehicles = vehicles.filter(v => v.online);
  if (onlineVehicles.length === 0) return null;
  const vehicle = onlineVehicles[Math.floor(Math.random() * onlineVehicles.length)];
  const template = alertMessages[Math.floor(Math.random() * alertMessages.length)];
  return {
    id: `A${String(alertCounter++).padStart(3, '0')}`,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    ...template,
    timestamp: new Date().toISOString(),
    acknowledged: false,
    resolved: false,
  };
}
