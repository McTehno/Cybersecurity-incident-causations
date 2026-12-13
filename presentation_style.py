"""Shared MOS presentation style for Matplotlib, Seaborn and Plotly.

Use apply_style() before creating Matplotlib/Seaborn figures.
Original template colors are kept separately from projection colors.
"""
from pathlib import Path

TEMPLATE = {
    'navy': '#140240', 'purple': '#4F0B81', 'indigo_dark': '#2F197D',
    'indigo': '#513DDC', 'blue': '#008AD7', 'pink': '#FF40E0',
    'pink_light': '#FF96FF',
}

# Extended palette: adapted for light plot backgrounds, not identical
# to the template. Use hatches/markers as well for many categories.
COLORS = {
    'purple': '#513DDC', 'blue': '#007BAF', 'orange': '#E58B25',
    'pink': '#D44C9D', 'teal': '#007F75', 'green': '#528B36',
    'red': '#B52E45', 'yellow': '#D5B43C', 'navy': '#140240',
    'lavender': '#C9B8F4', 'gray': '#858595', 'light_gray': '#D9D9E3',
}
PALETTE = [COLORS[k] for k in ('purple', 'orange', 'teal', 'pink', 'navy', 'yellow', 'blue', 'green', 'red', 'lavender', 'gray')]
BACKGROUND = '#FFFFFF'
TEXT = '#140240'
GRID = '#E1DFEA'
MISSING = COLORS['gray']

INCIDENT_TYPES = {'Exploitive': COLORS['purple'], 'Disruptive': COLORS['orange'], 'Mixed': COLORS['lavender']}
INCIDENT_HATCHES = {'Exploitive': '', 'Disruptive': '//', 'Mixed': '..'}
COUNTRIES = {'USA': COLORS['purple'], 'Germany': COLORS['orange'], 'United Kingdom': COLORS['teal'], 'Russia': COLORS['red'], 'Poland': COLORS['blue'], 'Ukraine': COLORS['yellow'], 'Slovenia': COLORS['pink']}
COUNTRY_ALIASES = {'US': 'USA', 'United States': 'USA', 'United States of America': 'USA', 'ZDA': 'USA', 'Nemčija': 'Germany', 'UK': 'United Kingdom', 'Združeno kraljestvo': 'United Kingdom', 'Rusija': 'Russia', 'Poljska': 'Poland', 'Ukrajina': 'Ukraine', 'Slovenija': 'Slovenia'}
COUNTRY_ALIASES.update({
    "DEU": "Germany",
    "GBR": "United Kingdom",
    "POL": "Poland",
    "RUS": "Russia",
    "UKR": "Ukraine",
    "SVN": "Slovenia"
})
COUNTRY_MARKERS = dict(zip(COUNTRIES, ['o', 's', '^', 'D', 'v', 'P', 'X']))
COUNTRY_LINESTYLES = dict(zip(COUNTRIES, ['-', '--', '-.', ':', '--', '-.', ':']))
SECTORS = {
    'Healthcare': COLORS['purple'], 'Manufacturing': COLORS['orange'],
    'Public Administration': COLORS['blue'], 'Finance and Insurance': COLORS['teal'],
    'Information': COLORS['pink'], 'Education': COLORS['green'],
    'Utilities': COLORS['red'], 'Retail Trade': COLORS['yellow'],
    'Transportation and Warehousing': COLORS['navy'],
    'Professional, Scientific, and Technical Services': COLORS['lavender'],
    'Other': COLORS['gray'], 'Unknown': COLORS['light_gray'],
}
HATCHES = ['', '//', '\\\\', 'xx', '..', '++', 'oo', '**', '--', '||', 'OO']
MARKERS = ['o', 's', '^', 'D', 'v', 'P', 'X', '<', '>', 'h', '*']
# Diverging scale for signed correlations and residuals, centered on zero.
NEGATIVE = '#007BAF'
NEUTRAL = '#F7F7FA'
POSITIVE = '#B44C13'
DIVERGING = [(0.0, NEGATIVE), (0.5, NEUTRAL), (1.0, POSITIVE)]


def country_color(name):
    return COUNTRIES[COUNTRY_ALIASES.get(name, name)]


