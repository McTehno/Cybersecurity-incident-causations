import { useState, useSyncExternalStore, useEffect, useRef } from 'react'
import Header from '../../components/layout/Header/Header'
import Sidebar from '../../components/layout/Sidebar/Sidebar'
import Timeline from '../../components/layout/Timeline/Timeline'
import GlobeView from '../../components/globe/GlobeView/GlobeView'
import GlobalStatisticsPanel from '../../components/statistics/GlobalStatisticsPanel/GlobalStatisticsPanel'
import styles from './Dashboard.module.css'

const compact = window.matchMedia('(max-width: 64rem)')
function subscribe(update: () => void) {
  compact.addEventListener('change', update)
  return () => compact.removeEventListener('change', update)
}

export default function Dashboard() {
  const mobile = useSyncExternalStore(subscribe, () => compact.matches)
  return <Workspace key={String(mobile)} mobile={mobile} />
}

function Workspace({ mobile }: { mobile: boolean }) {
  const [left, showLeft] = useState(!mobile)
  const [right, showRight] = useState(false)
  const [year, setYear] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const period = year === null ? '2014–2025' : String(year)

  useEffect(() => {
    const panel = dialog.current
    if (!panel) return
    if (left || right) panel.showModal()
    else panel.close()
  }, [left, right])

  function closePanels() {
    showLeft(false)
    showRight(false)
  }

  const filters = <Sidebar period={period} close={() => showLeft(false)} />
  const stats = <GlobalStatisticsPanel year={year} close={() => showRight(false)} />

  return (
    <div className={styles.shell}>
      <Header left={left} right={right}
        toggleLeft={() => showLeft(!left)} toggleRight={() => showRight(!right)} />
      <main className={styles.workspace}>
        {!mobile && left && filters}
        <GlobeView period={period} />
        {!mobile && right && stats}
      </main>
      <Timeline year={year} select={setYear} />
      {mobile && (
        <dialog ref={dialog} className={styles.drawer} data-right={right}
          aria-label={right ? 'Globalna statistika' : 'Globalni pregled'}
          onCancel={closePanels}
          onClick={event => { if (event.target === event.currentTarget) closePanels() }}>
          {left && filters}
          {right && stats}
        </dialog>
      )}
    </div>
  )
}
