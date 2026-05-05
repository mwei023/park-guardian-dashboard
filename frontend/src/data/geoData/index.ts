// GeoData module - provides compatibility for any code importing from @/data/geoData

// Define types locally to avoid Rollup export issues with interface/type exports
export type GeoJsonFeature = {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry: {
    type: 'LineString' | 'Polygon' | 'MultiPolygon' | 'Point';
    coordinates: number[] | number[][] | number[][][] | number[][][][];
  };
};

export type GeoJsonFeatureCollection = {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
};

// Load GeoJSON data with code splitting - use this instead of static imports
export { loadGeoData, type LoadedGeoData } from './accurate';

// Default export with legacy compatibility (will be null until loaded)
export default {
  boundary: null,
  majorRoutes: null,
  minorRoutes: null,
  river: null,
  riverBuffer: null,
};
