/**
 * Route-Based Geofencing
 * 
 * Ensures vehicles stay on or near designated routes.
 * Alerts when a vehicle deviates too far from the nearest route.
 */

import { point, nearestPointOnLine, lineString, distance } from '@turf/turf';
import type { Feature, LineString } from 'geojson';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Cache for loaded route data
let routeCache: Feature<LineString>[] | null = null;

/**
 * Load route GeoJSON data from filesystem
 * Expects GeoJSON FeatureCollection with LineString features
 */
export function loadRoutes(routeFilePath?: string): Feature<LineString>[] {
  if (routeCache) return routeCache;

  try {
    const filePath = routeFilePath || resolve(__dirname, '../../../frontend/src/data/geoData/majorRoutes.geojson');
    const raw = readFileSync(filePath, 'utf-8');
    const geojson = JSON.parse(raw);
    
    if (geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
      console.warn('⚠️ Route file is not a valid GeoJSON FeatureCollection');
      return [];
    }

    const routes = geojson.features
      .filter((f: { geometry?: { type: string } }) => f.geometry?.type === 'LineString')
      .map((f: { geometry: { coordinates: number[][] } }) => ({
        type: 'Feature' as const,
        properties: {},
        geometry: {
          type: 'LineString' as const,
          coordinates: f.geometry.coordinates
        }
      }));

    routeCache = routes;
    console.log(`✅ Loaded ${routes.length} routes for deviation checking`);
    return routes;
  } catch (err) {
    console.warn('⚠️ Could not load route data:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

/**
 * Check how far a vehicle is from the nearest designated route
 * @returns Distance in meters to nearest route, or -1 if no routes loaded
 */
export function getDistanceToNearestRoute(
  lat: number,
  lng: number,
  routes?: Feature<LineString>[]
): { distance: number; routeIndex: number; nearestPoint: [number, number] } {
  const routeLines = routes || loadRoutes();
  
  if (routeLines.length === 0) {
    return { distance: -1, routeIndex: -1, nearestPoint: [lng, lat] };
  }

  let minDist = Infinity;
  let nearestRouteIdx = -1;
  let nearestPt: [number, number] = [lng, lat];

  const pt = point([lng, lat]);

  for (let i = 0; i < routeLines.length; i++) {
    const line = lineString(routeLines[i].geometry.coordinates);
    const snapped = nearestPointOnLine(line, pt);
    const dist = snapped.properties.dist as number; // distance in km
    const distMeters = dist * 1000;

    if (distMeters < minDist) {
      minDist = distMeters;
      nearestRouteIdx = i;
      nearestPt = snapped.geometry.coordinates as [number, number];
    }
  }

  return {
    distance: Math.round(minDist),
    routeIndex: nearestRouteIdx,
    nearestPoint: nearestPt
  };
}

/**
 * Check if vehicle has deviated too far from designated routes
 * @param maxDeviationMeters - Maximum allowed distance from nearest route (default 200m)
 */
export function checkRouteDeviation(
  lat: number,
  lng: number,
  maxDeviationMeters: number = 200,
  routes?: Feature<LineString>[]
): { isDeviated: boolean; distance: number; nearestRoute: number } {
  const result = getDistanceToNearestRoute(lat, lng, routes);
  
  if (result.distance < 0) {
    // No routes loaded - allow all movement
    return { isDeviated: false, distance: 0, nearestRoute: -1 };
  }

  return {
    isDeviated: result.distance > maxDeviationMeters,
    distance: result.distance,
    nearestRoute: result.routeIndex
  };
}

/**
 * Consecutive route deviation detector
 * Same pattern as geofence breach detector to prevent GPS jitter false positives
 */
export class RouteDeviationDetector {
  private consecutiveDeviateCount = 0;
  private lastState: boolean | null = null;
  private requiredConsecutive: number;
  private cooldownMs: number;
  private lastAlertTime: number = 0;

  constructor(requiredConsecutive: number = 4, cooldownMs: number = 120000) {
    this.requiredConsecutive = requiredConsecutive;
    this.cooldownMs = cooldownMs;
  }

  check(isDeviated: boolean): { shouldAlert: boolean; isConfirmedDeviated: boolean } {
    const now = Date.now();

    if (!isDeviated) {
      this.consecutiveDeviateCount = 0;
      this.lastState = false;
      return { shouldAlert: false, isConfirmedDeviated: false };
    }

    if (this.lastState === false) {
      this.consecutiveDeviateCount = 1;
    } else {
      this.consecutiveDeviateCount++;
    }
    this.lastState = true;

    const isConfirmedDeviated = this.consecutiveDeviateCount >= this.requiredConsecutive;
    const cooldownElapsed = now - this.lastAlertTime > this.cooldownMs;
    const shouldAlert = isConfirmedDeviated && cooldownElapsed;

    if (shouldAlert) {
      this.lastAlertTime = now;
    }

    return { shouldAlert, isConfirmedDeviated };
  }

  reset(): void {
    this.consecutiveDeviateCount = 0;
    this.lastState = null;
    this.lastAlertTime = 0;
  }
}

