import type { Target } from './targets'
import type { Cause } from './signals'
import type { Point } from './space'

export interface Strike {
  time: number
  target: Target
  damage: number
  cause: Cause
  generation: number
  origin: Point
  tone: number
  order: number
}

const earlier = (a: Strike, b: Strike) => a.time < b.time || (a.time === b.time && a.order < b.order)
export const MAX_STRIKES = 3072
export class StrikeQueue {
  readonly heap: Strike[] = []
  private serial = 0
  push(hit: Omit<Strike, 'order'>) {
    // Allow room for an advancing collapse even during an evolved chain.
    if (this.heap.length >= MAX_STRIKES || hit.generation > 8) return
    const item = { ...hit, order: this.serial++ }
    let i = this.heap.length
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (!earlier(item, this.heap[parent])) break
      this.heap[i] = this.heap[parent]
      i = parent
    }
    this.heap[i] = item
  }
  ready(now: number) {
    const first = this.heap[0]
    if (!first || first.time > now) return
    const last = this.heap.pop()!
    const length = this.heap.length
    if (length) {
      let i = 0
      while (2 * i + 1 < length) {
        let next = 2 * i + 1
        if (next + 1 < length && earlier(this.heap[next + 1], this.heap[next])) next++
        if (!earlier(this.heap[next], last)) break
        this.heap[i] = this.heap[next]
        i = next
      }
      this.heap[i] = last
    }
    return first
  }
}
