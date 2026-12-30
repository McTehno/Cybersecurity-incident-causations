#!/usr/bin/env python3
"""Generate a compact country-by-year incident counts JSON for CyberGlobe.

Reads the deduplicated UMD CISSM global dataset and outputs only the aggregated
counts needed for choropleth coloring, hover tooltips, and summary KPIs.
Keeping the shipped asset small (~12 KB instead of a 13 MB CSV) avoids blocking
initial page load in the browser and keeps the template easy to swap out.

Usage (from cyber-globe/):
    python scripts/generate_incident_counts.py
"""

from __future__ import annotations

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

# Resolve paths relative to this script so it works from any working directory.
SCRIPT_DIR = Path(__file__).resolve().parent
APP_DIR = SCRIPT_DIR.parent
SOURCE_CSV = APP_DIR.parent / "global" / "data" / "processed" / "umd_global" / "umd_global_deduplicated.csv"
OUTPUT_JSON = APP_DIR / "public" / "data" / "incidents" / "country-counts.json"

# Match the full completed years shown in the presentation (Slide 6) and the
# Timeline component; partial 2026 rows are intentionally excluded so annual
# comparisons and the choropleth scale remain consistent.
START_YEAR = 2014
END_YEAR = 2025


def main() -> None:
    if not SOURCE_CSV.exists():
        raise FileNotFoundError(f"Source CSV not found: {SOURCE_CSV}")

    # Totals count every incident row in the period (including records where
    # country_iso3 is undetermined or blank) so the global KPI matches the
    # dataset size rather than silently dropping unattributed events.
    totals_by_year: Counter[int] = Counter()
    total_all = 0

    # Country counts map ISO-3 -> { "all": n, "<year>": n } for non-zero years.
    country_all: Counter[str] = Counter()
    country_by_year: dict[str, Counter[int]] = defaultdict(Counter)

    with SOURCE_CSV.open("r", encoding="utf-8", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            raw_year = (row.get("year") or "").strip()
            if not raw_year.isdigit():
                continue

            year = int(raw_year)
            if year < START_YEAR or year > END_YEAR:
                continue

            total_all += 1
            totals_by_year[year] += 1

            # Join strictly on ISO-3 rather than English/Slovenian country names
            # because countries-globe.geojson localizes names to Slovenian.
            iso3 = (row.get("country_iso3") or "").strip().upper()
            if not iso3:
                continue

            country_all[iso3] += 1
            country_by_year[iso3][year] += 1

    years = list(range(START_YEAR, END_YEAR + 1))

    totals_payload: dict[str, int] = {"all": total_all}
    for year in years:
        totals_payload[str(year)] = totals_by_year.get(year, 0)

    countries_payload: dict[str, dict[str, int]] = {}
    for iso3 in sorted(country_all.keys()):
        entry: dict[str, int] = {"all": country_all[iso3]}
        # Omit zero-count years to keep the JSON minimal; the frontend treats
        # missing year keys as 0.
        for year in years:
            count = country_by_year[iso3].get(year, 0)
            if count > 0:
                entry[str(year)] = count
        countries_payload[iso3] = entry

    payload = {
        "meta": {
            "source": "UMD CISSM Cyber Events (deduplicirano)",
            "period": f"{START_YEAR}–{END_YEAR}",
            "years": years,
        },
        "totals": totals_payload,
        "countries": countries_payload,
    }

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    # Compact separators minimize transfer size while keeping UTF-8 dashes intact.
    OUTPUT_JSON.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    size_kb = OUTPUT_JSON.stat().st_size / 1024
    print(f"Wrote {OUTPUT_JSON} ({size_kb:.1f} KB)")
    print(f"  Period: {START_YEAR}–{END_YEAR}")
    print(f"  Total incidents (all): {total_all}")
    print(f"  Countries with ISO-3: {len(countries_payload)}")
    print(f"  USA.all: {countries_payload.get('USA', {}).get('all', 0)}")
    print(f"  SVN.all: {countries_payload.get('SVN', {}).get('all', 0)}")


if __name__ == "__main__":
    main()
