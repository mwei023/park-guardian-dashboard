-- Create parks table for multi-park support
CREATE TABLE IF NOT EXISTS parks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL UNIQUE,
  country VARCHAR(100),
  region VARCHAR(255),
  description TEXT,
  boundary GEOMETRY(Polygon, 4326),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parks_name ON parks(name);

-- Insert default park (Mara)
INSERT INTO parks (name, country, region, description, boundary)
VALUES (
  'Maasai Mara',
  'Kenya',
  'Narok County',
  'Maasai Mara National Reserve',
  ST_GeomFromText('POLYGON((35.0 -1.9, 36.0 -1.9, 36.0 -1.0, 35.0 -1.0, 35.0 -1.9))', 4326)
)
ON CONFLICT DO NOTHING;
