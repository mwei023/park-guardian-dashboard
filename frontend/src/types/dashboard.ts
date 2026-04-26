export type VehicleStatus = 'normal' | 'warning' | 'alert';
export type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting';
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low';
export type AlertFilter = 'all' | 'active' | 'resolved';

export interface Vehicle {
  id: string;
  name: string;
  status: VehicleStatus;
  lat: number;
  lng: number;
  speed: number;
  heading: number;
  lastUpdate: string;
  online: boolean;
  driver?: string;
  type: string;
}

export interface Alert {
  id: string;
  vehicleId: string;
  vehicleName: string;
  type: 'warning' | 'sos' | 'geofence' | 'speed' | 'maintenance';
  message: string;
  severity: AlertSeverity;
  timestamp: string;
  acknowledged: boolean;
  resolved: boolean;
}

export interface Geofence {
  id: string;
  name: string;
  coordinates: [number, number][];
  color?: string;
}

export interface DashboardStats {
  totalVehicles: number;
  onlineVehicles: number;
  activeAlerts: number;
  avgResponseTime: number;
  lastSystemUpdate: string;
}

export interface SOSEvent {
  vehicleId: string;
  vehicleName: string;
  lat: number;
  lng: number;
  timestamp: string;
  message?: string;
}
