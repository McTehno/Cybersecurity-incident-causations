"""Reusable helpers for cleaning and subsetting UMD Cyber Events records."""

import pandas as pd


def deduplicate_records(df, id_cols=("slug", "source_url")):
    """Collapse records that are identical in every column except the identifier columns.

    Returns the deduplicated frame and a mapping of removed slugs to the kept slug.
    """
    compare_cols = df.columns.drop(list(id_cols)).tolist()

    kept_slug = df.groupby(compare_cols, dropna=False)["slug"].transform("first")
    mapping = (
        pd.DataFrame({"slug": df["slug"], "kept_slug": kept_slug})
        .query("slug != kept_slug")
        .reset_index(drop=True)
    )

    deduplicated = (
        df.drop_duplicates(subset=compare_cols, keep="first")
        .reset_index(drop=True)
    )

    assert len(df) - len(deduplicated) == len(mapping)
    assert deduplicated["slug"].is_unique
    return deduplicated, mapping


def select_country(df, iso3, role="target"):
    """Select incidents in which a country is the target or the attributed threat actor."""
    columns = {"target": "country_iso3", "actor": "actor_country_iso3"}
    if role not in columns:
        raise ValueError(f"role must be one of {list(columns)}")
    return df[df[columns[role]].eq(iso3)].copy()


def assign_periods(df, periods, date_col="event_date", label_col="period"):
    """Assign each record to a named period.

    `periods` maps a label to a (start, end) pair of inclusive date strings.
    Records outside all periods receive a missing label.
    """
    out = df.copy()
    dates = pd.to_datetime(out[date_col], errors="coerce")
    out[label_col] = pd.NA

    for label, (start, end) in periods.items():
        mask = dates.between(pd.Timestamp(start), pd.Timestamp(end))
        out.loc[mask, label_col] = label

    order = list(periods)
    out[label_col] = pd.Categorical(out[label_col], categories=order, ordered=True)
    return out


def explode_multivalue(df, column, sep=",", id_col="slug"):
    """Split a multi-valued column into a long table with one row per value."""
    return (
        df[[id_col, column]]
        .assign(**{column: df[column].astype("string").str.split(sep)})
        .explode(column)
        .assign(**{column: lambda d: d[column].str.strip()})
        .dropna(subset=[column])
        .drop_duplicates()
        .reset_index(drop=True)
    )
