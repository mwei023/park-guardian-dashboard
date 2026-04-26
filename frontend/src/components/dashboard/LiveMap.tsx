// frontend/src/components/dashboard/LiveMap.tsx
import { useEffect } from 'react';
import { 
  MapContainer, 
  TileLayer, 
  Marker, 
  Popup, 
  Polygon, 
  Polyline, 
  useMap 
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useDashboard } from '@/contexts/DashboardContext';
import { relativeTime } from '@/lib/timeUtils';
import GeoData from '@/data/geoData';

// Types for GeoJSON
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

interface GeoJsonFeature {
  type: 'Feature';
  geometry: GeoJsonLineString | GeoJsonPolygon | GeoJsonMultiPolygon;
  properties?: Record<string, unknown>;
}

interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

// ✅ Maasai Mara constants
const PARK_CENTER: [number, number] = [-1.5, 35.2]; // [lat, lng]
const PARK_BOUNDS: [number, number][] = [
  [-1.9, 35.0], [-1.9, 36.0], [-1.0, 36.0], [-1.0, 35.0], [-1.9, 35.0]
];

// ✅ GeoJSON data imports
const majorRoutes = (GeoData.majorRoutes || { features: [] }) as GeoJsonFeatureCollection;
const minorRoutes = (GeoData.minorRoutes || { features: [] }) as GeoJsonFeatureCollection;
const riverData = (GeoData.river || { features: [] }) as GeoJsonFeatureCollection;
const riverBuffer = (GeoData.riverBuffer || { features: [] }) as GeoJsonFeatureCollection;

// Fix Leaflet marker icons
const iconDefault = L.Icon.Default.prototype;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (iconDefault as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function createVehicleIcon(status: string) {
  const cls = status === 'alert' ? 'vehicle-marker-alert' : 
              status === 'warning' ? 'vehicle-marker-warning' : 'vehicle-marker-normal';
  return L.divIcon({
    className: '',
    html: `<div class="vehicle-marker ${cls}" style="width:28px;height:28px;border-radius:50%;border:3px solid white;"></div>`,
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

// ✅ Helper: Convert GeoJSON [lng, lat] → Leaflet [lat, lng]
function flipCoords(coords: number[][]): [number, number][] {
  return coords.map(c => [c[1], c[0]] as [number, number]);
}

// ✅ Helper: Render LineString features (rivers, routes)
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
                  {label}: {(feature.properties as Record<string, unknown>)?.name || `#${idx + 1}`}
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

// ✅ Helper: Render Polygon/MultiPolygon features (river buffers)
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
          // MultiPolygon: [[[ [lng,lat]... ]]], Polygon: [[ [lng,lat]... ]]
          const ring = polygon[0]; // outer ring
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
                  {label}: {(feature.properties as Record<string, unknown>)?.name || `#${idx + 1}`}
                </div>
              </Popup>
            </Polygon>
          );
        });
      })}
    </>
  );
}

// ✅ Legend helpers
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

export function LiveMap() {
  const { vehicles, setSelectedVehicle, selectedVehicle, focusedVehicleId } = useDashboard();
  
  // ✅ Debug: Log GeoJSON load status
  useEffect(() => {
    console.log('🗺️ LiveMap loaded');
    console.log('🌊 River features:', riverData?.features?.length || 0);
    console.log('🟡 Buffer features:', riverBuffer?.features?.length || 0);
    if (riverData?.features?.[0]?.geometry?.coordinates?.[0]) {
      console.log('📍 First river coord (GeoJSON [lng,lat]):', riverData.features[0].geometry.coordinates[0]);
    }
  }, []);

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
        
        {/* 🚧 Park boundary - HIGH VISIBILITY */}
        <Polygon 
          positions={PARK_BOUNDS} 
          pathOptions={{ 
            color: '#f59e0b',        // Amber - stands out on green OSM
            weight: 4,               // Extra thick
            fillOpacity: 0.03,       // Very subtle fill
            dashArray: '12 6'        // Dashed = "boundary" visual cue
          }} 
        />
        
        {/* 🟡 River buffers (alert zones) - render first for layering */}
        <GeoJsonPolygonLayer 
          data={riverBuffer} 
          color="#f59e0b" 
          fillOpacity={0.15} 
          label="River Buffer" 
        />
        
        {/* 🌊 Rivers - blue lines */}
        <GeoJsonLineLayer 
          data={riverData} 
          color="#3b82f6" 
          weight={3} 
          label="River" 
        />
        
        {/* 🟢 Major Routes */}
        <GeoJsonLineLayer 
          data={majorRoutes} 
          color="#22c55e" 
          weight={4} 
          label="Major Route" 
        />
        
        {/* ⚪ Minor Routes */}
        <GeoJsonLineLayer 
          data={minorRoutes} 
          color="#94a3b8" 
          weight={2} 
          label="Minor Route" 
        />
        
        {/* 🚗 Vehicle markers */}
        {vehicles.map((v) => (
          <Marker 
            key={v.id} 
            position={[v.lat, v.lng]} 
            icon={createVehicleIcon(v.status)}
            eventHandlers={{ click: () => setSelectedVehicle(v) }}
          >
            <Popup>
              <div className="text-xs space-y-1 min-w-[140px] text-gray-900">
                <div className="font-bold">{v.name}</div>
                <div>ID: {v.id}</div>
                <div>Speed: {v.speed} km/h</div>
                <div>Status: <span className={v.status === 'alert' ? 'text-red-600 font-bold' : 'text-green-600'}>{v.status.toUpperCase()}</span></div>
                <div>Updated: {relativeTime(v.lastUpdate)}</div>
              </div>
            </Popup>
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
        </div>
        <div className="text-[10px] font-mono text-muted-foreground mb-2 uppercase tracking-wide">Geographic Features</div>
        <div className="space-y-1.5">
          <LegendLine color="#f59e0b" label="River Buffer" style="dashed" />
          <LegendLine color="#3b82f6" label="River" />
          <LegendLine color="#22c55e" label="Major Routes" />
          <LegendLine color="#94a3b8" label="Minor Routes" style="dashed" />
          <LegendLine color="#f59e0b" label="Park Boundary" style="dashed" />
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
            <DetailRow label="Updated" value={relativeTime(selectedVehicle.lastUpdate)} />
          </div>
        </div>
      )}
    </div>
  );
}