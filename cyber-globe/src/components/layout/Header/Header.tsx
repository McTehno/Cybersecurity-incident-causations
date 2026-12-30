import { ChartColumn, Globe, Maximize2, Minimize2, PanelLeft } from 'lucide-react'
import styles from './Header.module.css'

interface HeaderProps {
  left: boolean
  right: boolean
  focusMode: boolean
  toggleLeft: () => void
  toggleRight: () => void
  toggleFocus: () => void
}

export default function Header({
  left,
  right,
  focusMode,
  toggleLeft,
  toggleRight,
  toggleFocus,
}: HeaderProps) {
  return (
    <header className={styles.bar}>
      <button
        type="button"
        className={styles.iconButton}
        onClick={toggleLeft}
        aria-expanded={left}
        aria-label="Kazalniki"
        title="Kazalniki in legenda"
      >
        <PanelLeft size={19} />
      </button>

      <div className={styles.brand}>
        <Globe size={22} className={styles.brandIcon} />
        <h1>CyberGlobe</h1>
      </div>

      <span className={styles.activeTab}>Globalni pregled</span>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={toggleFocus}
          aria-pressed={focusMode}
          aria-label={focusMode ? 'Prikaži plošče' : 'Čisti pogled'}
          title={focusMode ? 'Prikaži plošče (F)' : 'Čisti pogled (F)'}
        >
          {focusMode ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>

        <button
          type="button"
          className={styles.statsButton}
          onClick={toggleRight}
          aria-expanded={right}
          aria-label="Globalna statistika"
        >
          <ChartColumn size={17} />
          <span>Globalna statistika</span>
        </button>
      </div>
    </header>
  )
}
