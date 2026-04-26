# convert_geojson.py (run from project root)
import json
import os
from shapely.geometry import shape, mapping
from shapely.ops import transform
import pyproj

# UTM 37S → WGS84 transformer
transformer = pyproj.Transformer.from_crs("EPSG:32737", "EPSG:4326", always_xy=True).transform

INPUT_DIR = "frontend/src/data/geoData"
OUTPUT_DIR = "frontend/src/data/geoData/wgs84"
os.makedirs(OUTPUT_DIR, exist_ok=True)

for filename in os.listdir(INPUT_DIR):
    if not filename.endswith('.geojson'):
        continue
    
    filepath = os.path.join(INPUT_DIR, filename)
    with open(filepath, 'r') as f:
        data = json.load(f)
    
    converted_features = []
    for feature in data.get('features', []):
        try:
            geom = shape(feature['geometry'])
            geom_wgs84 = transform(transformer, geom)
            converted_features.append({
                **feature,
                "geometry": mapping(geom_wgs84)
            })
        except Exception as e:
            print(f"⚠️ Skipping {filename}: {e}")
    
    output = {
        "type": "FeatureCollection",
        "name": filename.replace('.geojson', '_wgs84'),
        "crs": {"type": "name", "properties": {"name": "EPSG:4326"}},
        "features": converted_features
    }
    
    output_path = os.path.join(OUTPUT_DIR, filename)
    with open(output_path, 'w') as f:
        json.dump(output, f, indent=2)
    print(f"✅ Converted {filename} → {output_path}")

print(f"\n🎉 Done! Converted files saved to {OUTPUT_DIR}/")