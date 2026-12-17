import { choices, evolutions, stats, xpFor, type Build, type Skill } from './abilities'
import { relics, totalLayers, type Relic } from './content'
import { Combat, type CombatState } from './combat'
import { EventCycle, type Phenomenon } from './events'
import { Sheet, type SheetState } from './field'
import { LightSwarm } from './loot'
import { clamp, ease, mix, Random } from './math'
import { discover, rememberEvolutions, type Profile } from './profile'
import { GAP, type Point } from './space'
import { TargetMap, point, distance, type Target } from './targets'
import type { Cause, Signals } from './signals'

export const STEP = 1 / 60
export const METRES = 20
export const COLLAPSE = 0.68
export const DEPTH = totalLayers * METRES

export interface RunState {
  seed: number
  rng: number
  combatRng: number
  time: number
  level: number
  light: number
  xp: number
  build: Build
  pending: number
  broken: number
  record: number
  depth: number
  moving: number
  motion: number
  hammer: number
  banked: number
  event?: Phenomenon
  charge: number
  lastEvent: string
  sheets: SheetState[]
  offer: Skill[]
  won: boolean
  endless: boolean
  ending: number
  chain: number
  lastBreak: number
  aim: Point
  combat?: CombatState
  offered?: number
  gifts?: Profile['gifts']
  pendingMotes?: number
  freeze?: number
  flare?: number
}

export class Run {
  readonly rng: Random
  readonly targets = new TargetMap()
  readonly loot: LightSwarm
  readonly combat: Combat
  readonly cycle: EventCycle
  readonly sheets: Sheet[] = []
  readonly gifts: Profile['gifts']
  build: Build = {}
  offer: Skill[] = []
  stats: ReturnType<typeof stats>
  level = 1
  time = 0
  light = 0
  xp = 0
  broken = 0
  depth = 0
  chain = 0
  record = 0
  lastBreak = -100
  aim = point(0, 0)
  held = false
  moving = -1
  motion = 0
  freeze = 0
  flare = 0
  banked = 0
  ending = 0
  won = false
  endless = false
  private spoken = -100
  private offered = -100
  private settling = false
  private autoTime = 0

  constructor(
    readonly seed: number,
    readonly profile: Profile,
    readonly signals: Signals = {},
    state?: RunState,
    layer = 0,
    force?: Relic,
    density = 1,
  ) {
    this.rng = new Random(seed)
    this.gifts = { ...(state?.gifts ?? profile.gifts) }
    this.loot = new LightSwarm(seed)
    this.combat = new Combat(this)
    this.cycle = new EventCycle(this)
    if (state) {
      this.time = state.time
      this.rng.state = state.rng
      this.combat.rng.state = state.combatRng
      this.build = { ...state.build }
      this.level = state.level
      this.light = state.light
      this.xp = state.xp
      this.broken = state.broken
      this.record = state.record
      this.chain = state.chain
      this.lastBreak = state.lastBreak
      this.aim = { ...state.aim }
      this.depth = state.depth
      this.banked = state.banked
      this.moving = state.moving
      this.settling = this.moving >= 0
      this.offered = state.offered ?? -100
      this.freeze = state.freeze ?? 0
      this.flare = state.flare ?? 0
      this.motion = state.motion
      this.combat.nova = state.hammer + (state.pendingMotes ?? 0)
      this.cycle.active = state.event
      this.cycle.charge = state.charge
      this.cycle.last = state.lastEvent
      this.offer = [...state.offer]
      this.won = state.won
      this.endless = state.endless
      this.ending = state.ending
      for (const s of state.sheets) this.sheets.push(new Sheet(seed, s.layer, s))
      // A saved payout is settled exactly once on load, even mid-flight.
      if (state.pending) this.collect(state.pending, 0, 0, 0)
    } else {
      if (this.gifts.spirit) this.build.sprite = 1
      for (let i = 0; i < 3; i++)
        this.sheets.push(new Sheet(seed, layer + i, undefined, i === 0 ? force : undefined, density))
      this.depth = layer * METRES
    }
    this.stats = stats(this.build, this.level, this.gifts.power)
    this.position()
    if (state?.combat) this.combat.restore(state.combat)
    this.enter()
  }
  get front() {
    return this.sheets[0]
  }
  get zone() {
    return this.front.zone
  }
  get active() {
    return this.cycle.active
  }
  get needed() {
    return xpFor(this.level)
  }
  get paused() {
    return this.offer.length > 0 || this.won
  }
  get award() {
    return Math.floor(Math.sqrt(this.light / 95) + this.depth / 79)
  }
  get unbanked() {
    return Math.max(0, this.award - this.banked)
  }
  get progress() {
    return clamp(this.front.fraction / COLLAPSE)
  }

