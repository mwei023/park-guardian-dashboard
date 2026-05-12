// backend/src/mqtt.ts
import mqtt from 'mqtt';

import { Pool } from 'pg';
import { Server } from 'socket.io';

type Tile38Like = {
  call: (...args: any[]) => Promise<any>;
};

import {
  PositionHistoryBuffer,
  ConsecutiveBreachDetector,
  ProximityWarningDetector,
  predictBreach,
  isPointInPolygonBuffer,
} from './lib/geoUtils';
import {
  checkRouteDeviation,
  RouteDeviationDetector,
  loadRoutes,
} from './lib/routeGeofence';

interface MqttMessage {
  lat: number;
  lng: number;
  speed: number;
  heading: number;
  timestamp: string;
}

// Configuration
const GPS_JITTER_BUFFER_SIZE = 5;
const CONSECUTIVE_BREACH_THRESHOLD = 3;
const BREACH_COOLDOWN_MS = 60000;
const PROXIMITY_WARNING_DISTANCE = 150; // meters
const ROUTE_DEVIATION_THRESHOLD = 200; // meters
const GPS_ERROR_MARGIN = 30; // meters buffer for GPS inaccuracy
const SPEED_LIMIT_KMH = 50; // Speed limit for park vehicles

// Per-vehicle state tracking
interface VehicleGeofenceState {
  positionBuffer: PositionHistoryBuffer;
  breachDetector: ConsecutiveBreachDetector;
  proximityDetector: ProximityWarningDetector;
  routeDeviationDetector: RouteDeviationDetector;
  lastFenceCheck: boolean | null;
  isInRestrictedZone: boolean;
}

const vehicleStates = new Map<string, VehicleGeofenceState>();

// Park boundary coordinates (will be overridden by PostGIS geofences if available)
let PARK_BOUNDARY: [number, number][] = [
  [35.0, -1.9], [36.0, -1.9], [36.0, -1.0], [35.0, -1.0], [35.0, -1.9]
];

// Cached route data
let cachedRoutes: ReturnType<typeof loadRoutes> | null = null;


/**
 * Initialize MQTT client and handlers for vehicle location tracking
 */
export function initMqttClient(
  broker: string,
  tile38: Tile38Like | null | undefined,

  db: Pool,
  io: Server
): mqtt.MqttClient {
  const mqttClient = mqtt.connect(process.env.MQTT_BROKER!);


  mqttClient.on('connect', () => {
    console.log('✅ Connected to MQTT Broker');
    mqttClient.subscribe('park/vehicles/+/location');

    // SOS + manual messages
    mqttClient.subscribe('park/vehicles/+/sos');
    mqttClient.subscribe('park/vehicles/+/messages');
  });

  mqttClient.on('message', async (topic, message) => {
    try {
      // Route by topic type
      if (topic.includes('/sos')) {
        // ── SOS from physical device ─────────────────────────────────────────────
        const vehicleId = topic.split('/')[2];
        const data = JSON.parse(message.toString()) as {
          lat: number;
          lng: number;
          timestamp?: string;
          [key: string]: unknown;
        };

        console.log(`🆘 SOS received from hardware device: ${vehicleId}`);

        // Save to DB
        await db.query(
          `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
           SELECT id, 'sos', $1, 'critical', false FROM vehicles WHERE tracker_id = $2`,
          [`Hardware SOS triggered by driver at ${data.lat}, ${data.lng}`, vehicleId]
        );

        // Broadcast to all dashboard clients immediately
        io.emit('alert', {
          id: `sos-hw-${Date.now()}`,
          vehicleId,
          lat: data.lat,
          lng: data.lng,
          type: 'sos',
          message: `🆘 SOS from ${vehicleId} — driver triggered emergency button`,
          severity: 'critical',
          timestamp: data.timestamp || new Date().toISOString(),
        });

        // Also emit position so map updates
        io.emit('position_update', {
          vehicleId,
          lat: data.lat,
          lng: data.lng,
          speed: 0,
          heading: 0,
          timestamp: data.timestamp || new Date().toISOString(),
          insideFence: true,
          sosActive: true,
        });

        return;
      }

      if (topic.includes('/location')) {
        // Location updates work even if tile38 is unavailable; geofence writes are skipped.
        handleVehicleLocation(topic, message, tile38, db, io);
        return;
      }



      // Ignore other topics for now (e.g. /messages)
    } catch (error) {
      console.error('❌ Error routing MQTT message:', error);
    }
  });

  mqttClient.on('error', (err) => {
    console.error('❌ MQTT Error:', err);
  });

  return mqttClient;
}

