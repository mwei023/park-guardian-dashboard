import { useEffect, useMemo, useRef, useState } from 'react';
import { 
  MapContainer, 
  TileLayer, 
  Marker, 
  Popup, 
  Polygon, 
  Polyline, 
  Circle,
  useMap 
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useDashboard } from '@/contexts/DashboardContext';
import { relativeTime } from '@/lib/timeUtils';
import { getParkCenter, getParkBounds, isPointInBoundary } from '@/lib/boundaryUtils';
import { PARK_BOUNDARY } from '@/data/parkBoundary';
import { loadGeoData, type LoadedGeoData, type GeoJsonFeature, type GeoJsonFeatureCollection } from '@/data/geoData/accurate';
import { useToast } from '@/components/ui/use-toast';

// Type alias for geometry types
interface GeoJsonLineString {
  type: 'LineString';
  coordinates: Array<[number, number]>;
}

interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: Array<Array<[number, number]>>;
}

interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: Array<Array<Array<[number, number]>>>;
}

// ✅ Maasai Mara constants using actual boundary data
const PARK_CENTER = getParkCenter();
const PARK_BOUNDS = getParkBounds();

// Proximity warning buffer - vehicles near boundary get warning
const PROXIMITY_BUFFER_KM = 0.15; // ~150m

// Geo data will be loaded async below

// Fix Leaflet marker icons
const iconDefault = L.Icon.Default.prototype;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (iconDefault as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function createVehicleIcon(status: string, proximityWarning?: boolean, speedViolation?: boolean) {
  // Determine base style
  let baseCls = status === 'alert' ? 'vehicle-marker-alert' : 
                status === 'warning' ? 'vehicle-marker-warning' : 'vehicle-marker-normal';
  
  // Override for speed violation
  if (speedViolation) {
    baseCls = 'vehicle-marker-warning';
  }
  
  const warningBorder = proximityWarning ? 'border-warning animate-pulse' : 'border-white';
  const speedBorder = speedViolation ? 'border-red-500 animate-pulse' : warningBorder;
  
  return L.divIcon({
    className: '',
    html: `<div class="vehicle-marker ${baseCls} ${speedBorder}" 
             style="width:28px;height:28px;border-radius:50%;border:3px solid ${
               speedViolation ? '#ef4444' : (proximityWarning ? '#f59e0b' : 'white')
             };"></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function MapUpdater({ focusedVehicleId }: { focusedVehicleId: string | null }) {
  const map = useMap();
  const { vehicles } = useDashboard();
  const initializedRef = useRef(false);

  // Fit bounds on initial load
  useEffect(() => {
    if (!initializedRef.current && PARK_BOUNDS) {
      // Fit map to park boundaries with padding
      map.fitBounds(PARK_BOUNDS, { padding: [50, 50], duration: 1 });
      initializedRef.current = true;
    }
  }, [map]);

  // Focus on selected vehicle
  useEffect(() => {
    if (focusedVehicleId) {
      const v = vehicles.find(v => v.id === focusedVehicleId);
      if (v) map.flyTo([v.lat, v.lng], 14, { duration: 1 });
    }
  }, [focusedVehicleId, vehicles, map]);
  return null;
}

// The WGS84 GeoJSON data already stores coordinates in [lng, lat] order (GeoJSON standard)
// Leaflet's Polyline/Polygon expects [lat, lng] order
// So flipCoords converts [lng, lat] -> [lat, lng]
function flipCoords(coords: number[][]): [number, number][] {
  return coords.map(c => [c[1], c[0]] as [number, number]);
}

function GeoJsonLineLayer({ 
  data, 
  color, 
  weight = 2, 
  label 
}: { 
  data: GeoJsonFeatureCollection; 
  color: string; 
  weight?: number; 
  label: string;
}) {
  if (!data?.features?.length) return null;
  
  return (
    <>
      {data.features.map((feature: GeoJsonFeature, idx: number) => {
        const geom = feature.geometry as GeoJsonLineString;
        if (geom?.type === 'LineString' && Array.isArray(geom.coordinates)) {
          const coords = flipCoords(geom.coordinates);
          return (
            <Polyline
              key={`${label}-${idx}`}
              positions={coords}
              pathOptions={{ color, weight, opacity: 0.8 }}
            >
              <Popup>
                <div className="text-xs font-mono text-gray-900">
                  {label}: {String((feature.properties as Record<string, unknown>)?.name || `#${idx + 1}`)}
                </div>
              </Popup>
            </Polyline>
          );
        }
        return null;
      })}
    </>
  );
}

