import { X } from 'lucide-react'
import styles from './Sidebar.module.css'

export default function Sidebar({ period, close }: { period: string; close: () => void }) {
  return (
    <aside className={styles.panel} aria-label="Kazalniki">
      <h2>Globalni pregled
        <button onClick={close} aria-label="Zapri kazalnike"><X size={18} /></button>
      </h2>
      <p>{period}</p>
      <h3>Kazalnik</h3>
      <strong>Število incidentov</strong>
      <div className={styles.scale} aria-hidden="true" />
      <div className={styles.labels}><span>Manj</span><span>Več</span></div>
      <footer>Vir · UMD Cyber Events</footer>
    </aside>
  )
}