/**
 * Load geofences from PostGIS database
 */
export async function loadGeofencesFromDb(db: Pool): Promise<void> {
  try {
    const result = await db.query(
      `SELECT name, fence_type, buffer_meters, 
       ST_AsGeoJSON(geom)::json->'coordinates'->0 as coordinates
       FROM geofences WHERE is_active = true ORDER BY id`
    );

    if (result.rows.length > 0) {
      const boundary = result.rows.find(r => r.fence_type === 'boundary');
      if (boundary && boundary.coordinates) {
        // Convert from GeoJSON [lng, lat] to our internal [lng, lat] format
        PARK_BOUNDARY = boundary.coordinates.map((c: number[]) => [c[0], c[1]]);
        console.log(`✅ Loaded park boundary from DB: ${boundary.name}`);
      }
      console.log(`✅ Loaded ${result.rows.length} geofences from database`);
    }
  } catch (err) {
    console.warn('⚠️ Could not load geofences from DB, using default:', 
      err instanceof Error ? err.message : String(err));
  }
}

/**
 * Get or create vehicle geofence state
 */
function getVehicleState(vehicleId: string): VehicleGeofenceState {
  if (!vehicleStates.has(vehicleId)) {
    vehicleStates.set(vehicleId, {
      positionBuffer: new PositionHistoryBuffer(GPS_JITTER_BUFFER_SIZE),
      breachDetector: new ConsecutiveBreachDetector(
        CONSECUTIVE_BREACH_THRESHOLD, 
        BREACH_COOLDOWN_MS
      ),
      proximityDetector: new ProximityWarningDetector(PROXIMITY_WARNING_DISTANCE),
      routeDeviationDetector: new RouteDeviationDetector(4, 120000),
      lastFenceCheck: null,
      isInRestrictedZone: false,
    });
  }
  return vehicleStates.get(vehicleId)!;
}

/**
 * Handle incoming vehicle location messages
 */
