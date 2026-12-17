import type { Run } from './run'
import { events, type EventId } from './content'
import { clamp, ease } from './math'
import { alive, distance, point } from './targets'
import type { Point } from './space'

export interface Phenomenon {
  id: EventId
  start: number
  at: Point
  layer: number
}
export class EventCycle {
  active?: Phenomenon
  charge = 0
  last = 'rain'
  waveRadius = 0
  private bell = false
  constructor(private r: Run) {}

  begin(id: EventId, at: Point = point(0, 0)) {
    const r = this.r
    if (this.active?.id === 'resonance' && id !== 'resonance') return
    this.active = { id, start: r.time, at: point(at.x, at.y, at.z), layer: r.front.layer }
    this.bell = false
    this.last = id
    this.charge = 0
    r.signals.event?.(id)
    if (id === 'resonance') {
      r.freeze = Math.max(0.093, r.freeze)
      r.signals.ring?.(at, 3.8, 3, true)
    } else {
      r.signals.ring?.(at, id === 'star' ? 9 : 4.5, id === 'geode' || id === 'star' ? 5 : 2)
      r.flash(0.18)
    }
  }
  get elapsed() {
    return this.active ? this.r.time - this.active.start : 0
  }
  get opening() {
    if (this.r.ending) return ease((this.r.time - this.r.ending - 1.35) / 1.65)
    if (this.r.won) return 1
    if (this.active?.id !== 'resonance') return 0
    return ease((this.elapsed - 2.32) / 1.06) * ease((5.84 - this.elapsed) / 1.43)
  }
  tick() {
    const r = this.r
    const a = this.active
    if (!a) {
      if (this.charge >= 1 && r.moving < 0 && !r.ending) {
        const ids = (['rain', 'tide', 'aurora'] as EventId[]).filter((id) => id !== this.last)
        this.begin(r.rng.pick(ids))
      }
      return
    }
    const t = this.elapsed
    if (t > events[a.id].duration) {
      this.active = undefined
      this.waveRadius = 0
      return
    }
    if (a.id !== 'resonance' && !r.ending) return
    const initial = r.ending ? 0.18 : 0.67
    if (t < initial) return
    if (!this.bell) {
      this.bell = true
      r.signals.ring?.(a.at, 13.4, 3)
      r.flash(0.26)
    }
    this.waveRadius = Math.max(0, (t - initial) * (r.ending ? 8.7 : 5.45))
    let budget = 60
    for (const q of r.targets.all) {
      if (!alive(q) || q.node.relic || q.sheet.layer > a.layer + 1) continue
      const d = distance(a.at, q) + (q.sheet.layer - a.layer) * 2.81
      if (d < this.waveRadius) {
        r.damage(q, q.node.maxHp, 'wave', a.at, 0)
        if (--budget === 0) break
      } else if (d < this.waveRadius + 0.91) {
        q.sheet.mark(q.node, r.time)
      }
    }
  }
  onBreak(value: number) {
    if (this.active) return
    this.charge = clamp(this.charge + value / (310 + this.r.level ** 1.79 * 12))
  }
}
