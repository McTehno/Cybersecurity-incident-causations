import { X } from 'lucide-react'
import {
  formatNumber,
  getActiveCountryCount,
  getPeriodTotal,
  type IncidentDataset,
} from '../../../data/incidents'
import styles from './GlobalStatisticsPanel.module.css'

interface GlobalStatisticsPanelProps {
  year: number | null
  period: string
  incidents: IncidentDataset | null
  failed: boolean
  close: () => void
}

export default function GlobalStatisticsPanel({
  year,
  period,
  incidents,
  failed,
  close,
}: GlobalStatisticsPanelProps) {
  const total = getPeriodTotal(incidents, year)
  const activeCountries = getActiveCountryCount(incidents, year)

  return (
    <aside className={styles.panel} aria-label="Globalna statistika">
      <div className={styles.header}>
        <div>
          <h2>Globalna statistika</h2>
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

      {failed ? (
        <p className={styles.error} role="alert">
          Podatkov o incidentih ni bilo mogoče naložiti.
        </p>
      ) : !incidents ? (
        <p className={styles.loading} role="status">
          Nalagam podatke …
        </p>
      ) : (
        <>
          <section className={styles.heroCard}>
            <strong className="tabular-nums">{formatNumber(total)}</strong>
            <span>javno dokumentiranih incidentov</span>
          </section>

          <section className={styles.secondaryCard}>
            <strong className="tabular-nums">{formatNumber(activeCountries)}</strong>
            <span>držav z vsaj enim zabeleženim incidentom</span>
          </section>
        </>
      )}

      <footer className={styles.footer}>Vir · UMD Cyber Events (deduplicirano)</footer>
    </aside>
  )
}
