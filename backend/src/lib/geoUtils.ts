/**
 * Geospatial Utilities for Park Guardian
 * 
 * Provides:
 * - Haversine distance calculations
 * - GPS jitter filtering
 * - Coordinate buffering (inner/outer margins)
 * - Position history sliding window
 * - Consecutive breach debouncing
 */

import { point, distance, buffer, booleanPointInPolygon } from '@turf/turf';
import type { Feature, Polygon, Point } from 'geojson';

// Earth's radius in meters
const EARTH_RADIUS = 6371000;

/**
 * Calculate Haversine distance between two coordinates in meters
 */
export function haversineDistance(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS * c;
}

/**
 * Check if a point is inside a polygon with optional buffer meters
 * Buffer > 0 = expanded fence (outer buffer)
 * Buffer < 0 = shrunk fence (inner buffer)
 */
export function isPointInPolygonBuffer(
  lat: number,
  lng: number,
  polygonCoords: [number, number][],
  bufferMeters: number = 0
): boolean {
  if (bufferMeters === 0) {
    const pt = point([lng, lat]);
    const poly: Feature<Polygon> = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'Polygon',
        coordinates: [[...polygonCoords, polygonCoords[0]]]
      }
    };
    return booleanPointInPolygon(pt, poly);
  }

  // Apply buffer using Turf.js
  const poly: Feature<Polygon> = {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [[...polygonCoords, polygonCoords[0]]]
    }
  };

  const buffered = buffer(poly, bufferMeters, { units: 'meters' });
  if (!buffered) return false;

  const pt = point([lng, lat]);
  return booleanPointInPolygon(pt, buffered as Feature<Polygon>);
}

/**
 * Position history buffer for GPS smoothing
 * Keeps last N positions to filter out jitter/noise
 */
export class PositionHistoryBuffer {
  private history: Array<{ lat: number; lng: number; timestamp: number }> = [];
  private maxSize: number;

  constructor(maxSize: number = 5) {
    this.maxSize = maxSize;
  }

  push(lat: number, lng: number, timestamp: number = Date.now()): void {
    this.history.push({ lat, lng, timestamp });
    if (this.history.length > this.maxSize) {
      this.history.shift();
    }
  }

  /**
   * Get filtered position using median filter (removes outliers)
   */
  getFilteredPosition(): { lat: number; lng: number } | null {
    if (this.history.length < 3) {
      return this.history.length > 0 ? this.history[this.history.length - 1] : null;
    }

    // Sort and take median for each coordinate
    const sortedLat = [...this.history].sort((a, b) => a.lat - b.lat);
    const sortedLng = [...this.history].sort((a, b) => a.lng - b.lng);
    const mid = Math.floor(sortedLat.length / 2);

    return {
      lat: sortedLat[mid].lat,
      lng: sortedLng[mid].lng
    };
  }

  /**
   * Calculate median speed from recent positions
   */
  getMedianSpeed(): number {
    if (this.history.length < 2) return 0;

    const speeds: number[] = [];
    for (let i = 1; i < this.history.length; i++) {
      const prev = this.history[i - 1];
      const curr = this.history[i];
      const dist = haversineDistance(prev.lat, prev.lng, curr.lat, curr.lng);
      const timeSec = (curr.timestamp - prev.timestamp) / 1000;
      if (timeSec > 0) {
        speeds.push(dist / timeSec); // m/s
      }
    }

    if (speeds.length === 0) return 0;
    speeds.sort((a, b) => a - b);
    return speeds[Math.floor(speeds.length / 2)];
  }

  getLength(): number {
    return this.history.length;
  }

  clear(): void {
    this.history = [];
  }
}

/**
 * Consecutive breach detector with configurable thresholds
 * Prevents false positives from GPS jitter
 */
export class ConsecutiveBreachDetector {
  private consecutiveOutCount = 0;
  private lastState: boolean | null = null;
  private requiredConsecutive: number;
  private cooldownMs: number;
  private lastAlertTime: number = 0;

  /**
   * @param requiredConsecutive - Number of consecutive "outside" checks before triggering alert (default: 3)
   * @param cooldownMs - Minimum time between alerts to prevent spam (default: 60000 = 1 min)
   */
  constructor(requiredConsecutive: number = 3, cooldownMs: number = 60000) {
    this.requiredConsecutive = requiredConsecutive;
    this.cooldownMs = cooldownMs;
  }

