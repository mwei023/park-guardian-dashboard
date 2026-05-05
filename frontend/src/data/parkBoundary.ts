// Park boundary coordinates for Maasai Mara / Serengeti
// Extracted from exportMaraBoundary.geojson
// Coordinates in [lat, lng] format for Leaflet

import boundaryJson from './geoData/exportMaraBoundary.geojson?raw';

interface GeoJsonFeature {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

const boundaryData = JSON.parse(boundaryJson) as GeoJsonFeatureCollection;

// Extract only the Maasai Mara (Kenya) boundary polygon
function extractBoundary(): Array<[number, number]> {
  const features = boundaryData.features;
  
  // Priority list: Mara conservancies in Kenya only
  const priorityNames = [
    'Masai Mara National Reserve',  // Main Kenya reserve
    'Mara North Conservancy',      // Kenya
    'Mara Triangle Conservancy', // Kenya
    'Naboisho Conservancy',       // Kenya
    'Olare Orok Conservancy'     // Kenya
  ];
  
  // First try to find exact match for Masai Mara National Reserve (Kenya)
  for (const name of priorityNames) {
    for (const feature of features) {
      const props = feature.properties;
      const featureName = props?.name as string | undefined;
      
      if (featureName === name) {
        const geom = feature.geometry;
        
        if (geom.type === 'Polygon') {
          const ring = geom.coordinates[0] as number[][];
          return ring.map(c => [c[1], c[0]] as [number, number]);
        } else if (geom.type === 'MultiPolygon') {
          const allCoords: Array<[number, number]> = [];
          for (const poly of geom.coordinates) {
            const ring = poly[0] as number[][];
            allCoords.push(...ring.map(c => [c[1], c[0]] as [number, number]));
          }
          return allCoords;
        }
      }
    }
  }
  
  // Fallback: return empty array if not found
  return [];
}

// Export the boundary coordinates
export const PARK_BOUNDARY: Array<[number, number]> = extractBoundary();

// Log info
console.log(`🗺️ Park Boundary loaded: ${PARK_BOUNDARY.length} vertices`);
if (PARK_BOUNDARY.length > 0) {
  console.log(`  Sample: ${PARK_BOUNDARY[0]}`);
}
