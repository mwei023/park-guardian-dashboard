-- backend/migrations/005-system-settings.sql
-- Run: psql $DATABASE_URL -f migrations/005-system-settings.sql

CREATE TABLE IF NOT EXISTS system_settings (
  id             SERIAL PRIMARY KEY,
  park_id        INTEGER,                    -- NULL = global default
  settings_key   VARCHAR(100) NOT NULL,
  settings_value JSONB        NOT NULL,      -- store as {value: x} for type safety
  description    TEXT,
  updated_at     TIMESTAMPTZ  DEFAULT NOW(),
  updated_by     INTEGER,                    -- FK to users.id
  UNIQUE (park_id, settings_key)
);

CREATE INDEX IF NOT EXISTS idx_system_settings_park ON system_settings(park_id);

-- Seed defaults (global, park_id = NULL)
INSERT INTO system_settings (park_id, settings_key, settings_value, description)
VALUES
  (NULL, 'speed_limit_kmh',              '{"value": 50}',  'Maximum allowed speed inside the park (km/h)'),
  (NULL, 'consecutive_breach_threshold', '{"value": 3}',   'Number of consecutive out-of-fence readings before a confirmed breach alert fires'),
  (NULL, 'proximity_warning_meters',     '{"value": 150}', 'Distance from boundary (metres) that triggers a proximity warning'),
  (NULL, 'route_deviation_meters',       '{"value": 200}', 'Distance from nearest designated route (metres) before a deviation alert fires'),
  (NULL, 'mqtt_broker_url',              '{"value": "mqtt://127.0.0.1:1883"}', 'MQTT broker connection URL'),
  (NULL, 'alert_email_recipients',       '{"value": ""}',  'Comma-separated list of email addresses that receive alert notifications')
ON CONFLICT (park_id, settings_key) DO NOTHING;

-- Verify
SELECT settings_key, settings_value->>'value' AS value, description
FROM system_settings
ORDER BY settings_key;