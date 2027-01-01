/**
 * Bridges CSS design tokens in `src/styles/theme.css` into Three.js colors.
 *
 * Centralizing this read keeps the 3D globe automatically synchronized with
 * the rest of the template whenever you tweak variables in `theme.css`.
 */

export interface GlobeTheme {
  ocean: string
  noData: string
  borders: string
  atmosphere: string
  hover: string
  selected: string
  /** Six sequential choropleth colors ordered from low to high count. */
  scale: [string, string, string, string, string, string]
  connections: ConnectionTheme
}

export interface ConnectionTheme {
  forward: string
  reverse: string
  unknown: string
  summary: string
  /** Same order as `types` in connections.json. */
  types: string[]
  land: string
  attackerLand: string
  targetLand: string
}

// Defensive fallbacks guarantee Three.js `new Color(...)` never receives an
// empty string (which previously caused white washed-out land polygons and
// console warnings when `--color-globe-land` was missing).
// Note: `borders` MUST stay comma-separated `rgba(...)` because three-globe
// parses `polygonStrokeColor` via `d3-color`, which returns null for
// CSS Color Level 4 space-separated `rgb(r g b / a%)` syntax.
const FALLBACK_THEME: GlobeTheme = {
  ocean: '#08031d',
  noData: '#1c1538',
  borders: 'rgba(235, 224, 255, 0.36)',
  atmosphere: '#a855f7',
  hover: '#e0f7ff',
  selected: '#2dd4bf',
  scale: ['#243c94', '#0073c4', '#b44ef0', '#ff40c8', '#ff7a45', '#ffd966'],
  connections: {
    forward: '#38bdf8',
    reverse: '#ff9a5c',
    unknown: '#b9a8ea',
    summary: '#a78bfa',
    types: ['#ff40e0', '#38bdf8', '#2dd4a8'],
    land: '#2a1d57',
    attackerLand: '#1d3c78',
    targetLand: '#673550',
  },
}

export function readGlobeTheme(): GlobeTheme {
  const styles = getComputedStyle(document.documentElement)
  const read = (token: string, fallback: string) => {
    const value = styles.getPropertyValue(`--color-${token}`).trim()
    return value || fallback
  }

  return {
    ocean: read('globe-ocean', FALLBACK_THEME.ocean),
    noData: read('globe-no-data', read('globe-land', FALLBACK_THEME.noData)),
    borders: read('globe-border', FALLBACK_THEME.borders),
    atmosphere: read('globe-atmosphere', FALLBACK_THEME.atmosphere),
    hover: read('globe-hover', FALLBACK_THEME.hover),
    selected: read('globe-selected', FALLBACK_THEME.selected),
    scale: [
      read('data-1', FALLBACK_THEME.scale[0]),
      read('data-2', FALLBACK_THEME.scale[1]),
      read('data-3', FALLBACK_THEME.scale[2]),
      read('data-4', FALLBACK_THEME.scale[3]),
      read('data-5', FALLBACK_THEME.scale[4]),
      read('data-6', FALLBACK_THEME.scale[5]),
    ],
    connections: {
      forward: read('flow-forward', FALLBACK_THEME.connections.forward),
      reverse: read('flow-reverse', FALLBACK_THEME.connections.reverse),
      unknown: read('flow-unknown', FALLBACK_THEME.connections.unknown),
      summary: read('flow-summary', FALLBACK_THEME.connections.summary),
      types: FALLBACK_THEME.connections.types.map((color, index) =>
        read(`type-${index + 1}`, color),
      ),
      land: read('connection-land', FALLBACK_THEME.connections.land),
      attackerLand: read('connection-attacker', FALLBACK_THEME.connections.attackerLand),
      targetLand: read('connection-target', FALLBACK_THEME.connections.targetLand),
    },
  }
}
