from pathlib import Path

import pandas as pd
import requests

GLOBAL_DIR = Path(__file__).resolve().parents[2]

OUTPUT_PATH = (
    GLOBAL_DIR / "data/processed/comparative/"
    "world_bank_recovered_values.csv"
)

WB_INDICATORS = {
    "industry_gdp_pct": "NV.IND.TOTL.ZS",
    "services_gdp_pct": "NV.SRV.TOTL.ZS",
    "broadband_per_100": "IT.NET.BBND.P2"
}

MISSING_REQUESTS = {
    "USA": {
        "industry_gdp_pct": [2022, 2023, 2024],
        "services_gdp_pct": [2022, 2023, 2024]
    },
    "CAN": {
        "industry_gdp_pct": [2023, 2024],
        "services_gdp_pct": [2023, 2024]
    },
    "JPN": {
        "broadband_per_100": [2024]
    }
}


def fetch_indicator(country, indicator, years):
    """Retrieve indicator values from the World Bank API."""

    url = (
        f"https://api.worldbank.org/v2/country/{country}"
        f"/indicator/{WB_INDICATORS[indicator]}"
    )

    response = requests.get(
        url,
        params={
            "format": "json",
            "date": f"{min(years)}:{max(years)}",
            "per_page": 100
        },
        timeout=30
    )

    response.raise_for_status()
    data = response.json()

    if not isinstance(data, list) or len(data) < 2:
        raise ValueError(f"Unexpected API response: {country}, {indicator}")

    values = {
        int(record["date"]): record["value"]
        for record in (data[1] or [])
    }

    return [
        {
            "country_iso3": country,
            "year": year,
            "indicator": indicator,
            "value": values.get(year),
            "source": "World Bank API"
        }
        for year in years
    ]


def main():
    records = []

    for country, indicators in MISSING_REQUESTS.items():
        for indicator, years in indicators.items():
            records.extend(
                fetch_indicator(country, indicator, years)
            )

    recovered = pd.DataFrame(records)

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    recovered.to_csv(OUTPUT_PATH, index=False)

    print(recovered.to_string(index=False))
    print(f"\nRequested values: {len(recovered)}")
    print(f"Recovered values: {recovered['value'].notna().sum()}")
    print(f"Missing values: {recovered['value'].isna().sum()}")
    print(f"\nSaved to: {OUTPUT_PATH}")


if __name__ == "__main__":
    main()