export function readGlobeTheme() {
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => styles.getPropertyValue('--color-' + name).trim()
  return {
    ocean: color('globe-ocean'),
    borders: color('globe-border'),
    atmosphere: color('globe-atmosphere'),
    land: color('globe-land'),
    hover: color('primary-hover'),
    selected: color('globe-selected'),
  }
}
