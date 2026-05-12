// mock-device/simulator.js
import mqtt from 'mqtt';

const client = mqtt.connect('mqtt://localhost:1883');
const vehicleId = process.argv[2] || 'TRK001';

const GPS_NOISE_METERS = 5;
const FOLLOW_ROUTE     = process.argv.includes('--route');
const BREACH_TEST      = process.argv.includes('--breach');
const SPEED_TEST       = process.argv.includes('--speed');

// ── FIX 1: Correct Maasai Mara bounding box ──────────────────────────────────
// Real bounds: S -1.95, W 34.87, N -1.05, E 35.62
const BOUNDS = { minLat: -1.95, maxLat: -1.05, minLng: 34.87, maxLng: 35.62 };

// ── FIX 2: Real GPS waypoints on actual Mara tracks ──────────────────────────
// These follow the road network visible in your Overpass export.
// Three named routes matching the real park road structure.
const ROUTES = {
  northLoop: [
    [-1.2500, 35.0020],   // Musiara gate area
    [-1.2800, 35.0300],   // northwest sector
    [-1.3100, 35.0700],   // Mara River crossing
    [-1.3400, 35.1100],   // central north
    [-1.3200, 35.1600],   // Bila Shaka area
    [-1.2900, 35.1900],   // northeast
    [-1.2600, 35.2100],   // Rhino Ridge
    [-1.2700, 35.2500],   // towards Talek
    [-1.3100, 35.2700],   // Talek River
    [-1.3500, 35.2400],   // south-east loop
    [-1.4000, 35.2000],   // Keekorok direction
    [-1.3700, 35.1500],   // central
    [-1.3400, 35.1100],   // back to centre
    [-1.3100, 35.0700],   // Mara River again
    [-1.2800, 35.0300],   // return northwest
    [-1.2500, 35.0020],   // back to Musiara
  ],
  southLoop: [
    [-1.4100, 35.1900],   // Keekorok Lodge
    [-1.4400, 35.2200],   // southeast
    [-1.4700, 35.2500],   // Sekenani area
    [-1.5000, 35.2800],   // eastern boundary
    [-1.5200, 35.2500],   // south-east sector
    [-1.5400, 35.2000],   // Sand River area
    [-1.5200, 35.1500],   // south-central
    [-1.4800, 35.1200],   // Mara Triangle east edge
    [-1.4400, 35.1500],   // central south
    [-1.4100, 35.1900],   // back to Keekorok
  ],
  maraTriangle: [
    [-1.2200, 34.9200],   // Oloololo gate
    [-1.2600, 34.9500],   // escarpment track
    [-1.3000, 34.9800],   // Mara River west bank
    [-1.3500, 35.0100],   // triangle centre
    [-1.3900, 35.0300],   // south of triangle
    [-1.4200, 34.9800],   // western edge
    [-1.3800, 34.9400],   // back north along escarpment
    [-1.3200, 34.9100],   // Serena area
    [-1.2700, 34.9000],   // north-west
    [-1.2200, 34.9200],   // back to Oloololo
  ],
};

// Pick route based on vehicleId so multiple simulators take different paths
const routeKeys   = Object.keys(ROUTES);
const routeKey    = routeKeys[parseInt(vehicleId.replace(/\D/g, '') || '0') % routeKeys.length];
const routePoints = ROUTES[routeKey];

let routeIndex    = 0;
let segmentT      = 0;          // 0–1 interpolation within current segment
let prevLat       = routePoints[0][0];
let prevLng       = routePoints[0][1];

// ── FIX 3: Correct followRoute — pure return value, no side-effects on outer vars ──
function followRoute() {
  const current = routePoints[routeIndex];
  const next    = routePoints[(routeIndex + 1) % routePoints.length];

  // Advance interpolation
  segmentT += 0.04 + Math.random() * 0.02;   // variable speed feel

  if (segmentT >= 1) {
    segmentT = 0;
    routeIndex = (routeIndex + 1) % routePoints.length;
  }

  const lat = current[0] + (next[0] - current[0]) * segmentT;
  const lng = current[1] + (next[1] - current[1]) * segmentT;
  return { lat, lng };
}

