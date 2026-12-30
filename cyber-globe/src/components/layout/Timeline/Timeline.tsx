import styles from './Timeline.module.css'

interface TimelineProps {
  year: number | null
  select: (year: number | null) => void
}

const YEARS = Array.from({ length: 12 }, (_, index) => 2014 + index)

export default function Timeline({ year, select }: TimelineProps) {
  return (
    <footer className={styles.wrapper} aria-label="Časovnica">
      <nav className={styles.dock} aria-label="Izbira leta">
        <div className={styles.years}>
          {YEARS.map(value => (
            <button
              key={value}
              type="button"
              className={styles.yearButton}
              aria-pressed={value === year}
              onClick={() => select(value)}
            >
              {value}
            </button>
          ))}
        </div>

        <span className={styles.divider} aria-hidden="true" />

        <button
          type="button"
          className={styles.allButton}
          aria-pressed={year === null}
          onClick={() => select(null)}
        >
          Vsa leta
        </button>
      </nav>
    </footer>
  )
}
