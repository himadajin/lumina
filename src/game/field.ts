import {
  biomes,
  crystals,
  layerZone,
  totalLayers,
  zoneStart,
  type Kind,
  type Relic,
  type Zone,
} from './content'
import { clamp, hash, Random, TAU } from './math'
import { HALF_X, HALF_Y, tip, type GemPose, type Point } from './space'

export interface Crystal extends GemPose {
  id: number
  kind: Kind
  cluster: number
  parent: number
  buds: GemPose[]
  center: Point
  end: Point
  hp: number
  maxHp: number
  value: number
  hit: number
  brokenAt: number
  hidden: boolean
  relic?: Relic
}

export interface SheetState {
  layer: number
  damage: [number, number][]
  density?: number
  unlocked: boolean
  relic?: Relic
}

export function encounter(index: number, seed: number): Relic | undefined {
  if (index === totalLayers - 1) return 'heart'
  const layer = index % totalLayers
  const here = layer - zoneStart(layerZone(layer))
  if (layer === 2) return 'geode'
  if (layer === 6) return 'resonance'
  if (layer === 16) return 'star'
  if (layer >= 9 && here > 0 && here % 21 === 4) return 'resonance'
  if (layer > 9 && here % 21 === 13) return 'geode'
  if (here > 2 && hash(index + seed) % 46 === 1) return 'star'
}

