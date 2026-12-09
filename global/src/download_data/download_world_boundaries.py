"""Download world country boundaries and prepare them for country-level maps.

Source: world-atlas 2.0.2 (Natural Earth 1:50m), https://github.com/topojson/world-atlas
Output: GeoJSON with ISO3 country codes, split at the antimeridian, Antarctica removed.

Usage (from the project root):
    python global/src/download_data/download_world_boundaries.py

Requires: geopandas, pycountry, requests
"""
from pathlib import Path

import geopandas as gpd
import pycountry
import requests
from shapely import affinity
from shapely.geometry import box
from shapely.ops import transform, unary_union

SOURCE_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json"

GLOBAL_DIR = Path(__file__).resolve().parents[2]
RAW_PATH = GLOBAL_DIR / "data/raw/geo/world_atlas_countries_50m.json"
OUTPUT_PATH = GLOBAL_DIR / "data/processed/geo/world_countries_50m.geojson"

# Areas without an ISO 3166 numeric code in world-atlas
MANUAL_ISO3 = {"Kosovo": "XKX", "N. Cyprus": "CYN", "Somaliland": "SOL"}


def download_raw(url=SOURCE_URL, path=RAW_PATH):
    path.parent.mkdir(parents=True, exist_ok=True)
    response = requests.get(url, timeout=60)
    response.raise_for_status()
    path.write_bytes(response.content)
    return path


def numeric_to_iso3(code):
    try:
        return pycountry.countries.get(numeric=str(int(code)).zfill(3)).alpha_3
    except (TypeError, ValueError, AttributeError):
        return None


def split_antimeridian(geometry):
    """Split parts that wrap across 180° so projected maps do not draw stripes."""
    min_x, _, max_x, _ = geometry.bounds
    if max_x - min_x <= 180:
        return geometry

    shifted = transform(lambda x, y: (x if x >= 0 else x + 360, y), geometry).buffer(0)
    east = shifted.intersection(box(0, -90, 180, 90))
    west = affinity.translate(shifted.intersection(box(180, -90, 360, 90)), xoff=-360)
    return unary_union([east, west])


def build_boundaries(raw_path=RAW_PATH, output_path=OUTPUT_PATH):
    world = gpd.read_file(raw_path, layer="countries").set_crs("EPSG:4326")
    world = world.loc[world["name"] != "Antarctica"].explode(index_parts=False)
    world["geometry"] = world.geometry.apply(split_antimeridian)
    world = world.dissolve(by=["id", "name"], as_index=False, dropna=False)

    world["iso3"] = world["id"].map(numeric_to_iso3)
    world["iso3"] = world["iso3"].fillna(world["name"].map(MANUAL_ISO3))

    world = world[["iso3", "name", "geometry"]]
    output_path.parent.mkdir(parents=True, exist_ok=True)
    world.to_file(output_path, driver="GeoJSON")
    return world


if __name__ == "__main__":
    if not RAW_PATH.is_file():
        download_raw()
    boundaries = build_boundaries()
    print(f"Saved: {OUTPUT_PATH} | Countries: {len(boundaries)} | "
          f"Missing ISO3: {boundaries['iso3'].isna().sum()}")
