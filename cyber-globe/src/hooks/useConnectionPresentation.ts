import { useEffect, useRef, useState } from 'react'
import { DEFAULT_YEAR, type ConnectionSelection } from '../data/connections'
import type { ConnectionsState } from './useConnections'

interface PresentationStep {
  /** Seconds from the start of the presentation. */
  at: number
  selection: ConnectionSelection
}

/** World, then the featured pair in both directions, then back to the world. */
const STEPS: PresentationStep[] = [
  { at: 0, selection: { attacker: null, target: null, bothWays: false } },
  { at: 6, selection: { attacker: 'RUS', target: 'UKR', bothWays: true } },
  { at: 22, selection: { attacker: 'RUS', target: null, bothWays: false } },
]
const DURATION_SECONDS = 30

/** Guided demonstration for the live talk; it only drives existing state. */
export function useConnectionPresentation(connections: ConnectionsState) {
  const [presenting, setPresenting] = useState(false)
  const active = Boolean(connections.range)
  const latest = useRef(connections)

  useEffect(() => {
    latest.current = connections
  })

  useEffect(() => {
    if (!presenting || !active) return
    const timers = STEPS.map(({ at, selection }) =>
      window.setTimeout(() => {
        const { setSelection, setYear, range, playback } = latest.current
        setSelection(selection)
        setYear(DEFAULT_YEAR)
        if (range) playback.seek(range.start)
        if (!playback.playing) playback.togglePlaying()
      }, at * 1000),
    )
    timers.push(window.setTimeout(() => setPresenting(false), DURATION_SECONDS * 1000))
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [presenting, active])

  return { presenting: presenting && active, toggle: () => setPresenting((value) => !value) }
}
