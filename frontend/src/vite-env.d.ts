/// <reference types="vite/client" />

// frontend/src/vite-env.d.ts
declare module '*.geojson' {
  import { FeatureCollection } from 'geojson';
  const content: FeatureCollection;
  export default content;
}

// For quick demo, allow any in GeoJSON helpers:
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GeoJSONFeature = any