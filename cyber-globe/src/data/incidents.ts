/**
 * Single source of truth for CyberGlobe incident counts, Slovenian formatting,
 * and the stepped choropleth color scale shared by the 3D globe and legend.
 *
 * Keeping the data schema intentionally minimal (only counts by ISO-3 and year)
 * makes it straightforward to swap in another dataset or extend this template
 * with additional metrics later.
 */

export interface CountryYearCounts {
  all: number
  [year: string]: number | undefined
}

export interface IncidentDataset {
  meta: {
    source: string
    period: string
    years: number[]
  }
  totals: CountryYearCounts
  countries: Record<string, CountryYearCounts>
}

export interface ChoroplethBucket {
  /** Inclusive lower bound for this color step. */
  min: number
  /** Inclusive upper bound, or null for the open-ended top bucket. */
  max: number | null
  /** Human-readable range label rendered in the sidebar legend. */
  label: string
}

/**
 * Stepped log-like buckets for the full 2014–2025 span.
 *
 * The UMD dataset is heavily right-skewed (USA accounts for 7.801 incidents
 * while the median country has only 10). A linear ramp would leave almost the
 * entire globe in the lowest shade; these thresholds distribute countries
 * visually across all six purple-to-magenta steps.
 */
export const ALL_YEARS_BUCKETS: readonly ChoroplethBucket[] = [
  { min: 1, max: 5, label: '1–5' },
  { min: 6, max: 20, label: '6–20' },
  { min: 21, max: 75, label: '21–75' },
  { min: 76, max: 250, label: '76–250' },
  { min: 251, max: 1000, label: '251–1.000' },
  { min: 1001, max: null, label: '1.000+' },
]

/**
 * Tighter thresholds for single-year slices, where annual counts are roughly
 * an order of magnitude smaller than the 12-year aggregate (e.g. peak year 2022
 * tops out at 933 for USA with a median of 4).
 */
export const SINGLE_YEAR_BUCKETS: readonly ChoroplethBucket[] = [
  { min: 1, max: 2, label: '1–2' },
  { min: 3, max: 7, label: '3–7' },
  { min: 8, max: 20, label: '8–20' },
  { min: 21, max: 50, label: '21–50' },
  { min: 51, max: 150, label: '51–150' },
  { min: 151, max: null, label: '150+' },
]

const slNumber = new Intl.NumberFormat('sl-SI')

/** Formats integers using Slovenian thousands separators (e.g. 16.322). */
export function formatNumber(value: number): string {
  return slNumber.format(value)
}

/**
 * Formats an incident count with correct Slovenian noun declension
 * (singular, dual, plural 3–4, genitive plural 0 and 5+).
 * Checking `abs % 100` handles 101/102/103/104 as well as 11–14 correctly.
 */
export function formatIncidentCount(value: number): string {
  const formatted = formatNumber(value)
  const mod100 = Math.abs(value) % 100

  if (mod100 === 1) return `${formatted} incident`
  if (mod100 === 2) return `${formatted} incidenta`
  if (mod100 === 3 || mod100 === 4) return `${formatted} incidenti`
  return `${formatted} incidentov`
}

/**
 * Fetches and lightly validates the pre-aggregated incident counts JSON from
 * Vite's public directory so the app works under relative `base: './'` builds.
 */
export async function loadIncidentCounts(signal?: AbortSignal): Promise<IncidentDataset> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/incidents/country-counts.json`, {
    signal,
  })
  if (!response.ok) {
    throw new Error(`Incident counts request failed: ${response.status}`)
  }
  const data = (await response.json()) as Partial<IncidentDataset>
  if (!data.totals || typeof data.totals.all !== 'number' || !data.countries || !data.meta) {
    throw new Error('Invalid incident counts JSON structure')
  }
  return data as IncidentDataset
}

/**
 * Returns the incident count for a given ISO-3 country code and active year
 * (`null` means the combined 2014–2025 span). Missing entries resolve to 0.
 */
export function getCountryCount(
  data: IncidentDataset | null,
  iso3: string | null | undefined,
  year: number | null,
): number {
  if (!data || !iso3) return 0
  const entry = data.countries[iso3.toUpperCase()]
  if (!entry) return 0
  const key = year === null ? 'all' : String(year)
  return entry[key] ?? 0
}

/** Returns the global documented incident total for the active period. */
export function getPeriodTotal(data: IncidentDataset | null, year: number | null): number {
  if (!data) return 0
  const key = year === null ? 'all' : String(year)
  return data.totals[key] ?? 0
}

/**
 * Counts how many distinct ISO-3 countries have at least one documented
 * incident in the selected period.
 */
export function getActiveCountryCount(data: IncidentDataset | null, year: number | null): number {
  if (!data) return 0
  const key = year === null ? 'all' : String(year)
  let count = 0
  for (const entry of Object.values(data.countries)) {
    if ((entry[key] ?? 0) > 0) count += 1
  }
  return count
}

/** Returns the active choropleth bucket table matching the selected time span. */
export function getChoroplethBuckets(year: number | null): readonly ChoroplethBucket[] {
  return year === null ? ALL_YEARS_BUCKETS : SINGLE_YEAR_BUCKETS
}

/**
 * Maps an incident count to a 0-based color ramp index (`--color-data-1..6`),
 * or `-1` when the count is 0 (rendered with `--color-globe-no-data`).
 */
export function getBucketIndex(count: number, year: number | null): number {
  if (count <= 0) return -1
  const buckets = getChoroplethBuckets(year)
  for (let index = 0; index < buckets.length; index += 1) {
    const { min, max } = buckets[index]
    if (count >= min && (max === null || count <= max)) {
      return index
    }
  }
  return buckets.length - 1
}
