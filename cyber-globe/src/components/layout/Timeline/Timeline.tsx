import styles from './Timeline.module.css'

interface Props {
  year: number | null
  select: (year: number | null) => void
}

const years = Array.from({ length: 12 }, (_, index) => 2014 + index)

export default function Timeline({ year, select }: Props) {
  return (
    <footer className={styles.timeline} aria-label="Časovnica">
      <div className={styles.years}>
        {years.map(value => (
          <button key={value} aria-pressed={value === year}
            onClick={() => select(value)}>{value}</button>
        ))}
      </div>
      <button aria-pressed={year === null} onClick={() => select(null)}>Vsa leta</button>
    </footer>
  )
}
