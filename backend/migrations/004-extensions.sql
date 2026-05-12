-- Add driver assignment to vehicles and additional fields
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS driver_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS park_id UUID REFERENCES parks(id);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS colour VARCHAR(20);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS assigned_zone VARCHAR(255);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS last_position_update TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_vehicles_park_id ON vehicles(park_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_driver_id ON vehicles(driver_id);

-- Add park_id to geofences
ALTER TABLE geofences ADD COLUMN IF NOT EXISTS park_id UUID REFERENCES parks(id);
ALTER TABLE geofences ADD COLUMN IF NOT EXISTS alert_rules JSONB DEFAULT '{}';
ALTER TABLE geofences ADD COLUMN IF NOT EXISTS buffer_meters INTEGER DEFAULT 0;
ALTER TABLE geofences ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES users(id);

CREATE INDEX IF NOT EXISTS idx_geofences_park_id ON geofences(park_id);

-- Add park_id to alerts if not exists
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS park_id UUID REFERENCES parks(id);
CREATE INDEX IF NOT EXISTS idx_alerts_park_id ON alerts(park_id);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id INTEGER REFERENCES vehicles(id),
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) NOT NULL CHECK (type IN ('alert', 'message', 'info', 'warning')),
  priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  is_read BOOLEAN DEFAULT false,
  action_url VARCHAR(500),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

-- System settings table
CREATE TABLE IF NOT EXISTS system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  park_id UUID NOT NULL REFERENCES parks(id),
  settings_key VARCHAR(100) NOT NULL,
  settings_value JSONB NOT NULL,
  updated_by UUID REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(park_id, settings_key)
);

CREATE INDEX IF NOT EXISTS idx_settings_park_id ON system_settings(park_id);

-- Insert default system settings for Mara park
INSERT INTO system_settings (park_id, settings_key, settings_value)
SELECT id, 'speed_limit_kmh', '50'::jsonb FROM parks WHERE name = 'Maasai Mara'
ON CONFLICT DO NOTHING;

INSERT INTO system_settings (park_id, settings_key, settings_value)
SELECT id, 'breach_threshold_meters', '100'::jsonb FROM parks WHERE name = 'Maasai Mara'
ON CONFLICT DO NOTHING;

INSERT INTO system_settings (park_id, settings_key, settings_value)
SELECT id, 'mqtt_broker_url', 'mqtt://127.0.0.1:1883'::jsonb FROM parks WHERE name = 'Maasai Mara'
ON CONFLICT DO NOTHING;

-- Reports table
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  park_id UUID NOT NULL REFERENCES parks(id),
  report_type VARCHAR(50) NOT NULL CHECK (report_type IN ('daily_summary', 'breach_log', 'speed_violations', 'alert_frequency')),
  report_data JSONB NOT NULL,
  generated_by UUID REFERENCES users(id),
  generated_at TIMESTAMP DEFAULT NOW(),
  period_start DATE,
  period_end DATE
);

CREATE INDEX IF NOT EXISTS idx_reports_park_id ON reports(park_id);
CREATE INDEX IF NOT EXISTS idx_reports_generated_at ON reports(generated_at);
