import type { Run } from './run'
import type { Cause } from './signals'
import { clamp, Random, TAU } from './math'
import { StrikeQueue } from './queue'
import { HALF_X, HALF_Y, type Point } from './space'
import { alive, distance, point, type Target } from './targets'

interface Wake extends Point {
  next: number
  end: number
}
export interface Familiar extends Point {
  tone: number
  size: number
  type: 'sprite' | 'sun' | 'moon'
}
type AttackTimer =
  'hand' | 'spirit' | 'sun' | 'moon' | 'rain' | 'sky' | 'gravity' | 'nova' | 'orbit' | 'trail'

// A target is always addressed by layer and local ID, never by an object
// reference. The order in this list resolves simultaneous strikes on reload.
type SavedStrike = [number, number, number, number, Cause, number, number, number, number, number]
export interface CombatState {
  timers: Record<AttackTimer, number>
  halo: number
  wakes: Wake[]
  strikes: SavedStrike[]
}

export class Combat {
  readonly queue = new StrikeQueue()
  readonly wakes: Wake[] = []
  readonly companions: Familiar[] = []
  readonly rng: Random
  timers: Record<AttackTimer, number> = {
    hand: 0,
    spirit: 0,
    sun: 0,
    moon: 0,
    rain: 0,
    sky: 0,
    gravity: 0,
    nova: 0,
    orbit: 0,
    trail: 0,
  }
  private focus?: Target
  private focusedAt = 0
  nova = 0
  private halo = 0
  private handRay = -1
  constructor(private r: Run) {
    this.rng = new Random(r.seed ^ 0x11ba6413)
  }