  save(): RunState {
    return {
      seed: this.seed,
      rng: this.rng.state,
      combatRng: this.combat.rng.state,
      time: this.time,
      level: this.level,
      light: this.light,
      xp: this.xp,
      build: { ...this.build },
      pending: this.loot.pending,
      broken: this.broken,
      record: this.record,
      depth: this.depth,
      moving: this.moving,
      motion: this.motion,
      hammer: this.combat.nova,
      banked: this.banked,
      event: this.active,
      charge: this.cycle.charge,
      lastEvent: this.cycle.last,
      sheets: this.sheets.map((s) => s.save()),
      offer: [...this.offer],
      won: this.won,
      endless: this.endless,
      ending: this.ending,
      chain: this.chain,
      lastBreak: this.lastBreak,
      aim: { ...this.aim },
      offered: this.offered,
      combat: this.combat.save(),
      gifts: { ...this.gifts },
      pendingMotes: this.loot.motes.length,
      freeze: Math.max(0, this.freeze),
      flare: this.flare,
    }
  }
  private enter() {
    if (!this.profile.visits.includes(this.zone)) this.profile.visits.push(this.zone)
    const n = this.front.special
    if (n?.relic && n.hp > 0) {
      const hint =
        n.relic === 'heart' || n.relic === 'star'
          ? 'まわりの結晶を砕いて封を解く'
          : n.relic === 'geode'
            ? '中央の外殻を砕く'
            : '中央の結晶を砕いて光を響かせる'
      this.signals.note?.(relics[n.relic], hint)
    }
  }
  sealed(t: Target) {
    if (this.time - this.spoken < 3.5) return
    this.spoken = this.time
    const pct = Math.floor(100 * t.sheet.exposure)
    this.signals.note?.('まわりの結晶を砕く', `封の解放　${pct}%`)
    this.signals.ring?.(t, 1.95, 1, true)
  }
  flash(n: number) {
    this.flare = Math.max(this.flare, n)
  }
  press(x: number, y: number) {
    this.aim.x = x
    this.aim.y = y
    if (this.paused) return
    this.held = true
    this.combat.press()
  }
  private collect = (value: number, rare: number, count: number, x: number) => {
    this.light += value
    this.xp += value
    this.profile.lifetime += value
    this.combat.nova += count
    if (count) this.signals.pickup?.(value, rare, count, x)
  }
  private grant(n: Target, origin: Point, cause: Cause) {
    const { node } = n
    const size = 1 + node.buds.length
    this.broken += size
    discover(this.profile, node.kind, size)
    this.chain = (this.time - this.lastBreak < 1.08 ? this.chain : 0) + size
    this.lastBreak = this.time
    this.record = Math.max(this.record, this.chain)
    this.profile.bestChain = Math.max(this.profile.bestChain, this.record)
    this.cycle.onBreak(1)
    const b = this.build
    const copy = this.rng.next() < 0.17 * (b.echo || 0)
    const rare = this.rng.next() < 0.08 * (b.luck || 0) || (copy && this.stats.evolved.has('river'))
    const rarity = node.relic || node.kind >= 7 ? 2 : rare || copy || node.kind === 6 ? 1 : 0
    const bonus =
      node.relic === 'star' || node.relic === 'heart'
        ? 6
        : this.active?.id === 'tide' || this.active?.id === 'star'
          ? 3
          : 1
    const value = Math.round(
      node.value * this.stats.gain * bonus * (1 + this.gifts.fortune * 0.1) * (copy ? 2 : 1) * (rare ? 3 : 1),
    )
    const lights = node.relic
      ? { heart: 490, star: 245, geode: 42, resonance: 52 }[node.relic]
      : Math.round((size * 0.84 + 2.1) * (rarity === 2 ? 2.2 : 1) * (copy ? 1.45 : 1))
    this.loot.release(n, value, lights, rarity, this.stats.speed)
    const large = !!node.relic || node.length > 2.6
    this.signals.break?.(n, node, origin, this.chain, large)
    if (node.relic) {
      this.freeze = 0.062
      if (node.relic === 'heart') {
        this.ending = this.time
        this.cycle.begin('star', n)
        this.signals.ring?.(n, 14, 8)
        this.flash(0.62)
      } else {
        if (node.relic === 'geode') {
          n.sheet.reveal()
          this.targets.sync(this.sheets, true)
        }
        this.cycle.begin(node.relic, n)
      }
    } else if (cause === 'hand' && large && this.time - this.autoTime > 0.66) {
      this.freeze = 0.026
      this.autoTime = this.time
    }
  }
  damage(t: Target, damage: number, cause: Cause, origin: Point, generation: number) {
    const n = t.node,
      sheet = t.sheet
    if (n.hp <= 0 || n.hidden || (n.relic && (this.front !== sheet || sheet.locked))) return
    n.hp -= damage
    if (n.hp > 0) {
      sheet.mark(n, this.time)
      if (cause === 'hand' || cause === 'spirit') {
        const p = distance(t, origin) < n.length * 0.5 + t.r ? point(origin.x, origin.y, t.z) : t
        this.signals.hit?.(p, n, n.hp <= damage)
      }
      return
    }
    sheet.remove(n, this.time)
    this.grant(t, origin, cause)
    this.combat.onBreak(t, cause, generation)
  }

