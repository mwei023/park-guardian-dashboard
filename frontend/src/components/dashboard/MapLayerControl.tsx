import { useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { useDashboard } from '@/contexts/DashboardContext';
import { Button } from '@/components/ui/button';

type LayerKey =
  | 'boundary'
  | 'proximity'
  | 'riverBuffers'
  | 'rivers'
  | 'majorRoads'
  | 'minorRoads'
  | 'pois'
  | 'poiCamps'
  | 'poiGates'
  | 'poiFuel'
  | 'poiRangers'
  | 'poiViewpoints'
  | 'vehicleTrails';


export type LayerState = Record<LayerKey, boolean>;


const defaultLayers: LayerState = {
  boundary: true,
  proximity: true,
  riverBuffers: true,
  rivers: true,
  majorRoads: true,
  minorRoads: true,
  // Back-compat layer (old behavior: all PoIs)
  pois: false,

  // New split PoI layers
  poiCamps: true,
  poiGates: true,
  poiFuel: true,
  poiRangers: true,
  poiViewpoints: true,

  vehicleTrails: false,
};



/**
 * Frontend-only UI toggle panel for map layers.
 *
 * Note: The actual layer rendering is controlled by props passed into <LiveMap />.
 */
export function MapLayerControl({ onChange }: { onChange: (layers: LayerState) => void }) {
  const [open, setOpen] = useState(true);
  const [layers, setLayers] = useState<LayerState>(defaultLayers);

  const dirtyCount = useMemo(() => {
    let n = 0;
    (Object.keys(defaultLayers) as LayerKey[]).forEach((k) => {
      if (defaultLayers[k] !== layers[k]) n += 1;
    });
    return n;
  }, [layers]);

  const apply = () => onChange(layers);
  const reset = () => {
    const next = { ...defaultLayers };
    setLayers(next);
    onChange(next);
  };

  return (
    <div className="absolute top-16 left-4 z-[1300]">
      {open ? (
        <div className="bg-card/90 backdrop-blur border border-border rounded-lg p-3 shadow-lg w-72">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              <div className="text-[12px] font-semibold">Map Layers</div>
              {dirtyCount > 0 ? (
                <div className="text-[10px] text-muted-foreground">({dirtyCount} changed)</div>
              ) : null}
            </div>
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setOpen(false)}>
              Hide
            </Button>
          </div>

          <div className="space-y-2">
            {(Object.keys(layers) as LayerKey[]).map((key) => {
              const label: Record<LayerKey, string> = {
                boundary: 'Boundary',
                proximity: 'Proximity zone (150m)',
                riverBuffers: 'River buffers',
                rivers: 'Rivers',
                majorRoads: 'Major routes',
                minorRoads: 'Minor routes',
                pois: 'POIs (legacy)',
                poiCamps: 'Camps',
                poiGates: 'Gates',
                poiFuel: 'Fuel stations',
                poiRangers: 'Ranger stations',
                poiViewpoints: 'Viewpoints',
                vehicleTrails: 'Vehicle trails (future)',
              };


              return (
                <label key={key} className="flex items-center justify-between text-[12px]">
                  <span className="text-muted-foreground">{label[key]}</span>
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setLayers((prev) => ({ ...prev, [key]: checked }));
                    }}
                  />
                </label>
              );
            })}
          </div>

          <div className="flex gap-2 mt-3">
            <Button size="sm" variant="outline" className="flex-1" onClick={reset}>
              Reset
            </Button>
            <Button size="sm" className="flex-1" onClick={apply}>
              Apply
            </Button>
          </div>
        </div>
      ) : (
        <button
          className="bg-card/90 backdrop-blur border border-border rounded-lg p-2 shadow-lg"
          onClick={() => setOpen(true)}
          title="Show map layers"
        >
          <Layers className="h-4 w-4 text-primary" />
        </button>
      )}
    </div>
  );
}