async function handleVehicleLocation(
  topic: string,
  message: Buffer,
  tile38: Tile38Like | null | undefined,

  db: Pool,
  io: Server
): Promise<void> {

  try {
    const vehicleId = topic.split('/')[2];
    const data = JSON.parse(message.toString()) as MqttMessage;
    const { lat, lng, speed, heading, timestamp } = data;

    console.log(`📡 Received: ${vehicleId} @ ${lat}, ${lng}`);

    // Get vehicle state
    const state = getVehicleState(vehicleId);

    // 1. Apply GPS jitter filtering
    state.positionBuffer.push(lat, lng, new Date(timestamp).getTime());
const filtered = state.positionBuffer.getFilteredPosition();
    const useLat = filtered ? filtered.lat : lat;
    const useLng = filtered ? filtered.lng : lng;

    // 2. Store current position in Tile38 (POINT lat lng order)
    // Tile38/ioredis failures must never crash the backend.
    try {
await tile38?.call('SET', 'fleet', vehicleId, 'POINT', useLat, useLng);
    } catch (err) {
      console.warn('⚠️ Tile38 SET failed (continuing):', err instanceof Error ? err.message : String(err));
    }


    // 3. Speed violation check
    if (speed > SPEED_LIMIT_KMH) {
      console.log(`⚡ SPEED VIOLATION: ${vehicleId} at ${speed} km/h (limit: ${SPEED_LIMIT_KMH} km/h)`);
      
      // Insert speed alert into database
      await db.query(
        `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
         SELECT id, 'speed', $1, 'high', false FROM vehicles WHERE tracker_id = $2`,
        [`Speeding: ${speed} km/h (limit: ${SPEED_LIMIT_KMH} km/h)`, vehicleId]
      );

      // Emit speed alert to frontend
      io.emit('alert', {
        id: `speed-${Date.now()}`,
        vehicleId,
        lat: useLat,
        lng: useLng,
        type: 'speed',
        message: `Speeding: ${speed} km/h (limit: ${SPEED_LIMIT_KMH} km/h)`,
        severity: 'high',
        timestamp: new Date().toISOString(),
      });
    }

    // 4. Check geofence with GPS error margin (shrunk fence = inner buffer)
    const insideFence = isPointInPolygonBuffer(useLat, useLng, PARK_BOUNDARY, -GPS_ERROR_MARGIN);
    const insideRaw = isPointInPolygonBuffer(useLat, useLng, PARK_BOUNDARY, 0);

    // 4. Consecutive breach detection
    const breachResult = state.breachDetector.check(insideFence);
    
    if (breachResult.shouldAlert) {
      console.log(`🚨 CONFIRMED BREACH: ${vehicleId} left the park!`);
      
      await db.query(
        `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
         SELECT id, 'geofence_breach', $1, 'high', false FROM vehicles WHERE tracker_id = $2`,
        [`Vehicle ${vehicleId} left designated path (confirmed after ${CONSECUTIVE_BREACH_THRESHOLD} checks)`, vehicleId]
      );

      // Log breach for analytics
      await db.query(
        `INSERT INTO geofence_breach_log 
         (vehicle_id, lat, lng, breach_type, severity, distance_meters, heading, speed, consecutive_count)
         SELECT id, $1, $2, 'boundary_exit', 'high', $3, $4, $5, $6
         FROM vehicles WHERE tracker_id = $7`,
        [useLat, useLng, GPS_ERROR_MARGIN, heading, speed, CONSECUTIVE_BREACH_THRESHOLD, vehicleId]
      );

      io.emit('alert', {
        vehicleId,
        lat: useLat,
        lng: useLng,
        message: `Vehicle ${vehicleId} went off-path! (confirmed)`,
        timestamp: new Date().toISOString(),
        type: 'geofence_breach',
        severity: 'high'
      });
    } else if (!insideFence && !breachResult.isConfirmedBreach) {
      console.log(`⚠️  ${vehicleId}: possible breach (${state.breachDetector['consecutiveOutCount'] || 1}/${CONSECUTIVE_BREACH_THRESHOLD})`);
    }

    // 5. Proximity warning (only if still inside but approaching boundary)
    if (insideRaw && !insideFence) {
      // In the GPS margin zone - this is actually a proximity warning
      const proxResult = state.proximityDetector.check(useLat, useLng, PARK_BOUNDARY);
      if (proxResult.shouldWarn) {
        console.log(`⚠️  PROXIMITY WARNING: ${vehicleId} approaching boundary`);
        
        await db.query(
          `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
           SELECT id, 'warning', $1, 'medium', false FROM vehicles WHERE tracker_id = $2`,
          [`Vehicle ${vehicleId} approaching park boundary (${Math.round(proxResult.distanceToFence)}m)`, vehicleId]
        );

        await db.query(
          `INSERT INTO geofence_breach_log 
           (vehicle_id, lat, lng, breach_type, severity, distance_meters, heading, speed)
           SELECT id, $1, $2, 'proximity_warning', 'medium', $3, $4, $5
           FROM vehicles WHERE tracker_id = $6`,
          [useLat, useLng, Math.round(proxResult.distanceToFence), heading, speed, vehicleId]
        );

        io.emit('alert', {
          vehicleId,
          lat: useLat,
          lng: useLng,
          message: `Vehicle ${vehicleId} approaching boundary!`,
          timestamp: new Date().toISOString(),
          type: 'proximity_warning',
          severity: 'medium'
        });
      }
    }

    // 6. Heading-based breach prediction (for fast-moving vehicles)
    if (insideRaw && speed > 10) {
      const prediction = predictBreach(useLat, useLng, heading, speed, PARK_BOUNDARY, 30);
      if (prediction.willBreach) {
        console.log(`🔮 PREDICTED BREACH: ${vehicleId} will breach in ~30s`);
        // Emit as advisory, not alert
        io.emit('prediction', {
          vehicleId,
          lat: useLat,
          lng: useLng,
          message: `Vehicle ${vehicleId} heading toward boundary`,
          predictedDistance: prediction.predictedDistance,
          timestamp: new Date().toISOString()
        });
      }
    }

    // 7. Route deviation check (if routes are loaded)
    if (!cachedRoutes) {
      cachedRoutes = loadRoutes();
    }
    
    if (cachedRoutes && cachedRoutes.length > 0) {
      const devResult = checkRouteDeviation(useLat, useLng, ROUTE_DEVIATION_THRESHOLD, cachedRoutes);
      const routeResult = state.routeDeviationDetector.check(devResult.isDeviated);
      
      if (routeResult.shouldAlert) {
        console.log(`🛣️  ROUTE DEVIATION: ${vehicleId} is ${devResult.distance}m from nearest route`);
        
        await db.query(
          `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
           SELECT id, 'warning', $1, 'medium', false FROM vehicles WHERE tracker_id = $2`,
          [`Vehicle ${vehicleId} deviated from designated route (${devResult.distance}m)`, vehicleId]
        );

        await db.query(
          `INSERT INTO geofence_breach_log 
           (vehicle_id, lat, lng, breach_type, severity, distance_meters, heading, speed)
           SELECT id, $1, $2, 'route_deviation', 'medium', $3, $4, $5
           FROM vehicles WHERE tracker_id = $6`,
          [useLat, useLng, devResult.distance, heading, speed, vehicleId]
        );

        io.emit('alert', {
          vehicleId,
          lat: useLat,
          lng: useLng,
          message: `Vehicle ${vehicleId} off designated route!`,
          timestamp: new Date().toISOString(),
          type: 'route_deviation',
          severity: 'medium'
        });
      }
    }

    // 8. Store position history in PostgreSQL
    const vehicleRes = await db.query('SELECT id FROM vehicles WHERE tracker_id = $1', [vehicleId]);
    if (vehicleRes.rows.length > 0) {
      await db.query(
        `INSERT INTO vehicle_positions (vehicle_id, lat, lng, speed, heading, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [vehicleRes.rows[0].id, useLat, useLng, speed, heading, timestamp]
      );
    }

    // 9. Broadcast live position to dashboard
    io.emit('position_update', { 
      vehicleId, 
      lat: useLat, 
      lng: useLng, 
      speed, 
      heading, 
      timestamp,
      insideFence,
      proximityWarning: insideRaw && !insideFence
    });

  } catch (error) {
    console.error('❌ Error handling MQTT message:', error);
  }
}

/**
 * Check if a point is inside the park geofence (legacy compatibility)
 */
async function isInsideGeofence(lng: number, lat: number, tile38: Tile38Like): Promise<boolean> {
  try {
    const result = await tile38.call('WITHIN', 'fences', 'POINT', lng, lat);
    
    if (Array.isArray(result)) {
      return result.some((item: unknown) => {
        const obj = item as Record<string, unknown>;
        return obj.object === 'park_boundary';
      });
    }
    return false;
  } catch (error) {
    console.error('❌ Geofence check error:', error);
    return false;
  }
}

/**
 * Store park boundary geofence in Tile38
 */
export async function initGeofence(tile38: Tile38Like, boundary: Array<[number, number]>): Promise<void> {
  try {
    const geojson = {
      type: 'Polygon' as const,
      coordinates: [boundary]
    };
    
    await tile38.call('SET', 'fences', 'park_boundary', 'OBJECT', JSON.stringify(geojson));
    console.log('✅ Geofence stored in Tile38');
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.warn('⚠️ Geofence init warning:', errorMsg);
  }
}
