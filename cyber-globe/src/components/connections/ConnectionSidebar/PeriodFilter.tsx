import {
  dateFromDay,
  dayFromDate,
  getPeriodRange,
  type ConnectionDataset,
  type DayRange,
} from '../../../data/connections'
import styles from './ConnectionSidebar.module.css'

interface Props {
  data: ConnectionDataset
  range: DayRange
  onChange: (range: DayRange) => void
}

export default function PeriodFilter({ data, range, onChange }: Props) {
  const full = getPeriodRange(data, null)
  const iso = (day: number) => dateFromDay(data, day).toISOString().slice(0, 10)
  const boundary = dayFromDate(data, '2022-02-24')

  return (
    <details name="connection-options" className={styles.section}>
      <summary>Obdobje po meri</summary>
      <div className={styles.dates}>
        <label>
          Od
          <input
            type="date"
            min={iso(full.start)}
            max={iso(range.end - 1)}
            value={iso(range.start)}
            onChange={({ target }) => {
              if (target.value && target.validity.valid)
                onChange({ ...range, start: dayFromDate(data, target.value) })
            }}
          />
        </label>
        <label>
          Do
          <input
            type="date"
            min={iso(range.start)}
            max={iso(full.end - 1)}
            value={iso(range.end - 1)}
            onChange={({ target }) => {
              if (target.value && target.validity.valid)
                onChange({ ...range, end: dayFromDate(data, target.value) + 1 })
            }}
          />
        </label>
        <button onClick={() => onChange({ ...full, end: boundary })}>Pred 24. 2. 2022</button>
        <button onClick={() => onChange({ ...full, start: boundary })}>Od 24. 2. 2022</button>
      </div>
    </details>
  )
}