def apply_style():
    """Set shared defaults; call once at the beginning of each script/notebook."""
    import matplotlib as mpl
    from cycler import cycler
    mpl.rcParams.update({
        'figure.figsize': (12.8, 7.2), 'figure.dpi': 120, 'savefig.dpi': 300,
        'figure.facecolor': BACKGROUND, 'axes.facecolor': BACKGROUND,
        'savefig.facecolor': BACKGROUND, 'savefig.transparent': False,
        'font.family': 'sans-serif',
        'font.sans-serif': ['Open Sans', 'DejaVu Sans', 'Arial'],
        'font.size': 16, 'axes.titlesize': 24, 'axes.titleweight': 'bold',
        'axes.labelsize': 18, 'xtick.labelsize': 15, 'ytick.labelsize': 15,
        'legend.fontsize': 15, 'legend.title_fontsize': 16,
        'text.color': TEXT, 'axes.labelcolor': TEXT, 'axes.edgecolor': TEXT,
        'xtick.color': TEXT, 'ytick.color': TEXT,
        'axes.spines.top': False, 'axes.spines.right': False,
        'axes.grid': False, 'grid.color': GRID, 'grid.linewidth': 0.8,
        'axes.axisbelow': True, 'axes.prop_cycle': cycler(color=PALETTE),
        'lines.linewidth': 3, 'lines.markersize': 8,
        'patch.linewidth': 1.1, 'patch.edgecolor': TEXT, 'legend.frameon': False,
        'figure.constrained_layout.use': True,
    })


def diverging_cmap():
    from matplotlib.colors import LinearSegmentedColormap
    return LinearSegmentedColormap.from_list('mos_diverging', DIVERGING)


def plotly_template():
    import plotly.graph_objects as go
    return go.layout.Template(layout=go.Layout(
        paper_bgcolor=BACKGROUND, plot_bgcolor=BACKGROUND,
        colorway=PALETTE, font=dict(family='Open Sans, Arial, sans-serif', size=18, color=TEXT),
        title=dict(font=dict(size=26)),
        xaxis=dict(gridcolor=GRID, linecolor=TEXT, showline=True),
        yaxis=dict(gridcolor=GRID, linecolor=TEXT, showline=True),
    ))


def save_figure(fig, path, grayscale=False):
    """Save PNG/PDF/SVG; optionally add a grayscale PNG for visual QA."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, facecolor=BACKGROUND, transparent=False)
    if grayscale:
        from PIL import Image
        from io import BytesIO
        buffer = BytesIO()
        fig.savefig(buffer, format='png', dpi=200, facecolor=BACKGROUND, transparent=False)
        buffer.seek(0)
        with Image.open(buffer) as img:
            img.convert('L').save(path.with_name(path.stem + '_grayscale.png'))
    return path


def grayscale_value(hex_color):
    """Approximate 8-bit grayscale brightness (Pillow RGB-to-L convention)."""
    h = hex_color.lstrip('#')
    r, g, b = (int(h[i:i+2], 16) for i in (0, 2, 4))
    return round(.299*r + .587*g + .114*b)


def preview_palette(path='presentation_palette.png'):
    """Generate color and grayscale swatches for the extended palette."""
    import matplotlib.pyplot as plt
    from matplotlib.patches import Rectangle
    apply_style()
    fig, ax = plt.subplots(figsize=(11, 8))
    ax.set_xlim(0, 10); ax.set_ylim(0, len(COLORS) + 1); ax.axis('off')
    ax.text(0, len(COLORS)+.5, 'MOS – presentation palette', fontsize=24, weight='bold')
    for i, (name, color) in enumerate(COLORS.items()):
        y = len(COLORS)-i-.65
        g = grayscale_value(color)
        ax.add_patch(Rectangle((0, y), 2, .75, facecolor=color))
        ax.add_patch(Rectangle((2.2, y), 2, .75, facecolor=f'#{g:02x}{g:02x}{g:02x}'))
        ax.text(4.5, y+.375, f'{name}  {color}  |  gray: {g}', va='center', fontsize=15)
    save_figure(fig, path)
    plt.close(fig)


if __name__ == '__main__':
    preview_palette()
