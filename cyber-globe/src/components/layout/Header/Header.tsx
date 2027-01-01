import {
  ChartColumn,
  Globe,
  Maximize2,
  Minimize2,
  PanelLeft,
  Presentation,
  Square,
} from 'lucide-react'
import styles from './Header.module.css'

export type DashboardView = 'overview' | 'connections'

const VIEWS: { id: DashboardView; label: string }[] = [
  { id: 'overview', label: 'Globalni pregled' },
  { id: 'connections', label: 'Izvor in tarče' },
]

interface HeaderProps {
  view: DashboardView
  selectView: (view: DashboardView) => void
  presenting: boolean
  togglePresentation: () => void
  left: boolean
  right: boolean
  focusMode: boolean
  toggleLeft: () => void
  toggleRight: () => void
  toggleFocus: () => void
}

export default function Header({
  view,
  selectView,
  presenting,
  togglePresentation,
  left,
  right,
  focusMode,
  toggleLeft,
  toggleRight,
  toggleFocus,
}: HeaderProps) {
  const statisticsLabel = view === 'connections' ? 'Statistika' : 'Globalna statistika'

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

      <nav className={styles.tabs} aria-label="Pogledi">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={id === view ? styles.activeTab : styles.tab}
            aria-current={id === view ? 'page' : undefined}
            onClick={() => selectView(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className={styles.actions}>
        {view === 'connections' && (
          <button
            type="button"
            className={styles.iconButton}
            onClick={togglePresentation}
            aria-pressed={presenting}
            aria-label={presenting ? 'Ustavi predstavitev' : 'Predvajaj predstavitev (30 s)'}
            title={presenting ? 'Ustavi predstavitev' : 'Predvajaj predstavitev (30 s)'}
          >
            {presenting ? <Square size={16} /> : <Presentation size={18} />}
          </button>
        )}
        <button
          type="button"
          className={`${styles.iconButton} ${styles.focusButton}`}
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
          aria-label={statisticsLabel}
        >
          <ChartColumn size={17} />
          <span>{statisticsLabel}</span>
        </button>
      </div>
    </header>
  )
}
