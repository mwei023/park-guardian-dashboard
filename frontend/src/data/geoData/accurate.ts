// Accurate GeoJSON data for the Park Guardian Dashboard
// All data is in WGS84 (EPSG:4326) format - coordinates are [lng, lat]

// Type definitions
export type GeoJsonFeature = {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry: {
    type: 'LineString' | 'Polygon' | 'MultiPolygon' | 'Point';
    coordinates: number[] | number[][] | number[][][] | number[][][][];
  };
};

export type GeoJsonFeatureCollection = {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
};

// Bounding box for Masai Mara (Kenya only)
// Bounds used to filter PoIs/roads/water into the Masai Mara area.
// NOTE: expanded slightly so main gate markers (e.g. Musiara/Oloolaimutia/Klein's)
// are included in the rendered POI set.
const MARA_BOUNDS = {
  minLat: -1.90,
  maxLat: -1.10,
  minLng: 34.70,
  maxLng: 35.45
};


function isInMaraBounds(coords: number[][]): boolean {
  if (!coords || coords.length === 0) return false;
  for (const c of coords) {
    const lng = c[0];
    const lat = c[1];
    if (lat >= MARA_BOUNDS.minLat && lat <= MARA_BOUNDS.maxLat &&
        lng >= MARA_BOUNDS.minLng && lng <= MARA_BOUNDS.maxLng) {
      return true;
    }
  }
  return false;
}

function getFeatureCoords(feature: GeoJsonFeature): number[][] | null {
  const geom = feature.geometry;
  if (geom.type === 'LineString') {
    return geom.coordinates as number[][];
  } else if (geom.type === 'Polygon') {
    return (geom.coordinates as number[][][])[0];
  } else if (geom.type === 'MultiPolygon') {
    const polys = geom.coordinates as number[][][][];
    if (polys.length > 0) return polys[0][0];
  }
  return null;
}

function categorizeRoads(roads: GeoJsonFeatureCollection): { major: GeoJsonFeature[]; minor: GeoJsonFeature[] } {
  const major: GeoJsonFeature[] = [];
  const minor: GeoJsonFeature[] = [];
  
  const majorHighwayTypes = ['primary', 'secondary', 'trunk', 'tertiary', 'residential'];
  const minorHighwayTypes = ['track', 'service', 'path', 'unclassified', 'footway', 'cycleway'];
  
  for (const feature of roads.features) {
    const highway = feature.properties?.highway as string | undefined;
    if (!highway) continue;
    
    const coords = getFeatureCoords(feature);
    if (!coords || !isInMaraBounds(coords)) continue;
    
    if (majorHighwayTypes.includes(highway)) {
      major.push(feature);
    } else if (minorHighwayTypes.includes(highway)) {
      minor.push(feature);
    }
  }
  
  return { major, minor };
}

function categorizeWater(water: GeoJsonFeatureCollection): { lines: GeoJsonFeature[]; polygons: GeoJsonFeature[] } {
  const lines: GeoJsonFeature[] = [];
  const polygons: GeoJsonFeature[] = [];
  
  for (const feature of water.features) {
    const coords = getFeatureCoords(feature);
    if (!coords || !isInMaraBounds(coords)) continue;
    
    const geomType = feature.geometry.type;
    const waterway = feature.properties?.waterway as string | undefined;
    
    if (geomType === 'LineString' || waterway) {
      lines.push(feature);
    } else {
      polygons.push(feature);
    }
  }
  
  return { lines, polygons };
}

export interface LoadedGeoData {
  boundary: GeoJsonFeatureCollection;
  majorRoads: GeoJsonFeatureCollection;
  minorRoads: GeoJsonFeatureCollection;
  waterLines: GeoJsonFeatureCollection;
  waterPolygons: GeoJsonFeatureCollection;
  pois: GeoJsonFeatureCollection;
}

// Load GeoJSON data using fetch - loads via HTTP as static assets (not bundled into JS)
// This is much more memory efficient than importing large JSON files
export async function loadGeoData(): Promise<LoadedGeoData> {
  // Fetch JSON files as static assets - Vite serves these separately without bundling into JS
  const baseUrl = import.meta.env.BASE_URL || '/';
  
  const [boundaryRes, roadsRes, waterRes, poiRes] = await Promise.all([
    fetch(`${baseUrl}geoData/exportMaraBoundary.geojson`),
    fetch(`${baseUrl}geoData/exportRoadsTracksandBridges.geojson`),
    fetch(`${baseUrl}geoData/exportWaterRiversStreamsLakesWetlands.geojson`),
    fetch(`${baseUrl}geoData/exportPoI.geojson`)
  ]);

  const [boundaryData, roadsData, waterData, poiData] = await Promise.all([
    boundaryRes.json(),
    roadsRes.json(),
    waterRes.json(),
    poiRes.json()
  ]);

  const roadCategories = categorizeRoads(roadsData);
  const waterCategories = categorizeWater(waterData);

  // Filter POIs to points and filter to Masai Mara Kenya area
  const pois: GeoJsonFeature[] = [];
  for (const feature of (poiData.features || [])) {
    if (feature.geometry?.type !== 'Point') continue;
    const coords = feature.geometry.coordinates;
    if (!coords || coords.length < 2) continue;
    const lat = coords[1];
    const lng = coords[0];
    if (lat >= MARA_BOUNDS.minLat && lat <= MARA_BOUNDS.maxLat &&
        lng >= MARA_BOUNDS.minLng && lng <= MARA_BOUNDS.maxLng) {
      pois.push(feature);
    }
  }

  console.log('🗺️ GeoJSON Data Loaded:');
  console.log(`  - Boundary: ${boundaryData.features?.length ?? 0} features`);
  console.log(`  - Major Roads: ${roadCategories.major.length} features`);
  console.log(`  - Minor Roads: ${roadCategories.minor.length} features`);
  console.log(`  - Water Lines: ${waterCategories.lines.length} features`);
  console.log(`  - Water Polygons: ${waterCategories.polygons.length} features`);
  console.log(`  - POIs: ${pois.length} features`);

  return {
    boundary: {
      type: 'FeatureCollection',
      features: boundaryData.features ?? [],
    },
    majorRoads: {
      type: 'FeatureCollection',
      features: roadCategories.major,
    },
    minorRoads: {
      type: 'FeatureCollection',
      features: roadCategories.minor,
    },
    waterLines: {
      type: 'FeatureCollection',
      features: waterCategories.lines,
    },
    waterPolygons: {
      type: 'FeatureCollection',
      features: waterCategories.polygons,
    },
    pois: {
      type: 'FeatureCollection',
      features: pois,
    }
  };
}
