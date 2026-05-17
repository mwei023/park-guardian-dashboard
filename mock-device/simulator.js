// mock-device/simulator.js
import mqtt from 'mqtt';

const BREACH_TEST = process.argv.includes('--breach');
const SPEED_TEST = process.argv.includes('--speed');
const SOS_TEST = process.argv.includes('--sos');

// ─────────────────────────────────────────────────────────────
// ⚙️ CONFIGURATION (Edit these values)
// ─────────────────────────────────────────────────────────────
const CONFIG = {
  // MQTT Broker
  mqttUrl: 'mqtt://127.0.0.1:1883',
  
  // Vehicle Identity
  trackerId: 'TRK_SIM_01',
  vehicleName: 'Safari-Van-01',
  
  // Starting Position (Maasai Mara - INSIDE boundary)
  startLat: -1.4000,
  startLng: 35.4000,
  
  // Movement Settings
  updateIntervalMs: 3000,        // Publish every 3 seconds
  maxSpeedKmh: 45,               // Normal max speed (under 50 km/h limit)
  minSpeedKmh: 15,
  movementRadiusKm: 2.0,         // How far vehicle wanders from start
  
  // Testing Modes (set ONE to true for testing)
  testSpeeding: true,           // Set true to test speed alerts (>50 km/h)
  testBreach: true,             // Set true to test geofence breach alerts
  testOffline: false,            // Set true to simulate connection drops
};

// ─────────────────────────────────────────────────────────────
// 🧭 Maasai Mara Boundary (for breach testing)
// Format: [lat, lng] - simplified polygon
// ─────────────────────────────────────────────────────────────
const PARK_BOUNDARY = [
  { lat: -1.9, lng: 35.0 }, { lat: -1.85, lng: 35.1 },
  { lat: -1.8, lng: 35.2 }, { lat: -1.75, lng: 35.35 },
  { lat: -1.7, lng: 35.5 }, { lat: -1.65, lng: 35.65 },
  { lat: -1.6, lng: 35.8 }, { lat: -1.55, lng: 35.9 },
  { lat: -1.45, lng: 35.95 }, { lat: -1.35, lng: 35.98 },
  { lat: -1.25, lng: 36.0 }, { lat: -1.15, lng: 35.98 },
  { lat: -1.1, lng: 35.9 }, { lat: -1.08, lng: 35.8 },
  { lat: -1.1, lng: 35.65 }, { lat: -1.15, lng: 35.5 },
  { lat: -1.25, lng: 35.35 }, { lat: -1.4, lng: 35.2 },
  { lat: -1.55, lng: 35.1 }, { lat: -1.7, lng: 35.05 },
  { lat: -1.8, lng: 35.0 }, { lat: -1.9, lng: 35.0 }
];

// ─────────────────────────────────────────────────────────────
// 📡 MQTT Client Setup
// ─────────────────────────────────────────────────────────────
const client = mqtt.connect(CONFIG.mqttUrl, {
  clientId: `${CONFIG.trackerId}_${Math.random().toString(16).slice(2, 8)}`,
  keepalive: 60,
  reconnectPeriod: 3000,
  connectTimeout: 10000
});

// Current state
let currentLat = CONFIG.startLat;
let currentLng = CONFIG.startLng;
let currentHeading = Math.random() * 360;
let isInsideBoundary = true;

// ─────────────────────────────────────────────────────────────
// 🔧 Helper Functions
// ─────────────────────────────────────────────────────────────

// Convert km to degrees (approximate at equator)
function kmToDegrees(km) {
  return km / 111.0;
}

// Check if point is inside park boundary (ray-casting algorithm)
function isPointInBoundary(lat, lng) {
  let inside = false;
  const boundary = PARK_BOUNDARY.map(p => [p.lat, p.lng]);
  
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
    const [yi, xi] = boundary[i];
    const [yj, xj] = boundary[j];
    
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < (xj - xi) * (lat - yi) / (yj - yi + 0.0000001) + xi);
    
    if (intersect) inside = !inside;
  }
  return inside;
}