  private position() {
    for (let i = 0; i < this.sheets.length; i++) this.sheets[i].offset = this.motion - GAP * i
    this.targets.sync(this.sheets)
  }
  private advance(dt: number) {
    const s = this.front
    if (s.locked && s.exposure >= 1) {
      s.unlock()
      this.signals.note?.('封が解けた', `中央の${relics[s.special!.relic!]}を砕く`)
      this.signals.ring?.(point(0, 0), 3.6, 5)
    }
    const surge = this.active?.id === 'resonance' && this.cycle.elapsed < 3.43
    const openingGold =
      this.active?.id === 'geode' && this.active.layer === s.layer && this.cycle.elapsed < 1.12
    if (this.moving < 0 && this.progress >= 1 && s.canDescend && !surge && !openingGold) {
      this.moving = this.time
      this.settling = true
    }
    if (this.moving >= 0) {
      const t = this.time - this.moving
      this.motion = mix(this.motion, GAP, 1 - Math.exp(-dt * (1.5 + 9 * ease(t - 0.26))))
      const radius = t * 17.4
      for (const q of this.targets.all) {
        if (q.sheet !== s || q.node.hp <= 0 || q.node.hidden || q.node.relic) continue
        if (t > 0.89 || Math.hypot(q.x, q.y) < radius) this.damage(q, q.node.maxHp, 'cave', this.aim, 0)
      }
      if (t > 1.18) {
        const from = s.zone
        this.sheets.shift()
        this.sheets.push(new Sheet(this.seed, s.layer + 3, undefined, undefined, s.density))
        this.motion = 0
        this.moving = -1
        this.settling = false
        this.position()
        if (from !== this.zone) this.signals.zone?.(this.zone)
        this.enter()
      }
    } else this.motion = mix(this.motion, 1.46 * ease(this.progress), 1 - Math.exp(-dt * 2.4))
    const depth = (s.layer + Math.min(s.canDescend ? 1 : 0.95, this.progress)) * METRES
    const cap = this.endless ? Infinity : DEPTH - 1
    this.depth = Math.max(this.depth, Math.min(cap, Math.floor(depth)))
    this.profile.record = Math.max(this.depth, this.profile.record)
    this.position()
  }
  private levelUp() {
    if (
      this.xp < this.needed ||
      this.time - this.offered < 14.5 ||
      this.offer.length ||
      this.settling ||
      this.cycle.opening > 0 ||
      this.active?.id === 'resonance'
    )
      return
    const needed = this.needed
    const offer = choices(this.build, this.level + 1, this.rng)
    if (!offer.length) return
    this.offer = offer
    this.xp -= needed
    this.level++
    this.held = false
    this.offered = this.time
    this.signals.level?.()
  }
  choose(id: Skill) {
    if (!this.offer.includes(id)) return false
    const old = this.stats.evolved
    this.build[id] = (this.build[id] || 0) + 1
    this.stats = stats(this.build, this.level, this.gifts.power)
    if (!this.profile.skills.includes(id)) this.profile.skills.push(id)
    this.offer = []
    this.signals.chosen?.()
    const active = this.stats.evolved
    rememberEvolutions(this.profile, active)
    const found = evolutions.filter((e) => !old.has(e.id) && active.has(e.id))
    if (found.length > 1)
      this.signals.note?.(`${found.length}つの進化が発動`, found.map((e) => e.name).join('・'))
    else if (found.length) this.signals.note?.(found[0].name, found[0].desc)
    return true
  }
  bank() {
    this.loot.flush(this.collect)
    const award = this.unbanked
    this.profile.shards += award
    this.banked += award
    return award
  }
  private finish() {
    this.depth = DEPTH
    this.profile.record = Math.max(DEPTH, this.profile.record)
    this.profile.wins++
    if (!this.profile.bestTime || this.time < this.profile.bestTime) this.profile.bestTime = this.time
    this.bank()
    this.ending = 0
    this.held = false
    this.won = true
    this.signals.clear?.()
  }
  keepGoing() {
    if (!this.won) return
    this.won = false
    this.endless = true
    this.moving = this.time
    this.settling = true
    this.cycle.active = undefined
  }
  tick() {
    if (this.paused) return
    if (this.freeze > 0) {
      this.freeze -= STEP
      return
    }
    this.time += STEP
    this.flare *= Math.exp(-STEP * 4.42)
    if (this.time - this.lastBreak > 1.08) this.chain = 0
    this.cycle.tick()
    if (!this.ending) {
      this.combat.tick()
      if (!this.ending) this.advance(STEP)
    }
    this.loot.tick(STEP, this.aim.x, this.aim.y, this.collect)
    if (this.ending) {
      if (this.time - this.ending > 3.64) this.finish()
    } else this.levelUp()
  }
}
