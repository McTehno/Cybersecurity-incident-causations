import { ChartColumn, Globe, PanelLeft } from 'lucide-react'
import styles from './Header.module.css'

interface Props {
  left: boolean
  right: boolean
  toggleLeft: () => void
  toggleRight: () => void
}

export default function Header({ left, right, toggleLeft, toggleRight }: Props) {
  return (
    <header className={styles.bar}>
      <button onClick={toggleLeft} aria-expanded={left} aria-label="Kazalniki">
        <PanelLeft size={20} />
      </button>
      <h1><Globe size={26} />CyberGlobe</h1>
      <span className={styles.active}>Globalni pregled</span>
      <button className={styles.stats} onClick={toggleRight}
        aria-expanded={right} aria-label="Globalna statistika">
        <ChartColumn size={18} /><span>Globalna statistika</span>
      </button>
    </header>
  )
}