// Generate realistic random movement
function calculateNextPosition() {
  // Random direction change (±15 degrees)
  currentHeading += (Math.random() - 0.5) * 30;
  if (currentHeading < 0) currentHeading += 360;
  if (currentHeading >= 360) currentHeading -= 360;
  
  // Random speed within limits
  let speed = CONFIG.minSpeedKmh + Math.random() * (CONFIG.maxSpeedKmh - CONFIG.minSpeedKmh);
  
  // Override for testing modes
  if (CONFIG.testSpeeding) {
   speed = 55 + Math.random() * 15; // 55-70 km/h // 55-75 km/h (over limit)
  }
  
  // Calculate distance moved this interval (km)
  const distanceKm = (speed / 3600) * (CONFIG.updateIntervalMs / 1000);
  const distanceDeg = kmToDegrees(distanceKm);
  
  // Update position
  const rad = currentHeading * (Math.PI / 180);
  let newLat = currentLat + distanceDeg * Math.cos(rad);
  let newLng = currentLng + distanceDeg * Math.sin(rad) / Math.cos(currentLat * Math.PI / 180);
  
  // Keep within movement radius (unless testing breach)
  if (!CONFIG.testBreach) {
    const dx = newLng - CONFIG.startLng;
    const dy = newLat - CONFIG.startLat;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const maxDeg = kmToDegrees(CONFIG.movementRadiusKm);
    
    if (dist > maxDeg) {
      // Bounce back toward center
      const angle = Math.atan2(dy, dx);
      newLat = CONFIG.startLat + maxDeg * 0.9 * Math.cos(angle);
      newLng = CONFIG.startLng + maxDeg * 0.9 * Math.sin(angle) / Math.cos(CONFIG.startLat * Math.PI / 180);
    }
  }
  
  // For breach testing: force outside boundary after 10 updates
  if (CONFIG.testBreach && global.updateCount > 10) {
    newLat = -1.95; // Outside boundary (south)
    newLng = 35.4;
  }
  
  return { lat: newLat, lng: newLng, speed: parseFloat(speed.toFixed(1)) };
}

// Build payload matching backend expectations
function buildPayload(lat, lng, speed) {
  return JSON.stringify({
    lat: parseFloat(lat.toFixed(6)),
    lng: parseFloat(lng.toFixed(6)),
    speed: speed,
    heading: parseFloat(currentHeading.toFixed(1)),
    timestamp: new Date().toISOString(),
    vehicleName: CONFIG.vehicleName,
    trackerId: CONFIG.trackerId
  });
}

// ─────────────────────────────────────────────────────────────
// 🔄 Main Loop
// ─────────────────────────────────────────────────────────────
global.updateCount = 0;

function publishLocation() {
  const { lat, lng, speed } = calculateNextPosition();
  currentLat = lat;
  currentLng = lng;
  
  const wasInside = isInsideBoundary;
  isInsideBoundary = isPointInBoundary(lat, lng);
  
  const payload = buildPayload(lat, lng, speed);
  const topic = `park/vehicles/${CONFIG.trackerId}/location`;
  
  client.publish(topic, payload, { qos: 1 }, (err) => {
    if (err) {
      console.error(`❌ Publish error: ${err.message}`);
    } else {
      const status = isInsideBoundary ? '✅ INSIDE' : '🚨 OUTSIDE';
      const speedStatus = speed > 50 ? '⚠️ SPEEDING' : '';
      console.log(`📡 ${CONFIG.trackerId}: ${lat.toFixed(4)}, ${lng.toFixed(4)} @ ${speed} km/h ${status} ${speedStatus}`);
    }
  });
  
  global.updateCount++;
}

// ─────────────────────────────────────────────────────────────
// 🎛️ MQTT Event Handlers
// ─────────────────────────────────────────────────────────────
client.on('connect', () => {
  console.log(`✅ Connected to MQTT broker at ${CONFIG.mqttUrl}`);
  console.log(`🚗 Starting simulation: ${CONFIG.vehicleName} (${CONFIG.trackerId})`);
  console.log(`📍 Start: ${CONFIG.startLat.toFixed(4)}, ${CONFIG.startLng.toFixed(4)}`);
  console.log(`⚙️ Mode: ${CONFIG.testSpeeding ? 'SPEED TEST' : CONFIG.testBreach ? 'BREACH TEST' : 'NORMAL'}`);
  console.log('─'.repeat(60));
  
  // Start publishing loop
  publishLocation(); // Initial publish
  setInterval(() => {
    if (!CONFIG.testOffline || Math.random() > 0.1) { // 10% drop chance if testing offline
      publishLocation();
    }
  }, CONFIG.updateIntervalMs);
});

client.on('error', (err) => {
  console.error(`❌ MQTT Error: ${err.message}`);
});

client.on('close', () => {
  console.log('🔌 MQTT connection closed');
});

client.on('reconnect', () => {
  console.log('🔄 Reconnecting to MQTT...');
});

// ─────────────────────────────────────────────────────────────
// 🛑 Graceful Shutdown
// ─────────────────────────────────────────────────────────────
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down simulator...');
  client.end(() => {
    console.log('✅ Disconnected');
    process.exit(0);
  });
});
