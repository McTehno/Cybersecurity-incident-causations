#!/usr/bin/env python3
"""Generate the compact incident records used by the CyberGlobe connections view.

Reads the same deduplicated UMD CISSM dataset as `generate_incident_counts.py`
and keeps only what the visualization needs: date, attributed actor country,
target country, incident type, actor type and target sector. Organisation names, actor names
and descriptions are deliberately left out of the public file.

Usage (from cyber-globe/):
    python scripts/generate_connections.py
"""

from __future__ import annotations

import csv
import json
from datetime import date
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
APP_DIR = SCRIPT_DIR.parent
SOURCE_CSV = APP_DIR.parent / "global" / "data" / "processed" / "umd_global" / "umd_global_deduplicated.csv"
GEOGRAPHY_JSON = APP_DIR / "public" / "data" / "geography" / "countries-globe.geojson"
OUTPUT_JSON = APP_DIR / "public" / "data" / "incidents" / "connections.json"

START_YEAR = 2014
END_YEAR = 2025
EPOCH = date(START_YEAR, 1, 1)

# Index stored in a record when a value is undetermined in the source.
UNKNOWN = -1

INCIDENT_TYPES = ["Disruptive", "Exploitive", "Mixed"]

# NAICS two-digit code -> Slovenian sector label.
SECTORS = {
    "11": "Kmetijstvo",
    "21": "Rudarstvo",
    "22": "Energetika in komunalna oskrba",
    "23": "Gradbeništvo",
    "31": "Predelovalne dejavnosti",
    "32": "Predelovalne dejavnosti",
    "33": "Predelovalne dejavnosti",
    "42": "Trgovina",
    "44": "Trgovina",
    "45": "Trgovina",
    "48": "Transport in skladiščenje",
    "49": "Transport in skladiščenje",
    "51": "Informacijske dejavnosti",
    "52": "Finance in zavarovalništvo",
    "53": "Nepremičnine",
    "54": "Strokovne in tehnične dejavnosti",
    "55": "Upravljanje podjetij",
    "56": "Administrativne dejavnosti",
    "61": "Izobraževanje",
    "62": "Zdravstvo in socialno varstvo",
    "71": "Umetnost in rekreacija",
    "72": "Gostinstvo",
    "81": "Druge storitve",
    "92": "Javna uprava",
}

# The anchor is a symbolic point, not the location of an attack. By default it is
# the centroid of the largest polygon. Russia's centroid lies in Siberia, so the
# featured pair uses the capitals instead.
ANCHOR_OVERRIDES = {"RUS": (55.75, 37.62), "UKR": (50.45, 30.52)}

# Reference dates drawn on the timeline. `pair` limits a mark to one country pair.
MILESTONES = [
    {"date": "2022-02-24", "label": "24. 2. 2022 · invazija", "split": True},
    {"date": "2017-06-27", "label": "27. 6. 2017 · NotPetya", "pair": ["RUS", "UKR"]},
]


def ring_centroid(ring: list[list[float]]) -> tuple[float, float, float]:
    """Return (absolute area, latitude, longitude) of a closed GeoJSON ring."""
    area = lng = lat = 0.0
    for (x0, y0, *_), (x1, y1, *_) in zip(ring, ring[1:]):
        cross = x0 * y1 - x1 * y0
        area += cross / 2
        lng += (x0 + x1) * cross
        lat += (y0 + y1) * cross
    if area == 0:
        return 0.0, ring[0][1], ring[0][0]
    return abs(area), lat / (6 * area), lng / (6 * area)


def load_countries() -> dict[str, dict]:
    """Map ISO-3 to the Slovenian name and the anchor of every drawable country."""
    features = json.loads(GEOGRAPHY_JSON.read_text(encoding="utf-8"))["features"]
    countries = {}
    for feature in features:
        iso3 = feature["properties"]["iso3"]
        if not iso3:
            continue
        geometry = feature["geometry"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        _, lat, lng = max(ring_centroid(polygon[0]) for polygon in polygons)
        lat, lng = ANCHOR_OVERRIDES.get(iso3, (lat, lng))
        countries[iso3] = {
            "iso3": iso3,
            "name": feature["properties"]["name"],
            "lat": round(lat, 2),
            "lng": round(lng, 2),
        }
    return countries


ACTOR_LABELS = {
    "Hacktivist": "Haktivisti",
    "Nation-State": "Državni akterji",
    "Criminal": "Kriminalni akterji",
    "Hobbyist": "Ljubiteljski akterji",
    "Terrorist": "Teroristični akterji",
    "Language Model": "Jezikovni modeli",
    "Undetermined": "Neopredeljeno",
}


def main() -> None:
    if not SOURCE_CSV.exists():
        raise FileNotFoundError(f"Source CSV not found: {SOURCE_CSV}")

    drawable = load_countries()
    sectors = list(dict.fromkeys(SECTORS.values()))
    rows = []
    excluded = 0

    with SOURCE_CSV.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        for row in csv.DictReader(handle):
            year = (row.get("year") or "").strip()
            if not year.isdigit() or not START_YEAR <= int(year) <= END_YEAR:
                continue
            target = (row.get("country_iso3") or "").strip().upper()
            if target not in drawable:
                excluded += 1
                continue
            actor = (row.get("actor_country_iso3") or "").strip().upper()
            day = (date.fromisoformat(row["event_date"][:10]) - EPOCH).days
            rows.append((
                day, actor if actor in drawable else None, target,
                row["event_type"], row["industry_code"][:2], row["actor_type"].strip(),
            ))

    rows.sort(key=lambda item: item[0])
    used = sorted({code for row in rows for code in (row[1], row[2]) if code})
    country_index = {iso3: index for index, iso3 in enumerate(used)}
    actor_index = {name: i for i, name in enumerate(ACTOR_LABELS)}
    type_index = {name: index for index, name in enumerate(INCIDENT_TYPES)}
    sector_index = {code: sectors.index(label) for code, label in SECTORS.items()}

    payload = {
        "meta": {
            "source": "UMD CISSM Cyber Events (deduplicirano)",
            "startYear": START_YEAR,
            "endYear": END_YEAR,
            "excluded": excluded,
            "recordFields": ["day", "actor", "target", "type", "sector", "actorType"],
            "milestones": MILESTONES,
        },
        "types": INCIDENT_TYPES,
        "actorTypes": list(ACTOR_LABELS.values()),
        "sectors": sectors,
        "countries": [drawable[iso3] for iso3 in used],
        "records": [
            [
                day,
                country_index.get(actor, UNKNOWN),
                country_index[target],
                type_index.get(kind, UNKNOWN),
                sector_index.get(sector, UNKNOWN),
                actor_index[actor_type],
            ]
            for day, actor, target, kind, sector, actor_type in rows
        ],
    }

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUTPUT_JSON} ({OUTPUT_JSON.stat().st_size / 1024:.0f} KB)")
    print(f"  Records: {len(rows)}, without a drawable target: {excluded}")


if __name__ == "__main__":
    main()
