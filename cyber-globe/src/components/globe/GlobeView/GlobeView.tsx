import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { GlobeMethods } from 'react-globe.gl'
import { LocateFixed, Minus, Pause, Play, Plus, X } from 'lucide-react'
import { surface } from './surface'
import { readGlobeTheme } from '../../../theme/globeTheme'
import styles from './GlobeView.module.css'

const Globe = lazy(() => import('react-globe.gl'))
const home = { lat: 26, lng: 16, altitude: 1.85 }

interface Country {
  id: string
  properties: { name: string; iso3: string | null }
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown[] }
}

function label(item: object) {
  const node = document.createElement('span')
  node.className = styles.label
  node.textContent = (item as Country).properties.name
  return node.outerHTML
}

export default function GlobeView({ period }: { period: string }) {
  const host = useRef<HTMLElement>(null)
  const globe = useRef<GlobeMethods | undefined>(undefined)
  const [theme] = useState(readGlobeTheme)
  const [materials] = useState(() => ({
    ocean: surface(theme.ocean, theme.atmosphere, true),
    land: surface(theme.land, theme.atmosphere),
    hover: surface(theme.hover, theme.atmosphere),
    selected: surface(theme.selected, theme.atmosphere),
  }))
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [countries, setCountries] = useState<Country[]>([])
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [selected, select] = useState<Country | null>(null)
  const [hover, setHover] = useState<object | null>(null)
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [rotate, setRotate] = useState(!reduced)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.floor(width), height: Math.floor(height) })
    })
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch(import.meta.env.BASE_URL + 'data/geography/countries-globe.geojson', {
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw Error(String(response.status))
      const data = await response.json()
      if (!Array.isArray(data.features) || !data.features.length) throw Error('GeoJSON')
      setCountries(data.features)
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const api = globe.current
    if (!ready || !api) return
    const controls = api.controls()
    controls.autoRotate = rotate && !hover && !selected
    controls.autoRotateSpeed = 0.45
    controls.enablePan = false
    controls.minDistance = 112
    controls.maxDistance = 550
    const stop = () => setRotate(false)
    controls.addEventListener('start', stop)
    return () => { controls.removeEventListener('start', stop) }
  }, [ready, rotate, hover, selected])

  useEffect(() => {
    if (!selected) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) select(null)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [selected])

  function reset() {
    select(null)
    globe.current?.pointOfView(home, reduced ? 0 : 450)
  }

  function zoom(factor: number) {
    const api = globe.current
    if (!api) return
    const pos = api.pointOfView()
    const altitude = Math.max(0.13, Math.min(4.5, pos.altitude * factor))
    api.pointOfView({ ...pos, altitude }, reduced ? 0 : 220)
  }

  return (
    <section className={styles.view} ref={host} aria-label="Interaktivni globus">
      {failed ? <p role="alert">Preveri datoteko data/geography/countries-globe.geojson.</p>
        : !ready && <p role="status">Nalagam globus …</p>}
      {countries.length > 0 && size.width > 0 && size.height > 0 && (
        <Suspense fallback={null}>
          <Globe ref={globe} {...size} backgroundColor="rgba(0,0,0,0)"
            globeMaterial={materials.ocean} atmosphereColor={theme.atmosphere}
            atmosphereAltitude={0.12} animateIn={false}
            onGlobeReady={() => {
              globe.current?.pointOfView(home, 0)
              setReady(true)
            }}
            polygonsData={countries} polygonsTransitionDuration={0}
            polygonAltitude={0.005} polygonCapCurvatureResolution={4}
            polygonStrokeColor={() => theme.borders}
            polygonSideColor={() => theme.ocean}
            polygonCapMaterial={item => item === selected ? materials.selected
              : item === hover ? materials.hover : materials.land}
            polygonLabel={label} onPolygonHover={setHover}
            onPolygonClick={item => { select(item as Country); setRotate(false) }}
            onGlobeClick={() => select(null)}
            onGlobeRightClick={() => select(null)}
          />
        </Suspense>
      )}
      {ready && (
        <div className={styles.controls}>
          <button aria-label="Približaj" onClick={() => zoom(0.7)}><Plus /></button>
          <button aria-label="Oddalji" onClick={() => zoom(1.43)}><Minus /></button>
          <button aria-label="Ponastavi pogled" onClick={reset}><LocateFixed /></button>
          <button aria-label={rotate ? 'Ustavi vrtenje' : 'Začni vrtenje'}
            onClick={() => { select(null); setRotate(!rotate) }}>
            {rotate ? <Pause /> : <Play />}
          </button>
        </div>
      )}
      {selected && (
        <aside className={styles.popup} aria-live="polite">
          <button aria-label="Zapri podatke države" onClick={() => select(null)}><X /></button>
          <h2>{selected.properties.name}</h2>
          <p>{[selected.properties.iso3, period].filter(Boolean).join(' · ')}</p>
        </aside>
      )}
    </section>
  )
}
