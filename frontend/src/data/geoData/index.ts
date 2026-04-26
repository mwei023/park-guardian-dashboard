/**
 * Geographic Data Index
 * 
 * Park coordinate system: EPSG::32737 (UTM Zone 37S)
 * 
 * Features:
 * - minorRoutes: Walking trails and minor paths within the park
 * - majorRoutes: Main vehicle and access routes
 * - river: Mara River - natural water feature
 * - riverBuffer: Protection buffer zone around the river (to be populated)
 */

import minorRoutesData from './minorRoutes.geojson';
import majorRoutesData from './majorRoutes.geojson';
import riverData from './river.geojson';
import riverBufferData from './riverBuffer.geojson';

export const GeoData = {
  minorRoutes: minorRoutesData,
  majorRoutes: majorRoutesData,
  river: riverData,
  riverBuffer: riverBufferData,
};

export default GeoData;
