import { useEffect, useMemo, useRef } from 'react';
import { useMap } from 'react-leaflet';
import type { LayerState } from '@/components/dashboard/MapLayerControl';
import type { LoadedGeoData, GeoJsonFeatureCollection } from '@/data/geoData/accurate';
import { getOrCreateLineLayer, getOrCreatePolygonLayer } from './leafletGeoLayerCache';
import type L from 'leaflet';

type LineOpts = {
  color: string;
  weight: number;
  opacity?: number;
};

type PolygonOpts = {
  color: string;
  weight: number;
  fillOpacity?: number;
};

export function LeafletGeoLayer({
  mapKey,
  kind,
  data,
  visible,
  lineOpts,
  polygonOpts,
}: {
  mapKey: string;
  kind: 'line' | 'polygon';
  data: GeoJSON.FeatureCollection<GeoJSON.Geometry> | Record<string, unknown>;
  visible: boolean;
  lineOpts?: LineOpts;
  polygonOpts?: PolygonOpts;
}) {
  const map = useMap();
  const layerRef = useRef<L.Layer | null>(null);

  const layer = useMemo(() => {
    if (kind === 'line') {
      if (!lineOpts) throw new Error('lineOpts required');
      return getOrCreateLineLayer(
        `line:${mapKey}:${lineOpts.color}:${lineOpts.weight}:${lineOpts.opacity ?? ''}`,
        data,
        {
          color: lineOpts.color,
          weight: lineOpts.weight,
          opacity: lineOpts.opacity,
        }
      );
    }

    if (!polygonOpts) throw new Error('polygonOpts required');
    return getOrCreatePolygonLayer(
      `poly:${mapKey}:${polygonOpts.color}:${polygonOpts.weight}:${polygonOpts.fillOpacity ?? ''}`,
      data,
      {
        color: polygonOpts.color,
        weight: polygonOpts.weight,
        fillOpacity: polygonOpts.fillOpacity,
      }
    );
  }, [kind, mapKey, data, lineOpts, polygonOpts]);

  useEffect(() => {
    // Add/remove layer when toggling visibility.
    // This avoids remounting thousands of polylines via React.
    if (visible) {
      if (!layerRef.current) layerRef.current = layer;
      // Ensure layer is on the map
      if (!(layerRef.current as unknown as { _map?: unknown })._map) {
        layerRef.current?.addTo(map);
      }
    } else {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
      }
    }

    return () => {
      // When component unmounts, ensure cleanup.
      if (layerRef.current) map.removeLayer(layerRef.current);
    };
  }, [visible, map, layer]);

  return null;
}