  /**
   * Check if we should trigger a breach alert
   * @param isInside - Current inside check result
   * @returns { shouldAlert, isConfirmedBreach }
   */
  check(isInside: boolean): { shouldAlert: boolean; isConfirmedBreach: boolean } {
    const now = Date.now();
    
    if (isInside) {
      // Reset counter when back inside
      this.consecutiveOutCount = 0;
      this.lastState = true;
      return { shouldAlert: false, isConfirmedBreach: false };
    }

    // Currently outside
    if (this.lastState === true) {
      // Transitioned from inside to outside
      this.consecutiveOutCount = 1;
    } else {
      this.consecutiveOutCount++;
    }
    this.lastState = false;

    const isConfirmedBreach = this.consecutiveOutCount >= this.requiredConsecutive;
    
    // Check cooldown
    const cooldownElapsed = now - this.lastAlertTime > this.cooldownMs;
    const shouldAlert = isConfirmedBreach && cooldownElapsed;

    if (shouldAlert) {
      this.lastAlertTime = now;
    }

    return { shouldAlert, isConfirmedBreach };
  }

  reset(): void {
    this.consecutiveOutCount = 0;
    this.lastState = null;
    this.lastAlertTime = 0;
  }
}

/**
 * Proximity warning detector
 * Warns when vehicle approaches fence boundary
 */
export class ProximityWarningDetector {
  private wasInProximity = false;
  private distanceThreshold: number; // meters before fence

  constructor(distanceThreshold: number = 100) {
    this.distanceThreshold = distanceThreshold;
  }

  /**
   * Check if proximity warning should be triggered
   * @param lat - Current latitude
   * @param lng - Current longitude
   * @param fenceCoords - Fence polygon coordinates
   * @returns { shouldWarn, distanceToFence }
   */
  check(
    lat: number,
    lng: number,
    fenceCoords: [number, number][]
  ): { shouldWarn: boolean; distanceToFence: number } {
    // Check if inside shrunk fence (inner buffer = negative)
    const insideInner = isPointInPolygonBuffer(lat, lng, fenceCoords, -this.distanceThreshold);
    const insideOuter = isPointInPolygonBuffer(lat, lng, fenceCoords, 0);

    // Inside outer but outside inner = in proximity zone
    const inProximity = insideOuter && !insideInner;

    // Trigger warning only on entry to proximity zone
    const shouldWarn = inProximity && !this.wasInProximity;
    this.wasInProximity = inProximity;

    // Estimate distance to fence (approximate)
    let distanceToFence = 0;
    if (inProximity) {
      // Find distance to nearest fence segment
      distanceToFence = distanceToPolygon(lat, lng, fenceCoords);
    }

    return { shouldWarn, distanceToFence };
  }
}

/**
 * Calculate approximate distance from point to polygon boundary
 */
function distanceToPolygon(
  lat: number,
  lng: number,
  polygonCoords: [number, number][]
): number {
  let minDist = Infinity;
  const p = point([lng, lat]);

  for (let i = 0; i < polygonCoords.length - 1; i++) {
    const from = point([polygonCoords[i][0], polygonCoords[i][1]]);
    const to = point([polygonCoords[i + 1][0], polygonCoords[i + 1][1]]);
    const segmentDist = distance(p, to, { units: 'meters' }) as number;
    minDist = Math.min(minDist, segmentDist);
  }

  return minDist === Infinity ? 0 : Math.round(minDist);
}

/**
 * Heading-based breach prediction
 * Predicts if vehicle will breach fence based on current heading and speed
 */
export function predictBreach(
  lat: number,
  lng: number,
  heading: number, // degrees
  speed: number,    // km/h
  fenceCoords: [number, number][],
  predictionSeconds: number = 30
): { willBreach: boolean; predictedDistance: number } {
  if (speed < 1 || heading === undefined) {
    return { willBreach: false, predictedDistance: 0 };
  }

  // Convert speed to m/s
  const speedMs = speed * 1000 / 3600;
  const distance = speedMs * predictionSeconds;

  // Predict future position
  const headingRad = heading * Math.PI / 180;
  const deltaLat = (distance * Math.cos(headingRad)) / EARTH_RADIUS * (180 / Math.PI);
  const deltaLng = (distance * Math.sin(headingRad)) / (EARTH_RADIUS * Math.cos(lat * Math.PI / 180)) * (180 / Math.PI);

  const predictedLat = lat + deltaLat;
  const predictedLng = lng + deltaLng;

  const currentlyInside = isPointInPolygonBuffer(lat, lng, fenceCoords, 0);
  const predictedInside = isPointInPolygonBuffer(predictedLat, predictedLng, fenceCoords, 0);

  return {
    willBreach: currentlyInside && !predictedInside,
    predictedDistance: distance
  };
}

