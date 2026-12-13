"""Prepare annual MAUT input components; calculate no MAUT attributes.

Run from any directory: python global/src/prepare_maut_data.py
Optional --data-dir points to a different global/data directory.
"""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

COUNTRIES = {
    "USA": ("United States of America", "US", "LFS - Current Population Survey"),
    "GBR": ("United Kingdom of Great Britain and Northern Ireland", "GB", "LFS - Labour Force Survey"),
    "DEU": ("Germany", "DE", "LFS - EU Labour Force Survey"),
    "POL": ("Poland", "PL", "LFS - Labour Force Survey"),
}
# Common broad-sector mapping; D+E approximates NAICS Utilities.
SECTORS = {
    "Public Administration": ((92,), ("O",)),
    "Information": ((51,), ("J",)),
    "Finance and Insurance": ((52,), ("K",)),
    "Health Care and Social Assistance": ((62,), ("Q",)),
    "Educational Services": ((61,), ("P",)),
    "Manufacturing": ((31, 32, 33), ("C",)),
    "Transportation and Warehousing": ((48, 49), ("H",)),
    "Utilities": ((22,), ("D", "E")),
    "Professional, Scientific, and Technical Services": ((54,), ("M",)),
}
YEARS = range(2022, 2025)
INCIDENT_YEARS = range(2019, 2025)
KEYS = ["country", "sector", "year"]
VALID_NAICS = {11, 21, 22, 23, 31, 32, 33, 42, 44, 45, 48, 49, 51, 52, 53, 54, 55, 56, 61, 62, 71, 72, 81, 92}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(frame, years, denominator, numerator):
    expected = pd.MultiIndex.from_product([COUNTRIES, SECTORS, years], names=KEYS)
    actual = pd.MultiIndex.from_frame(frame[KEYS])
    require(actual.is_unique and len(actual) == len(expected) and actual.difference(expected).empty,
            "Unexpected or duplicate country-sector-year keys.")
    values = frame[[numerator, denominator]].to_numpy(dtype=float)
    require(np.isfinite(values).all(), "Missing or non-finite numeric values.")
    require((values[:, 0] >= 0).all() and (values[:, 1] > 0).all(), "Negative numerator or non-positive denominator.")
    require((values[:, 0] <= values[:, 1] + 1e-6).all(), "Numerator exceeds denominator.")
    return frame.reset_index(drop=True)


def prepare_incidents(path):
    data = pd.read_csv(path, usecols=["slug", "country_iso3", "year", "industry_code", "industry"])
    data = data[data.country_iso3.isin(COUNTRIES) & data.year.isin(INCIDENT_YEARS)].copy()
    require(data.slug.notna().all() and data.slug.is_unique, "Duplicate or missing UMD incident identifiers.")
    data["industry_code"] = pd.to_numeric(data.industry_code, errors="raise")
    expected_names = {code: sector for sector, (codes, _) in SECTORS.items() for code in codes}
    mapped = data.industry_code.map(expected_names)
    conflicts = data.loc[mapped.notna() & mapped.ne(data.industry), ["slug", "country_iso3", "year", "industry_code", "industry"]]
    if not conflicts.empty:
        print("UMD code-label conflicts (numeric NAICS code used consistently):")
        print(conflicts.to_string(index=False))
    classified = data[data.industry_code.isin(VALID_NAICS)]
    national = classified.groupby(["country_iso3", "year"]).size()
    counts = classified.groupby(["country_iso3", "year", "industry_code"]).size()
    rows = []
    for country in COUNTRIES:
        for sector, (codes, _) in SECTORS.items():
            for year in INCIDENT_YEARS:
                rows.append((country, sector, year,
                             sum(int(counts.get((country, year, code), 0)) for code in codes),
                             int(national.get((country, year), 0))))
    frame = pd.DataFrame(rows, columns=KEYS + ["sector_incidents", "country_incidents"])
    return validate(frame, INCIDENT_YEARS, "country_incidents", "sector_incidents")


def prepare_gva(path):
    columns = ["REF_AREA", "ACTIVITY", "TIME_PERIOD", "OBS_VALUE", "FREQ", "TRANSACTION",
               "SECTOR", "UNIT_MEASURE", "PRICE_BASE", "TRANSFORMATION", "UNIT_MULT"]
    data = pd.read_csv(path, usecols=columns)
    activities = {a for _, codes in SECTORS.values() for a in codes} | {"_T"}
    data = data[data.REF_AREA.isin(COUNTRIES) & data.TIME_PERIOD.isin(YEARS)
                & data.ACTIVITY.isin(activities) & data.FREQ.eq("A")
                & data.TRANSACTION.eq("B1G") & data.SECTOR.eq("S1")
                & data.UNIT_MEASURE.eq("XDC") & data.PRICE_BASE.eq("V")
                & data.TRANSFORMATION.eq("N") & data.UNIT_MULT.eq(6)]
    values = data.set_index(["REF_AREA", "TIME_PERIOD", "ACTIVITY"])["OBS_VALUE"]
    require(values.index.is_unique, "Ambiguous OECD observations.")
    rows = [(c, s, y, sum(values.loc[(c, y, a)] for a in codes), values.loc[(c, y, "_T")])
            for c in COUNTRIES for s, (_, codes) in SECTORS.items() for y in YEARS]
    return validate(pd.DataFrame(rows, columns=KEYS + ["sector_gva", "country_gva"]),
                    YEARS, "country_gva", "sector_gva")


