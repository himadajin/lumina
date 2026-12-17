import { clamp, ease, Random, TAU } from './math'
import type { Point } from './space'

export const MAX_MOTES = 2600
export interface Mote {
  x: number
  y: number
  px: number
  py: number
  startX: number
  startY: number
  dx: number
  dy: number
  size: number
  age: number
  life: number
  bend: number
  value: number
  rarity: number
  spin: number
}
export type Gain = (value: number, rare: number, count: number, x: number) => void

// The bright head and its trail are rendered from the same path. A particle
// may carry several units, so reducing the rendering budget never loses light.
export class LightSwarm {
  readonly motes: Mote[] = []
  private spare: Mote[] = []
  private rng: Random
  private cursor = 0
  pending = 0

  constructor(seed: number) {
    this.rng = new Random(seed ^ 659354)
  }
  release(p: Point, value: number, amount: number, rarity: number, speed: number) {
    const rng = this.rng
    const count = Math.max(1, Math.min(Math.floor(amount), MAX_MOTES - this.motes.length))
    this.pending += value
    if (this.motes.length >= MAX_MOTES) {
      const into = this.motes[this.cursor++ % MAX_MOTES]
      into.value += value
      into.rarity = Math.max(into.rarity, rarity)
      return
    }
    const phase = rng.range(0, TAU)
    const shower = amount >= 128
    for (let i = 0; i < count; i++) {
      const m = this.spare.pop() ?? ({} as Mote)
      const a =
        phase + (shower ? ((i % 5) * TAU) / 5 + (i / count) * 2.7 : i * 2.39996) + rng.range(-0.25, 0.25)
      const span = rng.range(0.4, 1.91) * (rarity > 1 ? 1.47 : 1)
      m.x = m.px = m.startX = p.x
      m.y = m.py = m.startY = p.y
      m.dx = Math.cos(a) * span * (shower ? 2.42 : 1)
      m.dy = Math.sin(a) * span * (shower ? 1.52 : 1) + rng.range(0.17, 0.91)
      m.bend = rng.range(-1.14, 1.14)
      m.age = 0
      m.life = shower ? rng.range(1.28, 2.42) / Math.sqrt(speed) : rng.range(0.61, 1.28) / speed
      m.spin = rng.range(0, TAU)
      m.size = rng.range(0.065, 0.143) * (rarity > 0 ? 1.4 : 1)
      m.value = Math.floor(value / count) + (i < value % count ? 1 : 0)
      m.rarity = rarity
      this.motes.push(m)
    }
  }
  tick(dt: number, x: number, y: number, collect: Gain) {
    let value = 0,
      count = 0,
      rare = 0
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i]
      m.age += dt
      const t = clamp(m.age / m.life)
      if (t >= 1) {
        value += m.value
        count++
        rare = Math.max(rare, m.rarity)
        this.spare.push(m)
        const last = this.motes.pop()!
        if (i < this.motes.length) this.motes[i] = last
        continue
      }
      m.px = m.x
      m.py = m.y
      const fall = 1 - Math.exp(-t * 8.1)
      const bx = m.startX + m.dx * fall
      const by = m.startY + m.dy * fall - t * t * 1.6
      const pull = ease((t - 0.32) / 0.68)
      const curl = m.bend * Math.sin(Math.PI * pull) * 0.38
      m.x = bx + (x - bx) * pull - (y - by) * curl
      m.y = by + (y - by) * pull + (x - bx) * curl
    }
    this.pending -= value
    if (count) collect(value, rare, count, x)
  }
  flush(collect: Gain) {
    const n = this.motes.length
    if (n) collect(this.pending, 1, n, 0)
    this.pending = 0
    this.spare.push(...this.motes)
    this.motes.length = 0
  }
}
