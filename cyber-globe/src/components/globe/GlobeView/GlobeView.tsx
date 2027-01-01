import { lazy, Suspense, useMemo, useCallback, useEffect, useRef, useState } from 'react'
import type { GlobeMethods } from 'react-globe.gl'
import { LocateFixed, Minus, Pause, Play, Plus, X } from 'lucide-react'
import type { ShaderMaterial } from 'three'
import {
  formatIncidentCount,
  formatNumber,
  getBucketIndex,
  getCountryCount,
  type IncidentDataset,
} from '../../../data/incidents'
import { readGlobeTheme } from '../../../theme/globeTheme'
import type { ConnectionCountry } from '../../../data/connections'
import type { FrameListener } from '../../../hooks/useConnectionPlayback'
import { ConnectionLayer, getConnectionCamera, type ConnectionScene } from './connectionLayer'
import { createSurfaceMaterial } from './surface'
import styles from './GlobeView.module.css'

const Globe = lazy(() => import('react-globe.gl'))
const HOME_VIEW = { lat: 28, lng: 16, altitude: 1.9 }
const CONNECTION_FLIGHT_MS = 1400

interface CountryFeature {
  id: string
  properties: { name: string; iso3: string | null }
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown[] }
}

interface GlobeMaterials {
  ocean: ShaderMaterial
  noData: ShaderMaterial
  hover: ShaderMaterial
  selected: ShaderMaterial
  scale: ShaderMaterial[]
}

interface GlobeViewProps {
  year: number | null
  period: string
  incidents: IncidentDataset | null
  leftOpen: boolean
  rightOpen: boolean
  /** Turns the globe into the connections view; omitted in the global overview. */
  connections?: GlobeConnections | null
}

export interface GlobeConnections {
  scene: ConnectionScene
  subscribe: (listener: FrameListener) => () => void
  assign: (side: 'attacker' | 'target', iso3: string | null) => void
}

/**
 * Decorative corner wireframe wave ribbons echoing Slides 1, 6, 7, and 8.
 * Rendered at low opacity behind the 3D globe so it ties the app directly to
 * the presentation identity without competing with the choropleth data.
 */
function CornerWaves() {
  const strands = Array.from({ length: 14 }, (_, index) => index)
  return (
    <svg
      className={styles.waves}
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cg-wave-top" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff40e0" />
          <stop offset="55%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#008ad7" />
        </linearGradient>
        <linearGradient id="cg-wave-bottom" x1="100%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#ff40e0" />
          <stop offset="50%" stopColor="#513ddc" />
          <stop offset="100%" stopColor="#008ad7" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#cg-wave-top)" strokeWidth="1.15" opacity="0.22">
        {strands.map((i) => (
          <path
            key={`tl-${i}`}
            d={`M ${-60 + i * 10} ${-20 + i * 8} C ${140 + i * 18} ${120 + i * 9}, ${190 + i * 8} ${30 + i * 14}, ${440 + i * 22} ${-40 + i * 10}`}
          />
        ))}
        {strands.map((i) => (
          <path
            key={`tr-${i}`}
            d={`M ${960 + i * 18} ${-40 + i * 10} C ${1120 + i * 12} ${150 + i * 14}, ${1260 - i * 8} ${90 + i * 18}, ${1520 + i * 8} ${240 + i * 14}`}
          />
        ))}
      </g>
      <g fill="none" stroke="url(#cg-wave-bottom)" strokeWidth="1.15" opacity="0.2">
        {strands.map((i) => (
          <path
            key={`bl-${i}`}
            d={`M ${-60 + i * 10} ${660 + i * 14} C ${120 + i * 14} ${580 + i * 16}, ${240 + i * 18} ${780 + i * 12}, ${490 + i * 18} ${940 + i * 8}`}
          />
        ))}
        {strands.map((i) => (
          <path
            key={`br-${i}`}
            d={`M ${1020 + i * 16} ${940 - i * 8} C ${1180 + i * 10} ${740 + i * 12}, ${1290 - i * 6} ${690 + i * 14}, ${1520 + i * 6} ${610 + i * 16}`}
          />
        ))}
      </g>
    </svg>
  )
}

