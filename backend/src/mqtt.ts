// backend/src/mqtt.ts
import mqtt from 'mqtt';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { Server } from 'socket.io';

interface MqttMessage {
  lat: number;
  lng: number;
  speed: number;
  heading: number;
  timestamp: string;
}

/**
 * Initialize MQTT client and handlers for vehicle location tracking
 */
export function initMqttClient(
  broker: string,
  tile38: Redis,
  db: Pool,
  io: Server
): mqtt.MqttClient {
  const mqttClient = mqtt.connect(broker);

  mqttClient.on('connect', () => {
    console.log('✅ Connected to MQTT Broker');
    mqttClient.subscribe('park/vehicles/+/location');
  });

  mqttClient.on('message', async (topic, message) => {
    handleVehicleLocation(topic, message, tile38, db, io);
  });

  mqttClient.on('error', (err) => {
    console.error('❌ MQTT Error:', err);
  });

  return mqttClient;
}

/**
 * Handle incoming vehicle location messages
 */
async function handleVehicleLocation(
  topic: string,
  message: Buffer,
  tile38: Redis,
  db: Pool,
  io: Server
): Promise<void> {
  try {
    const vehicleId = topic.split('/')[2];
    const data = JSON.parse(message.toString()) as MqttMessage;
    const { lat, lng, speed, heading, timestamp } = data;

    console.log(`📡 Received: ${vehicleId} @ ${lat}, ${lng}`);

    // 1. Store current position in Tile38 (key "fleet", id = vehicleId, type POINT)
    await tile38.call('SET', 'fleet', vehicleId, 'POINT', lng, lat);

    // 2. Check geofence breach
    const inside = await isInsideGeofence(lng, lat, tile38);
    if (!inside) {
      console.log(`🚨 ALERT: ${vehicleId} left the park!`);
      await db.query(
        `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
         SELECT id, 'geofence_breach', $1, 'high', false FROM vehicles WHERE tracker_id = $2`,
        [`Vehicle ${vehicleId} left designated path`, vehicleId]
      );
      io.emit('alert', {
        vehicleId,
        lat,
        lng,
        message: `Vehicle ${vehicleId} went off-path!`,
        timestamp: new Date().toISOString()
      });
    }

    // 3. Store position history in PostgreSQL
    const vehicleRes = await db.query('SELECT id FROM vehicles WHERE tracker_id = $1', [vehicleId]);
    if (vehicleRes.rows.length > 0) {
      await db.query(
        `INSERT INTO vehicle_positions (vehicle_id, lat, lng, speed, heading, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [vehicleRes.rows[0].id, lat, lng, speed, heading, timestamp]
      );
    }

    // 4. Broadcast live position to dashboard
    io.emit('position_update', { vehicleId, lat, lng, speed, heading, timestamp });
  } catch (error) {
    console.error('❌ Error handling MQTT message:', error);
  }
}

/**
 * Check if a point is inside the park geofence
 */
async function isInsideGeofence(lng: number, lat: number, tile38: Redis): Promise<boolean> {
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
export async function initGeofence(tile38: Redis, boundary: Array<[number, number]>): Promise<void> {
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
