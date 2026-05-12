-- ParkSafe Database Schema
-- Initial migration for vehicle tracking and geofencing system

-- Enable PostGIS extension for geospatial queries
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS uuid-ossp;

-- Vehicles table
CREATE TABLE IF NOT EXISTS vehicles (
  id SERIAL PRIMARY KEY,
  tracker_id VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'normal' CHECK (status IN ('normal', 'warning', 'alert')),
  vehicle_type VARCHAR(100),
  driver_name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index on tracker_id for faster lookups
CREATE INDEX IF NOT EXISTS idx_vehicles_tracker_id ON vehicles(tracker_id);

-- Vehicle positions table (history)
CREATE TABLE IF NOT EXISTS vehicle_positions (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  lat DECIMAL(10, 8) NOT NULL,
  lng DECIMAL(11, 8) NOT NULL,
  speed DECIMAL(6, 2) DEFAULT 0,
  heading DECIMAL(5, 2),
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  geom GEOMETRY(Point, 4326)
);

-- Create spatial index for efficient geospatial queries
CREATE INDEX IF NOT EXISTS idx_vehicle_positions_geom ON vehicle_positions USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_vehicle_positions_vehicle_id ON vehicle_positions(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_vehicle_positions_timestamp ON vehicle_positions(timestamp);

-- Alerts table
CREATE TABLE IF NOT EXISTS alerts (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  type VARCHAR(100) NOT NULL CHECK (type IN ('geofence_breach', 'sos', 'speed', 'maintenance', 'warning')),
  message TEXT,
  severity VARCHAR(50) NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  is_resolved BOOLEAN DEFAULT FALSE,
  acknowledged BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP
);

-- Create indexes on alerts for queries
CREATE INDEX IF NOT EXISTS idx_alerts_vehicle_id ON alerts(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at);
CREATE INDEX IF NOT EXISTS idx_alerts_is_resolved ON alerts(is_resolved);

-- Geofences table (for storing custom geofences)
CREATE TABLE IF NOT EXISTS geofences (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  fence_type VARCHAR(50) DEFAULT 'boundary' CHECK (fence_type IN ('boundary', 'restricted', 'patrol_zone', 'buffer')),
  buffer_meters INTEGER DEFAULT 0,
  geom GEOMETRY(Polygon, 4326) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create spatial index for geofences
CREATE INDEX IF NOT EXISTS idx_geofences_geom ON geofences USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_geofences_type ON geofences(fence_type);
CREATE INDEX IF NOT EXISTS idx_geofences_active ON geofences(is_active);

-- Geofence breach log (for audit trail and pattern analysis)
CREATE TABLE IF NOT EXISTS geofence_breach_log (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  geofence_id INTEGER REFERENCES geofences(id) ON DELETE SET NULL,
  lat DECIMAL(10, 8) NOT NULL,
  lng DECIMAL(11, 8) NOT NULL,
  breach_type VARCHAR(50) NOT NULL CHECK (breach_type IN ('boundary_exit', 'restricted_entry', 'route_deviation', 'proximity_warning')),
  severity VARCHAR(50) NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  distance_meters INTEGER,
  heading DECIMAL(5, 2),
  speed DECIMAL(6, 2),
  consecutive_count INTEGER DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_breach_log_vehicle ON geofence_breach_log(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_breach_log_created ON geofence_breach_log(created_at);
CREATE INDEX IF NOT EXISTS idx_breach_log_type ON geofence_breach_log(breach_type);

-- Sample data: Insert default vehicles for testing
INSERT INTO vehicles (tracker_id, name, vehicle_type, driver_name)
VALUES
  ('TRK001', 'Ranger Alpha', 'Jeep', 'John Mwangi'),
  ('TRK002', 'Patrol Bravo', 'Truck', 'Sarah Kipchoge'),
  ('TRK003', 'Scout Charlie', 'ATV', 'Mike Rotich'),
  ('TRK004', 'Unit Delta', 'Jeep', 'Lisa Tanui'),
  ('TRK005', 'Rescue Echo', 'Ambulance', 'David Kiplagat')
ON CONFLICT (tracker_id) DO NOTHING;

-- Sample geofence: Park boundary (Maasai Mara)
INSERT INTO geofences (name, description, geom)
VALUES (
  'Park Boundary',
  'Maasai Mara National Reserve primary boundary',
  ST_GeomFromText('POLYGON((35.0 -1.9, 36.0 -1.9, 36.0 -1.0, 35.0 -1.0, 35.0 -1.9))', 4326)
)
ON CONFLICT DO NOTHING;

-- Function to update vehicle_positions geom from lat/lng
CREATE OR REPLACE FUNCTION update_vehicle_position_geom()
RETURNS TRIGGER AS $$
BEGIN
  NEW.geom := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically set geom when inserting position
CREATE TRIGGER trigger_update_vehicle_position_geom
BEFORE INSERT ON vehicle_positions
FOR EACH ROW
EXECUTE FUNCTION update_vehicle_position_geom();

-- Function to update vehicle updated_at timestamp
CREATE OR REPLACE FUNCTION update_vehicle_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update vehicle timestamp
CREATE TRIGGER trigger_update_vehicle_timestamp
BEFORE UPDATE ON vehicles
FOR EACH ROW
EXECUTE FUNCTION update_vehicle_timestamp();
