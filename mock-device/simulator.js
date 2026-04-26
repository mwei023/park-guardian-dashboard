import mqtt from 'mqtt';

const client = mqtt.connect('mqtt://localhost:1883');
const vehicleId = 'TRK001';   // Must match one in your vehicles table

// Start position (inside the park boundary)
let lat = -1.2885;
let lng = 36.8225;

client.on('connect', () => {
  console.log('🚗 Mock device connected to MQTT');
  
  setInterval(() => {
    // Simple random walk
    lat += (Math.random() - 0.5) * 0.0005;
    lng += (Math.random() - 0.5) * 0.0005;
    
    const payload = JSON.stringify({
      lat,
      lng,
      speed: 20 + Math.random() * 10,
      heading: Math.random() * 360,
      timestamp: new Date().toISOString()
    });
    
    client.publish(`park/vehicles/${vehicleId}/location`, payload);
    console.log(`📡 Sent ${vehicleId}: ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
  }, 3000);
});

// To test geofence breach, manually set outside coordinates:
// lat = -1.2800; lng = 36.8300;