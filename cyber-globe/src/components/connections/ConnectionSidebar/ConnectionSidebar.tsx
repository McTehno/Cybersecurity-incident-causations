import PeriodFilter from './PeriodFilter'
import type { DayRange } from '../../../data/connections'
import { Check, X } from 'lucide-react'
import {
  TYPE_NAMES,
  UNKNOWN,
  type ConnectionDataset,
  type ConnectionSelection,
} from '../../../data/connections'
import styles from './ConnectionSidebar.module.css'

interface ConnectionSidebarProps {
  children: React.ReactNode
  data: ConnectionDataset | null
  failed: boolean
  selection: ConnectionSelection
  range: DayRange | null
  selectRange: (range: DayRange) => void
  actorType: number | null
  setActorType: (value: number | null) => void
  resetFilters: () => void
  hiddenTypes: ReadonlySet<number>
  showUnknown: boolean
  toggleType: (type: number) => void
  toggleUnknown: () => void
  close: () => void
}

/** Filters and legend of the connections view. */
export default function ConnectionSidebar({
  children,
  data,
  failed,
  selection,
  range,
  selectRange,
  actorType,
  setActorType,
  resetFilters,
  hiddenTypes,
  showUnknown,
  toggleType,
  toggleUnknown,
  close,
}: ConnectionSidebarProps) {
  const isWorld = selection.attacker === null && selection.target === null
  const isPair = selection.attacker !== null && selection.target !== null

  return (
    <aside className={styles.panel} aria-label="Filtri povezav">
      <div className={styles.header}>
        <h2>Izvor in tarče</h2>
        <button
          type="button"
          className={styles.closeButton}
          onClick={close}
          aria-label="Zapri filtre"
        >
          <X size={18} />
        </button>
      </div>

      {children}
      {failed && (
        <p className={styles.error} role="alert">
          Podatkov o povezavah ni bilo mogoče naložiti.
        </p>
      )}

      {data && (
        <section className={styles.section}>
          <label className={styles.actor}>
            Vrsta akterja
            <select
              value={actorType ?? ''}
              onChange={(event) =>
                setActorType(event.target.value === '' ? null : Number(event.target.value))
              }
            >
              <option value="">Vsi akterji</option>
              {data.actorTypes.map((label, i) => (
                <option key={label} value={i}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <details name="connection-options" >
            <summary>
              Vrsta incidenta · {data.types.length + 1 - hiddenTypes.size}/{data.types.length + 1}
            </summary>
            <div className={styles.filters}>
              {data.types.map((type, index) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={!hiddenTypes.has(index)}
                  onClick={() => toggleType(index)}
                >
                  <span
                    className={styles.check}
                    style={{
                      backgroundColor: isWorld ? `var(--color-type-${index + 1})` : undefined,
                    }}
                  >
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span title={type}>{TYPE_NAMES[index] ?? type}</span>
                </button>
              ))}
              <button
                type="button"
                aria-pressed={!hiddenTypes.has(UNKNOWN)}
                onClick={() => toggleType(UNKNOWN)}
              >
                <span className={styles.check}>
                  <Check size={12} strokeWidth={3} />
                </span>
                Neopredeljeno
              </button>
              {selection.attacker === null && (
                <button type="button" aria-pressed={showUnknown} onClick={toggleUnknown}>
                  <span className={`${styles.check} ${styles.unknown}`}>
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span>
                    Brez oznake izvora
                    <small>prikazan s stolpcem</small>
                  </span>
                </button>
              )}
            </div>
          </details>
          {(actorType !== null || hiddenTypes.size > 0 || showUnknown) && (
            <button type="button" className={styles.reset} onClick={resetFilters}>
              Počisti filtre
            </button>
          )}
        </section>
      )}

      {data && range && <PeriodFilter data={data} range={range} onChange={selectRange} />}
      <details name="connection-options" className={styles.section}>
        <summary>Legenda in vir</summary>
        <ul className={styles.legend}>
          {!isWorld && (
            <li>
              <span className={styles.forward} />
              Izvor → tarča
            </li>
          )}
          {isPair && selection.bothWays && (
            <li>
              <span className={styles.reverse} />
              Tarča → izvor
            </li>
          )}
          <li>
            <span className={styles.comet} />
            Impulz · dokumentiran incident
          </li>
          <li>
            <span className={styles.summaryLine} />
            Do 14 najpogostejših smeri
          </li>
        </ul>
        <p className={styles.footer}>
          UMD Cyber Events · 2014–2025. Izvor označuje državo, pripisano akterju. Točke so
          simbolične.
        </p>
      </details>
    </aside>
  )
}
