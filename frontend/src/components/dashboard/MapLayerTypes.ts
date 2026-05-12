export type LayerKey =
  | 'boundary'
  | 'proximity'
  | 'riverBuffers'
  | 'rivers'
  | 'majorRoads'
  | 'minorRoads'
  | 'pois'
  | 'vehicleTrails';

export type LayerState = Record<LayerKey, boolean>;

export const defaultLayers: LayerState = {
  boundary: true,
  proximity: true,
  riverBuffers: true,
  rivers: true,
  majorRoads: true,
  minorRoads: true,
  pois: true,
  vehicleTrails: false,
};

