import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Vehicle, Alert, Geofence, DashboardStats, ConnectionStatus, AlertFilter, SOSEvent } from '@/types/dashboard';
import { mockVehicles, mockAlerts, mockGeofences, simulateVehicleMovement, generateRandomAlert } from '@/data/mockData';
import { isPointInBoundary, getDistanceToBoundary } from '@/lib/boundaryUtils';
import { toast } from 'sonner';

const SPEED_LIMIT_KMH = 50; // Park rule: 50 km/h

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
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>(mockAlerts);
  const [geofences] = useState<Geofence[]>(mockGeofences);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [useMockData, setUseMockData] = useState(false); // Default to REAL backend data (MQTT simulator)
  const [alertFilter, setAlertFilter] = useState<AlertFilter>('all');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [sosActive, setSosActive] = useState(false);
  const [sosEvent, setSosEvent] = useState<SOSEvent | null>(null);
  const [backendUrl, setBackendUrl] = useState(
    import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
  );
  const [focusedVehicleId, setFocusedVehicleId] = useState<string | null>(null);
  const mockIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Buffer high-frequency position updates to reduce rerenders
  const pendingVehicleUpdatesRef = useRef<Map<string, Partial<Vehicle>>>(new Map());
  const flushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Clean up flush timer on unmount
  useEffect(() => {
    return () => {
      if (flushTimerRef.current) clearInterval(flushTimerRef.current);
      flushTimerRef.current = null;
    };
  }, []);




  // Switch to mock data on demand
  useEffect(() => {
    if (useMockData && vehicles.length === 0) {
      setVehicles(mockVehicles);
    } else if (!useMockData && vehicles.length > 0 && vehicles[0].id.startsWith('VH')) {
      // Switching from mock to real - clear mock vehicles
      setVehicles([]);
    }
  }, [useMockData, vehicles.length]);

  // Real-time socket.io connection for backend data
  useEffect(() => {
    if (useMockData) return; // Don't connect to socket if using mock data

    try {
      const socket = io(backendUrl, {
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: 5,
      });

      socket.on('connect', () => {
        console.log('🔌 Connected to backend');
        setConnectionStatus('connected');
      });

      socket.on('disconnect', () => {
        console.log('🔌 Disconnected from backend');
        setConnectionStatus('disconnected');
      });

      // Listen for position updates from MQTT simulator (backend broadcasts as 'position_update')
      socket.on(
        'position_update',
        (data: {
          vehicleId: string;
          lat: number;
          lng: number;
          speed: number;
          heading: number;
          proximityWarning?: boolean;
          insideFence?: boolean;
        }) => {
        // Buffer updates; flush at a fixed cadence to avoid rerender storms
        const current = pendingVehicleUpdatesRef.current.get(data.vehicleId) ?? {};
        pendingVehicleUpdatesRef.current.set(data.vehicleId, {
          ...current,
          id: data.vehicleId,
          name: current.name ?? `${data.vehicleId}`,
          lat: data.lat,
          lng: data.lng,
          speed: data.speed,
          heading: data.heading,
          proximityWarning: data.proximityWarning ?? false,
          insideFence: (data.insideFence ?? true) !== false,
          lastUpdate: new Date().toISOString(),
          online: true,
        });

        // Lazily start a single flush timer
        if (!flushTimerRef.current) {
          flushTimerRef.current = setInterval(() => {
            setVehicles(prev => {
              if (pendingVehicleUpdatesRef.current.size === 0) return prev;
              const next = [...prev];
              for (const [vehicleId, patch] of pendingVehicleUpdatesRef.current.entries()) {
                const idx = next.findIndex(v => v.id === vehicleId);
                if (idx === -1) {
                  next.push({
                    id: vehicleId,
                    name: (patch.name as string) ?? `${vehicleId}`,
                    lat: (patch.lat as number) ?? 0,
                    lng: (patch.lng as number) ?? 0,
                    speed: (patch.speed as number) ?? 0,
                    heading: (patch.heading as number) ?? 0,
                    status: 'normal',
                    type: 'normal',
                    speedViolation: false,
                    proximityWarning: (patch.proximityWarning as boolean) ?? false,
                    insideFence: (patch.insideFence as boolean) ?? true,
                    lastUpdate: (patch.lastUpdate as string) ?? new Date().toISOString(),
                    online: (patch.online as boolean) ?? true,
                  });
                } else {
                  next[idx] = {
                    ...next[idx],
                    lat: (patch.lat as number) ?? next[idx].lat,
                    lng: (patch.lng as number) ?? next[idx].lng,
                    speed: (patch.speed as number) ?? next[idx].speed,
                    heading: (patch.heading as number) ?? next[idx].heading,
                    proximityWarning: (patch.proximityWarning as boolean) ?? next[idx].proximityWarning,
                    insideFence: (patch.insideFence as boolean) ?? next[idx].insideFence,
                    lastUpdate: (patch.lastUpdate as string) ?? next[idx].lastUpdate,
                    online: (patch.online as boolean) ?? next[idx].online,
                  };
                }
              }
              pendingVehicleUpdatesRef.current.clear();
              return next;
            });
          }, 250);
        }
      });

      // Also listen for 'position' for backward compatibility
      // Disabled to avoid update storms; we rely on `position_update`.
      // Disabled legacy handler; use `position_update` only.
      socket.off('position');


      // Listen for alerts
      socket.on('alert', (alert: unknown) => {
        setAlerts(prev => [alert as Alert, ...prev]);
        if ((alert as Alert).severity === 'critical') {
          toast.error(`🚨 ${(alert as Alert).vehicleName}: ${(alert as Alert).message}`);
        } else if ((alert as Alert).severity === 'high') {
          toast.warning(`⚠️ ${(alert as Alert).vehicleName}: ${(alert as Alert).message}`);
        } else {
          toast.info(`ℹ️ ${(alert as Alert).vehicleName}: ${(alert as Alert).message}`);
        }
      });


      socket.on('error', (err: unknown) => {
        console.error('❌ Socket error:', err);
        setConnectionStatus('disconnected');
      });

      socketRef.current = socket;

      return () => {
        socket.disconnect();
        socketRef.current = null;
      };
    } catch (err) {
      console.error('❌ Failed to connect to backend:', err);
      setConnectionStatus('disconnected');
    }
  }, [useMockData, backendUrl]);

  // Mock data simulation
  useEffect(() => {
    if (!useMockData) {
      if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);
      return;
    }

    setConnectionStatus('connected');

    mockIntervalRef.current = setInterval(() => {
      // Update vehicles with speed monitoring
      setVehicles(prev => {
        const updated = prev.map(v => {
          if (!v.online) return v;
          
          const vehicleUpdate = simulateVehicleMovement(v);
          
          // ✅ SPEED MONITORING: Check 50 km/h limit
          const speeding = vehicleUpdate.speed > SPEED_LIMIT_KMH;
          if (speeding) {
            vehicleUpdate.status = 'warning';
            vehicleUpdate.speedViolation = true;
            
            // Generate speed alert (only once per violation)
            const existingSpeedAlert = alerts.find(a => 
              a.vehicleId === vehicleUpdate.id && 
              a.type === 'speed' && 
              !a.resolved
            );
            
            if (!existingSpeedAlert && !vehicleUpdate.speedAlertSent) {
              const speedAlert: Alert = {
                id: `speed-${Date.now()}-${vehicleUpdate.id}`,
                vehicleId: vehicleUpdate.id,
                vehicleName: vehicleUpdate.name,
                type: 'speed',
                message: `Speeding: ${vehicleUpdate.speed.toFixed(0)} km/h (limit: ${SPEED_LIMIT_KMH} km/h)`,
                severity: 'high',
                timestamp: new Date().toISOString(),
                acknowledged: false,
                resolved: false,
              };
              setAlerts(a => [speedAlert, ...a]);
              toast.warning(`⚠️ ${vehicleUpdate.name}: Speeding at ${vehicleUpdate.speed.toFixed(0)} km/h`);
              
              vehicleUpdate.speedAlertSent = true;
            }
          } else if (vehicleUpdate.speed <= SPEED_LIMIT_KMH) {
            vehicleUpdate.speedViolation = false;
            vehicleUpdate.speedAlertSent = false;
            if (vehicleUpdate.status === 'warning' && !vehicleUpdate.proximityWarning) {
              vehicleUpdate.status = 'normal';
            }
          }
          
          // Check actual boundary proximity
          const distToBoundary = getDistanceToBoundary(vehicleUpdate.lat, vehicleUpdate.lng);
          const insideBoundary = distToBoundary >= 0;
          vehicleUpdate.insideFence = insideBoundary;
          
          // Proximity warning if within 150m of boundary
          vehicleUpdate.proximityWarning = insideBoundary && distToBoundary < 0.15;
          
          return vehicleUpdate;
        });
        
        return updated;
      });

      // Maybe generate other alerts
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
  }, [vehicles, setSelectedVehicle]);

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