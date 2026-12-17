import type { Crystal, Sheet } from './field'
import { clamp } from './math'
import { CAM_Z, HALF_X, HALF_Y, layerScale, project, type Point } from './space'

export interface Target extends Point {
  sheet: Sheet
  node: Crystal
  base: Point
  end: Point
  r: number
  dist: number
}
const CELL = 1.65
const key = (i: number, j: number) => (j + 48) * 128 + i + 48
const coord = (n: number) => Math.floor(n / CELL)
export function alive(t: Target) {
  return t.node.hp > 0 && !t.node.hidden
}
export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
export function point(x: number, y: number, z = 0): Point {
  return { x, y, z }
}

export class TargetMap {
  readonly all: Target[] = []
  private cells = new Map<number, Target[]>()
  private bySheet = new Map<Sheet, Target[]>()
  private front?: Sheet
  private offset = -100
  private lastCount = 0

  sync(sheets: Sheet[], force = false) {
    if (
      !force &&
      sheets[0] === this.front &&
      this.lastCount === sheets.length &&
      Math.abs(this.offset - sheets[0].offset) < 0.012
    )
      return
    this.offset = sheets[0].offset
    this.front = sheets[0]
    this.lastCount = sheets.length
    this.all.length = 0
    for (const cell of this.cells.values()) cell.length = 0
    for (const old of this.bySheet.keys()) if (!sheets.includes(old)) this.bySheet.delete(old)
    for (const sheet of sheets) {
      let list = this.bySheet.get(sheet)
      if (!list) {
        list = sheet.nodes.map((node) => ({
          sheet,
          node,
          base: point(0, 0),
          end: point(0, 0),
          x: 0,
          y: 0,
          z: 0,
          r: 0,
          dist: 0,
        }))
        this.bySheet.set(sheet, list)
      }
      const offset = sheet.offset
      for (const t of list) {
        const { node } = t
        if (node.hp <= 0) continue
        project(node.center, offset, t)
        project(node, offset, t.base)
        project(node.end, offset, t.end)
        t.r = (node.width * layerScale(offset) * CAM_Z) / Math.max(2, CAM_Z - t.z)
        if (node.kind === 6) t.r *= 1.63
        if (node.kind === 4 || node.kind === 5) t.r *= 1.28
        this.all.push(t)
        const k = key(coord(t.x), coord(t.y))
        const cell = this.cells.get(k)
        if (cell) cell.push(t)
        else this.cells.set(k, [t])
      }
    }
  }
  get(sheet: Sheet, id: number) {
    return this.bySheet.get(sheet)?.[id]
  }
  near(x: number, y: number, r: number, limit = Infinity, filter?: (t: Target) => boolean) {
    const out: Target[] = []
    for (let j = coord(y - r); j <= coord(y + r); j++)
      for (let i = coord(x - r); i <= coord(x + r); i++) {
        const cell = this.cells.get(key(i, j))
        if (!cell) continue
        for (const t of cell) {
          if (!alive(t) || (filter && !filter(t))) continue
          const d = (t.x - x) ** 2 + (t.y - y) ** 2
          if (d > r * r) continue
          t.dist = d
          out.push(t)
        }
      }
    if (limit < Infinity) {
      out.sort((a, b) => a.dist - b.dist)
      if (out.length > limit) out.length = limit
    }
    return out
  }

  // Distance to the projected prism axis, tapering towards its point.
  // Visible hits take precedence over the magnetic margin in empty space.
  pick(x: number, y: number, snap = 0.78, exclude?: Target, onlyFront = false): Target | undefined {
    let best: Target | undefined,
      score = -Infinity
    const reach = 3.6 + snap
    for (let j = coord(y - reach); j <= coord(y + reach); j++)
      for (let i = coord(x - reach); i <= coord(x + reach); i++) {
        const cell = this.cells.get(key(i, j))
        if (!cell) continue
        for (const t of cell) {
          const { node, sheet, base, end } = t
          if (
            !alive(t) ||
            t === exclude ||
            (sheet !== this.front && (onlyFront || node.relic || sheet.layer > this.front!.layer + 1))
          )
            continue
          const ax = end.x - base.x,
            ay = end.y - base.y
          const along = clamp(((x - base.x) * ax + (y - base.y) * ay) / (ax * ax + ay * ay + 0.001))
          const radius =
            t.r *
            (node.cut === 'prism' || node.cut === 'point' ? 1 - 0.78 * clamp((along - 0.77) / 0.23) : 1.05)
          const d = Math.hypot(x - base.x - along * ax, y - base.y - along * ay) - radius
          if (d > snap) continue
          const depth = base.z + (end.z - base.z) * along + radius * 0.72
          const weight = d <= 0 ? 16 + depth - 0.21 * d : -d * 4 + depth * 0.39
          if (weight > score) {
            best = t
            score = weight
          }
        }
      }
    return best
  }
  auto(seed: number, front: Sheet): Target | undefined {
    const n = front.nodes.length
    const start = (seed * n) | 0
    for (let i = 0; i < n; i++) {
      const t = this.get(front, (i + start) % n)
      if (
        t &&
        alive(t) &&
        Math.abs(t.x) < HALF_X &&
        Math.abs(t.y) < HALF_Y &&
        (!t.node.relic || !front.locked)
      )
        return t
    }
    return this.all.find((t) => alive(t) && t.sheet === front)
  }
}
