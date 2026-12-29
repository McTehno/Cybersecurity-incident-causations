import { X } from 'lucide-react'
import styles from './Sidebar.module.css'

export default function Sidebar({ period, close }: { period: string; close: () => void }) {
  return (
    <aside className={styles.panel} aria-label="Kazalniki">
      <h2>Globalni pregled
        <button onClick={close} aria-label="Zapri kazalnike"><X size={18} /></button>
      </h2>
      <p>{period}</p>
      <h3>Prikaz</h3>
      <strong>Državne meje</strong>
      <p>Za ime države premakni kazalec nad njeno ozemlje. S klikom jo izbereš.</p>
      <footer>Vir · Natural Earth</footer>
    </aside>
  )
}