function GeoJsonPolygonLayer({ 
  data, 
  color, 
  fillOpacity = 0.15, 
  label 
}: { 
  data: GeoJsonFeatureCollection; 
  color: string; 
  fillOpacity?: number; 
  label: string;
}) {
  if (!data?.features?.length) return null;
  
  return (
    <>
      {data.features.map((feature: GeoJsonFeature, idx: number) => {
        const geom = feature.geometry as GeoJsonPolygon | GeoJsonMultiPolygon;
        if (!geom?.coordinates) return null;
        
        const isMulti = geom.type === 'MultiPolygon';
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const polygons = isMulti ? (geom as any).coordinates : [geom.coordinates];
        
        return polygons.map((polygon: Array<Array<[number, number]>>, polyIdx: number) => {
          const ring = polygon[0];
          if (!Array.isArray(ring)) return null;
          
          const positions = flipCoords(ring);
          return (
            <Polygon
              key={`${label}-${idx}-${polyIdx}`}
              positions={positions}
              pathOptions={{
                color,
                weight: 1,
                fillOpacity,
                dashArray: '4 2',
              }}
            >
              <Popup>
                <div className="text-xs font-mono text-gray-900">
                  {label}: {String((feature.properties as Record<string, unknown>)?.name || `#${idx + 1}`)}
                </div>
              </Popup>
            </Polygon>
          );
        });
      })}
    </>
  );
}

function LegendLine({ color, label, style = 'solid' }: { color: string; label: string; style?: 'solid' | 'dashed' }) {
  return (
    <div className="flex items-center gap-2">
      <div 
        className={`w-6 h-0.5 rounded ${style === 'dashed' ? 'border-dashed border-t-2' : ''}`} 
        style={{ 
          backgroundColor: style === 'solid' ? color : undefined, 
          borderColor: style === 'dashed' ? color : undefined,
          borderTopWidth: style === 'dashed' ? '2px' : undefined
        }}
      />
      <span className="text-[11px] text-foreground">{label}</span>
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
      <span className="font-mono text-xs">{value}</span>
    </div>
  );
}

function shrinkPolygon(polygon: Array<[number, number]>, bufferDeg: number): Array<[number, number]> {
  const centerLat = polygon.reduce((sum, p) => sum + p[0], 0) / polygon.length;
  const centerLng = polygon.reduce((sum, p) => sum + p[1], 0) / polygon.length;
  
  return polygon.map(([lat, lng]) => [
    lat + (centerLat - lat) * bufferDeg,
    lng + (centerLng - lng) * bufferDeg
  ] as [number, number]);
}

