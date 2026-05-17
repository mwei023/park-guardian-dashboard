import L, { GeoJSON as LeafletGeoJSON } from 'leaflet';

// Simple cache so we don't recreate Leaflet vector layers on every React render/toggle.
// We key by a stable string per layer + color + weight.

type GeoJsonLike = GeoJSON.FeatureCollection<GeoJSON.Geometry> | Record<string, unknown>;

type CacheKey = string;

const lineLayers = new Map<CacheKey, L.Layer>();
const polygonLayers = new Map<CacheKey, L.Layer>();

export function getOrCreateLineLayer(
  key: string,
  geojson: GeoJsonLike,
  opts: {
    color: string;
    weight: number;
    opacity?: number;
    dashArray?: string;
  }
): L.Layer {
  const existing = lineLayers.get(key);
  if (existing) return existing;

  // Leaflet supports GeoJSON directly, but we still need to ensure coordinates order.
  // Your dataset is GeoJSON [lng, lat], which Leaflet expects.
  const layer = (L.geoJSON as any)(geojson, {
    style: () => ({
      color: opts.color,
      weight: opts.weight,
      opacity: opts.opacity ?? 0.8,
      dashArray: opts.dashArray,
    }),
    pointToLayer: () => null,
    onEachFeature: undefined,
  }) as LeafletGeoJSON;

  lineLayers.set(key, layer);
  return layer;
}

export function getOrCreatePolygonLayer(
  key: string,
  geojson: GeoJsonLike,
  opts: {
    color: string;
    weight: number;
    fillOpacity?: number;
    dashArray?: string;
  }
): L.Layer {
  const existing = polygonLayers.get(key);
  if (existing) return existing;

  const layer = (L.geoJSON as any)(geojson, {
    style: () => ({
      color: opts.color,
      weight: opts.weight,
      fillOpacity: opts.fillOpacity ?? 0.15,
      dashArray: opts.dashArray,
    }),
    pointToLayer: () => null,
    onEachFeature: undefined,
  }) as LeafletGeoJSON;

  polygonLayers.set(key, layer);
  return layer;
}

export function setLayerVisible(layer: L.Layer | undefined, visible: boolean) {
  if (!layer) return;
  const anyLayer = layer as unknown as { setStyle?: (fn: (s: unknown) => unknown) => void; options?: unknown; setOpacity?: (v: number) => void; };
  // For most vector layers, Leaflet supports add/remove. But we may be reusing layers;
  // visibility via opacity is safest when add/remove is handled by caller.
  if (typeof anyLayer.setStyle === 'function' && anyLayer.options) {
    anyLayer.setStyle((s: unknown) => {
      const prev = (s as { opacity?: number; fillOpacity?: number }) ?? {};
      return {
        ...(s as Record<string, unknown>),
        opacity: visible ? (prev.opacity ?? 1) : 0,
        fillOpacity: visible ? (prev.fillOpacity ?? 0.15) : 0,
      };
    });
  } else if (typeof anyLayer.setOpacity === 'function') {
    anyLayer.setOpacity(visible ? 1 : 0);
  }
}

