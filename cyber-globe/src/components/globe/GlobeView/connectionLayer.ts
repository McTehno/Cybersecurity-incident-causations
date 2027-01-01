import type { GlobeMethods } from 'react-globe.gl'
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import {
  findRecordIndex,
  UNKNOWN,
  type ConnectionCountry,
  type ConnectionDataset,
  type ConnectionRecord,
  type ConnectionSelection,
  type DayRange,
  type FlowRole,
} from '../../../data/connections'
import type { GlobeTheme } from '../../../theme/globeTheme'
import { createSurfaceMaterial } from './surface'

/** Everything the layer needs to draw the current selection. */
export interface ConnectionScene {
  data: ConnectionDataset
  selection: ConnectionSelection
  range: DayRange
  classify: (record: ConnectionRecord) => FlowRole
  showUnknown: boolean
}

interface Effect {
  kind: 'comet' | 'impact' | 'unknown'
  mesh: Mesh<BufferGeometry, Material>
  /** Seconds since launch; negative while waiting. */
  age: number
  duration: number
  target: number
  color: string
  landed: boolean
}

const GLOBE_RADIUS = 100
const ARC_SEGMENTS = 64
/** Parallel lanes keep simultaneous records on one route distinguishable. */
const LANES = 5
/** Pairs closer than this (radians) get wider bows so directions stay apart. */
const CLOSE_PAIR = 0.35
const MAX_EFFECTS = 600
const MAX_SUMMARY_ARCS = 14
const LAUNCH_SPREAD_SECONDS = 0.5
const COMET_FADE = 0.45
const GLOW_DECAY = 3
const AXIS_Y = new Vector3(0, 1, 0)

/**
 * One shader draws both states of an arc: a comet with a fading tail, or a
 * resting summary arc that is bright at the origin and fades to the target.
 */
function createArcMaterial(color: string, summary: boolean, opacity = 1): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      head: { value: 0 },
      opacity: { value: opacity },
      color: { value: new Color(color) },
      summary: { value: summary },
    },
    vertexShader: `
      varying float along;
      void main() {
        along = uv.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float head;
      uniform float opacity;
      uniform vec3 color;
      uniform bool summary;
      varying float along;
      void main() {
        float behind = head - along;
        float visible = behind < 0.0 ? 0.0 : 1.0;
        float tail = visible * exp(-behind * 6.0);
        float core = visible * exp(-behind * 38.0);
        vec3 mixed = summary ? color : mix(color, vec3(1.0), core * 0.85);
        float alpha = summary ? 0.94 - 0.54 * along : tail;
        gl_FragColor = vec4(mixed, alpha * opacity);
        #include <colorspace_fragment>
      }
    `,
  })
}

/**
 * Imperative Three.js layer for directed incidents. It is attached to the scene
 * of the existing globe, so the connections view needs no second canvas.
 */
export class ConnectionLayer {
  private readonly api: GlobeMethods
  private readonly theme: GlobeTheme
  private readonly root = new Group()
  private readonly summaries = new Group()
  private readonly arcs = new Map<string, TubeGeometry>()
  private readonly ring = new RingGeometry(0.82, 1, 40)
  private readonly pillar = new CylinderGeometry(0.5, 1, 1, 6, 1, true).translate(0, 0.5, 0)
  private readonly surfaces = new Map<
    string,
    { material: ShaderMaterial; base: Color; glow: number; tint: Color }
  >()
  private scene: ConnectionScene | null = null
  private effects: Effect[] = []
  private nextRecord = 0
  private lane = 0
  private summaryKey = ''

  constructor(api: GlobeMethods, theme: GlobeTheme) {
    this.api = api
    this.theme = theme
    this.root.add(this.summaries)
    api.scene().add(this.root)
  }

  setScene(scene: ConnectionScene | null) {
    this.scene = scene
    this.clearEffects()
    this.clearSummaries()
    if (!scene) return
    const { attacker, target } = scene.selection
    const { land, attackerLand, targetLand } = this.theme.connections
    for (const [iso3, surface] of this.surfaces) {
      surface.base.set(iso3 === attacker ? attackerLand : iso3 === target ? targetLand : land)
      surface.glow = 0
      ;(surface.material.uniforms.baseColor.value as Color).copy(surface.base)
    }
  }

