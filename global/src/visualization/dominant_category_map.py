"""World map of the dominant category per country.

Colour = dominant category (top-N categories + Other).
Colour strength = either the number of incidents in the dominant category
(metric="count", log scale) or the share of the dominant category among the
country's classified incidents (metric="share").
"""
import numpy as np
import pandas as pd
import geopandas as gpd
import matplotlib.pyplot as plt
from matplotlib.colors import to_rgb
from matplotlib.patches import Rectangle

MAP_CRS = "EPSG:8857"  # Equal Earth
EUROPE_EXTENT = (-1.1e6, 3.2e6, 4.35e6, 7.35e6)

DEFAULT_COLORS = ["#2F5D9E", "#C8414B", "#E39B2D", "#1A8A8A", "#7A55A8"]
OTHER_COLOR = "#8A8F98"
NO_DATA_EDGE = "#C9CDD3"
TEXT_COLOR = "#1F2328"
MUTED_COLOR = "#5A6069"

MIN_STRENGTH = 0.25
SHARE_RANGE = (0.10, 0.60)  # shares at the weakest and the full colour strength


def load_world_boundaries(path):
    """Load the prepared boundaries (iso3, name, geometry) in the map projection."""
    return gpd.read_file(path).to_crs(MAP_CRS)


def compute_dominant_categories(counts, top_n=5):
    """Dominant category per country, chosen among all categories.

    counts: DataFrame with countries (ISO3) as index and categories as columns.
    Categories outside the global top-N are grouped as "Other" only after the
    dominant category is chosen, so "Other" never wins as an aggregate.
    """
    counts = counts.loc[counts.sum(axis=1) > 0]
    top_categories = (
        counts.sum().sort_values(ascending=False).index[:top_n].tolist()
    )

    table = pd.DataFrame({
        "dominant": counts.idxmax(axis=1),
        "dominant_count": counts.max(axis=1),
        "total": counts.sum(axis=1)
    })
    table["group"] = table["dominant"].where(
        table["dominant"].isin(top_categories), "Other"
    )
    table["share"] = table["dominant_count"] / table["total"]

    return table, top_categories


def _blend(color, strength):
    """Mix a colour with white; strength 1 = full colour."""
    rgb = np.array(to_rgb(color))
    return tuple(1 - strength * (1 - rgb))


def _strength(values, metric, max_count):
    if metric == "count":
        scaled = np.log10(np.asarray(values, dtype=float) + 1) / np.log10(max_count + 1)
    else:
        low, high = SHARE_RANGE
        scaled = np.clip((np.asarray(values, dtype=float) - low) / (high - low), 0, 1)
    return MIN_STRENGTH + (1 - MIN_STRENGTH) * scaled


def _draw_layers(ax, world, linewidth):
    empty = world.loc[world["status"] == "no_data"]
    sparse = world.loc[world["status"] == "too_few"]
    shown = world.loc[world["status"] == "shown"]

    empty.plot(ax=ax, facecolor="white", edgecolor=NO_DATA_EDGE,
               hatch="/////", linewidth=linewidth)
    if not sparse.empty:
        sparse.plot(ax=ax, facecolor="#F4F5F7", edgecolor=NO_DATA_EDGE,
                    hatch="....", linewidth=linewidth)
    shown.plot(ax=ax, color=shown["fill"].tolist(),
               edgecolor="white", linewidth=linewidth)


