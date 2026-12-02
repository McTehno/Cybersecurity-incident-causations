"""Reusable helpers for cleaning, subsetting, and statistical adjustment in the Poland analysis."""

import numpy as np
import pandas as pd
from scipy.stats import false_discovery_control


def select_country(df, iso3, role="target"):
    """Select incidents in which a country is the target or the attributed threat actor."""
    columns = {"target": "country_iso3", "actor": "actor_country_iso3"}
    if role not in columns:
        raise ValueError(f"role must be one of {list(columns)}")
    return df[df[columns[role]].eq(iso3)].copy()


def assign_periods(df, periods, date_col="event_date", label_col="period"):
    """Assign each record to a named geopolitical period using inclusive date bounds.

    Records falling outside all defined date ranges receive a missing period label.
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


def bh_adjust(p_values):
    """Compute Benjamini-Hochberg FDR-adjusted p-values via SciPy.

    Uses ``scipy.stats.false_discovery_control(..., method='bh')`` so the notebook
    does not depend on external packages beyond SciPy.
    """
    arr = np.asarray(p_values, dtype=float)
    if arr.size == 0:
        return arr
    return np.asarray(false_discovery_control(arr, method="bh"), dtype=float)