  /** Per-country material, so a country can light up when a record lands. */
  getSurface(iso3: string): ShaderMaterial {
    let surface = this.surfaces.get(iso3)
    if (!surface) {
      const { land, attackerLand, targetLand } = this.theme.connections
      const selection = this.scene?.selection
      const color =
        iso3 === selection?.attacker ? attackerLand : iso3 === selection?.target ? targetLand : land
      surface = {
        material: createSurfaceMaterial(color, this.theme.atmosphere),
        base: new Color(color),
        glow: 0,
        tint: new Color(),
      }
      this.surfaces.set(iso3, surface)
    }
    return surface.material
  }

  /** Advances the drawing from day `from` to day `to`. */
  update(from: number, to: number, seconds: number) {
    const scene = this.scene
    if (!scene) return
    const { records } = scene.data

    if (to < from) {
      this.clearEffects()
      this.nextRecord = findRecordIndex(records, to)
    } else if (to > from) {
      // Selection changes clear the layer without moving the clock.
      if (this.nextRecord === 0 || records[this.nextRecord]?.day < from - 1) {
        this.nextRecord = findRecordIndex(records, from)
      }
      while (this.nextRecord < records.length && records[this.nextRecord].day < to) {
        this.launch(records[this.nextRecord])
        this.nextRecord += 1
      }
    }

    this.updateSummaries(to)
    this.animate(seconds)
  }

  dispose() {
    this.clearEffects()
    this.clearSummaries()
    this.api.scene().remove(this.root)
    this.arcs.forEach((geometry) => geometry.dispose())
    this.surfaces.forEach(({ material }) => material.dispose())
    this.ring.dispose()
    this.pillar.dispose()
  }

  /** Visual sizes shrink when the camera is close to a neighbouring pair. */
  private get detail(): number {
    return Math.min(1, Math.max(0.3, this.api.pointOfView().altitude / 1.6))
  }

  private position({ lat, lng }: ConnectionCountry, altitude = 0): Vector3 {
    const { x, y, z } = this.api.getCoords(lat, lng, altitude)
    return new Vector3(x, y, z)
  }

  /**
   * Great-circle route pushed sideways. Swapping the endpoints flips the side,
   * which keeps A -> B and B -> A apart. The built-in arcs layer cannot do this.
   */
  private getArc(actor: number, target: number, lane: number, radius: number): TubeGeometry {
    const key = `${actor}:${target}:${lane}:${radius.toFixed(2)}`
    const cached = this.arcs.get(key)
    if (cached) return cached

    const { countries } = this.scene!.data
    const origin = this.position(countries[actor]).normalize()
    const end = this.position(countries[target]).normalize()
    const angle = origin.angleTo(end)
    const side = origin.clone().cross(end).normalize()
    const close = angle < CLOSE_PAIR
    const bow = angle * (close ? 0.13 + 0.018 * lane : 0.05 + 0.025 * lane)
    const height = Math.min(0.42, angle * (close ? 0.105 : 0.3)) * (1 + 0.07 * lane)

    const points = Array.from({ length: 49 }, (_, index) => {
      const t = index / 48
      const lift = Math.sin(Math.PI * t)
      return origin
        .clone()
        .multiplyScalar(Math.sin((1 - t) * angle) / Math.sin(angle))
        .addScaledVector(end, Math.sin(t * angle) / Math.sin(angle))
        .addScaledVector(side, bow * lift)
        .normalize()
        .multiplyScalar(GLOBE_RADIUS * (1.012 + height * lift))
    })
    const geometry = new TubeGeometry(new CatmullRomCurve3(points), ARC_SEGMENTS, radius, 6)
    this.arcs.set(key, geometry)
    return geometry
  }

