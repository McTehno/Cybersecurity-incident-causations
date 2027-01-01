import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { loadIncidentCounts, type IncidentDataset } from '../../data/incidents'
import ConnectionBar from '../../components/connections/ConnectionBar/ConnectionBar'
import ConnectionSidebar from '../../components/connections/ConnectionSidebar/ConnectionSidebar'
import ConnectionStatisticsPanel from '../../components/connections/ConnectionStatisticsPanel/ConnectionStatisticsPanel'
import ConnectionTimeline from '../../components/connections/ConnectionTimeline/ConnectionTimeline'
import GlobeView from '../../components/globe/GlobeView/GlobeView'
import Header, { type DashboardView } from '../../components/layout/Header/Header'
import Sidebar from '../../components/layout/Sidebar/Sidebar'
import Timeline from '../../components/layout/Timeline/Timeline'
import GlobalStatisticsPanel from '../../components/statistics/GlobalStatisticsPanel/GlobalStatisticsPanel'
import { useConnectionPresentation } from '../../hooks/useConnectionPresentation'
import { useConnections } from '../../hooks/useConnections'
import styles from './Dashboard.module.css'

const compactQuery = window.matchMedia('(max-width: 64rem)')
function subscribeCompact(update: () => void) {
  compactQuery.addEventListener('change', update)
  return () => compactQuery.removeEventListener('change', update)
}

// The hash makes the connections view linkable, e.g. directly from a slide.
const CONNECTIONS_HASH = '#izvor-in-tarce'
function subscribeHash(update: () => void) {
  window.addEventListener('hashchange', update)
  return () => window.removeEventListener('hashchange', update)
}
function getView(): DashboardView {
  return [CONNECTIONS_HASH, '#povezave'].includes(window.location.hash) ? 'connections' : 'overview'
}
function selectView(view: DashboardView) {
  window.location.hash = view === 'connections' ? CONNECTIONS_HASH : ''
}

export default function Dashboard() {
  const mobile = useSyncExternalStore(subscribeCompact, () => compactQuery.matches)
  return <Workspace mobile={mobile} />
}

function Workspace({ mobile }: { mobile: boolean }) {
  const [left, setLeft] = useState(!mobile)
  const [right, setRight] = useState(false)
  const [wasMobile, setWasMobile] = useState(mobile)
  if (mobile !== wasMobile) {
    setWasMobile(mobile)
    setLeft(!mobile)
    setRight(false)
  }
  const [year, setYear] = useState<number | null>(null)
  const [incidents, setIncidents] = useState<IncidentDataset | null>(null)
  const [dataError, setDataError] = useState(false)
  const view = useSyncExternalStore(subscribeHash, getView)
  const connections = useConnections(view === 'connections')
  const presentation = useConnectionPresentation(connections)
  const activeYear = view === 'connections' ? connections.year : year
  const period =
    view === 'connections' && connections.period
      ? connections.period
      : activeYear === null
        ? '2014–2025'
        : String(activeYear)
  const focusMode = !left && !right

  useEffect(() => {
    const controller = new AbortController()
    loadIncidentCounts(controller.signal)
      .then((data) => {
        setIncidents(data)
        setDataError(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setDataError(true)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (mobile && event.key === 'Escape') {
        setLeft(false)
        setRight(false)
      }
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
  }, [left, right, mobile])

  function closePanels() {
    setLeft(false)
    setRight(false)
  }

  function toggleLeft() {
    if (mobile && !left) setRight(false)
    setLeft((value) => !value)
  }

  function toggleRight() {
    if (mobile && !right) setLeft(false)
    setRight((value) => !value)
  }

  function togglePresentation() {
    if (!presentation.presenting) closePanels()
    presentation.toggle()
  }

  function toggleFocus() {
    if (left || right) {
      closePanels()
    } else {
      setLeft(true)
    }
  }

  const { data, selection, range, classify, showUnknown, playback, assign } = connections
  const globeConnections = useMemo(
    () =>
      view === 'connections' && data && range && classify
        ? {
            scene: { data, selection, range, classify, showUnknown },
            subscribe: playback.subscribe,
            assign,
          }
        : null,
    [view, data, selection, range, classify, showUnknown, playback.subscribe, assign],
  )

  const isConnections = view === 'connections'
  const sidebar = isConnections ? (
    <ConnectionSidebar
      data={data}
      failed={connections.failed}
      selection={selection}
      range={range}
      selectRange={connections.setCustom}
      actorType={connections.actorType}
      setActorType={connections.setActorType}
      resetFilters={connections.resetFilters}
      hiddenTypes={connections.hiddenTypes}
      showUnknown={showUnknown}
      toggleType={connections.toggleType}
      toggleUnknown={connections.toggleUnknown}
      close={() => setLeft(false)}
    >
      {data && (
        <ConnectionBar
          data={data}
          selection={selection}
          assign={assign}
          swap={connections.swap}
          toggleBothWays={connections.toggleBothWays}
          preset={connections.setSelection}
        />
      )}
    </ConnectionSidebar>
  ) : (
    <Sidebar year={year} period={period} close={() => setLeft(false)} />
  )
  const stats = isConnections ? (
    <ConnectionStatisticsPanel
      data={data}
      selection={selection}
      range={range}
      period={period}
      classify={classify}
      close={() => setRight(false)}
    />
  ) : (
    <GlobalStatisticsPanel
      year={year}
      period={period}
      incidents={incidents}
      failed={dataError}
      close={() => setRight(false)}
    />
  )

  return (
    <div className={styles.shell} data-view={view} data-left={left} data-right={right}>
      {/* Full-bleed globe sits behind every floating HUD surface so toggling
          sidebars never resizes or flickers the WebGL canvas. */}
      <main className={styles.stage}>
        <GlobeView
          year={activeYear}
          period={period}
          incidents={incidents}
          connections={globeConnections}
          leftOpen={!mobile && left}
          rightOpen={!mobile && right}
        />
      </main>

      <Header
        view={view}
        selectView={(next) => {
          if (next !== view && presentation.presenting) presentation.toggle()
          selectView(next)
        }}
        presenting={presentation.presenting}
        togglePresentation={togglePresentation}
        left={left}
        right={right}
        focusMode={focusMode}
        toggleLeft={toggleLeft}
        toggleRight={toggleRight}
        toggleFocus={toggleFocus}
      />

      {!mobile && left && <div className={styles.leftDock}>{sidebar}</div>}
      {!mobile && right && <div className={styles.rightDock}>{stats}</div>}

      {!isConnections ? (
        <Timeline year={year} select={setYear} />
      ) : (
        data &&
        range &&
        classify && (
          <ConnectionTimeline
            data={data}
            selection={selection}
            year={connections.year}
            range={range}
            classify={classify}
            playback={playback}
            custom={connections.custom}
            period={period}
            select={connections.setYear}
          />
        )
      )}

      {isConnections && !data && !left && (
        <p className={styles.route} role="status">
          {connections.failed ? 'Nalaganje ni uspelo.' : 'Nalagam podatke …'}
        </p>
      )}
      {isConnections && data && !left && (
        <button className={styles.route} onClick={toggleLeft} title="Spremeni izbor držav">
          {selection.attacker ?? 'Svet'}{' '}
          {selection.bothWays && selection.attacker && selection.target ? '↔' : '→'}{' '}
          {selection.target ?? 'Svet'}
        </button>
      )}
      {mobile && (left || right) && (
        <div className={styles.compact} data-right={right}>
          {left ? sidebar : stats}
        </div>
      )}
    </div>
  )
}
