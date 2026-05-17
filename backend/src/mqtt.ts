// backend/src/mqtt.ts
import mqtt from 'mqtt';
import { Pool } from 'pg';
import { Server } from 'socket.io';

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

// ── Tile38 interface ──────────────────────────────────────────────────────────
// Intentionally loose so ioredis/custom clients both satisfy it.
export interface Tile38Like {
  call: (...args: unknown[]) => Promise<unknown>;
}

// ── MQTT message shape ────────────────────────────────────────────────────────
interface MqttMessage {
  lat: number;
  lng: number;
  speed: number;
  heading: number;
  timestamp: string;
}

// ── Runtime settings ──────────────────────────────────────────────────────────
// All thresholds are loaded from the system_settings DB table at startup
// and can be hot-reloaded without restarting the server.
export interface RuntimeSystemSettings {
  speed_limit_kmh: number;
  consecutive_breach_threshold: number;
  proximity_warning_meters: number;
  route_deviation_meters: number;
  mqtt_broker_url: string;
  alert_email_recipients: string;
}

export const DEFAULT_SYSTEM_SETTINGS: RuntimeSystemSettings = {
  speed_limit_kmh:              50,
  consecutive_breach_threshold: 3,
  proximity_warning_meters:     150,
  route_deviation_meters:       200,
  mqtt_broker_url:              'mqtt://127.0.0.1:1883',
  alert_email_recipients:       '',
};

// Mutable — updated by loadRuntimeSettings() and hot-reload
let runtimeSettings: RuntimeSystemSettings = { ...DEFAULT_SYSTEM_SETTINGS };

// Getters so every call-site picks up the latest value automatically
export const getSpeedLimitKmh            = () => runtimeSettings.speed_limit_kmh;
export const getConsecutiveBreachThreshold = () => runtimeSettings.consecutive_breach_threshold;
export const getProximityWarningDistance = () => runtimeSettings.proximity_warning_meters;
export const getRouteDeviationThreshold  = () => runtimeSettings.route_deviation_meters;

/** Expose current settings (used by GET /api/system-settings) */
export const getRuntimeSettings = (): RuntimeSystemSettings => ({ ...runtimeSettings });

/** Hot-reload settings without restarting (called by PUT /api/system-settings) */
export function applyRuntimeSettings(patch: Partial<RuntimeSystemSettings>): void {
  runtimeSettings = { ...runtimeSettings, ...patch };
  console.log('⚙️  Runtime settings updated:', runtimeSettings);
}

/**
 * Load all settings from system_settings table.
 * Safe to call multiple times — always replaces runtimeSettings atomically.
 */