def prepare_employment(path):
    columns = ["ref_area.label", "source.label", "indicator.label", "sex.label",
               "classif1.label", "time", "obs_value"]
    data = pd.read_csv(path, usecols=columns)
    names = {v[0]: k for k, v in COUNTRIES.items()}
    sources = {k: v[2] for k, v in COUNTRIES.items()}
    data = data[data["ref_area.label"].isin(names) & data.time.isin(YEARS)
                & data["sex.label"].eq("Total")
                & data["indicator.label"].eq("Employment by sex and economic activity (thousands)")
                & data["classif1.label"].str.startswith("Economic activity (ISIC-Rev.4):", na=False)].copy()
    data["country"] = data["ref_area.label"].map(names)
    data = data[data["source.label"].eq(data.country.map(sources))].copy()
    data["activity"] = data["classif1.label"].str.extract(r"ISIC-Rev\.4\):\s*(Total|[A-U])(?:\.|$)")[0]
    activities = {a for _, codes in SECTORS.values() for a in codes} | {"Total"}
    data = data[data.activity.isin(activities)]
    values = data.set_index(["country", "time", "activity"])["obs_value"]
    require(values.index.is_unique, "Ambiguous ILOSTAT observations.")
    rows = [(c, s, y, sum(values.loc[(c, y, a)] for a in codes), values.loc[(c, y, "Total")])
            for c in COUNTRIES for s, (_, codes) in SECTORS.items() for y in YEARS]
    return validate(pd.DataFrame(rows, columns=KEYS + ["sector_employment", "country_employment"]),
                    YEARS, "country_employment", "sector_employment")


def prepare_figaro(paths):
    sales_rows, ict_rows = [], []
    for year, path in paths.items():
        print(f"Reading FIGARO {year} ...")
        matrix = pd.read_csv(path, index_col="rowLabels")
        require(matrix.index.is_unique and matrix.columns.is_unique, "Duplicate FIGARO labels.")
        # Industry rows are also industry columns; remaining columns are final uses.
        industries = matrix.index.intersection(matrix.columns, sort=False)
        require(len(industries) == 3200, f"Unexpected FIGARO industry count in {year}.")
        require(matrix.shape == (3206, 3450), f"Unexpected FIGARO matrix shape in {year}.")
        require(np.isfinite(matrix.to_numpy()).all(), f"Missing or non-numeric FIGARO values in {year}.")
        output = matrix.loc[industries].sum(axis=1)
        total_inputs = matrix.loc[:, industries].sum(axis=0)
        require(np.allclose(output.to_numpy(), total_inputs.to_numpy(), rtol=1e-6, atol=0.1),
                f"FIGARO output-input reconciliation failed in {year}.")
        ict_suppliers = [i for i in industries if i.split("_", 1)[1] in {"J61", "J62_63"}]
        require(len(ict_suppliers) == 100, f"Unexpected ICT supplier count in {year}.")
        for country, (_, prefix, _) in COUNTRIES.items():
            domestic = [i for i in industries if i.startswith(prefix + "_")]
            require(len(domestic) == 64, f"Incomplete FIGARO industries for {country} in {year}.")
            for sector, (_, codes) in SECTORS.items():
                members = [i for i in domestic if i.split("_", 1)[1][0] in codes]
                require(bool(members), f"Missing FIGARO sector {country}/{sector}.")
                others = [i for i in domestic if i not in members]
                sales = matrix.loc[members, others].to_numpy().sum()
                sector_output = output.loc[members].sum()
                ict = matrix.loc[ict_suppliers, members].to_numpy().sum()
                intermediate = matrix.loc[industries, members].to_numpy().sum()
                sales_rows.append((country, sector, year, sales, sector_output))
                ict_rows.append((country, sector, year, ict, intermediate))
        del matrix
    sales = pd.DataFrame(sales_rows, columns=KEYS + ["domestic_intersectoral_sales", "total_output"])
    ict = pd.DataFrame(ict_rows, columns=KEYS + ["ict_inputs", "total_intermediate_inputs"])
    return (validate(sales, YEARS, "total_output", "domestic_intersectoral_sales"),
            validate(ict, YEARS, "total_intermediate_inputs", "ict_inputs"))


def main(data_dir):
    raw, processed = data_dir / "raw", data_dir / "processed"
    output = processed / "maut"
    incidents = prepare_incidents(processed / "umd_global" / "umd_global_deduplicated.csv")
    gva = prepare_gva(raw / "oecd" / "oecd_sector_gross_value_added_2022_2024.csv")
    employment = prepare_employment(raw / "ilostat" / "EMP_TEMP_SEX_ECO_NB_A-20261213T1431.csv.gz")
    sales, ict = prepare_figaro({year: raw / "eurostat" / "figaro" / f"matrix_eu-ic-io_ind-by-ind_26ed_{year}.csv" for year in YEARS})
    output.mkdir(parents=True, exist_ok=True)
    for name, frame in {"incident_counts": incidents, "gross_value_added": gva,
                        "employment": employment, "intersectoral_transactions": sales,
                        "ict_service_inputs": ict}.items():
        path = output / f"{name}.csv"
        frame.to_csv(path, index=False)
        print(f"{path.name}: {len(frame)} rows, {path.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=Path(__file__).resolve().parents[1] / "data")
    main(parser.parse_args().data_dir)
