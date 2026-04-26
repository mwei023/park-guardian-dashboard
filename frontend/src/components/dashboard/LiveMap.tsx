import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polygon, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useDashboard } from '@/contexts/DashboardContext';
import { relativeTime } from '@/lib/timeUtils';
import { PARK_BOUNDS } from '@/data/mockData';
import { GeoData } from '@/data/geoData';

function createVehicleIcon(status: string) {
  const cls = status === 'alert' ? 'vehicle-marker-alert' : status === 'warning' ? 'vehicle-marker-warning' : 'vehicle-marker-normal';
  return L.divIcon({
    className: '',
    html: `<div class="vehicle-marker ${cls}" style="width:28px;height:28px;">●</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function MapUpdater({ focusedVehicleId }: { focusedVehicleId: string | null }) {
  const map = useMap();
  const { vehicles } = useDashboard();

  useEffect(() => {
    if (focusedVehicleId) {
      const v = vehicles.find(v => v.id === focusedVehicleId);
      if (v) map.flyTo([v.lat, v.lng], 14, { duration: 1 });
    }
  }, [focusedVehicleId, vehicles, map]);

  return null;
}

// Component to render LineString features (routes and rivers)
function GeoJsonLineLayer({ 
  data, 
  color, 
  weight = 2, 
  label 
}: { 
  data: any; 
  color: string; 
  weight?: number; 
  label: string;
}) {
  if (!data?.features) return null;
  
  return (
    <>
      {data.features.map((feature: any, idx: number) => {
        if (feature.geometry.type === 'LineString') {
          const coords = feature.geometry.coordinates.map((c: number[]) => [c[1], c[0]] as [number, number]);
          return (
            <Polyline
              key={`${label}-${idx}`}
              positions={coords}
              pathOptions={{ color, weight, opacity: 0.7 }}
            >
              <Popup>
                <div className="text-xs font-mono">{label} {idx + 1}</div>
              </Popup>
            </Polyline>
          );
        }
        return null;
      })}
    </>
  );
}

// Component to render MultiPolygon features (river buffers)
function GeoJsonPolygonLayer({ 
  data, 
  color, 
  fillOpacity = 0.15, 
  label 
}: { 
  data: any; 
  color: string; 
  fillOpacity?: number; 
  label: string;
}) {
  if (!data?.features) return null;
  
  return (
    <>
      {data.features.map((feature: any, idx: number) => {
        if (feature.geometry.type === 'MultiPolygon') {
          return feature.geometry.coordinates.map((polygon: number[][][], polygonIdx: number) => {
            const positions = polygon[0].map((c: number[]) => [c[1], c[0]] as [number, number]);
            return (
              <Polygon
                key={`${label}-${idx}-${polygonIdx}`}
                positions={positions}
                pathOptions={{
                  color,
                  weight: 1,
                  fillOpacity,
                  dashArray: '4 2',
                }}
              >
                <Popup>
                  <div className="text-xs font-mono">
                    {label} - {feature.properties?.name || `Feature ${idx + 1}`}
                  </div>
                </Popup>
              </Polygon>
            );
          });
        }
        return null;
      })}
    </>
  );
}

export function LiveMap() {
  const { vehicles, geofences, setSelectedVehicle, selectedVehicle, focusedVehicleId } = useDashboard();

  return (
    <div className="flex-1 relative">
      <MapContainer
        center={[PARK_BOUNDS.lat, PARK_BOUNDS.lng]}
        zoom={12}
        className="h-full w-full z-0"
        zoomControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://carto.com/">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        />
        
        {/* Geographic Features */}
        <GeoJsonPolygonLayer data={GeoData.riverBuffer} color="#3b82f6" fillOpacity={0.12} label="River Buffer" />
        <GeoJsonLineLayer data={GeoData.river} color="#06b6d4" weight={3} label="River" />
        <GeoJsonLineLayer data={GeoData.majorRoutes} color="#f59e0b" weight={2} label="Major Routes" />
        <GeoJsonLineLayer data={GeoData.minorRoutes} color="#8b5cf6" weight={1} label="Minor Routes" />
        
        <MapUpdater focusedVehicleId={focusedVehicleId} />

        {geofences.map(gf => (
          <Polygon
            key={gf.id}
            positions={gf.coordinates.map(c => [c[0], c[1]] as [number, number])}
            pathOptions={{
              color: gf.color || '#10b981',
              weight: 2,
              fillOpacity: 0.08,
              dashArray: '8 4',
            }}
          >
            <Popup>
              <div className="text-xs font-mono">{gf.name}</div>
            </Popup>
          </Polygon>
        ))}

        {vehicles.map(v => (
          <Marker
            key={v.id}
            position={[v.lat, v.lng]}
            icon={createVehicleIcon(v.status)}
            eventHandlers={{ click: () => setSelectedVehicle(v) }}
          >
            <Popup>
              <div className="text-xs space-y-1 min-w-[140px]" style={{ color: '#1a1a2e' }}>
                <div className="font-bold">{v.name}</div>
                <div>ID: {v.id}</div>
                <div>Speed: {v.speed} km/h</div>
                <div>Driver: {v.driver || 'N/A'}</div>
                <div>Updated: {relativeTime(v.lastUpdate)}</div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-card/90 backdrop-blur border border-border rounded-lg p-3 z-[1000] max-w-xs">
        <div className="text-[10px] font-mono text-muted-foreground mb-2">VEHICLE STATUS</div>
        <div className="space-y-1.5 mb-3 pb-3 border-b border-border/50">
          <LegendItem color="bg-primary" label="Normal" />
          <LegendItem color="bg-warning" label="Warning" />
          <LegendItem color="bg-destructive" label="Alert" />
        </div>
        <div className="text-[10px] font-mono text-muted-foreground mb-2">GEOGRAPHIC FEATURES</div>
        <div className="space-y-1.5">
          <LegendLine color="#3b82f6" label="River Buffer" style="dashed" />
          <LegendLine color="#06b6d4" label="River" />
          <LegendLine color="#f59e0b" label="Major Routes" />
          <LegendLine color="#8b5cf6" label="Minor Routes" />
        </div>
      </div>

      {/* Selected vehicle detail */}
      {selectedVehicle && (
        <div className="absolute top-4 left-4 bg-card/95 backdrop-blur border border-border rounded-lg p-4 z-[1000] min-w-[220px]">
          <div className="flex justify-between items-start mb-3">
            <div>
              <div className="font-bold text-sm">{selectedVehicle.name}</div>
              <div className="text-[10px] font-mono text-muted-foreground">{selectedVehicle.id} · {selectedVehicle.type}</div>
            </div>
            <button onClick={() => setSelectedVehicle(null)} className="text-muted-foreground hover:text-foreground text-xs">✕</button>
          </div>
          <div className="space-y-1.5 text-xs">
            <DetailRow label="Driver" value={selectedVehicle.driver || 'N/A'} />
            <DetailRow label="Speed" value={`${selectedVehicle.speed} km/h`} />
            <DetailRow label="Status" value={selectedVehicle.status} />
            <DetailRow label="Position" value={`${selectedVehicle.lat.toFixed(4)}, ${selectedVehicle.lng.toFixed(4)}`} />
            <DetailRow label="Updated" value={relativeTime(selectedVehicle.lastUpdate)} />
          </div>
        </div>
      )}
    </div>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className={`w-2.5 h-2.5 rounded-full ${color}`} />
      <span className="text-[11px] text-foreground">{label}</span>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
