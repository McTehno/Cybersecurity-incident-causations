import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { loadIncidentCounts, type IncidentDataset } from '../../data/incidents'
import GlobeView from '../../components/globe/GlobeView/GlobeView'
import Header from '../../components/layout/Header/Header'
import Sidebar from '../../components/layout/Sidebar/Sidebar'
import Timeline from '../../components/layout/Timeline/Timeline'
import GlobalStatisticsPanel from '../../components/statistics/GlobalStatisticsPanel/GlobalStatisticsPanel'
import styles from './Dashboard.module.css'

const compactQuery = window.matchMedia('(max-width: 64rem)')
function subscribeCompact(update: () => void) {
  compactQuery.addEventListener('change', update)
  return () => compactQuery.removeEventListener('change', update)
}

export default function Dashboard() {
  const mobile = useSyncExternalStore(subscribeCompact, () => compactQuery.matches)
  return <Workspace key={String(mobile)} mobile={mobile} />
}

function Workspace({ mobile }: { mobile: boolean }) {
  const [left, setLeft] = useState(!mobile)
  const [right, setRight] = useState(false)
  const [year, setYear] = useState<number | null>(null)
  const [incidents, setIncidents] = useState<IncidentDataset | null>(null)
  const [dataError, setDataError] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const period = year === null ? '2014–2025' : String(year)
  const focusMode = !left && !right

  useEffect(() => {
    const controller = new AbortController()
    loadIncidentCounts(controller.signal)
      .then(data => {
        setIncidents(data)
        setDataError(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setDataError(true)
      })
    return () => controller.abort()
  }, [])

  // Keyboard shortcut (`F`) hides or restores panels cleanly during a live
  // presentation transition from Slide 8.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (event.key.toLowerCase() === 'f') {
        if (left || right) {
          setLeft(false)
          setRight(false)
        } else {
          setLeft(true)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [left, right])

  useEffect(() => {
    const panel = dialogRef.current
    if (!panel) return
    if (left || right) panel.showModal()
    else panel.close()
  }, [left, right])

  function closePanels() {
    setLeft(false)
    setRight(false)
  }

  function toggleLeft() {
    if (mobile && !left) setRight(false)
    setLeft(value => !value)
  }

  function toggleRight() {
    if (mobile && !right) setLeft(false)
    setRight(value => !value)
  }

  function toggleFocus() {
    if (left || right) {
      closePanels()
    } else {
      setLeft(true)
    }
  }

  const sidebar = <Sidebar year={year} period={period} close={() => setLeft(false)} />
  const stats = (
    <GlobalStatisticsPanel
      year={year}
      period={period}
      incidents={incidents}
      failed={dataError}
      close={() => setRight(false)}
    />
  )

  return (
    <div className={styles.shell}>
      {/* Full-bleed globe sits behind every floating HUD surface so toggling
          sidebars never resizes or flickers the WebGL canvas. */}
      <main className={styles.stage}>
        <GlobeView
          year={year}
          period={period}
          incidents={incidents}
          leftOpen={!mobile && left}
          rightOpen={!mobile && right}
        />
      </main>

      <Header
        left={left}
        right={right}
        focusMode={focusMode}
        toggleLeft={toggleLeft}
        toggleRight={toggleRight}
        toggleFocus={toggleFocus}
      />

      {!mobile && left && <div className={styles.leftDock}>{sidebar}</div>}
      {!mobile && right && <div className={styles.rightDock}>{stats}</div>}

      <Timeline year={year} select={setYear} />

      {mobile && (
        <dialog
          ref={dialogRef}
          className={styles.drawer}
          data-right={right}
          aria-label={right ? 'Globalna statistika' : 'Globalni pregled'}
          onCancel={closePanels}
          onClick={event => {
            if (event.target === event.currentTarget) closePanels()
          }}
        >
          {left && sidebar}
          {right && stats}
        </dialog>
      )}
    </div>
  )
}
