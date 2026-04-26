import mqtt from 'mqtt';

const client = mqtt.connect('mqtt://localhost:1883');
const vehicleId = 'TRK001';   // Must match one in your vehicles table

// Start position (inside the park boundary)
let lat = -1.5;   // Maasai Mara latitude
let lng = 35.2;   // Maasai Mara longitude

client.on('connect', () => {
  console.log('🚗 Mock device connected to MQTT');
  
  // Keep movement within park bounds
setInterval(() => {
  // Small random movement (stay within ~50km of center)
  lat += (Math.random() - 0.5) * 0.01;
  lng += (Math.random() - 0.5) * 0.01;
  
  // Clamp to park bounds
  lat = Math.max(-1.9, Math.min(-1.0, lat));
  lng = Math.max(35.0, Math.min(36.0, lng));
    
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