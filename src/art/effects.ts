import * as T from 'three'
import { clamp, ease, mix, TAU } from '../game/math'
import type { Point } from '../game/space'
import type { Run } from '../game/run'
import type { Signals } from '../game/signals'
import { Fracture } from './fracture'
import { GlowBatch, ivory, makeWisp, Ribbons, tones } from './light'
import type { WorldUniforms } from './common'
import type { Pos } from './terrain'

interface Beam {
  x: number
  y: number
  tx: number
  ty: number
  tone: number
  width: number
  life: number
  start: number
}
interface Pulse {
  x: number
  y: number
  r: number
  tone: number
  reverse: boolean
  start: number
  life: number
}
interface Burst {
  x: number
  y: number
  size: number
  tone: number
  start: number
}
export class Effects {
  readonly group = new T.Group()
  private fracture: Fracture
  private glow: GlowBatch
  private ribbons: Ribbons
  private wisp: T.Points
  private beams: Beam[] = []
  private meteors: Beam[] = []
  private pulses: Pulse[] = []
  private bursts: Burst[] = []
  private time = 0
  private last = 0
  private from = { x: 0, y: 0 }
  private impact = 0
  private collected = 0
  private charge = 0
  constructor(private u: WorldUniforms) {
    this.fracture = new Fracture(this.group, u)
    this.glow = new GlowBatch(u)
    this.ribbons = new Ribbons(u)
    this.wisp = makeWisp(u)
    this.group.add(this.glow.mesh, this.ribbons.mesh, this.wisp)
  }
  readonly signals: Signals = {
    hit: (p, n, final) => {
      this.fracture.chip(p, n, this.time, final)
      this.burst(p, final ? 1.41 : 0.74, n.tone)
      this.impact = Math.max(this.impact, final ? 0.016 : 0.008)
    },
    break: (p, n, from, _chain, large) => {
      this.burst(p, large ? 2.38 : 1.35, n.tone)
      this.fracture.burst(p, n, from, large, this.time)
      this.impact = Math.min(0.087, this.impact + (n.relic ? 0.066 : large ? 0.03 : 0.007))
      if (large) this.ring(p, 1.4, n.tone)
    },
    meteor: (from, to, tone, life) => {
      const portrait = this.u.uAspect.value < 1
      const x = portrait ? -11 : from.x,
        y = portrait ? to.y + (from.x - to.x) * 0.71 : from.y
      this.meteors.push({
        x,
        y,
        tx: to.x,
        ty: to.y,
        tone,
        width: tone === 2 ? 0.052 : 0.083,
        start: this.time,
        life,
      })
    },
    shard: (from, to, node, duration) => this.fracture.launch(from, to, node, duration),
    ray: (from, to, tone, width, life) => {
      if (this.beams.length >= 118) return
      this.beams.push({ x: from.x, y: from.y, tx: to.x, ty: to.y, tone, width, life, start: this.time })
    },
    ring: (p, r, tone, reverse) => this.ring(p, r, tone, reverse),
    pickup: (_v, _rare, n) => {
      this.collected = Math.min(0.85, this.collected + n * 0.054)
    },
  }
  private ring(p: Point, r: number, tone: number, reverse = false) {
    if (
      r < 4 &&
      (this.pulses.length > 14 ||
        this.pulses.some((b) => this.time - b.start < 0.13 && Math.hypot(b.x - p.x, b.y - p.y) < 1.37))
    )
      return
    if (this.pulses.length > 52) this.pulses.shift()
    this.pulses.push({
      x: p.x,
      y: p.y,
      r,
      tone,
      reverse,
      life: reverse ? 0.48 : r > 6 ? 1.33 : 0.46,
      start: this.time,
    })
  }
  private burst(p: Point, size: number, tone: number) {
    if (this.bursts.length >= 64) return
    this.bursts.push({ x: p.x, y: p.y, size, tone, start: this.time })
  }
  reset(r?: Run) {
    this.meteors.length = this.beams.length = this.pulses.length = this.bursts.length = 0
    this.fracture.clear()
    this.time = this.last = r?.time || 0
    this.from.x = r?.aim.x || 0
    this.from.y = r?.aim.y || 0
    this.impact = this.charge = this.collected = 0
    this.u.uWell.value.set(0, 0, 0)
  }
  private pulse(
    x: number,
    y: number,
    r: number,
    c: Pos,
    width: number,
    brightness: number,
    arc = TAU,
    angle = 0,
  ) {
    const count = Math.ceil((Math.min(124, 18 + r * 11) * arc) / TAU)
    let px = x + Math.cos(angle) * r,
      py = y + Math.sin(angle) * r
    for (let i = 1; i <= count; i++) {
      const a = angle + (arc * i) / count
      const tx = x + Math.cos(a) * r,
        ty = y + Math.sin(a) * r
      this.ribbons.line(px, py, tx, ty, width, c, brightness)
      px = tx
      py = ty
    }
  }
  private drawSky(r: Run) {
    const intensity = this.u.uReduce.value
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]
      const t = clamp((this.time - m.start) / m.life)
      if (t >= 1) {
        this.meteors.splice(i, 1)
        continue
      }
      const head = t * (0.54 + 0.46 * t)
      const tail = Math.max(0, head - 0.42)
      const color = tones[m.tone]
      const x = mix(m.x, m.tx, head),
        y = mix(m.y, m.ty, head)
      const px = mix(m.x, m.tx, tail),
        py = mix(m.y, m.ty, tail)
      this.ribbons.line(x, y, px, py, m.width * 2.36, color, 0.24 * intensity, 0.01, 0.11)
      this.ribbons.line(x, y, px, py, m.width, color, 0.89 * intensity, 0.026, 0.05)
      this.glow.add(x, y, m.width * 10.1, color, intensity, 2)
    }
    if (r.active?.id === 'resonance' && r.cycle.elapsed < 1.04) {
      const { x, y } = r.active.at
      const k = ease(r.cycle.elapsed / 0.54) * ease((1.04 - r.cycle.elapsed) / 0.41)
      this.glow.add(x, y, 1 + 3.6 * k, tones[3], 0.92 * k * intensity, 2)
      this.glow.add(x, y, 0.5 + k, ivory, k * intensity, 2)
      for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI * 0.5 + this.time * 0.1
        const size = (i % 2 ? 1.92 : 3.31) * k
        this.ribbons.line(
          x,
          y,
          x + Math.cos(angle) * size,
          y + Math.sin(angle) * size,
          0.071,
          tones[3],
          0.82 * intensity,
          0.02,
          0.09,
        )
      }
    }
  }
  private drawBeams(scale: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]
      const t = clamp((this.time - b.start) / b.life)
      if (t >= 1) {
        this.beams.splice(i, 1)
        continue
      }
      const f = (1 - t) ** 1.3 * scale
      const col = tones[b.tone]
      const k = ease(t * 5 + 0.56)
      const x = mix(b.x, b.tx, k),
        y = mix(b.y, b.ty, k)
      this.ribbons.line(b.x, b.y, x, y, b.width * 3.64, col, f * 0.24)
      this.ribbons.line(b.x, b.y, x, y, b.width, col, f)
      if (b.tone === 8) {
        this.ribbons.line(b.x + 0.037, b.y - 0.034, x + 0.029, y - 0.032, b.width * 0.81, tones[4], f * 0.75)
        this.ribbons.line(b.x - 0.037, b.y + 0.034, x - 0.029, y + 0.032, b.width * 0.81, tones[2], f * 0.75)
      }
      this.glow.add(x, y, 0.61, col, f, 2)
    }
    this.u.uWell.value.set(0, 0, 0)
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]
      const t = clamp((this.time - p.start) / p.life)
      if (t >= 1) {
        this.pulses.splice(i, 1)
        continue
      }
      const k = p.reverse ? 1 - t * t : 1 - (1 - t) ** 2.2
      const size = p.r * k
      const col = tones[p.tone]
      const f = (p.reverse ? 1 : 1 - t) * scale * clamp(1.68 / Math.sqrt(this.pulses.length), 0.36, 0.92)
      if (p.reverse) {
        const x =
          this.u.uAspect.value < 1 ? p.y * this.u.uAspect.value : (p.x * this.u.uAspect.value) / (16 / 9)
        const y = this.u.uAspect.value < 1 ? -p.x / (16 / 9) : p.y
        this.u.uWell.value.set(x, y, Math.sin(t * Math.PI))
      }
      this.pulse(p.x, p.y, size, col, 0.082, f * 0.71)
      this.pulse(p.x, p.y, size * 0.87, col, 0.22, f * 0.21, 3.4, this.time * 6.7)
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]
      const t = (this.time - b.start) / 0.285
      if (t >= 1) {
        this.bursts.splice(i, 1)
        continue
      }
      this.glow.add(b.x, b.y, b.size * (0.74 + t), tones[b.tone], (1 - t) ** 2 * scale * 0.69, 2)
    }
  }
  private drawPlayer(r: Run, dt: number) {
    const { aim, held } = r
    const t = this.u.uTime.value
    const { x, y } = aim
    this.wisp.position.set(x, y, 0)
    this.charge = mix(this.charge, held ? 1 : 0, 1 - Math.exp(-dt * 24))
    this.glow.add(x, y, 1.54, ivory, 0.32 + this.collected + 0.22 * this.charge, 1)
    this.collected *= Math.exp(-dt * 9)
    const from = this.from
    this.ribbons.line(from.x, from.y, x, y, 0.14, ivory, 0.015, 0.8 / 0.015)
    from.x = mix(from.x, x, 1 - Math.exp(-dt * 11))
    from.y = mix(from.y, y, 1 - Math.exp(-dt * 11))
    if (this.charge > 0.03) {
      const rad = 0.52 + Math.min(1.3, r.stats.radius) * 0.34 + 0.034 * Math.sin(t * 16)
      for (let j = 0; j < 3; j++) {
        const a = (j * TAU) / 3 + t * 2.8
        const ax = x + Math.cos(a) * rad,
          ay = y + Math.sin(a) * rad
        this.glow.add(ax, ay, 0.26, ivory, 0.88 * this.charge, 2)
        this.ribbons.line(ax, ay, x, y, 0.053, j === 0 ? ivory : tones[3], 0.77 * this.charge)
        this.pulse(x, y, rad, ivory, 0.019, 0.71 * this.charge, 0.89, a - 0.89)
      }
      if (r.stats.radius) this.pulse(x, y, r.stats.radius, tones[3], 0.024, 0.26 * this.charge)
    }
    for (const p of r.combat.companions) {
      if (p.type === 'moon') {
        this.glow.add(p.x, p.y, p.size * 2, tones[3], 0.24, 3)
        this.pulse(p.x, p.y, p.size * 0.86, tones[3], 0.03, 0.26, 4.2, t * 0.53)
      } else {
        this.glow.add(p.x, p.y, 4.9 * p.size, tones[p.tone], 1, 2)
        this.pulse(p.x, p.y, p.size * 0.86, tones[p.tone], 0.029, 0.53, 4.5, t * 1.34)
      }
    }
    for (const w of r.combat.wakes) this.glow.add(w.x, w.y, 1.12, tones[2], 0.19, 1)
    const special = r.front.special
    if (special?.hp) {
      const q = r.targets.get(r.front, special.id)
      if (q) {
        const c = r.front.locked ? tones[1] : ivory
        const v = q.r * 1.12 + 0.12 * Math.sin(t * 1.82)
        for (let i = 0; i < 2; i++)
          this.pulse(q.x, q.y, v + i * 0.12, c, 0.038, 0.55, 2.26, i * Math.PI + t * 0.54)
        this.glow.add(q.x, q.y, v * 3.4, c, 0.26, 1)
      }
    }
  }
  private payoff(r: Run) {
    const motes = r.loot.motes
    const load = motes.length
    const detail = this.u.uDetail.value
    const stride = Math.max(1, Math.ceil(load / (1670 * detail + 0.1)))
    const intensity = clamp(1.03 / Math.sqrt(1 + load / 146), 0.24, 1) * this.u.uReduce.value
    for (let i = 0; i < load; i += stride) {
      const m = motes[i],
        t = m.age / m.life
      const c = m.rarity === 2 ? tones[5] : m.rarity ? ivory : i % 4 === 0 ? tones[2] : tones[3]
      const f = intensity * (0.65 + 0.33 * Math.sin(t * 3.1)) * (1 - ease((t - 0.74) / 0.26) * 0.96)
      this.glow.add(m.x, m.y, m.size * 2.94, c, f, 0, m.spin + t * 3.84)
      if (t > 0.23 && m.age > 0.022) {
        const dx = clamp((m.x - m.px) * 1.84, -0.83, 0.83)
        const dy = clamp((m.y - m.py) * 1.84, -0.83, 0.83)
        this.ribbons.line(m.x, m.y, m.x - dx, m.y - dy, m.size * 0.36, c, f * 0.69, 0.064, 0.06)
      }
    }
  }
  update(r: Run, showWisp: boolean) {
    const dt = clamp(r.time - this.last, 0, 0.14)
    this.time = this.last = r.time
    this.u.uSim.value = r.time
    this.fracture.update(dt, r)
    this.wisp.visible = showWisp
    if (showWisp) this.drawPlayer(r, dt)
    this.drawSky(r)
    this.drawBeams(this.u.uReduce.value * clamp(2.45 / Math.sqrt(1 + this.beams.length), 0.16, 1))
    this.payoff(r)
    this.glow.commit()
    this.ribbons.commit()
    this.impact *= Math.exp(-dt * 19)
    return this.impact
  }
}
