import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDown, Globe2, Search } from 'lucide-react'
import { rankPartners, type ConnectionDataset } from '../../../data/connections'

import styles from './CountryPicker.module.css'

interface CountryPickerProps {
  data: ConnectionDataset
  side: 'attacker' | 'target'
  value: string | null
  /** Country on the other side; counts in the list refer to this pair. */
  other: string | null
  onChange: (iso3: string | null) => void
}

const LABELS = { attacker: 'Izvor', target: 'Tarča' }
const WORLD = 'Vse države'

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export default function CountryPicker({ data, side, value, other, onChange }: CountryPickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()

  const options = useMemo(() => {
    if (!open) return []
    const ranked = rankPartners(data, side, other)

    const needle = normalize(query.trim())
    return [
      { iso3: null as string | null, name: WORLD },
      ...ranked.map(({ country }) => ({ iso3: country.iso3, name: country.name })),
    ].filter(({ name, iso3 }) => normalize(name + ' ' + (iso3 ?? '')).includes(needle))
  }, [open, data, side, other, query])

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', closeOutside)
    return () => window.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function toggle() {
    setQuery('')
    setActive(0)
    setOpen((current) => !current)
  }

  function choose(iso3: string | null) {
    onChange(iso3)
    setOpen(false)
    button.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      setOpen(false)
      button.current?.focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = Math.max(0, Math.min(options.length - 1, active + step))
      setActive(next)
      list.current?.children[next]?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter' && options[active]) {
      event.preventDefault()
      choose(options[active].iso3)
    }
  }

  const name = value === null ? WORLD : data.countries[data.indexByIso3.get(value)!]?.name

  return (
    <div
      className={styles.root}
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        type="button"
        ref={button}
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={toggle}
      >
        <span className={styles.text}>
          <span className={styles.label}>{LABELS[side]}</span>
          <span className={styles.value}>{name}</span>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>

      {open && (
        <div className={styles.results}>
          <div className={styles.search}>
            <Search size={15} aria-hidden="true" />
            <input
              autoFocus
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
              aria-label={`Poišči: ${LABELS[side].toLowerCase()}`}
              placeholder="Poišči državo"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={handleKeyDown}
            />
          </div>
          <ul className={styles.list} id={listId} role="listbox" ref={list}>
            {options.map((option, index) => (
              <li
                key={option.iso3 ?? WORLD}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.iso3 === value}
                data-active={index === active}

                onPointerMove={() => setActive(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(option.iso3)}
              >
                <span>
                  {option.iso3 === null && <Globe2 size={15} aria-hidden="true" />}
                  {option.name}
                </span>
                <small>{option.iso3}</small>
              </li>
            ))}
          </ul>
          {options.length === 0 && <p className={styles.empty}>Ni države s tem imenom.</p>}
        </div>
      )}
    </div>
  )
}
