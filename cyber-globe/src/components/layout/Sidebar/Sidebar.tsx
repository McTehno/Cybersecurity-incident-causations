import { X } from 'lucide-react'
import { getChoroplethBuckets } from '../../../data/incidents'
import styles from './Sidebar.module.css'

interface SidebarProps {
  year: number | null
  period: string
  close: () => void
}

export default function Sidebar({ year, period, close }: SidebarProps) {
  const buckets = getChoroplethBuckets(year)

  return (
    <aside className={styles.panel} aria-label="Kazalniki">
      <div className={styles.header}>
        <div>
          <h2>Globalni pregled</h2>
          <span className={styles.periodBadge}>{period}</span>
        </div>
        <button
          type="button"
          className={styles.closeButton}
          onClick={close}
          aria-label="Zapri kazalnike"
        >
          <X size={18} />
        </button>
      </div>

      <section className={styles.section}>
        <h3>Število incidentov</h3>
        <p className={styles.caption}>
          Nelinearna barvna lestvica za obdobje <span className="tabular-nums">{period}</span>.
        </p>

        <ul className={styles.legend}>
          {[...buckets].reverse().map((bucket, reverseIndex) => {
            // Map reversed display order (highest at top) back to --color-data-6..1.
            const step = buckets.length - reverseIndex
            return (
              <li className={styles.legendItem} key={bucket.label}>
                <span
                  className={styles.swatch}
                  style={{ backgroundColor: `var(--color-data-${step})` }}
                  aria-hidden="true"
                />
                <span className={`${styles.range} tabular-nums`}>{bucket.label}</span>
              </li>
            )
          })}

          <li className={`${styles.legendItem} ${styles.legendZero}`}>
            <span
              className={styles.swatch}
              style={{ backgroundColor: 'var(--color-globe-no-data)' }}
              aria-hidden="true"
            />
            <span className={styles.range}>0</span>
            <span className={styles.note}>Brez zapisov</span>
          </li>
        </ul>
      </section>

      <section className={styles.section}>
        <h3>Uporaba</h3>
        <p className={styles.hint}>
          Premakni kazalec nad državo za število incidentov. S klikom jo izbereš, s tipko{' '}
          <kbd>F</kbd> vklopiš čisti pogled.
        </p>
      </section>

      <footer className={styles.footer}>Vir · UMD CISSM · Natural Earth</footer>
    </aside>
  )
}