def create_dominant_category_map(
    world,
    table,
    top_categories,
    title,
    legend_title,
    subtitle=None,
    metric="count",
    palette=None,
    labels=None,
    min_incidents=10,
    source_note="Source: UMD CISSM Cyber Events Database, 2014–2024.",
    show_europe_inset=True
):
    """Draw the dominant-category world map and return the figure.

    metric: "count" (incidents in the dominant category, log scale) or
            "share" (share of the dominant category among classified incidents).
    min_incidents: with metric="share", countries with fewer classified
            incidents are shown as "too few incidents", because a share from
            very few incidents is not informative.
    """
    if metric not in {"count", "share"}:
        raise ValueError("metric must be 'count' or 'share'")

    top_categories = list(top_categories)
    groups = top_categories + ["Other"]
    palette = palette or {}
    palette = {
        category: palette.get(category, DEFAULT_COLORS[i % len(DEFAULT_COLORS)])
        for i, category in enumerate(top_categories)
    }
    palette["Other"] = OTHER_COLOR
    labels = labels or {}

    table = table.copy()
    table["status"] = "shown"
    if metric == "share":
        table.loc[table["total"] < min_incidents, "status"] = "too_few"

    max_count = table["dominant_count"].max()
    value_column = "dominant_count" if metric == "count" else "share"
    table["strength"] = _strength(table[value_column], metric, max_count)
    table["fill"] = [
        _blend(palette[group], strength)
        for group, strength in zip(table["group"], table["strength"])
    ]

    data = world.merge(
        table[["group", "status", "fill"]],
        left_on="iso3", right_index=True, how="left"
    )
    data["status"] = data["status"].fillna("no_data")

    plt.rcParams["hatch.color"] = NO_DATA_EDGE
    plt.rcParams["hatch.linewidth"] = 0.5

    fig = plt.figure(figsize=(16, 9.4), facecolor="white")

    ax = fig.add_axes([0.01, 0.13, 0.98, 0.74])
    _draw_layers(ax, data, linewidth=0.35)
    ax.set_xlim(-1.32e7, 1.65e7)
    ax.set_axis_off()

    if show_europe_inset:
        inset = fig.add_axes([0.005, 0.15, 0.22, 0.34])
        _draw_layers(inset, data, linewidth=0.4)
        inset.set_xlim(EUROPE_EXTENT[:2])
        inset.set_ylim(EUROPE_EXTENT[2:])
        inset.set_xticks([])
        inset.set_yticks([])
        inset.set_xlabel("")
        inset.set_ylabel("")
        for spine in inset.spines.values():
            spine.set_color(NO_DATA_EDGE)
            spine.set_linewidth(0.8)
        inset.set_title("Europe", fontsize=10, color=MUTED_COLOR, loc="left", pad=4)

    fig.text(0.04, 0.955, title, fontsize=21, fontweight="bold", color=TEXT_COLOR)
    fig.text(0.04, 0.915, subtitle, fontsize=12.5, color=MUTED_COLOR)

    # Category legend: four strengths per category, countries in brackets
    legend_x, legend_y, column_width = 0.04, 0.035, 0.19
    fig.text(legend_x, legend_y + 0.085, legend_title,
             fontsize=10.5, fontweight="bold", color=TEXT_COLOR)
    shown_counts = table.loc[table["status"] == "shown", "group"].value_counts()

    for i, group in enumerate(groups):
        x = legend_x + (i % 3) * column_width
        y = legend_y + 0.045 - (i // 3) * 0.04
        for k, strength in enumerate([0.3, 0.55, 0.8, 1.0]):
            fig.patches.append(Rectangle(
                (x + k * 0.011, y), 0.0105, 0.022,
                transform=fig.transFigure, color=_blend(palette[group], strength)
            ))
        fig.text(x + 0.05, y + 0.011,
                 f"{labels.get(group, group)}  ({shown_counts.get(group, 0)})",
                 va="center", fontsize=10, color="#2B3036")

    # Strength legend
    scale_x = legend_x + 3 * column_width + 0.04
    if metric == "count":
        scale_title = "Colour strength = incidents in dominant category"
        ticks = [value for value in [1, 10, 100, 1000] if value <= max_count]
        tick_labels = [f"{value:,}" for value in ticks]
    else:
        scale_title = "Colour strength = share of dominant category"
        ticks = [0.15, 0.30, 0.45, 0.60]
        tick_labels = ["15%", "30%", "45%", "60%+"]

    fig.text(scale_x, legend_y + 0.085, scale_title,
             fontsize=10.5, fontweight="bold", color=TEXT_COLOR)
    for k, (strength, label) in enumerate(zip(_strength(ticks, metric, max_count), tick_labels)):
        fig.patches.append(Rectangle(
            (scale_x + k * 0.05, legend_y + 0.04), 0.048, 0.022,
            transform=fig.transFigure, color=_blend("#3A3F47", strength)
        ))
        fig.text(scale_x + k * 0.05 + 0.024, legend_y + 0.025, label,
                 ha="center", fontsize=9.5, color="#2B3036")

    status_items = [("white", "/////", "No documented incidents")]
    if metric == "share":
        status_items.append(("#F4F5F7", "....", f"Fewer than {min_incidents} classified incidents"))

    for k, (face, hatch, text) in enumerate(status_items):
        x = scale_x + k * 0.13
        fig.patches.append(Rectangle(
            (x, legend_y - 0.012), 0.012, 0.022, transform=fig.transFigure,
            facecolor=face, edgecolor=NO_DATA_EDGE, hatch=hatch, linewidth=0.6
        ))
        fig.text(x + 0.017, legend_y - 0.001, text, va="center",
                 fontsize=9.5, color="#2B3036")

    fig.text(0.04, 0.008,
             f"{source_note} Number in brackets = countries where the category dominates.",
             ha="left", fontsize=8.5, color="#8A9099")

    return fig
