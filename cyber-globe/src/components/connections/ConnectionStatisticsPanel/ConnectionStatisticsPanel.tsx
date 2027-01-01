import { useMemo } from 'react'
import Trend from './Trend'
import { X } from 'lucide-react'
import {
  TYPE_NAMES,
  dayFromDate,
  getRecordsInRange,
  rankBy,
  UNKNOWN,
  type ConnectionDataset,
  type ConnectionRecord,
  type ConnectionSelection,
  type DayRange,
  type FlowRole,
  type RankedItem,
} from '../../../data/connections'
import { formatNumber } from '../../../data/incidents'
import styles from './ConnectionStatisticsPanel.module.css'

interface ConnectionStatisticsPanelProps {
  data: ConnectionDataset | null
  selection: ConnectionSelection
  range: DayRange | null
  period: string
  classify: ((record: ConnectionRecord) => FlowRole) | null
  close: () => void
}

const TOP_ITEMS = 5
const DAYS_PER_MONTH = 365.25 / 12

const slRate = new Intl.NumberFormat('sl-SI', { maximumFractionDigits: 1 })

function RankedBars({ title, items }: { title: string; items: RankedItem[] }) {
  const highest = items[0]?.count ?? 1
  if (!items.length) return null
  return (
    <section className={styles.section}>
      <h3>{title}</h3>
      <ul className={styles.bars}>
        {items.map(({ label, count }) => (
          <li key={label}>
            <span
              className={styles.fill}
              style={{ width: `${(count / highest) * 100}%` }}
              aria-hidden="true"
            />
            <span>{label}</span>
            <span className="tabular-nums">{formatNumber(count)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Totals of the whole chosen period; they do not change during playback. */
export default function ConnectionStatisticsPanel({
  data,
  selection,
  range,
  period,
  classify,
  close,
}: ConnectionStatisticsPanelProps) {
  const statistics = useMemo(() => {
    if (!data || !range || !classify) return null
    const inPeriod = getRecordsInRange(data, range)
    const forward = inPeriod.filter((record) => classify(record) === 'forward')
    const reverse = inPeriod.filter((record) => classify(record) === 'reverse')
    // Attribution is judged on all types, so filters cannot hide missing data.
    const getAttribution = (iso3: string | null) => {
      const index = iso3 === null ? null : data.indexByIso3.get(iso3)
      const against = inPeriod.filter((record) => index === null || record.target === index)
      return {
        iso3,
        total: against.length,
        unknown: against.filter((record) => record.actor === UNKNOWN).length,
      }
    }
    const attributedSides =
      selection.bothWays && selection.attacker !== null && selection.target !== null
        ? [selection.target, selection.attacker]
        : [selection.target]
    const names = data.countries.map((country) => country.name)

    const combined = [...forward, ...reverse]
    const split = data.meta.milestones.find((milestone) => milestone.split)
    const boundary = split ? dayFromDate(data, split.date) : null
    const lastDay = dayFromDate(data, `${data.meta.endYear + 1}-01-01`)
    const all =
      selection.attacker && selection.target && !selection.bothWays
        ? data.records.filter((record) => classify(record) === 'forward')
        : []
    const before = boundary === null ? 0 : all.filter((record) => record.day < boundary).length

    return {
      forward: forward.length,
      reverse: reverse.length,
      forwardRecords: forward,
      reverseRecords: reverse,
      actors: rankBy(combined, 'actorType', data.actorTypes, data.actorTypes.length),
      attribution: attributedSides.map(getAttribution).filter(({ total }) => total > 0),
      targets: selection.target === null ? rankBy(forward, 'target', names, TOP_ITEMS) : [],
      attackers: selection.attacker === null ? rankBy(forward, 'actor', names, TOP_ITEMS) : [],
      types: rankBy(combined, 'type', TYPE_NAMES, TOP_ITEMS),
      sectors: rankBy(combined, 'sector', data.sectors, TOP_ITEMS),
      rates:
        boundary === null || !selection.attacker || !selection.target || selection.bothWays
          ? null
          : {
              before: before / (boundary / DAYS_PER_MONTH),
              after: (all.length - before) / ((lastDay - boundary) / DAYS_PER_MONTH),
            },
    }
  }, [data, range, classify, selection])

  const nameOf = (iso3: string | null) =>
    iso3 === null ? 'Ves svet' : data?.countries[data.indexByIso3.get(iso3) ?? -1]?.name
  const attacker = nameOf(selection.attacker)
  const target = nameOf(selection.target)
  const isPair = selection.attacker !== null && selection.target !== null

  return (
    <aside className={styles.panel} aria-label="Statistika">
      <div className={styles.header}>
        <div>
          <h2>Statistika</h2>
          <span className={styles.periodBadge}>{period}</span>
        </div>
        <button
          type="button"
          className={styles.closeButton}
          onClick={close}
          aria-label="Zapri statistiko"
        >
          <X size={18} />
        </button>
      </div>

      {!statistics ? (
        <p className={styles.note} role="status">
          Nalagam podatke …
        </p>
      ) : (
        <>
          <div className={styles.totals}>
            <div className={styles.forward}>
              <strong className="tabular-nums">{formatNumber(statistics.forward)}</strong>
              <span>
                {attacker} → {target}
              </span>
            </div>
            {isPair && selection.bothWays && (
              <div className={styles.reverse}>
                <strong className="tabular-nums">{formatNumber(statistics.reverse)}</strong>
                <span>
                  {target} → {attacker}
                </span>
              </div>
            )}
          </div>

          {data && range && (
            <Trend
              data={data}
              range={range}
              groups={
                isPair && selection.bothWays
                  ? [statistics.forwardRecords, statistics.reverseRecords]
                  : [statistics.forwardRecords]
              }
            />
          )}
          <RankedBars title="Vrsta akterja" items={statistics.actors} />
          {!selection.attacker && statistics.attribution.length > 0 && (
            <section className={styles.section}>
              <h3>Brez oznake izvora · vse vrste</h3>
              {statistics.attribution.map(({ iso3, total, unknown }) => (
                <div key={iso3 ?? 'world'} className={styles.attribution}>
                  <p className={styles.note}>
                    Tarča: {nameOf(iso3)}
                    <strong className="tabular-nums">
                      {Math.round((unknown / total) * 100)}&nbsp;%
                    </strong>
                  </p>
                  <div className={styles.meter} aria-hidden="true">
                    <span style={{ flexGrow: unknown }} />
                    <span style={{ flexGrow: total - unknown }} />
                  </div>
                  <p className={styles.note}>
                    {formatNumber(unknown)} od {formatNumber(total)} vseh zapisov
                  </p>
                </div>
              ))}
            </section>
          )}

          <RankedBars title="Najpogostejše tarče" items={statistics.targets} />
          <RankedBars title="Države izvora" items={statistics.attackers} />
          <RankedBars
            title={isPair && selection.bothWays ? 'Vrsta incidenta · obe smeri' : 'Vrsta incidenta'}
            items={statistics.types}
          />
          <RankedBars title="Najpogostejši ciljni sektorji" items={statistics.sectors} />

          {statistics.rates && (
            <section className={styles.section}>
              <h3>Povprečno na mesec, 2014–2025</h3>
              <div className={styles.rates}>
                <div>
                  <strong className="tabular-nums">{slRate.format(statistics.rates.before)}</strong>
                  <span>pred 24. 2. 2022</span>
                </div>
                <div>
                  <strong className="tabular-nums">{slRate.format(statistics.rates.after)}</strong>
                  <span>od 24. 2. 2022</span>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      <footer className={styles.footer}>Vir · UMD Cyber Events</footer>
    </aside>
  )
}
