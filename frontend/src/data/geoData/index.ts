/**
 * Geographic Data Index
 * 
 * Park coordinate system: WGS84 (EPSG:4326) - latitude/longitude
 * Converted from original UTM Zone 37S (EPSG:32737)
 * 
 * Features:
 * - minorRoutes: Walking trails and minor paths within the park
 * - majorRoutes: Main vehicle and access routes
 * - river: Mara River - natural water feature
 * - riverBuffer: Protection buffer zone around the river
 */

// Import TypeScript versions of GeoJSON data (auto-generated)
import { majorRoutes } from './majorRoutes';
import { minorRoutes } from './minorRoutes';
import { river } from './river';
import { riverBuffer } from './riverBuffer';

console.log('✅ GeoData loaded:');
console.log('  - Major Routes:', majorRoutes.features?.length || 0, 'features');
console.log('  - Minor Routes:', minorRoutes.features?.length || 0, 'features');
console.log('  - River:', river.features?.length || 0, 'features');
console.log('  - River Buffer:', riverBuffer.features?.length || 0, 'features');

export const GeoData = {
  minorRoutes,
  majorRoutes,
  river,
  riverBuffer,
};

export default GeoData;
