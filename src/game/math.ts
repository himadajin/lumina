export const TAU = Math.PI * 2
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(t: number) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}

export class Random {
  constructor(public state: number) {
    this.state = state >>> 0
  }
  next() {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(low: number, high: number) {
    return mix(low, high, this.next())
  }
  int(n: number) {
    return Math.floor(this.next() * n)
  }
  sign() {
    return this.next() < 0.5 ? -1 : 1
  }
  pick<T>(set: readonly T[]) {
    return set[this.int(set.length)]
  }
}

export function hash(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
