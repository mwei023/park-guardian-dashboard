export type VehicleStatus = 'normal' | 'warning' | 'alert';
export type ConnectionStatus = 'connected' | 'disconnected' | 'reconnecting';
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low';
export type AlertFilter = 'all' | 'active' | 'resolved';
export type AlertType = 'warning' | 'sos' | 'geofence' | 'speed' | 'maintenance' | 'geofence_breach' | 'proximity_warning' | 'route_deviation';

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
  insideFence?: boolean;
  proximityWarning?: boolean;
  speedViolation?: boolean;
  speedAlertSent?: boolean;
}

export interface Alert {
  id: string;
  vehicleId: string;
  vehicleName: string;
  type: AlertType;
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
  fenceType?: 'boundary' | 'restricted' | 'patrol_zone' | 'buffer';
  bufferMeters?: number;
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
