import json
import pyproj
from shapely.geometry import shape, mapping
from shapely.ops import transform

# Define projections
project = pyproj.Transformer.from_crs("EPSG:32737", "EPSG:4326", always_xy=True).transform

# Load your original GeoJSON – adjust filename/path as needed
input_file = 'frontend/src/data/geoData/river.geojson'   # change to your actual file
output_file = 'frontend/src/data/geoData/wgs84/river_wgs84.geojson'

with open(input_file, 'r') as f:
    data = json.load(f)

converted_features = []
for feature in data['features']:
    geom = shape(feature['geometry'])
    geom_wgs84 = transform(project, geom)
    converted_features.append({
        "type": "Feature",
        "properties": feature['properties'],
        "geometry": mapping(geom_wgs84)
    })

output = {
    "type": "FeatureCollection",
    "name": data.get("name", "converted"),
    "crs": {"type": "name", "properties": {"name": "EPSG:4326"}},
    "features": converted_features
}

with open(output_file, 'w') as f:
    json.dump(output, f, indent=2)

print(f"✅ Converted {len(converted_features)} features to WGS84")