  private getColor(record: ConnectionRecord, role: FlowRole): string {
    const { forward, reverse, unknown, types } = this.theme.connections
    if (role === 'unknown') return unknown
    if (role === 'reverse') return reverse
    const { attacker, target } = this.scene!.selection
    // Direction owns the colour once a country is chosen, type otherwise.
    return attacker === null && target === null ? (types[record.type] ?? unknown) : forward
  }

  private launch(record: ConnectionRecord) {
    const scene = this.scene!
    const role = scene.classify(record)
    if (!role || (role === 'unknown' && !scene.showUnknown)) return
    if (this.effects.length >= MAX_EFFECTS) return
    const color = this.getColor(record, role)
    const delay = Math.random() * LAUNCH_SPREAD_SECONDS

    if (record.actor === UNKNOWN) {
      this.addPillar(record.target, color, delay)
      return
    }
    this.lane = (this.lane + 1) % LANES
    const radius = this.detail < 0.6 ? 0.045 : 0.14
    this.addEffect({
      kind: 'comet',
      mesh: new Mesh(
        this.getArc(record.actor, record.target, this.lane, radius),
        createArcMaterial(color, false),
      ),
      age: -delay,
      duration: 1.6,
      target: record.target,
      color,
      landed: false,
    })
  }

  /** A record without an attributed actor has no origin, so it gets no arc. */
  private addPillar(target: number, color: string, delay: number) {
    const country = this.scene!.data.countries[target]
    const scatter = this.detail * 6
    const position = this.position(
      {
        ...country,
        lat: country.lat + (Math.random() - 0.5) * scatter,
        lng: country.lng + (Math.random() - 0.5) * scatter * 1.4,
      },
      0.01,
    )
    const mesh = new Mesh(this.pillar, this.createGlow(color))
    mesh.position.copy(position)
    mesh.quaternion.setFromUnitVectors(AXIS_Y, position.clone().normalize())
    mesh.scale.set(this.detail * 0.16, 0.01, this.detail * 0.16)
    this.addEffect({
      kind: 'unknown',
      mesh,
      age: -delay,
      duration: 0.9,
      target,
      color,
      landed: true,
    })
  }

  private addImpact(target: number, color: string) {
    const position = this.position(this.scene!.data.countries[target], 0.014)
    const mesh = new Mesh(this.ring, this.createGlow(color))
    mesh.position.copy(position)
    mesh.lookAt(position.clone().multiplyScalar(2))
    this.addEffect({ kind: 'impact', mesh, age: 0, duration: 0.9, target, color, landed: true })

    const surface = this.surfaces.get(this.scene!.data.countries[target].iso3)
    if (surface) {
      surface.tint.set(color)
      surface.glow = Math.min(0.6, surface.glow + 0.22 * this.detail)
    }
  }

  private createGlow(color: string): MeshBasicMaterial {
    return new MeshBasicMaterial({
      color,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
    })
  }

  private addEffect(effect: Effect) {
    effect.mesh.visible = effect.age >= 0
    this.root.add(effect.mesh)
    this.effects.push(effect)
  }

  private removeEffect({ mesh }: Effect) {
    this.root.remove(mesh)
    mesh.material.dispose()
  }

  private clearEffects() {
    this.effects.forEach((effect) => this.removeEffect(effect))
    this.effects = []
  }

  private clearSummaries() {
    for (const child of this.summaries.children) {
      ;((child as Mesh).material as Material).dispose()
    }
    this.summaries.clear()
    this.summaryKey = ''
  }