export function LiveMap() {
  const { vehicles, setSelectedVehicle, selectedVehicle, focusedVehicleId } = useDashboard();
  const [geoData, setGeoData] = useState<LoadedGeoData | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    loadGeoData()
      .then((data) => {
        setGeoData(data);
      })
      .catch((error) => {
        console.error('Failed to load geo data:', error);
        toast({
          title: "Map Data Error",
          description: "Could not load geographic data. Map features disabled.",
          variant: "destructive",
        });
      });
  }, []);
  
  const proximityPolygon = useMemo(() => 
    shrinkPolygon(PARK_BOUNDARY as Array<[number, number]>, PROXIMITY_BUFFER_KM / 111), // 150m / 111km per degree = ~0.00135 degrees
  []);

  // Geo data logging moved to loadGeoData()

  if (!geoData) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-900 text-white">
        <div className="text-lg">Loading map data...</div>
      </div>
    );
  }

  return (
    <div className="flex-1 relative">
      <MapContainer 
        center={PARK_CENTER} 
        zoom={10} 
        className="h-full w-full"
        zoomControl={true}
      >
        <TileLayer 
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap'
        />
        
        <MapUpdater focusedVehicleId={focusedVehicleId} />
        
        {/* 🔴 Proximity warning zone (inner buffer - yellow fill) */}
        <Polygon 
          positions={proximityPolygon} 
          pathOptions={{ 
            color: '#f59e0b',        
            weight: 2,               
            fillColor: '#fbbf24',
            fillOpacity: 0.08,       
            dashArray: '8 4'        
          }} 
        />
        
        {/* 🚧 Park boundary - HIGH VISIBILITY */}
        <Polygon 
          positions={PARK_BOUNDARY} 
          pathOptions={{ 
            color: '#ef4444',
            weight: 4,               
            fillOpacity: 0.02,       
            dashArray: '12 6'        
          }} 
        />
        
{/* 🟡 River buffers - YELLOW for maximum visibility */}
        <GeoJsonPolygonLayer 
          data={geoData!.waterPolygons} 
          color="#FFD700" 
          fillOpacity={0.5} 
          label="River Buffer" 
        />
        
        {/* 🌊 Rivers - CYAN for maximum visibility */}
        <GeoJsonLineLayer 
          data={geoData!.waterLines} 
          color="#00FFFF" 
          weight={5} 
          label="River" 
        />
        
        {/* 🟢 Major Routes - RED for maximum visibility */}
        <GeoJsonLineLayer 
          data={geoData!.majorRoads} 
          color="#FF0000" 
          weight={6} 
          label="Major Route" 
        />
        
        {/* ⚪ Minor Routes - ORANGE for maximum visibility */}
        <GeoJsonLineLayer 
          data={geoData!.minorRoads} 
          color="#FF6600" 
          weight={4} 
          label="Minor Route" 
        />
        
        {/* 🚗 Vehicle markers */}
        {/* 🚗 Vehicle markers */}
        {vehicles.map((v) => (
          <Marker 
            key={v.id} 
            position={[v.lat, v.lng]} 
            icon={createVehicleIcon(v.status, v.proximityWarning, v.speedViolation)}
            eventHandlers={{ click: () => setSelectedVehicle(v) }}
          >
            <Popup>
              <div className="text-xs space-y-1 min-w-[160px] text-gray-900">
                <div className="font-bold">{v.name}</div>
                <div>ID: {v.id}</div>
                
                {/* ✅ Speed with violation highlight */}
                <div className="flex items-center gap-2">
                  <span>Speed:</span>
                  <span className={`font-bold ${v.speedViolation ? 'text-red-600 animate-pulse' : 
                                  v.speed > 50 ? 'text-amber-600' : 'text-green-600'}`}>
                    {v.speed.toFixed(0)} km/h
                  </span>
                  {v.speedViolation && <span className="text-[10px] text-red-600">⚠️ OVER LIMIT</span>}
                </div>
                
                <div>Status: <span className={v.status === 'alert' ? 'text-red-600 font-bold' : 'text-green-600'}>{v.status.toUpperCase()}</span></div>
                {v.proximityWarning && (
                  <div className="text-amber-600 font-bold animate-pulse">⚠️ NEAR BOUNDARY</div>
                )}
                {v.insideFence === false && (
                  <div className="text-red-600 font-bold animate-pulse">🚨 OUTSIDE FENCE</div>
                )}
                <div>Updated: {relativeTime(v.lastUpdate)}</div>
              </div>
            </Popup>
            
            {/* Proximity warning circle */}
            {v.proximityWarning && (
              <Circle
                center={[v.lat, v.lng]}
                radius={150}
                pathOptions={{
                  color: '#f59e0b',
                  fillColor: '#fbbf24',
                  fillOpacity: 0.2,
                  weight: 1,
                  dashArray: '4 4'
                }}
              />
            )}
          </Marker>
        ))}
      </MapContainer>

{/* 📋 Legend */}
      <div className="absolute bottom-4 left-4 bg-card/90 backdrop-blur border border-border rounded-lg p-3 z-[1000] max-w-xs shadow-lg">
        <div className="text-[10px] font-mono text-muted-foreground mb-2 uppercase tracking-wide">Vehicle Status</div>
        <div className="space-y-1.5 mb-3 pb-3 border-b border-border/50">
          <LegendItem color="bg-primary" label="Normal" />
          <LegendItem color="bg-warning" label="Warning" />
          <LegendItem color="bg-destructive animate-pulse" label="Alert" />
          <LegendItem color="border-2 border-warning bg-transparent" label="Near Boundary" />
        </div>
        <div className="text-[10px] font-mono text-muted-foreground mb-2 uppercase tracking-wide">Geographic Features</div>
        <div className="space-y-1.5">
          <LegendLine color="#fbbf24" label="Proximity Zone" style="dashed" />
          <LegendLine color="#ef4444" label="Park Boundary" style="dashed" />
          <LegendLine color="#FFD700" label="River Buffer" style="dashed" />
          <LegendLine color="#00FFFF" label="River" />
          <LegendLine color="#FF0000" label="Major Routes" />
          <LegendLine color="#FF6600" label="Minor Routes" />
        </div>
      </div>

      {/* 🔧 Data Status Debug Panel */}
      <div className="absolute top-4 right-4 bg-card/90 backdrop-blur border border-border rounded-lg p-3 z-[1000] text-xs font-mono shadow-lg max-w-xs">
        <div className="text-[10px] font-bold text-muted-foreground mb-2">GeoJSON Data Status</div>
        <div className={`text-[10px] ${geoData.majorRoads.features?.length ? 'text-green-600' : 'text-red-600'}`}>
          Major Routes: {geoData.majorRoads.features?.length || 0} features
        </div>
        <div className={`text-[10px] ${geoData.minorRoads.features?.length ? 'text-green-600' : 'text-red-600'}`}>
          Minor Routes: {geoData.minorRoads.features?.length || 0} features
        </div>
        <div className={`text-[10px] ${geoData.waterLines.features?.length ? 'text-green-600' : 'text-red-600'}`}>
          River: {geoData.waterLines.features?.length || 0} features
        </div>
        <div className={`text-[10px] ${geoData.waterPolygons.features?.length ? 'text-green-600' : 'text-red-600'}`}>
          River Buffer: {geoData.waterPolygons.features?.length || 0} features
        </div>
      </div>

      {/* 🎯 Selected vehicle detail */}
      {selectedVehicle && (
        <div className="absolute top-4 left-4 bg-card/95 backdrop-blur border border-border rounded-lg p-4 z-[1000] min-w-[220px] shadow-xl">
          <div className="flex justify-between items-start mb-3">
            <div>
              <div className="font-bold text-sm">{selectedVehicle.name}</div>
              <div className="text-[10px] font-mono text-muted-foreground">{selectedVehicle.id}</div>
            </div>
            <button onClick={() => setSelectedVehicle(null)} className="text-muted-foreground hover:text-foreground text-xs transition-colors">✕</button>
          </div>
          <div className="space-y-1.5 text-xs">
            <DetailRow label="Speed" value={`${selectedVehicle.speed} km/h`} />
            <DetailRow label="Status" value={selectedVehicle.status.toUpperCase()} />
            <DetailRow label="Position" value={`${selectedVehicle.lat.toFixed(4)}, ${selectedVehicle.lng.toFixed(4)}`} />
            {selectedVehicle.proximityWarning && (
              <div className="text-amber-600 font-bold text-xs mt-1">⚠️ Approaching boundary!</div>
            )}
            {selectedVehicle.insideFence === false && (
              <div className="text-red-600 font-bold text-xs mt-1">🚨 Outside designated area!</div>
            )}
            <DetailRow label="Updated" value={relativeTime(selectedVehicle.lastUpdate)} />
          </div>
        </div>
      )}
    </div>
  );
}
