"""Shared plotting style, colour mappings and figure export for the Russia analysis."""

from pathlib import Path

import matplotlib.pyplot as plt

# Validated categorical palette (fixed order, never cycled)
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
NEUTRAL = "#b3b3b3"       # "Other" / "Undetermined"
TEXT_PRIMARY = "#191919"
TEXT_SECONDARY = "#666666"
GRID = "#e6e6e6"

# Sequential (single hue) and diverging (blue - gray - red) ramps
SEQUENTIAL_BLUE = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"]
DIVERGING = ["#1757ac", "#519ced", "#b6d5f8", "#efefef", "#f9b9b9", "#ec4647", "#b52a2b"]

# Fixed colours per entity, so the same category keeps its colour in every chart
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
    """Apply a clean, consistent matplotlib style."""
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


def category_colors(categories, fixed=None, other_labels=("Other", "Undetermined")):
    """Map categories to palette colours in fixed order; 'Other'-type labels get the neutral colour."""
    fixed = dict(fixed or {})
    free = [c for c in PALETTE if c not in fixed.values()]
    colors = {}
    for category in categories:
        if category in fixed:
            colors[category] = fixed[category]
        elif category in other_labels:
            colors[category] = NEUTRAL
        else:
            if not free:
                raise ValueError("More than 8 categories: fold the rest into 'Other'.")
            colors[category] = free.pop(0)
    return colors


def save_figure(fig, path):
    """Save a figure as PNG, creating the target folder if needed."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path)
    return path
