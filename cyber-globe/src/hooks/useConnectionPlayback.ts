import { useCallback, useEffect, useRef, useState } from 'react'
import type { DayRange } from '../data/connections'

/** Called every animation frame; `to < from` means the clock jumped back. */
export type FrameListener = (from: number, to: number, seconds: number) => void

export interface ConnectionPlayback {
  /** Current day, throttled for React. The globe uses `subscribe` instead. */
  day: number
  playing: boolean
  speed: number
  togglePlaying: () => void
  setSpeed: (speed: number) => void
  seek: (day: number) => void
  subscribe: (listener: FrameListener) => () => void
}

const SECONDS_PER_YEAR_VIEW = 14
const SECONDS_PER_FULL_VIEW = 90
/** Pause on the complete picture before the period starts again. */
const HOLD_SECONDS = 3
const STATE_INTERVAL_MS = 120
const MAX_FRAME_SECONDS = 0.05

/**
 * Clock that replays a period in a loop. It writes to React state only a few
 * times per second; per-frame consumers subscribe directly.
 */
export function useConnectionPlayback(range: DayRange | null): ConnectionPlayback {
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [playing, setPlaying] = useState(!reduced)
  const paused = useRef(reduced)
  const [speed, setSpeed] = useState(1)
  const [day, setDay] = useState(0)
  const current = useRef(0)
  const held = useRef(0)
  const listeners = useRef(new Set<FrameListener>())
  const start = range?.start ?? 0
  const end = range?.end ?? 0

  const jump = useCallback((next: number) => {
    // An interval that runs backwards tells listeners to rebuild their state.
    listeners.current.forEach((listener) => listener(Number.POSITIVE_INFINITY, next, 0))
    current.current = next
    held.current = 0
    setDay(next)
  }, [])

  // A new period starts from the beginning, or complete when motion is reduced.
  useEffect(() => {
    if (end <= start) return
    const frame = requestAnimationFrame(() => jump(paused.current ? end : start))
    return () => cancelAnimationFrame(frame)
  }, [start, end, jump])

  useEffect(() => {
    if (end <= start) return
    const isFullView = end - start > 366
    const daysPerSecond =
      ((end - start) / (isFullView ? SECONDS_PER_FULL_VIEW : SECONDS_PER_YEAR_VIEW)) * speed
    let previous = performance.now()
    let published = 0
    let frame = requestAnimationFrame(function tick(now) {
      const seconds = Math.min(MAX_FRAME_SECONDS, (now - previous) / 1000)
      previous = now
      const from = Math.min(end, Math.max(start, current.current))
      const to = playing ? Math.min(end, from + seconds * daysPerSecond) : from
      current.current = to
      listeners.current.forEach((listener) => listener(from, to, seconds))

      if (playing && now - published > STATE_INTERVAL_MS) {
        published = now
        setDay(to)
      }
      if (playing && to >= end) {
        held.current += seconds
        if (held.current > HOLD_SECONDS) jump(start)
      }
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [start, end, playing, speed, jump])

  return {
    day,
    playing,
    speed,
    togglePlaying: useCallback(() => {
      paused.current = !paused.current
      setPlaying(!paused.current)
    }, []),
    setSpeed,
    seek: jump,
    subscribe: useCallback((listener: FrameListener) => {
      const active = listeners.current
      active.add(listener)
      return () => active.delete(listener)
    }, []),
  }
}
