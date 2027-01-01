import { useMemo, type CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'
import {
  dateFromDay,
  dayFromDate,
  findRecordIndex,
  getMonthlyFlows,
  type ConnectionDataset,
  type ConnectionRecord,
  type ConnectionSelection,
  type DayRange,
  type FlowRole,
} from '../../../data/connections'
import { formatNumber } from '../../../data/incidents'
import type { ConnectionPlayback } from '../../../hooks/useConnectionPlayback'
import styles from './ConnectionTimeline.module.css'

interface ConnectionTimelineProps {
  data: ConnectionDataset
  selection: ConnectionSelection
  custom: DayRange | null
  period: string
  year: number | null
  range: DayRange
  classify: (record: ConnectionRecord) => FlowRole
  playback: ConnectionPlayback
  select: (year: number | null) => void
}

const dateFormat = new Intl.DateTimeFormat('sl-SI', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const barShare = (share: number) => ({ '--share': share }) as CSSProperties

/** Year picker, monthly histogram and player in one dock. */
export default function ConnectionTimeline({
  data,
  selection,
  custom,
  period,
  year,
  range,
  classify,
  playback,
  select,
}: ConnectionTimelineProps) {
  const { startYear, endYear, milestones } = data.meta
  const years = Array.from({ length: endYear - startYear + 1 }, (_, index) => startYear + index)
  const months = useMemo(() => getMonthlyFlows(data, classify), [data, classify])
  const highest = Math.max(1, ...months.map(({ forward, reverse }) => Math.max(forward, reverse)))
  const showReverse = selection.bothWays && selection.attacker !== null && selection.target !== null

  // Cumulative position of every shown record makes the live counter cheap.
  const flowDays = useMemo(() => {
    const first = findRecordIndex(data.records, range.start)
    const last = findRecordIndex(data.records, range.end)
    const days = { forward: [] as number[], reverse: [] as number[] }
    for (let index = first; index < last; index += 1) {
      const role = classify(data.records[index])
      if (role === 'forward' || role === 'reverse') days[role].push(data.records[index].day)
    }
    return days
  }, [data, range, classify])

  const day = Math.min(range.end, Math.max(range.start, playback.day))
  const shown = (days: number[]) => days.filter((value) => value < day).length
  const fullEnd = dayFromDate(data, `${endYear + 1}-01-01`)
  const currentDate = dateFormat.format(dateFromDay(data, Math.min(day, range.end - 1)))
  const visibleMilestones = milestones.filter(
    ({ pair }) =>
      !pair ||
      (selection.attacker !== null &&
        selection.target !== null &&
        pair.includes(selection.attacker) &&
        pair.includes(selection.target)),
  )

  return (
    <footer className={styles.wrapper} aria-label="Časovnica povezav">
      <div className={styles.dock}>
        <div className={styles.player}>
          <button
            type="button"
            className={styles.play}
            onClick={() => {
              if (!playback.playing && day >= range.end) playback.seek(range.start)
              playback.togglePlaying()
            }}
            aria-label={playback.playing ? 'Ustavi predvajanje' : 'Predvajaj'}
          >
            {playback.playing ? <Pause size={20} /> : <Play size={20} />}
          </button>
          <select className={styles.speed} aria-label="Hitrost predvajanja" title="Hitrost predvajanja"
            value={playback.speed} onChange={event => playback.setSpeed(Number(event.target.value))}>
            <option value="0.5">0,5×</option>
            <option value="1">1×</option>
            <option value="2">2×</option>
            <option value="4">4×</option>
          </select>
          <div className={styles.readout}>
            {custom && <div className={styles.period}>{period}</div>}
            <span className={styles.date}>{currentDate}</span>
            <span className={styles.counts}>
              <span className={styles.forward}>
                <strong className="tabular-nums">{formatNumber(shown(flowDays.forward))}</strong> od{' '}
                {formatNumber(flowDays.forward.length)}
              </span>
              {showReverse && (
                <span className={styles.reverse}>
                  <strong className="tabular-nums">{formatNumber(shown(flowDays.reverse))}</strong>{' '}
                  od {formatNumber(flowDays.reverse.length)}
                </span>
              )}
            </span>
          </div>
        <input
          type="range"
          className={styles.scrubber}
          min={range.start}
          max={range.end}
          step={1}
          value={Math.floor(day)}
          onChange={(event) => {
            if (playback.playing) playback.togglePlaying()
            playback.seek(Number(event.target.value))
          }}
          aria-label="Položaj v izbranem obdobju"
          aria-valuetext={currentDate}
        />
        </div>

        <div className={styles.chart}>
          <div className={styles.years} role="group" aria-label="Izbira leta">
            {years.map((value, yearIndex) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === year}
                data-dimmed={
                  custom
                    ? dayFromDate(data, `${value}-01-01`) >= range.end ||
                      dayFromDate(data, `${value + 1}-01-01`) <= range.start
                    : year !== null && value !== year
                }
                onClick={() => select(value)}
              >
                <span className={styles.months} data-mirrored={showReverse} aria-hidden="true">
                  {months.slice(yearIndex * 12, yearIndex * 12 + 12).map((month, index) => (
                    <span key={index} className={styles.month}>
                      <span style={barShare(month.forward / highest)} />
                      {showReverse && <span style={barShare(month.reverse / highest)} />}
                    </span>
                  ))}
                </span>
                <span className={styles.yearLabel}>
                  <span className={styles.century}>{String(value).slice(0, 2)}</span>
                  {String(value).slice(2)}
                </span>
              </button>
            ))}
          </div>
          {visibleMilestones.map(({ date, label, split }) => (
            <span
              key={date}
              data-split={split}
              className={styles.milestone}
              style={{ left: `${(dayFromDate(data, date) / fullEnd) * 100}%` }}
            >
              <span>{label}</span>
            </span>
          ))}
          <span className={styles.playhead} style={{ left: `${(day / fullEnd) * 100}%` }} />
        </div>

        <button
          type="button"
          className={styles.allButton}
          aria-pressed={year === null && !custom}
          onClick={() => select(null)}
        >
          Vsa leta
        </button>


      </div>
    </footer>
  )
}