  /** Redraws resting arcs when the number of shown records changes. */
  private updateSummaries(day: number) {
    const { data, range, classify, selection } = this.scene!
    const first = findRecordIndex(data.records, range.start)
    const last = findRecordIndex(data.records, Math.min(day, range.end))
    // Reuse the same arcs between record arrivals.
    const key = String(last)
    if (key === this.summaryKey) return
    this.clearSummaries()
    this.summaryKey = key

    const routes = new Map<string, { record: ConnectionRecord; role: FlowRole; count: number }>()
    for (let index = first; index < last; index += 1) {
      const record = data.records[index]
      const role = classify(record)
      if (role !== 'forward' && role !== 'reverse') continue
      const route = `${record.actor}:${record.target}`
      const entry = routes.get(route)
      if (entry) entry.count += 1
      else routes.set(route, { record, role, count: 1 })
    }

    const isPair = selection.attacker !== null && selection.target !== null
    const isWorld = selection.attacker === null && selection.target === null
    const { forward, reverse, summary } = this.theme.connections
    const scale = this.detail < 0.6 ? 0.021 : 0.065
    ;[...routes.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, MAX_SUMMARY_ARCS)
      .forEach(({ record, role, count }) => {
        const color = isWorld ? summary : role === 'reverse' ? reverse : forward
        // Logarithmic steps: route totals span from 1 to several hundred.
        const radius = scale * (1 + Math.round(Math.log2(count + 1)) * 0.6)
        this.summaries.add(
          new Mesh(
            this.getArc(record.actor, record.target, 2, radius),
            createArcMaterial(color, true, isPair ? 0.62 : 0.34),
          ),
        )
      })
  }

  private animate(seconds: number) {
    const detail = this.detail
    const arrived: Effect[] = []
    this.effects = this.effects.filter((effect) => {
      effect.age += seconds
      const progress = effect.age / effect.duration
      const { mesh, kind } = effect
      mesh.visible = progress >= 0
      if (progress < 0) return true
      if (progress >= (kind === 'comet' ? 1 + COMET_FADE : 1)) {
        this.removeEffect(effect)
        return false
      }

      if (kind === 'comet') {
        const { uniforms } = mesh.material as ShaderMaterial
        uniforms.head.value = progress
        uniforms.opacity.value = progress > 1 ? 1 - (progress - 1) / COMET_FADE : 1
        if (progress >= 1 && !effect.landed) {
          effect.landed = true
          arrived.push(effect)
        }
      } else if (kind === 'impact') {
        mesh.scale.setScalar(detail * 3.2 * (0.2 + progress))
        mesh.material.opacity = 0.85 * (1 - progress)
      } else {
        mesh.scale.y = Math.sin(Math.min(1, progress * 2) * (Math.PI / 2)) * detail * 6
        mesh.material.opacity = 0.75 * (1 - progress)
      }
      return true
    })
    arrived.forEach(({ target, color }) => this.addImpact(target, color))

    for (const surface of this.surfaces.values()) {
      if (surface.glow === 0) continue
      surface.glow = surface.glow < 0.005 ? 0 : surface.glow * Math.exp(-seconds * GLOW_DECAY)
      ;(surface.material.uniforms.baseColor.value as Color).lerpColors(
        surface.base,
        surface.tint,
        surface.glow,
      )
    }
  }
}

/** Frames the selection; the distance between two countries sets the height. */
export function getConnectionCamera(
  { data, selection }: Pick<ConnectionScene, 'data' | 'selection'>,
  aspect: number,
): { lat: number; lng: number; altitude: number } | null {
  const find = (iso3: string | null) => data.countries.find((country) => country.iso3 === iso3)
  const attacker = find(selection.attacker)
  const target = find(selection.target)
  // Narrow screens need more height to fit the same width.
  const fit = Math.max(1, Math.min(1.9, 1.35 / aspect))

  if (!attacker && !target) return null
  if (!attacker || !target) {
    const { lat, lng } = (attacker ?? target)!
    return { lat: lat * 0.8, lng: lng - (attacker ? 20 : 0), altitude: 2.28 * fit }
  }

  const radians = Math.PI / 180
  const toVector = ({ lat, lng }: ConnectionCountry) =>
    new Vector3(
      Math.cos(lat * radians) * Math.cos(lng * radians),
      Math.cos(lat * radians) * Math.sin(lng * radians),
      Math.sin(lat * radians),
    )
  const from = toVector(attacker)
  const to = toVector(target)
  const middle = from.clone().add(to).normalize()
  return {
    lat: Math.asin(middle.z) / radians,
    lng: Math.atan2(middle.y, middle.x) / radians,
    altitude: Math.max(0.42, Math.min(2.3, from.angleTo(to) * 2)) * fit,
  }
}