// All randomness is confined to construction. Saving only deviations from the
// generated field makes the size of a save independent of the depth reached.
export class Sheet {
  readonly zone: Zone
  readonly nodes: Crystal[] = []
  readonly groups: number[][] = []
  readonly counts: number[] = []
  readonly special?: Crystal
  readonly rng: Random
  readonly layer: number
  readonly density: number
  initial = 0
  destroyed = 0
  unlocked = false
  offset = 0
  dirty = new Set<number>()
  activeHits = new Set<number>()
  revision = 0
  constructor(seed: number, layer: number, state?: SheetState, force?: Relic, density = 1) {
    this.density = clamp(state?.density ?? density, 1, 2.25)
    this.layer = layer
    this.zone = layerZone(layer)
    this.rng = new Random(hash(seed ^ Math.imul(layer + 1, 0x24708db5)))
    const relic = force || state?.relic || encounter(layer, seed)
    this.grow(relic)
    if (relic) this.special = this.growRelic(relic)
    this.initial = this.nodes.filter((n) => !n.hidden && !n.relic).length
    if (state) {
      if (state.unlocked) this.unlock()
      for (const [i, hp] of state.damage) {
        const n = this.nodes[i]
        if (!n) continue
        n.hp = clamp(hp, 0, n.maxHp)
        if (n.hp <= 0) {
          this.destroyed += n.relic ? 0 : 1
          this.counts[n.cluster]--
        }
      }
    }
  }
  get fraction() {
    return this.destroyed / Math.max(1, this.initial)
  }
  get sealFraction() {
    return this.special?.relic === 'heart' ? 0.44 : 0.23
  }
  get exposure() {
    return this.locked ? clamp(this.fraction / this.sealFraction) : 1
  }
  get locked() {
    return (
      (this.special?.relic === 'heart' || this.special?.relic === 'star') &&
      this.special.hp > 0 &&
      !this.unlocked
    )
  }
  get canDescend() {
    return !this.special || this.special.hp <= 0
  }
  save(): SheetState {
    const damage: [number, number][] = []
    for (const n of this.nodes) if (n.hp !== n.maxHp) damage.push([n.id, n.hp])
    return {
      layer: this.layer,
      damage,
      unlocked: this.unlocked,
      relic: this.special?.relic,
      density: this.density,
    }
  }
  reveal() {
    if (this.special?.relic !== 'geode') return
    for (const n of this.nodes)
      if (n.hidden) {
        n.hidden = false
        this.dirty.add(n.id)
        this.initial++
      }
    this.unlocked = true
    this.revision++
  }
  unlock() {
    if (this.special?.relic === 'geode') this.reveal()
    else this.unlocked = true
  }
  remove(n: Crystal, time: number) {
    n.hp = 0
    n.brokenAt = time
    this.counts[n.cluster]--
    if (!n.relic) this.destroyed++
    this.dirty.add(n.id)
    this.activeHits.delete(n.id)
    this.revision++
  }
  mark(n: Crystal, time: number) {
    this.activeHits.add(n.id)
    n.hit = time
    this.dirty.add(n.id)
  }
  private add(g: GemPose, kind: Kind, parent: number, group: number, hidden = false, relic?: Relic) {
    const rng = this.rng,
      def = crystals[kind],
      b = biomes[this.zone]
    const mass = g.length * g.width * 1.62 + 0.42
    const hp = Math.max(
      1,
      Math.round(
        (1.12 + g.length * 0.93 + mass * 2.08) * def.hp * b.durability * 1.38 * rng.range(0.87, 1.16),
      ),
    )
    const value = Math.max(1, Math.round((2.2 + mass * 3.25) * def.value * b.worth * rng.range(0.87, 1.27)))
    const n: Crystal = {
      ...g,
      id: this.nodes.length,
      kind,
      cluster: group,
      parent,
      buds: [],
      center: tip(g, 0.51),
      end: tip(g),
      hp,
      maxHp: hp,
      value,
      hit: -100,
      brokenAt: -100,
      hidden,
      relic,
    }
    const count =
      (kind === 1 || kind === 4 ? 6 : kind === 6 ? 7 : kind === 5 ? 3 : rng.int(4) + 2) +
      (g.length > 1.6 ? 3 : 0)
    for (let k = 0; k < count; k++) {
      const a = (k / count) * TAU + rng.range(-0.29, 0.29)
      const s = rng.range(0.14, 0.46)
      const l = g.width * rng.range(0.57, 1.24)
      const bud: GemPose = {
        ...g,
        x: g.x + Math.cos(a) * l,
        y: g.y + Math.sin(a) * l,
        z: g.z + rng.range(-0.43, 0.61) * l,
        tilt: g.tilt + rng.range(-0.99, 0.99),
        lean: g.lean + rng.range(-0.41, 0.59),
        twist: rng.range(-3, 3),
        length: g.length * s,
        width: g.width * s * rng.range(0.81, 1.45),
        thick: g.thick * s,
        seed: rng.next(),
      }
      if (kind === 6) {
        bud.tilt = a
        bud.lean = rng.range(0.34, 0.85)
        bud.length = g.length * 0.69
        bud.width = g.width * 0.56
      } else if (kind === 4) {
        bud.tilt = g.tilt + rng.range(-0.28, 0.28)
        bud.lean = g.lean + rng.range(-0.33, 0.31)
        bud.length = g.length * rng.range(0.46, 0.97)
        bud.width = g.width * 0.48
      } else if (kind === 5) {
        bud.tilt = g.tilt + 0.05 * k
        bud.x = g.x + g.width * (k - 1) * 0.61
        bud.twist = g.twist
        bud.width = g.width * 0.71
        bud.length = g.length * (0.63 + k * 0.09)
      }
      n.buds.push(bud)
    }
    this.nodes.push(n)
    this.groups[group].push(n.id)
    this.counts[group]++
    return n
  }
  private newGroup() {
    this.counts.push(0)
    return this.groups.push([]) - 1
  }
  private grow(relic?: Relic) {
    const b = biomes[this.zone],
      rng = this.rng
    const density = b.density * this.density
    const columns = Math.round(8 * density)
    const rows = Math.round(5.1 * density)
    const dx = (2 * HALF_X) / columns,
      dy = (2 * HALF_Y) / rows
    const phase = rng.range(0, TAU)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const x = (i + 0.49 + (0.5 - (j % 2)) * 0.26 + rng.range(-0.29, 0.29)) * dx - HALF_X
        const y = (j + 0.51 + rng.range(-0.32, 0.32)) * dy - HALF_Y
        const ripple = Math.sin(x * 0.91 + phase) * Math.cos(y * 0.76 - phase)
        const z = -1.04 + ripple * 0.91 + rng.range(-0.55, 0.82)
        const d = Math.hypot(x, y)
        if (relic && d < 1.84) continue
        const scale = (rng.range(0.73, 1.26) * (0.91 + 0.16 * ripple)) / Math.sqrt(b.density) / this.density
        const group = this.newGroup()
        const size = rng.range(1.88, 3.14) * scale
        const color = rng.pick(b.tones)
        let kind: Kind = rng.pick(b.kinds)
        if (rng.next() < 0.033) kind = 7
        else if (this.layer > 1 && rng.next() < 0.019) kind = 8
        if (this.layer === 0 && i === columns >> 1 && j === rows >> 1) kind = 0
        const tone = kind === 0 || kind === 4 ? color : crystals[kind].tone
        const inward = Math.atan2(x, -y)
        const fan = Math.sin(y * 0.67 + phase) * 0.52 + 0.28 * Math.sin(x * 1.3 + phase)
        let tilt = inward + fan + rng.range(-0.63, 0.63)
        if (this.zone === 3) tilt = (y > 0 ? Math.PI : 0) + rng.range(-0.24, 0.24)
        if (this.zone === 5) tilt = rng.range(0, TAU)
        const lean = rng.range(0.1, 0.63)
        const shoots = rng.int(4) + 4
        let parent = -1
        for (let k = 0; k < shoots; k++) {
          const a = k === 0 ? tilt : tilt + (k % 2 ? 1 : -1) * rng.range(0.19, 0.87) * Math.sqrt(k)
          const spread = k === 0 ? 0 : scale * rng.range(0.26, 0.82)
          const bias = k === 0 ? 0 : rng.range(-0.35, 0.35)
          const theta = this.zone === 3 ? tilt * 0.81 + a * 0.19 : a
          const childKind =
            k === 0 || (rng.next() < 0.66 && kind !== 7 && kind !== 8) ? kind : rng.pick(b.kinds)
          const col =
            childKind === kind ? tone : childKind === 0 || childKind === 4 ? color : crystals[childKind].tone
          const f = k === 0 ? 1 : rng.range(0.32, 0.78)
          let l = size * f
          let w = l * rng.range(0.135, 0.232)
          if (childKind === 2 || childKind === 3) {
            l *= 0.54
            w = l * rng.range(0.42, 0.56)
          }
          if (childKind === 4) {
            l *= 1.17
            w *= 0.51
          }
          if (childKind === 5) w *= 0.64
          if (childKind === 9 || childKind === 8) w *= 1.41
          const g: GemPose = {
            x: x - Math.sin(a) * spread + Math.cos(a) * bias,
            y: y + Math.cos(a) * spread + Math.sin(a) * bias,
            z: z + rng.range(-0.17, 0.28),
            length: l,
            width: w,
            thick: w * rng.range(0.76, 1.21),
            tilt: theta,
            lean: k === 0 ? lean : rng.range(0.08, 0.95),
            twist: rng.range(0, TAU),
            tone: col,
            seed: rng.next(),
            cut: crystals[childKind].cut,
          }
          const n = this.add(g, childKind, parent, group)
          if (k === 0) parent = n.id
        }
      }
  }
  private growRelic(relic: Relic) {
    const group = this.newGroup(),
      rng = this.rng
    const geode = relic === 'geode',
      final = relic === 'heart'
    const kind: Kind = geode ? 3 : relic === 'resonance' ? 1 : 9
    const h = final ? 5.3 : geode ? 2.45 : 3.96
    const g: GemPose = {
      x: 0,
      y: -h * 0.5,
      z: geode ? 0.36 : -0.47,
      length: h,
      width: geode ? 1.38 : h * 0.28,
      thick: 1.1,
      lean: 0.14,
      tilt: 0.09,
      twist: 1.1,
      tone: geode ? 9 : final ? 8 : crystals[kind].tone,
      seed: rng.next(),
      cut: 'gem',
    }
    const n = this.add(g, kind, -1, group, false, relic)
    n.buds = []
    n.maxHp = n.hp = final ? 820 : Math.round((geode ? 19 : 33) * (1 + this.zone * 0.92))
    n.value = Math.round((final ? 820 : 70) * biomes[this.zone].worth)
    if (geode) {
      for (let i = 0; i < 27; i++) {
        const a = (i / 27) * TAU
        const r = rng.range(0.07, 1.05)
        const width = rng.range(0.12, 0.26)
        this.add(
          {
            x: Math.sin(a) * r,
            y: Math.cos(a) * r,
            z: -0.42 + rng.range(0, 0.51),
            length: rng.range(0.64, 1.66),
            width,
            thick: width,
            lean: rng.range(0.16, 1.23),
            tilt: -a,
            twist: rng.range(0, TAU),
            tone: 5,
            seed: rng.next(),
            cut: 'prism',
          },
          7,
          -1,
          group,
          true,
        )
      }
    }
    return n
  }
}

export function visibleBudCount(n: Crystal) {
  return n.kind === 5 ? Math.ceil((n.buds.length * n.hp) / n.maxHp) : n.buds.length
}