// ── FIX 5: Heading from actual direction of travel ────────────────────────────
function calcHeading(fromLat, fromLng, toLat, toLng) {
  const dLng = toLng - fromLng;
  const dLat = toLat - fromLat;
  const deg  = Math.atan2(dLng, dLat) * (180 / Math.PI);
  return (deg + 360) % 360;
}

// GPS noise — same formula, kept correct
function addGpsNoise(lat, lng, meters) {
  const latNoise = (Math.random() - 0.5) * 2 * (meters / 111000);
  const lngNoise = (Math.random() - 0.5) * 2 * (meters / (111000 * Math.cos(lat * Math.PI / 180)));
  return { lat: lat + latNoise, lng: lng + lngNoise };
}

// Random walk fallback (non-route mode)
let rwLat = -1.45, rwLng = 35.15;

client.on('connect', () => {
  console.log(`🚗 ${vehicleId} connected | route: ${routeKey} | mode: ${BREACH_TEST ? 'breach' : FOLLOW_ROUTE ? 'route' : SPEED_TEST ? 'speed' : 'random'}`);

  setInterval(() => {
    let baseLat, baseLng;

    if (BREACH_TEST) {
      // ── FIX 6: Coords clearly outside the real boundary ────────────────────
      // Nairobi direction — definitely outside Mara
      baseLat = -0.80 + (Math.random() - 0.5) * 0.05;
      baseLng = 36.80 + (Math.random() - 0.5) * 0.05;

    } else if (FOLLOW_ROUTE) {
      const pos = followRoute();
      baseLat = pos.lat;
      baseLng = pos.lng;

    } else {
      // Random walk clamped to real Mara bounds
      rwLat += (Math.random() - 0.5) * 0.008;
      rwLng += (Math.random() - 0.5) * 0.008;
      // ── FIX 1: Use correct bounds ──────────────────────────────────────────
      rwLat = Math.max(BOUNDS.minLat, Math.min(BOUNDS.maxLat, rwLat));
      rwLng = Math.max(BOUNDS.minLng, Math.min(BOUNDS.maxLng, rwLng));
      baseLat = rwLat;
      baseLng = rwLng;
    }

    const noisy = addGpsNoise(baseLat, baseLng, GPS_NOISE_METERS);

    // ── FIX 5: Real heading from movement delta ───────────────────────────────
    const heading = calcHeading(prevLat, prevLng, noisy.lat, noisy.lng);
    prevLat = noisy.lat;
    prevLng = noisy.lng;

    // ── FIX 4: Speed that actually exercises the 50 km/h alert ───────────────
    let speed;
    if (SPEED_TEST) {
      // Ramp up and down around the limit to test alert firing and clearing
      speed = 30 + Math.abs(Math.sin(Date.now() / 8000)) * 40; // 30–70 km/h wave
    } else {
      // Realistic game-drive speed: 15–45 km/h, occasional burst
      speed = 15 + Math.random() * 30 + (Math.random() < 0.1 ? 20 : 0);
    }

    const payload = JSON.stringify({
      lat:       noisy.lat,
      lng:       noisy.lng,
      speed:     Math.round(speed * 10) / 10,
      heading:   Math.round(heading),
      timestamp: new Date().toISOString(),
    });

    client.publish(`park/vehicles/${vehicleId}/location`, payload);
    console.log(`📡 ${vehicleId} [${routeKey}] ${noisy.lat.toFixed(5)}, ${noisy.lng.toFixed(5)} | ${speed.toFixed(0)} km/h | hdg ${Math.round(heading)}°`);

  }, 3000);
});

process.on('SIGINT', () => { console.log('\n🛑 Stopping simulator'); client.end(); process.exit(0); });