export async function loadRuntimeSettings(db: Pool, parkId?: string): Promise<void> {
  try {
    const settingKeys: Array<keyof RuntimeSystemSettings> = [
      'speed_limit_kmh',
      'consecutive_breach_threshold',
      'proximity_warning_meters',
      'route_deviation_meters',
      'mqtt_broker_url',
      'alert_email_recipients',
    ];

    const query = parkId
      ? `SELECT settings_key, settings_value
         FROM system_settings
         WHERE park_id = $1 AND settings_key = ANY($2::text[])`
      : `SELECT settings_key, settings_value
         FROM system_settings
         WHERE settings_key = ANY($1::text[])`;

    const params: unknown[] = parkId ? [parkId, settingKeys] : [settingKeys];

    const result = await db.query<{
      settings_key: string;
      settings_value: unknown;
    }>(query, params);

    if (result.rows.length === 0) {
      console.warn('⚠️  No system_settings rows found — using defaults');
      return;
    }

    const next: RuntimeSystemSettings = { ...DEFAULT_SYSTEM_SETTINGS };

    for (const row of result.rows) {
      // settings_value may be stored as JSONB (object with {value: x}) or scalar
      const raw = row.settings_value;
      const scalar: unknown =
        raw !== null &&
        typeof raw === 'object' &&
        'value' in (raw as Record<string, unknown>)
          ? (raw as Record<string, unknown>).value
          : raw;

      switch (row.settings_key as keyof RuntimeSystemSettings) {
        case 'speed_limit_kmh':
          next.speed_limit_kmh = Number(scalar ?? DEFAULT_SYSTEM_SETTINGS.speed_limit_kmh);
          break;
        case 'consecutive_breach_threshold':
          next.consecutive_breach_threshold = Number(scalar ?? DEFAULT_SYSTEM_SETTINGS.consecutive_breach_threshold);
          break;
        case 'proximity_warning_meters':
          next.proximity_warning_meters = Number(scalar ?? DEFAULT_SYSTEM_SETTINGS.proximity_warning_meters);
          break;
        case 'route_deviation_meters':
          next.route_deviation_meters = Number(scalar ?? DEFAULT_SYSTEM_SETTINGS.route_deviation_meters);
          break;
        case 'mqtt_broker_url':
          next.mqtt_broker_url = String(scalar ?? DEFAULT_SYSTEM_SETTINGS.mqtt_broker_url);
          break;
        case 'alert_email_recipients':
          next.alert_email_recipients = String(scalar ?? DEFAULT_SYSTEM_SETTINGS.alert_email_recipients);
          break;
      }
    }

    runtimeSettings = next;
    console.log('✅ Runtime settings loaded from DB:', runtimeSettings);
  } catch (err) {
    console.warn(
      '⚠️  Could not load system_settings — using defaults:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

// ── Constants that don't need to be runtime-configurable ──────────────────────
const GPS_JITTER_BUFFER_SIZE = 5;
const BREACH_COOLDOWN_MS     = 60_000;
const GPS_ERROR_MARGIN       = 30; // metres — GPS hardware accuracy buffer

// ── Per-vehicle state ─────────────────────────────────────────────────────────
interface VehicleGeofenceState {
  positionBuffer:        PositionHistoryBuffer;
  breachDetector:        ConsecutiveBreachDetector;
  proximityDetector:     ProximityWarningDetector;
  routeDeviationDetector: RouteDeviationDetector;
  lastFenceCheck:        boolean | null;
  isInRestrictedZone:    boolean;
}

const vehicleStates = new Map<string, VehicleGeofenceState>();

function getVehicleState(vehicleId: string): VehicleGeofenceState {
  if (!vehicleStates.has(vehicleId)) {
    vehicleStates.set(vehicleId, {
      positionBuffer:        new PositionHistoryBuffer(GPS_JITTER_BUFFER_SIZE),
      breachDetector:        new ConsecutiveBreachDetector(
                               getConsecutiveBreachThreshold(),
                               BREACH_COOLDOWN_MS
                             ),
      proximityDetector:     new ProximityWarningDetector(getProximityWarningDistance()),
      routeDeviationDetector: new RouteDeviationDetector(4, 120_000),
      lastFenceCheck:        null,
      isInRestrictedZone:    false,
    });
  }
  return vehicleStates.get(vehicleId)!;
}

// ── Park boundary (overridden by PostGIS if available) ────────────────────────
let PARK_BOUNDARY: [number, number][] = [
  [35.0, -1.9], [36.0, -1.9], [36.0, -1.0], [35.0, -1.0], [35.0, -1.9],
];

// ── Cached route data ─────────────────────────────────────────────────────────
let cachedRoutes: ReturnType<typeof loadRoutes> | null = null;

// ═════════════════════════════════════════════════════════════════════════════
// PUBLIC API
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Initialize MQTT subscriber.
 * tile38 is optional — geofence writes are skipped if null/undefined.
 */
export function initMqttClient(
  broker: string,
  tile38: Tile38Like | null | undefined,
  db: Pool,
  io: Server
): mqtt.MqttClient {
  const brokerUrl = broker || process.env.MQTT_BROKER || 'mqtt://127.0.0.1:1883';
  const mqttClient = mqtt.connect(brokerUrl);

  mqttClient.on('connect', () => {
    console.log(`✅ MQTT connected to ${brokerUrl}`);
    mqttClient.subscribe('park/vehicles/+/location');
    mqttClient.subscribe('park/vehicles/+/sos');
    mqttClient.subscribe('park/vehicles/+/messages');
  });

  mqttClient.on('message', (topic, message) => {
    // Fire-and-forget — errors are caught inside each handler
    void routeMqttMessage(topic, message, tile38, db, io);
  });

  mqttClient.on('error', (err) => {
    console.error('❌ MQTT error:', err.message);
  });

  mqttClient.on('close', () => {
    console.warn('⚠️  MQTT connection closed');
  });

  return mqttClient;
}

/**
 * Load geofences from PostGIS and update PARK_BOUNDARY.
 */
export async function loadGeofencesFromDb(db: Pool): Promise<void> {
  try {
    const result = await db.query<{
      name: string;
      fence_type: string;
      buffer_meters: number;
      coordinates: [number, number][];
    }>(
      `SELECT name, fence_type, buffer_meters,
       ST_AsGeoJSON(geom)::json->'coordinates'->0 AS coordinates
       FROM geofences WHERE is_active = true ORDER BY id`
    );

    if (result.rows.length > 0) {
      const boundary = result.rows.find((r) => r.fence_type === 'boundary');
      if (boundary?.coordinates) {
        PARK_BOUNDARY = boundary.coordinates.map((c) => [c[0], c[1]]);
        console.log(`✅ Park boundary loaded from DB: ${boundary.name}`);
      }
      console.log(`✅ ${result.rows.length} geofence(s) loaded`);
    }
  } catch (err) {
    console.warn(
      '⚠️  Could not load geofences from DB — using default boundary:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

/**
 * Store park boundary in Tile38.
 */
export async function initGeofence(
  tile38: Tile38Like,
  boundary: Array<[number, number]>
): Promise<void> {
  try {
    const geojson = { type: 'Polygon' as const, coordinates: [boundary] };
    await tile38.call('SET', 'fences', 'park_boundary', 'OBJECT', JSON.stringify(geojson));
    console.log('✅ Geofence stored in Tile38');
  } catch (err) {
    console.warn(
      '⚠️  Tile38 geofence init failed (non-fatal):',
      err instanceof Error ? err.message : String(err)
    );
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// INTERNAL HANDLERS
// ═════════════════════════════════════════════════════════════════════════════

async function routeMqttMessage(
  topic: string,
  message: Buffer,
  tile38: Tile38Like | null | undefined,
  db: Pool,
  io: Server
): Promise<void> {
  try {
    if (topic.includes('/sos')) {
      await handleSos(topic, message, db, io);
    } else if (topic.includes('/location')) {
      await handleVehicleLocation(topic, message, tile38, db, io);
    }
    // /messages topic is inbound from warden → driver; ignore here
  } catch (err) {
    console.error('❌ MQTT message routing error:', err);
  }
}

// ── SOS handler ───────────────────────────────────────────────────────────────
async function handleSos(
  topic: string,
  message: Buffer,
  db: Pool,
  io: Server
): Promise<void> {
  const vehicleId = topic.split('/')[2];

  let data: { lat?: number; lng?: number; timestamp?: string; vehicle_id?: string; trackerId?: string; speed?: number; heading?: number } = {};
  try {
    data = JSON.parse(message.toString()) as typeof data;
  } catch {
    console.warn(`⚠️  Could not parse SOS payload for ${vehicleId}`);
  }

  const lat = data.lat ?? 0;
  const lng = data.lng ?? 0;
  const timestamp = data.timestamp ?? new Date().toISOString();


  console.log(`🆘 SOS from hardware device: ${vehicleId} @ ${lat}, ${lng}`);

  await db
    .query(
      `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
       SELECT id, 'sos', $1, 'critical', false
       FROM vehicles WHERE tracker_id = $2`,
      [`Hardware SOS from ${vehicleId} at ${lat}, ${lng}`, vehicleId]
    )
    .catch((err: Error) => console.error('❌ SOS DB insert failed:', err.message));

  io.emit('alert', {
    id:        `sos-hw-${Date.now()}`,
    vehicleId,
    lat,
    lng,
    type:      'sos',
    message:   `🆘 SOS from ${vehicleId} — driver triggered emergency button`,
    severity:  'critical',
    timestamp,
  });

  console.log('📤 Emitting to frontend:', {
    vehicleId: data.vehicle_id,
    lat: data.lat,
    lng: data.lng,
  });

  console.log('📤 Emitting to frontend:', {
    vehicleId: data.vehicle_id ?? data.trackerId ?? vehicleId,
    lat: data.lat,
    lng: data.lng,
  });

  io.emit('position_update', {
    vehicleId: data.vehicle_id ?? data.trackerId ?? vehicleId,
    lat: data.lat,
    lng: data.lng,
    speed: data.speed,
    heading: data.heading,
    timestamp: data.timestamp ?? timestamp,
  });
}

// ── Location handler ──────────────────────────────────────────────────────────
async function handleVehicleLocation(
  topic: string,
  message: Buffer,
  tile38: Tile38Like | null | undefined,
  db: Pool,
  io: Server
): Promise<void> {
  const vehicleId = topic.split('/')[2];

  let data: MqttMessage;
  try {
    data = JSON.parse(message.toString()) as MqttMessage;
  } catch {
    console.warn(`⚠️  Could not parse location payload for ${vehicleId}`);
    return;
  }

  const { lat, lng, speed, heading, timestamp } = data;
  console.log(`📡 ${vehicleId} @ ${lat.toFixed(5)}, ${lng.toFixed(5)} | ${speed} km/h`);

  const state = getVehicleState(vehicleId);

  // ── 1. GPS jitter filter ──────────────────────────────────────────────────
  state.positionBuffer.push(lat, lng, new Date(timestamp).getTime());
  const filtered  = state.positionBuffer.getFilteredPosition();
  const useLat    = filtered?.lat ?? lat;
  const useLng    = filtered?.lng ?? lng;

  // ── 2. Tile38 position update ─────────────────────────────────────────────
  if (tile38) {
    await tile38
      .call('SET', 'fleet', vehicleId, 'POINT', useLat, useLng)
      .catch((err: unknown) =>
        console.warn('⚠️  Tile38 SET failed:', err instanceof Error ? err.message : String(err))
      );
  }

  // ── 3. Speed violation ───────────────────────────────────────────────────
  const speedLimit = getSpeedLimitKmh();
  if (speed > speedLimit) {
    console.log(`⚡ SPEED: ${vehicleId} at ${speed} km/h (limit: ${speedLimit})`);

    await db
      .query(
        `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
         SELECT id, 'speed', $1, 'high', false FROM vehicles WHERE tracker_id = $2`,
        [`Speeding: ${speed} km/h (limit: ${speedLimit} km/h)`, vehicleId]
      )
      .catch((err: Error) => console.error('❌ Speed alert DB insert:', err.message));

    io.emit('alert', {
      id:        `speed-${Date.now()}`,
      vehicleId,
      lat:       useLat,
      lng:       useLng,
      type:      'speed',
      message:   `Speeding: ${speed} km/h (limit: ${speedLimit} km/h)`,
      severity:  'high',
      timestamp: new Date().toISOString(),
    });
  }

  // ── 4. Geofence check ────────────────────────────────────────────────────
  const insideFence = isPointInPolygonBuffer(useLat, useLng, PARK_BOUNDARY, -GPS_ERROR_MARGIN);
  const insideRaw   = isPointInPolygonBuffer(useLat, useLng, PARK_BOUNDARY, 0);

  const breachResult = state.breachDetector.check(insideFence);

  if (breachResult.shouldAlert) {
    const threshold = getConsecutiveBreachThreshold();
    console.log(`🚨 CONFIRMED BREACH: ${vehicleId}`);

    await db
      .query(
        `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
         SELECT id, 'geofence_breach', $1, 'high', false FROM vehicles WHERE tracker_id = $2`,
        [`${vehicleId} left park boundary (confirmed after ${threshold} checks)`, vehicleId]
      )
      .catch((err: Error) => console.error('❌ Breach alert DB insert:', err.message));

    await db
      .query(
        `INSERT INTO geofence_breach_log
           (vehicle_id, lat, lng, breach_type, severity, distance_meters, heading, speed, consecutive_count)
         SELECT id, $1, $2, 'boundary_exit', 'high', $3, $4, $5, $6
         FROM vehicles WHERE tracker_id = $7`,
        [useLat, useLng, GPS_ERROR_MARGIN, heading, speed, threshold, vehicleId]
      )
      .catch((err: Error) => console.error('❌ Breach log DB insert:', err.message));

    io.emit('alert', {
      vehicleId,
      lat:       useLat,
      lng:       useLng,
      message:   `${vehicleId} confirmed outside park boundary`,
      timestamp: new Date().toISOString(),
      type:      'geofence_breach',
      severity:  'high',
    });

  } else if (!insideFence && !breachResult.isConfirmedBreach) {
    const threshold = getConsecutiveBreachThreshold();
    // Access consecutiveOutCount defensively — it's a private field exposed via bracket notation
    const count = (state.breachDetector as unknown as Record<string, number>)['consecutiveOutCount'] ?? 1;
    console.log(`⚠️  ${vehicleId}: possible breach (${count}/${threshold})`);
  }

  // ── 5. Proximity warning ─────────────────────────────────────────────────
  if (insideRaw && !insideFence) {
    const proxResult = state.proximityDetector.check(useLat, useLng, PARK_BOUNDARY);
    if (proxResult.shouldWarn) {
      const dist = Math.round(proxResult.distanceToFence);
      console.log(`⚠️  PROXIMITY: ${vehicleId} ${dist}m from boundary`);

      await db
        .query(
          `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
           SELECT id, 'warning', $1, 'medium', false FROM vehicles WHERE tracker_id = $2`,
          [`${vehicleId} approaching boundary (${dist}m)`, vehicleId]
        )
        .catch((err: Error) => console.error('❌ Proximity alert DB insert:', err.message));

      await db
        .query(
          `INSERT INTO geofence_breach_log
             (vehicle_id, lat, lng, breach_type, severity, distance_meters, heading, speed)
           SELECT id, $1, $2, 'proximity_warning', 'medium', $3, $4, $5
           FROM vehicles WHERE tracker_id = $6`,
          [useLat, useLng, dist, heading, speed, vehicleId]
        )
        .catch((err: Error) => console.error('❌ Proximity log DB insert:', err.message));

      io.emit('alert', {
        vehicleId,
        lat:       useLat,
        lng:       useLng,
        message:   `${vehicleId} approaching park boundary!`,
        timestamp: new Date().toISOString(),
        type:      'proximity_warning',
        severity:  'medium',
      });
    }
  }

  // ── 6. Heading-based breach prediction ───────────────────────────────────
  if (insideRaw && speed > 10) {
    const prediction = predictBreach(useLat, useLng, heading, speed, PARK_BOUNDARY, 30);
    if (prediction.willBreach) {
      console.log(`🔮 PREDICTED BREACH: ${vehicleId} heading toward boundary`);
      io.emit('prediction', {
        vehicleId,
        lat:              useLat,
        lng:              useLng,
        message:          `${vehicleId} heading toward boundary`,
        predictedDistance: prediction.predictedDistance,
        timestamp:        new Date().toISOString(),
      });
    }
  }

  // ── 7. Route deviation ───────────────────────────────────────────────────
  if (!cachedRoutes) {
    cachedRoutes = loadRoutes();
  }

  if (cachedRoutes && cachedRoutes.length > 0) {
    const threshold = getRouteDeviationThreshold();
    const devResult = checkRouteDeviation(useLat, useLng, threshold, cachedRoutes);
    const routeResult = state.routeDeviationDetector.check(devResult.isDeviated);

    if (routeResult.shouldAlert) {
      console.log(`🛣️  ROUTE DEVIATION: ${vehicleId} ${devResult.distance}m from route`);

      await db
        .query(
          `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
           SELECT id, 'warning', $1, 'medium', false FROM vehicles WHERE tracker_id = $2`,
          [`${vehicleId} deviated from route (${devResult.distance}m)`, vehicleId]
        )
        .catch((err: Error) => console.error('❌ Route deviation DB insert:', err.message));

      await db
        .query(
          `INSERT INTO geofence_breach_log
             (vehicle_id, lat, lng, breach_type, severity, distance_meters, heading, speed)
           SELECT id, $1, $2, 'route_deviation', 'medium', $3, $4, $5
           FROM vehicles WHERE tracker_id = $6`,
          [useLat, useLng, devResult.distance, heading, speed, vehicleId]
        )
        .catch((err: Error) => console.error('❌ Route deviation log DB insert:', err.message));

      io.emit('alert', {
        vehicleId,
        lat:       useLat,
        lng:       useLng,
        message:   `${vehicleId} off designated route!`,
        timestamp: new Date().toISOString(),
        type:      'route_deviation',
        severity:  'medium',
      });
    }
  }

  // ── 8. Persist position ──────────────────────────────────────────────────
  const vehicleRes = await db
    .query<{ id: number }>('SELECT id FROM vehicles WHERE tracker_id = $1', [vehicleId])
    .catch((err: Error) => { console.error('❌ Vehicle lookup:', err.message); return null; });

  if (vehicleRes?.rows.length) {
    await db
      .query(
        `INSERT INTO vehicle_positions (vehicle_id, lat, lng, speed, heading, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [vehicleRes.rows[0].id, useLat, useLng, speed, heading, timestamp]
      )
      .catch((err: Error) => console.error('❌ Position insert:', err.message));
  }

  // ── 9. Broadcast to dashboard ────────────────────────────────────────────
  io.emit('position_update', {
    vehicleId,
    lat:             useLat,
    lng:             useLng,
    speed,
    heading,
    timestamp,
    insideFence,
    proximityWarning: insideRaw && !insideFence,
  });
}