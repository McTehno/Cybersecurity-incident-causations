import {
  dateFromDay,
  type ConnectionDataset,
  type DayRange,
  type ConnectionRecord,
} from '../../../data/connections'
import styles from './ConnectionStatisticsPanel.module.css'

interface Props {
  data: ConnectionDataset
  range: DayRange
  groups: ConnectionRecord[][]
}

export default function Trend({ data, range, groups }: Props) {
  const date = (day: number) => dateFromDay(data, day)
  const duration = range.end - range.start
  const unit = duration > 730 ? 'leto' : duration > 45 ? 'mesec' : 'dan'
  const index = (day: number) => {
    if (unit === 'dan') return day
    const d = date(day)
    return unit === 'leto' ? d.getUTCFullYear() : d.getUTCFullYear() * 12 + d.getUTCMonth()
  }
  const start = index(range.start)
  const n = index(range.end - 1) - start + 1
  const series = groups.map((records) => {
    const counts = Array<number>(n).fill(0)
    for (const record of records) counts[index(record.day) - start]++
    return counts
  })
  const peak = Math.max(...series.flat())
  if (!peak)
    return (
      <p role="status" className={styles.note}>
        Za ta izbor ni meddržavnih incidentov.
      </p>
    )
  const label = (day: number) => date(day).toLocaleDateString('sl-SI', { timeZone: 'UTC' })
  return (
    <section className={styles.section}>
      <h3>Incidenti na {unit}</h3>
      <div className={styles.trend}>
        {series[0].map((_, i) => {
          const key = start + i
          const period =
            unit === 'leto'
              ? String(key)
              : unit === 'mesec'
                ? `${(key % 12) + 1}. ${Math.floor(key / 12)}`
                : label(key)
          const title =
            period +
            ' · ' +
            series.map((values, j) => (j === 0 ? '→ ' : '← ') + values[i]).join(' / ')
          return (
            <div key={i} title={title}>
              {series.map((values, j) => (
                <span key={j} style={{ height: (values[i] / peak) * 100 + '%' }} />
              ))}
            </div>
          )
        })}
      </div>
      <div className={styles.axis}>
        <span>{label(range.start)}</span>
        <span>Vrh {peak}</span>
        <span>{label(range.end - 1)}</span>
      </div>
    </section>
  )
}