export default function GlobeView({
  year,
  period,
  incidents,
  leftOpen,
  rightOpen,
  connections = null,
}: GlobeViewProps) {
  const host = useRef<HTMLElement>(null)
  const globe = useRef<GlobeMethods | undefined>(undefined)
  const positioned = useRef(false)
  const [theme] = useState(readGlobeTheme)
  // Lazy useState initializer keeps ShaderMaterials stable across React 19
  // StrictMode's simulated unmount/remount cycle without prematurely disposing
  // active GPU programs.
  const [materials] = useState<GlobeMaterials>(() => ({
    ocean: createSurfaceMaterial(theme.ocean, theme.atmosphere, true),
    noData: createSurfaceMaterial(theme.noData, theme.atmosphere),
    hover: createSurfaceMaterial(theme.hover, theme.atmosphere),
    selected: createSurfaceMaterial(theme.selected, theme.atmosphere),
    scale: theme.scale.map((hex) => createSurfaceMaterial(hex, theme.atmosphere)),
  }))
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [countries, setCountries] = useState<CountryFeature[]>([])
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [selected, setSelected] = useState<CountryFeature | null>(null)
  const [hover, setHover] = useState<object | null>(null)
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [rotate, setRotate] = useState(!reduced)
  const [layer, setLayer] = useState<ConnectionLayer | null>(null)
  const scene = connections?.scene ?? null
  const subscribe = connections?.subscribe
  const attacker = scene?.selection.attacker ?? null
  const target = scene?.selection.target ?? null
  const hasFocus = attacker !== null || target !== null
  const showConnections = scene !== null

  useEffect(() => {
    const element = host.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.floor(width), height: Math.floor(height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${import.meta.env.BASE_URL}data/geography/countries-globe.geojson`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw Error(String(response.status))
        const data = await response.json()
        if (!Array.isArray(data.features) || !data.features.length) throw Error('GeoJSON')
        setCountries(data.features)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const api = globe.current
    if (!ready || !api) return
    const controls = api.controls()
    controls.autoRotate = rotate && !hover && !selected && !hasFocus
    controls.autoRotateSpeed = 0.42
    controls.enablePan = false
    controls.minDistance = 112
    controls.maxDistance = 550
    const stopOnDrag = () => setRotate(false)
    controls.addEventListener('start', stopOnDrag)
    return () => {
      controls.removeEventListener('start', stopOnDrag)
    }
  }, [ready, rotate, hover, selected, hasFocus])

  // The layer lives exactly as long as the connections view is open.
  useEffect(() => {
    const api = globe.current
    if (!ready || !api || !showConnections) return
    setSelected(null)
    const created = new ConnectionLayer(api, theme)
    setLayer(created)
    return () => {
      setLayer(null)
      created.dispose()
    }
  }, [ready, showConnections, theme])

  useEffect(() => {
    if (!layer || !scene || !subscribe) return
    layer.setScene(scene)
    return subscribe((from, to, seconds) => layer.update(from, to, seconds))
  }, [layer, scene, subscribe])

  // Move the camera only when the countries change, not on every filter.
  const data = scene?.data
  const anchors = useMemo(
    () =>
      data?.countries.filter((country) => country.iso3 === attacker || country.iso3 === target) ??
      [],
    [data, attacker, target],
  )
  const anchorLabel = useCallback(
    (item: object) => {
      const country = item as ConnectionCountry
      const el = document.createElement('span')
      el.className = styles.anchor
      el.dataset.target = String(country.iso3 === target)
      el.textContent = country.name
      return el
    },
    [target],
  )
  useEffect(() => {
    const api = globe.current
    const element = host.current
    if (!ready || !api || !element || !data) return
    const view = getConnectionCamera(
      { data, selection: { attacker, target, bothWays: false } },
      element.clientWidth / element.clientHeight,
    )
    api.pointOfView(view ?? HOME_VIEW, reduced ? 0 : CONNECTION_FLIGHT_MS)
  }, [ready, data, attacker, target, reduced])

  useEffect(() => {
    if (!selected) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        setSelected(null)
      }
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [selected])

  // Build hover tooltip with DOM APIs (`textContent`) to avoid HTML injection
  // and keep the incident count displayed directly beside the country name.
  const renderLabel = useCallback(
    (item: object) => {
      const country = item as CountryFeature
      const count = getCountryCount(incidents, country.properties.iso3, year)

      const pill = document.createElement('div')
      pill.className = styles.label

      const nameNode = document.createElement('span')
      nameNode.className = styles.labelName
      nameNode.textContent = country.properties.name

      const countNode = document.createElement('span')
      countNode.className = count > 0 ? styles.labelCount : styles.labelCountZero
      countNode.textContent = formatNumber(count)

      if (data) {
        const iso = country.properties.iso3
        if (iso && data.indexByIso3.has(iso) && iso !== attacker) {
          countNode.textContent = iso === target ? 'Odstrani tarčo' : 'Izberi tarčo'
          countNode.className = styles.labelCount
          pill.append(nameNode, countNode)
        } else pill.append(nameNode)
      } else pill.append(nameNode, countNode)
      return pill.outerHTML
    },
    [incidents, year, data, attacker, target],
  )

  const getPolygonMaterial = useCallback(
    (item: object): ShaderMaterial => {
      if (layer) {
        const { iso3, name } = (item as CountryFeature).properties
        return layer.getSurface(iso3 ?? name)
      }
      if (item === selected) return materials.selected
      if (item === hover) return materials.hover
      const country = item as CountryFeature
      const count = getCountryCount(incidents, country.properties.iso3, year)
      const bucket = getBucketIndex(count, year)
      return bucket === -1 ? materials.noData : materials.scale[bucket]
    },
    [layer, materials, selected, hover, incidents, year],
  )

  const getPolygonAltitude = useCallback(
    (item: object) => (!layer && (item === selected || item === hover) ? 0.014 : 0.006),
    [layer, selected, hover],
  )

  function resetView() {
    setSelected(null)
    const element = host.current
    const view =
      scene && element
        ? getConnectionCamera(scene, element.clientWidth / element.clientHeight)
        : null
    globe.current?.pointOfView(view ?? HOME_VIEW, reduced ? 0 : 450)
  }

  function zoom(factor: number) {
    const api = globe.current
    if (!api) return
    const pos = api.pointOfView()
    const altitude = Math.max(0.14, Math.min(4.5, pos.altitude * factor))
    api.pointOfView({ ...pos, altitude }, reduced ? 0 : 220)
  }

  const selectedCount = selected ? getCountryCount(incidents, selected.properties.iso3, year) : 0

  return (
    <section
      className={styles.view}
      ref={host}
      aria-label="Interaktivni globus"
      data-left-open={leftOpen}
      data-right-open={rightOpen}
      data-connections={showConnections}
    >
      <CornerWaves />
      <div className={styles.halo} aria-hidden="true" />

      {failed ? (
        <p className={styles.status} role="alert">
          Preveri datoteko data/geography/countries-globe.geojson.
        </p>
      ) : (
        !ready && (
          <p className={styles.status} role="status">
            Nalagam globus …
          </p>
        )
      )}

      {countries.length > 0 && size.width > 0 && size.height > 0 && (
        <div className={styles.canvasLayer}>
          <Suspense fallback={null}>
            <Globe
              ref={globe}
              {...size}
              backgroundColor="rgba(0,0,0,0)"
              globeMaterial={materials.ocean}
              atmosphereColor={theme.atmosphere}
              atmosphereAltitude={0.18}
              animateIn={false}
              onGlobeReady={() => {
                // The library can report readiness twice; a late second call
                // must not undo a camera flight that has already started.
                if (positioned.current) return
                positioned.current = true
                globe.current?.pointOfView(HOME_VIEW, 0)
                setReady(true)
              }}
              htmlElementsData={anchors}
              htmlElement={anchorLabel}
              htmlAltitude={0.015}
              htmlTransitionDuration={0}
              polygonsData={countries}
              // Keep transitions at 0 so countries don't tween up from inside
              // the ocean sphere on mount or z-fight during fast hover sweeps.
              polygonsTransitionDuration={0}
              polygonAltitude={getPolygonAltitude}
              polygonCapCurvatureResolution={4}
              polygonStrokeColor={() => theme.borders}
              polygonSideColor={() => theme.ocean}
              polygonCapMaterial={getPolygonMaterial}
              polygonLabel={renderLabel}
              onPolygonHover={setHover}
              onPolygonClick={(item) => {
                const country = item as CountryFeature
                const iso = country.properties.iso3
                if (connections) {
                  if (!iso || !data?.indexByIso3.has(iso) || iso === attacker) return
                  connections.assign('target', iso === target ? null : iso)
                } else {
                  setSelected(country)
                }
                setRotate(false)
              }}
              onGlobeClick={() => setSelected(null)}
              onGlobeRightClick={() => setSelected(null)}
            />
          </Suspense>
        </div>
      )}

      {ready && (
        <div className={styles.controls} aria-label="Nadzor globusa">
          <button type="button" aria-label="Približaj" title="Približaj" onClick={() => zoom(0.7)}>
            <Plus />
          </button>
          <button type="button" aria-label="Oddalji" title="Oddalji" onClick={() => zoom(1.43)}>
            <Minus />
          </button>
          <button
            type="button"
            aria-label="Ponastavi pogled"
            title="Ponastavi pogled"
            onClick={resetView}
          >
            <LocateFixed />
          </button>
          <button
            type="button"
            aria-label={rotate ? 'Ustavi vrtenje' : 'Začni vrtenje'}
            title={rotate ? 'Ustavi vrtenje' : 'Začni vrtenje'}
            onClick={() => {
              setSelected(null)
              setRotate((value) => !value)
            }}
          >
            {rotate ? <Pause /> : <Play />}
          </button>
        </div>
      )}

      {selected && !connections && (
        <aside className={styles.popup} aria-live="polite">
          <div className={styles.popupHeader}>
            <div className={styles.popupHeading}>
              <h2>{selected.properties.name}</h2>
              <div className={styles.popupMeta}>
                {selected.properties.iso3 && (
                  <span className={styles.isoBadge}>{selected.properties.iso3}</span>
                )}
                <span>{period}</span>
              </div>
            </div>
            <button
              type="button"
              className={styles.popupClose}
              aria-label="Zapri podatke države"
              onClick={() => setSelected(null)}
            >
              <X />
            </button>
          </div>
          <div className={styles.popupMetric}>
            <strong className="tabular-nums">{formatNumber(selectedCount)}</strong>
            <span>{formatIncidentCount(selectedCount)}</span>
          </div>
        </aside>
      )}
    </section>
  )
}
