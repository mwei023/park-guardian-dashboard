import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import mqtt from 'mqtt';
import Redis from 'ioredis';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

const db = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5434'),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// Tile38 client (just a normal Redis client, but we'll use .call() for Tile38 commands)
const tile38 = new Redis({
  host: process.env.TILE38_HOST || 'localhost',
  port: parseInt(process.env.TILE38_PORT || '9851'),
});

const mqttClient = mqtt.connect(process.env.MQTT_BROKER || 'mqtt://localhost:1883');

// ---------- Geofence polygon (Nairobi Arboretum example) ----------
const PARK_BOUNDARY = {
  type: 'Polygon',
  coordinates: [[
    [36.8219, -1.2921],
    [36.8250, -1.2900],
    [36.8240, -1.2850],
    [36.8200, -1.2870],
    [36.8219, -1.2921]
  ]]
};

// Store the fence in Tile38 using the SET command
async function initGeofence() {
  await tile38.call('SET', 'fences', 'park_boundary', 'OBJECT', JSON.stringify(PARK_BOUNDARY));
  console.log('✅ Geofence stored in Tile38');
}
initGeofence().catch(console.error);

// ---------- Helper: check if a point (lng, lat) is inside the fence ----------
async function isInsideGeofence(lng: number, lat: number): Promise<boolean> {
  // Tile38 WITHIN command: WITHIN fences POINT lng lat
  const result = await tile38.call('WITHIN', 'fences', 'POINT', lng, lat);
  // Result is an array of matching objects. If the fence ID is in the result, it's inside.
  if (Array.isArray(result)) {
    return result.some((item: any) => item.object === 'park_boundary');
  }
  return false;
}

// ---------- MQTT Handler ----------
mqttClient.on('connect', () => {
  console.log('✅ Connected to MQTT Broker');
  mqttClient.subscribe('park/vehicles/+/location');
});

mqttClient.on('message', async (topic, message) => {
  const vehicleId = topic.split('/')[2];
  const data = JSON.parse(message.toString());
  const { lat, lng, speed, heading, timestamp } = data;

  console.log(`📡 Received: ${vehicleId} @ ${lat}, ${lng}`);

  // 1. Store current position in Tile38 (key "fleet", id = vehicleId, type POINT)
  await tile38.call('SET', 'fleet', vehicleId, 'POINT', lng, lat);

  // 2. Check geofence breach
  const inside = await isInsideGeofence(lng, lat);
  if (!inside) {
    console.log(`🚨 ALERT: ${vehicleId} left the park!`);
    await db.query(
      `INSERT INTO alerts (vehicle_id, type, message, severity, is_resolved)
       SELECT id, 'geofence_breach', $1, 'high', false FROM vehicles WHERE tracker_id = $2`,
      [`Vehicle ${vehicleId} left designated path`, vehicleId]
    );
    io.emit('alert', {
      vehicleId,
      lat, lng,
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
});

// ---------- REST API ----------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/vehicles', async (req, res) => {
  const result = await db.query('SELECT tracker_id, name, status FROM vehicles');
  res.json(result.rows);
});

app.get('/api/alerts', async (req, res) => {
  const result = await db.query(
    `SELECT a.*, v.name as vehicle_name 
     FROM alerts a 
     JOIN vehicles v ON a.vehicle_id = v.id 
     ORDER BY a.created_at DESC LIMIT 50`
  );
  res.json(result.rows);
});

// ---------- Socket.io ----------
io.on('connection', (socket) => {
  console.log('📱 Frontend connected:', socket.id);
  socket.on('sos', async (data) => {
    const { vehicleId, lat, lng } = data;
    console.log(`🆘 SOS from ${vehicleId} at ${lat}, ${lng}`);
    await db.query(
      `INSERT INTO alerts (vehicle_id, type, message, severity)
       SELECT id, 'sos', $1, 'critical' FROM vehicles WHERE tracker_id = $2`,
      [`EMERGENCY SOS from ${vehicleId}`, vehicleId]
    );
    io.emit('sos_alert', { vehicleId, lat, lng, message: 'SOS triggered!' });
  });
});

// ---------- Start server ----------
const PORT = process.env.SOCKET_PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`🚀 Backend running on port ${PORT}`);
  console.log(`📍 API: http://localhost:${PORT}/api/health`);
});