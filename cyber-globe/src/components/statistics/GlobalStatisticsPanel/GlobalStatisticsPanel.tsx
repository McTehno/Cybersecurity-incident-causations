import { X } from 'lucide-react'
import styles from './GlobalStatisticsPanel.module.css'

export default function GlobalStatisticsPanel({ year, close }: {
  year: number | null
  close: () => void
}) {
  return (
    <aside className={styles.panel} aria-label="Globalna statistika">
      <h2>Globalna statistika
        <button onClick={close} aria-label="Zapri statistiko"><X size={18} /></button>
      </h2>
      <p>{year ?? '2014–2025'}</p>
      {year === null ? (
        <section>
          <strong>16.449</strong>
          javno dokumentiranih incidentov
        </section>
      ) : <p>Letni podatki še niso povezani.</p>}
      <small>Vir · UMD Cyber Events</small>
    </aside>
  )
}
