/**
 * Data layer of the connections view: types, loading and pure aggregations over
 * directed incident records. Nothing in this file knows about React or Three.js.
 */

/** Index used in records when the source value is undetermined. */
export const UNKNOWN = -1
export const TYPE_NAMES = ['Motenje delovanja', 'Izkoriščanje informacij', 'Mešani incidenti']

/** `null` on either side means "the whole world". */
export interface ConnectionSelection {
  attacker: string | null
  target: string | null
  /** Also show records in the opposite direction (only for a concrete pair). */
  bothWays: boolean
}

/** Initial origin and destination filters. */
export const DEFAULT_SELECTION: ConnectionSelection = {
  attacker: 'RUS',
  target: null,
  bothWays: false,
}
export const DEFAULT_YEAR = 2022

export interface ConnectionCountry {
  iso3: string
  name: string
  /** Symbolic anchor of the country, not the location of an incident. */
  lat: number
  lng: number
}

export interface ConnectionRecord {
  /** Days since 1 January of `meta.startYear`. */
  day: number
  /** Index into `countries`, or `UNKNOWN` when the actor is not attributed. */
  actor: number
  target: number
  type: number
  actorType: number
  sector: number
}

export interface Milestone {
  date: string
  label: string
  /** Marks the boundary used by the before/after comparison. */
  split?: boolean
  pair?: [string, string]
}

interface ConnectionMeta {
  source: string
  startYear: number
  endYear: number
  excluded: number
  milestones: Milestone[]
}

interface ConnectionFile {
  meta: ConnectionMeta
  actorTypes: string[]
  types: string[]
  sectors: string[]
  countries: ConnectionCountry[]
  records: [number, number, number, number, number, number][]
}

export interface ConnectionDataset {
  meta: ConnectionMeta
  actorTypes: string[]
  types: string[]
  sectors: string[]
  countries: ConnectionCountry[]
  /** Sorted by `day`. */
  records: ConnectionRecord[]
  indexByIso3: Map<string, number>
}

/** Half-open interval `[start, end)` in days since the start of the dataset. */
export interface DayRange {
  start: number
  end: number
}

export interface RankedItem {
  label: string
  count: number
}

/** How a record relates to the current selection; `null` means it is hidden. */
export type FlowRole = 'forward' | 'reverse' | 'unknown' | null

const DAY_MS = 86_400_000

export async function loadConnections(signal?: AbortSignal): Promise<ConnectionDataset> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/incidents/connections.json`, {
    signal,
  })
  if (!response.ok) throw new Error(`Connections request failed: ${response.status}`)
  const file = (await response.json()) as Partial<ConnectionFile>
  if (
    !file.actorTypes ||
    !file.meta ||
    !file.types ||
    !file.sectors ||
    !file.countries ||
    !file.records
  ) {
    throw new Error('Invalid connections JSON structure')
  }
  return {
    meta: file.meta,
    actorTypes: file.actorTypes,
    types: file.types,
    sectors: file.sectors,
    countries: file.countries,
    records: file.records.map(([day, actor, target, type, sector, actorType]) => ({
      day,
      actor,
      target,
      type,
      actorType,
      sector,
    })),
    indexByIso3: new Map(file.countries.map((country, index) => [country.iso3, index])),
  }
}

export function dayFromDate(data: ConnectionDataset, isoDate: string): number {
  return (Date.parse(isoDate) - Date.UTC(data.meta.startYear, 0, 1)) / DAY_MS
}

export function dateFromDay(data: ConnectionDataset, day: number): Date {
  return new Date(Date.UTC(data.meta.startYear, 0, 1) + Math.floor(day) * DAY_MS)
}

export function getPeriodRange(data: ConnectionDataset, year: number | null): DayRange {
  const first = year ?? data.meta.startYear
  const last = year ?? data.meta.endYear
  return {
    start: dayFromDate(data, `${first}-01-01`),
    end: dayFromDate(data, `${last + 1}-01-01`),
  }
}

/** Index of the first record on or after `day`. */
export function findRecordIndex(records: ConnectionRecord[], day: number): number {
  let low = 0
  let high = records.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (records[middle].day < day) low = middle + 1
    else high = middle
  }
  return low
}

export function getRecordsInRange(data: ConnectionDataset, range: DayRange): ConnectionRecord[] {
  return data.records.slice(
    findRecordIndex(data.records, range.start),
    findRecordIndex(data.records, range.end),
  )
}

/**
 * Builds the single rule that decides which records belong to a selection. The
 * globe, the timeline and the statistics all use it, so they cannot disagree.
 * Domestic records have no direction between countries and are left out.
 */
export function createFlowClassifier(
  data: ConnectionDataset,
  selection: ConnectionSelection,
): (record: ConnectionRecord) => FlowRole {
  const indexOf = (iso3: string | null) =>
    iso3 === null ? null : (data.indexByIso3.get(iso3) ?? Number.NaN)
  const attacker = indexOf(selection.attacker)
  const target = indexOf(selection.target)
  const reversible = selection.bothWays && attacker !== null && target !== null

  return (record) => {
    if (record.actor === UNKNOWN) {
      return attacker === null && (target === null || record.target === target) ? 'unknown' : null
    }
    if (record.actor === record.target) return null
    if (
      (attacker === null || record.actor === attacker) &&
      (target === null || record.target === target)
    ) {
      return 'forward'
    }
    return reversible && record.actor === target && record.target === attacker ? 'reverse' : null
  }
}

/** Ranks records by one indexed field, most frequent first. */
export function rankBy(
  records: ConnectionRecord[],
  field: 'actor' | 'target' | 'type' | 'sector' | 'actorType',
  labels: string[],
  limit: number,
): RankedItem[] {
  const counts = new Map<number, number>()
  for (const record of records) {
    counts.set(record[field], (counts.get(record[field]) ?? 0) + 1)
  }
  return [...counts]
    .filter(([index]) => index !== UNKNOWN || field === 'type')
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([index, count]) => ({ label: labels[index] ?? 'Neopredeljeno', count }))
}

export interface MonthlyFlow {
  forward: number
  reverse: number
}

/** Monthly totals over the full dataset, used by the timeline histogram. */
export function getMonthlyFlows(
  data: ConnectionDataset,
  classify: (record: ConnectionRecord) => FlowRole,
): MonthlyFlow[] {
  const { startYear, endYear } = data.meta
  const months = Array.from({ length: (endYear - startYear + 1) * 12 }, () => ({
    forward: 0,
    reverse: 0,
  }))
  for (const record of data.records) {
    const role = classify(record)
    if (role !== 'forward' && role !== 'reverse') continue
    const date = dateFromDay(data, record.day)
    months[(date.getUTCFullYear() - startYear) * 12 + date.getUTCMonth()][role] += 1
  }
  return months
}

/** Countries offered by a picker, ranked by records with the opposite side. */
export function rankPartners(
  data: ConnectionDataset,
  side: 'attacker' | 'target',
  other: string | null,
): { country: ConnectionCountry; count: number }[] {
  const otherIndex = other === null ? null : data.indexByIso3.get(other)
  const counts = new Array<number>(data.countries.length).fill(0)
  for (const { actor, target } of data.records) {
    if (actor === UNKNOWN || actor === target) continue
    const [own, opposite] = side === 'attacker' ? [actor, target] : [target, actor]
    if (otherIndex === null || opposite === otherIndex) counts[own] += 1
  }
  return data.countries
    .map((country, index) => ({ country, count: counts[index] }))
    .filter(({ country }) => country.iso3 !== other)
    .sort((a, b) => b.count - a.count || a.country.name.localeCompare(b.country.name, 'sl'))
}
