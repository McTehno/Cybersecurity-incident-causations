"""Shared plotting style, colour palettes, and figure export for the Poland analysis."""

from pathlib import Path

import matplotlib.pyplot as plt

# Primary 8-colour categorical palette (fixed order matching the reference charts)
PALETTE = [
    "#257de0",  # blue
    "#f47230",  # orange
    "#00b894",  # aqua
    "#f2a600",  # yellow
    "#ee7fac",  # magenta
    "#008a17",  # green
    "#6a4ce2",  # violet
    "#ec4647",  # red
]

# Extended 17-colour sector palette used across all sector charts so each sector keeps one colour
EXTENDED_SECTOR_PALETTE = [
    "#2279D9",  # Blue
    "#F57330",  # Orange
    "#00B896",  # Turquoise
    "#F0A500",  # Amber
    "#E97BAA",  # Pink
    "#008C24",  # Green
    "#6846DC",  # Purple
    "#EF4444",  # Red
    "#164E63",  # Dark cyan
    "#92400E",  # Brown
    "#84CC16",  # Lime
    "#BE185D",  # Magenta
    "#4338CA",  # Indigo
    "#A16207",  # Ochre
    "#6B8E7F",  # Sage
    "#9333EA",  # Violet
    "#64748B",  # Slate
]

OTHER_SECTORS_COLOR = "#526577"  # Aggregated "Other sectors" slate-blue
NEUTRAL = "#b3b3b3"              # "Undetermined" / neutral reference lines
TEXT_PRIMARY = "#191919"
TEXT_SECONDARY = "#666666"
GRID = "#e6e6e6"

# Sequential (single hue) and diverging (blue - gray - red) ramps
SEQUENTIAL_BLUE = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"]
DIVERGING = ["#1757ac", "#519ced", "#b6d5f8", "#efefef", "#f9b9b9", "#ec4647", "#b52a2b"]

# Fixed colours per war phase so temporal highlights stay uniform across charts
PERIOD_COLORS = {
    "Pre-invasion": PALETTE[0],
    "Acute phase": PALETTE[1],
    "Prolonged war": PALETTE[2],
}

EVENT_TYPE_COLORS = {
    "Exploitive": PALETTE[0],
    "Disruptive": PALETTE[1],
    "Mixed": PALETTE[2],
    "Undetermined": NEUTRAL,
}


def apply_style():
    """Apply a clean, consistent matplotlib style matching the reference visualisations."""
    plt.rcParams.update({
        "figure.dpi": 110,
        "savefig.dpi": 300,
        "savefig.bbox": "tight",
        "font.family": "sans-serif",
        "font.size": 10,
        "axes.titlesize": 13,
        "axes.titleweight": "bold",
        "axes.titlelocation": "left",
        "axes.titlepad": 12,
        "axes.labelsize": 10,
        "axes.labelcolor": TEXT_SECONDARY,
        "axes.edgecolor": "#cccccc",
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "axes.grid.axis": "y",
        "axes.axisbelow": True,
        "grid.color": GRID,
        "grid.linewidth": 0.8,
        "xtick.color": TEXT_SECONDARY,
        "ytick.color": TEXT_SECONDARY,
        "legend.frameon": False,
        "legend.fontsize": 9,
        "text.color": TEXT_PRIMARY,
    })


def save_figure(fig, path, facecolor=None):
    """Save a matplotlib figure as a 300-DPI PNG, creating parent directories if needed."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(
        path,
        dpi=300,
        bbox_inches="tight",
        facecolor=facecolor if facecolor is not None else fig.get_facecolor(),
    )
    return path
