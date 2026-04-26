import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { Vehicle, Alert, Geofence, DashboardStats, ConnectionStatus, AlertFilter, SOSEvent } from '@/types/dashboard';
import { mockVehicles, mockAlerts, mockGeofences, simulateVehicleMovement, generateRandomAlert } from '@/data/mockData';
import { toast } from 'sonner';

interface DashboardContextType {
  vehicles: Vehicle[];
  alerts: Alert[];
  geofences: Geofence[];
  stats: DashboardStats;
  connectionStatus: ConnectionStatus;
  useMockData: boolean;
  setUseMockData: (v: boolean) => void;
  alertFilter: AlertFilter;
  setAlertFilter: (f: AlertFilter) => void;
  selectedVehicle: Vehicle | null;
  setSelectedVehicle: (v: Vehicle | null) => void;
  acknowledgeAlert: (id: string) => void;
  triggerSOS: (event: SOSEvent) => void;
  sosActive: boolean;
  sosEvent: SOSEvent | null;
  dismissSOS: () => void;
  backendUrl: string;
  setBackendUrl: (url: string) => void;
  focusVehicle: (id: string) => void;
  focusedVehicleId: string | null;
}

const DashboardContext = createContext<DashboardContextType | null>(null);

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>(mockVehicles);
  const [alerts, setAlerts] = useState<Alert[]>(mockAlerts);
  const [geofences] = useState<Geofence[]>(mockGeofences);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [useMockData, setUseMockData] = useState(true);
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [sosActive, setSosActive] = useState(false);
  const [sosEvent, setSosEvent] = useState<SOSEvent | null>(null);
  const [backendUrl, setBackendUrl] = useState('ws://localhost:3001');
  const [focusedVehicleId, setFocusedVehicleId] = useState<string | null>(null);
  const mockIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Mock data simulation
  useEffect(() => {
    if (!useMockData) {
      if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);
      return;
    }

    setConnectionStatus('connected');

    mockIntervalRef.current = setInterval(() => {
      // Update vehicles
      setVehicles(prev => prev.map(v => v.online ? simulateVehicleMovement(v) : v));

      // Maybe generate alert
      setVehicles(prev => {
        const newAlert = generateRandomAlert(prev);
        if (newAlert) {
          setAlerts(a => [newAlert, ...a]);
          if (newAlert.severity === 'critical') {
            toast.error(`🚨 ${newAlert.vehicleName}: ${newAlert.message}`);
          } else {
            toast.warning(`⚠️ ${newAlert.vehicleName}: ${newAlert.message}`);
          }
        }
        return prev;
      });
    }, 3000);

    return () => {
      if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);
    };
  }, [useMockData]);

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true } : a));
    toast.success('Alert acknowledged');
  }, []);

  const triggerSOS = useCallback((event: SOSEvent) => {
    setSosActive(true);
    setSosEvent(event);
    const sosAlert: Alert = {
      id: `SOS-${Date.now()}`,
      vehicleId: event.vehicleId,
      vehicleName: event.vehicleName,
      type: 'sos',
      message: event.message || 'SOS Emergency triggered',
      severity: 'critical',
      timestamp: event.timestamp,
      acknowledged: false,
      resolved: false,
    };
    setAlerts(prev => [sosAlert, ...prev]);
    toast.error('🆘 SOS ALERT TRIGGERED', { duration: 10000 });
  }, []);

  const dismissSOS = useCallback(() => {
    setSosActive(false);
    setSosEvent(null);
  }, []);

  const focusVehicle = useCallback((id: string) => {
    setFocusedVehicleId(id);
    const v = vehicles.find(v => v.id === id);
    if (v) setSelectedVehicle(v);
  }, [vehicles]);

  const stats: DashboardStats = {
    totalVehicles: vehicles.length,
    onlineVehicles: vehicles.filter(v => v.online).length,
    activeAlerts: alerts.filter(a => !a.resolved).length,
    avgResponseTime: 4.2,
    lastSystemUpdate: new Date().toISOString(),
  };

  return (
    <DashboardContext.Provider value={{
      vehicles, alerts, geofences, stats, connectionStatus,
      useMockData, setUseMockData, alertFilter, setAlertFilter,
      selectedVehicle, setSelectedVehicle, acknowledgeAlert,
      triggerSOS, sosActive, sosEvent, dismissSOS,
      backendUrl, setBackendUrl, focusVehicle, focusedVehicleId,
    }}>
      {children}
    </DashboardContext.Provider>
  );
}
