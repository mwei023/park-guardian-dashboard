import { LatLngTuple } from 'leaflet';
import { PARK_BOUNDARY } from '@/data/parkBoundary';

/**
 * Get park boundary coordinates
 * @returns Array of [lat, lng] tuples for Leaflet
 */
export function getParkBoundaryCoordinates(): LatLngTuple[] {
  return PARK_BOUNDARY;
}

/**
 * Get the bounding box of the park as [SW, NE] coordinates
 * @returns [[south, west], [north, east]]
 */
export function getParkBounds(): [[number, number], [number, number]] {
  const coords = getParkBoundaryCoordinates();
  
  if (coords.length === 0) {
    // Fallback to approximate Maasai Mara bounds
    return [[-1.9, 35.0], [-1.0, 36.0]];
  }

  const lats = coords.map(c => c[0]);
  const lngs = coords.map(c => c[1]);
  
  return [
    [Math.min(...lats), Math.min(...lngs)],
    [Math.max(...lats), Math.max(...lngs)]
  ];
}

/**
 * Get the center of the park
 * @returns [lat, lng] tuple
 */
export function getParkCenter(): LatLngTuple {
  const coords = getParkBoundaryCoordinates();
  
  if (coords.length === 0) {
    return [-1.45, 35.45]; // Fallback Maasai Mara center
  }

  const lats = coords.map(c => c[0]);
  const lngs = coords.map(c => c[1]);
  
  const centerLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const centerLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  
  return [centerLat, centerLng];
}

/**
 * Check if a point is within the park boundary using ray casting algorithm
 * @param lat - Latitude
 * @param lng - Longitude
 * @returns true if point is inside boundary
 */
export function isPointInBoundary(lat: number, lng: number): boolean {
  const coords = getParkBoundaryCoordinates();
  
  if (coords.length < 3) {
    return false;
  }

  // Ray casting algorithm
  let isInside = false;
  let j = coords.length - 1;

  for (let i = 0; i < coords.length; i++) {
    const xi = coords[i][1];
    const yi = coords[i][0];
    const xj = coords[j][1];
    const yj = coords[j][0];

    const intersect = (yi > lng) !== (yj > lng) && lng < (xj - xi) * (lng - yi) / (yj - yi) + xi;
    if (intersect) {
      isInside = !isInside;
    }
    j = i;
  }

  return isInside;
}

/**
 * Get distance from a point to the boundary
 * @param lat - Latitude
 * @param lng - Longitude
 * @returns Distance in kilometers (negative if outside boundary)
 */
export function getDistanceToBoundary(lat: number, lng: number): number {
  const coords = getParkBoundaryCoordinates();
  const R = 6371; // Earth radius in km

  function toRad(deg: number) {
    return deg * Math.PI / 180;
  }

  function distance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  let minDist = Infinity;
  
  for (let i = 0; i < coords.length - 1; i++) {
    const dist = distance(lat, lng, coords[i][0], coords[i][1]);
    minDist = Math.min(minDist, dist);
  }

  // Return negative if outside, positive if inside
  const inside = isPointInBoundary(lat, lng);
  return inside ? minDist : -minDist;
}
