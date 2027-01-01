import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  createFlowClassifier,
  DEFAULT_SELECTION,
  DEFAULT_YEAR,
  getPeriodRange,
  loadConnections,
  type ConnectionDataset,
  type ConnectionRecord,
  type ConnectionSelection,
  type FlowRole,
  type DayRange,
  dateFromDay,
} from '../data/connections'
import { useConnectionPlayback } from './useConnectionPlayback'

/**
 * State of the connections view. Data is fetched when the view is first opened,
 * so the global overview does not pay for it.
 */
export function useConnections(active: boolean) {
  const [data, setData] = useState<ConnectionDataset | null>(null)
  const [failed, setFailed] = useState(false)
  const [selection, setSelection] = useState<ConnectionSelection>(DEFAULT_SELECTION)
  const [year, selectYear] = useState<number | null>(DEFAULT_YEAR)
  const [custom, setCustom] = useState<DayRange | null>(null)
  const [actorType, setActorType] = useState<number | null>(null)
  const [hiddenTypes, setHiddenTypes] = useState<ReadonlySet<number>>(new Set())
  const [showUnknown, setShowUnknown] = useState(false)
  const needsData = active && !data

  useEffect(() => {
    if (!needsData) return
    const controller = new AbortController()
    loadConnections(controller.signal)
      .then((result) => {
        setData(result)
        setFailed(false)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [needsData])

  function setYear(value: number | null) {
    setCustom(null)
    selectYear(value)
  }

  const range = useMemo(
    () => (active && data ? (custom ?? getPeriodRange(data, year)) : null),
    [active, data, year, custom],
  )
  const playback = useConnectionPlayback(range)

  const classify = useMemo(() => {
    if (!data) return null
    const byDirection = createFlowClassifier(data, selection)
    return (record: ConnectionRecord): FlowRole =>
      (actorType !== null && record.actorType !== actorType) || hiddenTypes.has(record.type)
        ? null
        : byDirection(record)
  }, [data, selection, hiddenTypes, actorType])

  /** Choosing the same country on both sides releases the other side. */
  const assign = useCallback((side: 'attacker' | 'target', iso3: string | null) => {
    setSelection((current) => {
      const other = side === 'attacker' ? 'target' : 'attacker'
      const next = { ...current, [side]: iso3 }
      if (iso3 !== null && current[other] === iso3) next[other] = null
      return next
    })
  }, [])

  function swap() {
    setSelection((current) => ({
      ...current,
      attacker: current.target,
      target: current.attacker,
    }))
  }

  function toggleBothWays() {
    setSelection((current) => ({ ...current, bothWays: !current.bothWays }))
  }

  function toggleType(type: number) {
    setHiddenTypes((current) => {
      const next = new Set(current)
      if (!next.delete(type)) next.add(type)
      return next
    })
  }

  return {
    data,
    failed,
    selection,
    year: custom ? null : year,
    period:
      custom && data
        ? [custom.start, custom.end - 1]
            .map((day) => dateFromDay(data, day).toLocaleDateString('sl-SI', { timeZone: 'UTC' }))
            .join(' – ')
        : null,
    custom,
    setCustom,
    actorType,
    setActorType,
    resetFilters: () => {
      setHiddenTypes(new Set())
      setActorType(null)
      setShowUnknown(false)
    },
    range,
    hiddenTypes,
    showUnknown,
    classify,
    playback,
    assign,
    setSelection,
    swap,
    toggleBothWays,
    toggleType,
    toggleUnknown: () => setShowUnknown((value) => !value),
    setYear,
  }
}

export type ConnectionsState = ReturnType<typeof useConnections>