  save(): CombatState {
    const strikes = this.queue.heap
      .filter((hit) => this.validDepth(hit.target))
      .sort((a, b) => a.order - b.order)
    return {
      timers: { ...this.timers },
      halo: this.halo,
      wakes: this.wakes.map((w) => ({ ...w })),
      strikes: strikes.map(({ time, target, damage, cause, generation, origin, tone }) => [
        time,
        target.sheet.layer,
        target.node.id,
        damage,
        cause,
        generation,
        origin.x,
        origin.y,
        origin.z,
        tone,
      ]),
    }
  }
  restore(state: CombatState) {
    this.timers = { ...this.timers, ...state.timers }
    this.halo = state.halo
    this.wakes.push(...state.wakes.map((w) => ({ ...w })))
    for (const [time, layer, id, damage, cause, generation, x, y, z, tone] of state.strikes) {
      const sheet = this.r.sheets[layer - this.r.front.layer]
      const target = sheet && this.r.targets.get(sheet, id)
      if (target && this.validDepth(target))
        this.queue.push({ time, target, damage, cause, generation, origin: point(x, y, z), tone })
    }
  }
  private ready(name: AttackTimer, interval: number) {
    if (this.timers[name] > this.r.time) return false
    this.timers[name] = Math.max(this.r.time - 1 / 60, this.timers[name]) + interval
    return true
  }
  private valid(t: Target) {
    return alive(t) && this.r.front === t.sheet && (!t.node.relic || !t.sheet.locked)
  }
  private validDepth(t: Target) {
    return this.valid(t) || (t.sheet.layer === this.r.front.layer + 1 && !t.node.relic && alive(t))
  }
  private send(
    t: Target,
    dmg: number,
    cause: Cause,
    delay: number,
    origin: Point,
    generation = 0,
    tone = -1,
  ) {
    if (!alive(t) || (t.node.relic && !this.valid(t))) return
    this.queue.push({
      time: this.r.time + delay,
      target: t,
      damage: dmg,
      cause,
      generation,
      origin: point(origin.x, origin.y, origin.z),
      tone,
    })
  }
  private area(
    p: Point,
    radius: number,
    dmg: number,
    cause: Cause,
    limit: number,
    gen = 0,
    delay = 0,
    omit?: Target,
  ) {
    const hits = this.r.targets.near(
      p.x,
      p.y,
      radius,
      limit,
      (t) => t !== omit && this.valid(t) && Math.abs(p.z - t.z) < 6.6,
    )
    for (const target of hits) {
      const dist = distance(p, target)
      this.send(target, dmg * (1 - (0.29 * dist) / radius), cause, delay + dist * 0.048, p, gen)
    }
  }
  private shoot(t: Target, p: Point, power: number, hand: boolean) {
    const { build: b, stats, signals, targets } = this.r
    const aurora = this.r.active?.id === 'aurora'
    const reflect = (b.reflect || 0) + (aurora ? 2 : 0)
    const spectrum = (b.spectrum || 0) + (aurora ? 2 : 0)
    if (!hand) signals.ray?.(p, t, spectrum ? 8 : 0, 0.044, 0.19)
    if (stats.radius > 0) this.area(t, stats.radius, power * 0.72, 'beam', 9, 0, 0, t)
    let last = t
    const visited = new Set<Target>([t])
    for (let k = 0; k < reflect; k++) {
      const next = targets.near(
        last.x,
        last.y,
        3.6,
        1,
        (q) => !visited.has(q) && this.valid(q) && q.sheet === last.sheet,
      )[0]
      if (!next) break
      visited.add(next)
      this.send(next, power * 0.86, 'beam', 0.05 * (k + 1), last, 0, aurora ? 8 : 3)
      last = next
    }
    if (b.through || b.refract) {
      const count = (b.through || 0) + (b.refract || 0)
      const rear = targets.near(
        t.x,
        t.y,
        b.refract ? 3.3 : 1.67,
        count,
        (q) => q.z < t.z - 0.34 && this.validDepth(q),
      )
      rear.forEach((q, i) => this.send(q, power * 0.87, 'beam', 0.05 + i * 0.027, t, 0, b.refract ? 2 : 0))
    }
    if (spectrum) {
      const fan = targets.near(t.x, t.y, 3.7, spectrum + 1, (q) => !visited.has(q) && this.valid(q))
      fan.forEach((q, i) => {
        this.send(q, power * 0.78, 'beam', 0.058, t, 0, [4, 5, 6, 0, 1, 3][i % 6])
        if (stats.evolved.has('rainbow')) {
          const other = targets.near(
            q.x,
            q.y,
            3,
            1,
            (a) => !fan.includes(a) && !visited.has(a) && this.valid(a),
          )[0]
          if (other) this.send(other, power, 'beam', 0.135, q, 1, 8)
        }
      })
    }
    this.r.damage(t, power, hand ? 'hand' : 'spirit', p, 0)
  }
  press() {
    this.timers.hand = Math.min(this.timers.hand, this.r.time)
    this.focus = undefined
  }
  // The first pulse starts a crack in a small exposed point. It finishes
  // splitting even if the player has already swept onto a different crystal.
  private firstFracture(t: Target, impact: Point) {
    const r = this.r
    const tip =
      t.node.parent >= 0
        ? t
        : (r.targets.near(
            impact.x,
            impact.y,
            1.65,
            1,
            (q) => q.sheet === t.sheet && q.node.parent >= 0 && !q.node.relic && Math.abs(q.z - t.z) < 2.4,
          )[0] ?? t)
    if (tip !== t) r.signals.ray?.(impact, tip, tip.node.tone, 0.045, 0.17)
    r.damage(tip, tip.node.hp * 0.56, 'beam', impact, 0)
    this.send(tip, tip.node.hp, 'fall', 0.18 + Math.min(0.09, tip.node.length * 0.038), impact)
  }
  private cast() {
    const r = this.r,
      { aim, build: b, stats } = r
    let target = r.targets.pick(aim.x, aim.y, stats.reach)
    if (!target) return
    if (target.node.relic && target.sheet.locked) {
      r.sealed(target)
      target = r.targets.near(aim.x, aim.y, 4.4, 1, (q) => q.sheet === r.front && this.valid(q))[0]
      if (!target) return
    }
    if (this.focus !== target) {
      this.focus = target
      this.focusedAt = r.time
    }
    const focused = 1 + clamp((r.time - this.focusedAt) * 1.86) * (b.focus || 0)
    const impact =
      distance(target, aim) < target.node.length * 0.48 + target.r ? point(aim.x, aim.y, target.z) : target
    if (this.handRay < r.time) {
      // Even a direct hit has two short incoming rays from the wisp's wings.
      const wing = 0.37 + 0.05 * Math.sin(r.time * 9)
      for (const side of [-1, 1]) {
        const start = point(aim.x + side * wing, aim.y + 0.28, 2.1)
        r.signals.ray?.(start, impact, side === 1 ? 3 : 5, 0.044, 0.15)
      }
      if (distance(aim, impact) > 0.14) r.signals.ray?.(aim, impact, 3, 0.091, 0.137)
      this.handRay = r.time + 0.059
    }
    const first = r.front.layer === 0 && r.level === 1
    const sweep = this.focusedAt === r.time && target.node.hp <= 4 ? 1.48 : 1
    this.shoot(target, aim, stats.power * focused * (first ? 1.7 : 1) * sweep, true)
    if (first && !r.broken && !this.queue.heap.length && !target.node.relic)
      this.firstFracture(target, impact)
    if (b.double) {
      const extra = r.targets.near(aim.x, aim.y, 4.05, b.double, (q) => q !== target && this.valid(q))
      extra.forEach((q) => this.shoot(q, aim, stats.power * 0.89, false))
    }
    if (b.trail && this.ready('trail', 0.17)) {
      this.wakes.push({
        ...point(aim.x, aim.y, target.z),
        end: r.time + 1 + 0.5 * b.trail,
        next: r.time + 0.22,
      })
      r.signals.ring?.(aim, 0.62, 2)
    }
  }
  onBreak(t: Target, cause: Cause, generation: number) {
    const r = this.r,
      { node: n, sheet } = t,
      { build: b, stats, targets, signals } = r
    if (
      sheet !== r.front ||
      cause === 'wave' ||
      cause === 'cave' ||
      generation >= 7 ||
      this.queue.heap.length > 1850
    )
      return
    const gen = generation + 1,
      power = stats.power
    // Breaks originating in a support propagate to its own attached points.
    if (n.parent < 0 && !n.relic) {
      let i = 0
      for (const id of sheet.groups[n.cluster]) {
        const q = targets.get(sheet, id)
        if (!q || q === t || !this.valid(q)) continue
        const direct = cause === 'hand'
        const amount = direct || this.rng.next() < 0.33 ? q.node.maxHp : power * 0.8
        this.send(q, amount, 'fall', 0.064 + i++ * 0.039, t, gen)
      }
    }
    if ((n.kind === 1 || b.resonance) && cause !== 'pulse' && generation < 4) {
      const count = (b.resonance || 0) + (n.kind === 1 ? 2 : 1)
      const near = targets.near(
        t.x,
        t.y,
        n.kind === 1 ? 4.1 : 3.1,
        count,
        (q) => q.node.tone === n.tone && this.valid(q),
      )
      near.forEach((q, i) =>
        this.send(
          q,
          Math.max(n.kind === 1 ? 4 : 0, power * (0.59 + 0.19 * (b.resonance || 0))),
          'pulse',
          0.108 + i * 0.052,
          t,
          gen,
          n.tone,
        ),
      )
    }
    if (b.blast && (cause !== 'blast' || b.cascade) && generation < 5) {
      const radius = 1.03 + b.blast * 0.34
      const mul =
        (cause === 'blast' ? 0.45 + 0.15 * (b.cascade || 0) : 1) * (stats.evolved.has('quake') ? 1.77 : 1)
      this.area(t, radius, power * (0.55 + 0.17 * b.blast) * mul, 'blast', 10, gen)
      signals.ring?.(t, radius, n.tone)
    }
    if ((n.kind === 6 && generation < 2) || (b.halo && ++this.halo >= 10 - b.halo * 2)) {
      this.halo = 0
      const radius = n.kind === 6 ? 2.44 : 2.13 + (b.halo || 0) * 0.46
      signals.ring?.(t, radius, n.kind === 6 ? 4 : 3)
      this.area(t, radius, power * 1.24 + 2, 'pulse', 14, gen)
    }
    if ((n.kind === 3 || n.kind === 8) && generation < 2) {
      const prismatic = n.kind === 8
      const near = targets.near(
        t.x,
        t.y,
        prismatic ? 5 : 3.5,
        prismatic ? 7 : 4,
        (q) => this.valid(q) && (prismatic || Math.abs(q.y - t.y - (q.x - t.x) * 0.68) < 0.52),
      )
      near.forEach((q, i) =>
        this.send(q, 4 + power, 'beam', i * 0.034 + 0.05, t, gen, prismatic ? [5, 4, 1, 0, 2, 6, 3][i] : 3),
      )
    }
    const heavy = n.length > 1.91 && this.rng.next() < 0.55
    if ((b.shard || n.kind === 4 || heavy) && generation < 3 && cause !== 'shard') {
      const count = (b.shard || 0) + (n.kind === 4 ? 3 : 1) + (stats.evolved.has('comet') ? 3 : 0)
      const near = targets.near(t.x, t.y, stats.evolved.has('comet') ? 4.1 : 2.29, count, (q) =>
        this.valid(q),
      )
      if (stats.evolved.has('comet')) {
        near.push(...targets.near(t.x, t.y, 3.2, 2, (q) => q.sheet !== sheet && this.validDepth(q)))
      }
      near.forEach((q, i) => {
        const flight = 0.119 + distance(t, q) * 0.046 + i * 0.018
        this.send(q, power * (heavy ? 0.82 : 0.61) + 1 + (b.shard || 0) * 0.54, 'shard', flight, t, gen)
        signals.shard?.(t, q, n, flight)
      })
    }
  }
  private automatic() {
    const r = this.r,
      { time, stats, signals, build: b, targets } = r
    const fast = stats.evolved.has('ensemble') ? 2 : 1
    const auto = () => targets.auto(this.rng.next(), r.front)
    const list = this.companions
    list.length = 0
    if (b.sprite) {
      const attack = this.ready('spirit', (0.76 - 0.12 * b.sprite) / fast)
      for (let i = 0; i < stats.spirits; i++) {
        const a = time * 0.83 + (TAU * i) / stats.spirits
        const sprite = {
          x: clamp(r.aim.x + Math.cos(a) * 1.41, -HALF_X, HALF_X),
          y: clamp(r.aim.y + Math.sin(a) * 1.06, -HALF_Y, HALF_Y),
          z: 3,
          tone: 2,
          size: 0.23,
          type: 'sprite' as const,
        }
        list.push(sprite)
        const t = attack ? auto() : undefined
        if (t && this.valid(t)) this.shoot(t, sprite, stats.power * 1.27, false)
      }
    }
    if (b.rain && this.ready('rain', 1 / (b.rain * 2 * fast))) {
      const t = auto()
      if (t) {
        const from = point(t.x + 0.93, t.y + 7)
        this.send(t, stats.power * 1.54, 'spirit', 0.25, from)
        signals.meteor?.(from, t, 2, 0.25)
      }
    }
    if (b.moon) {
      const p = {
        x: Math.sin(time * 0.37) * 6.7,
        y: Math.sin(time * 0.74 + 0.48) * 3.8,
        z: 1,
        tone: 3,
        size: 1.25 + b.moon * 0.54,
        type: 'moon' as const,
      }
      list.push(p)
      if (this.ready('moon', 0.26)) this.area(p, p.size, stats.power * 0.82, 'spirit', 12)
    }
    if (b.sun) {
      const p = {
        x: Math.cos(time * 0.37) * 6.7,
        y: Math.sin(Math.PI - time * 0.74 + 0.48) * 3.8,
        z: 1,
        tone: 5,
        size: 0.68,
        type: 'sun' as const,
      }
      list.push(p)
      if (this.ready('sun', 0.56)) {
        for (let i = 0; i < b.sun * 2; i++) {
          const q = auto()
          if (q) this.send(q, stats.power * 1.54, 'spirit', 0.044, p, 0, 5)
        }
      }
      const moon = list.find((c) => c.type === 'moon')
      if (stats.evolved.has('eclipse') && moon && distance(moon, p) < 1.1 && this.ready('orbit', 4.2)) {
        this.area(p, 9, stats.power * 3, 'pulse', 65)
        signals.ring?.(p, 9, 5)
      }
    }
    if (b.gravity && this.ready('gravity', 10 - b.gravity * 2)) {
      const t = auto()
      if (t) {
        signals.ring?.(t, 4.8, 1, true)
        this.area(t, 4.8, stats.power * 3.4, 'blast', 28, 0, 0.26)
      }
    }
    if (b.nova && this.nova >= 160 - b.nova * 32 && this.ready('nova', 1.45)) {
      this.nova = 0
      const t = auto()
      if (t) {
        signals.ring?.(t, 6.6, 4)
        this.area(t, 6.6, stats.power * 3.2, 'blast', 52)
        r.flash(0.22)
      }
    }
    if ((r.active?.id === 'rain' || r.active?.id === 'star') && this.ready('sky', 0.081)) {
      for (let i = 0; i < 2; i++) {
        const q = auto()
        if (q) {
          const from = point(q.x + this.rng.range(1, 4), HALF_Y + 2)
          const duration = 0.22 + 0.026 * (from.y - q.y)
          this.send(q, stats.power * 2.2 + 5, 'spirit', duration, from)
          signals.meteor?.(from, q, r.active.id === 'rain' ? 3 : 5, duration)
        }
      }
    }
  }
  tick() {
    const r = this.r
    if (r.held && this.ready('hand', r.stats.interval)) this.cast()
    for (let i = this.wakes.length - 1; i >= 0; i--) {
      const w = this.wakes[i]
      if (r.time > w.end) this.wakes.splice(i, 1)
      else if (r.time >= w.next) {
        this.area(w, 0.93, r.stats.power * 0.42, 'pulse', 3)
        w.next += 0.32
      }
    }
    this.automatic()
    for (let i = 0; i < 126; i++) {
      const strike = this.queue.ready(r.time)
      if (!strike) break
      const { target, damage, cause, origin, generation, tone } = strike
      if (!this.validDepth(target)) continue
      if (tone >= 0) r.signals.ray?.(origin, target, tone, cause === 'shard' ? 0.027 : 0.045, 0.18)
      r.damage(target, damage, cause, origin, generation)
    }
  }
}
