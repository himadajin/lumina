import { Random, TAU } from '../game/math'
import { CAM_Z, LAKE, TAN } from './common'
import type { Glint, Plants, Pos } from './terrain'

// Pads and cupped petals join the existing vegetation buffer. Keeping them
// above the water plane lets the lake camera see their coloured undersides.
export function lilies(plants: Plants, lights: Glint[], aspect: number) {
  const rng = new Random(10235)
  const size = Math.min(1, Math.max(0.46, aspect))
  function pad(x: number, z: number, radius: number) {
    const center: Pos = [x, LAKE + 0.027, z]
    const turn = rng.range(0, TAU)
    const base: Pos = [0.006, 0.037, 0.066]
    const rim: Pos = [0.044, 0.54, 0.49]
    let last: Pos | undefined
    // The narrow missing wedge is the cleft in a lily pad.
    for (let i = 0; i <= 22; i++) {
      const a = turn + 5.89 * (i / 22)
      const r = radius * (1 + Math.sin(6 * a) * 0.037)
      const edge: Pos = [x + Math.sin(a) * r, LAKE + 0.044 + 0.013 * Math.cos(5 * a), z + Math.cos(a) * r]
      if (last) {
        const lit = (i % 2 ? 0.68 : 0.92) * (0.66 + 0.34 * Math.cos(a))
        const green: Pos = [0.012, 0.18 * lit, 0.205 * lit]
        const dark: Pos = [0.004, 0.084 * lit, 0.124 * lit]
        plants.tri(center, last, edge, base, green, dark, 0)
        const lip: Pos = [last[0], last[1] + radius * 0.022, last[2]]
        plants.tri(last, lip, edge, green, rim, green, 0)
      }
      last = edge
    }
  }

  function flower(x: number, z: number, r: number, blue: boolean) {
    const y = LAKE + 0.067
    const bulb: Pos = [x, y, z]
    const seed: Pos = [1.52, 0.64, 0.13]
    const lip: Pos = blue ? [0.54, 1.62, 1.94] : [1.88, 0.84, 1.33]
    const outer: Pos = blue ? [0.066, 0.32, 0.82] : [0.57, 0.13, 0.58]
    for (let ring = 0; ring < 3; ring++) {
      const count = 11 - ring * 2
      for (let j = 0; j < count; j++) {
        const angle = ((j + ring * 0.37) * TAU) / count
        const cos = Math.cos(angle),
          sin = Math.sin(angle)
        const reach = (1 - 0.27 * ring) * r * rng.range(0.91, 1.06)
        const height = (0.34 + 0.19 * ring) * r * rng.range(0.86, 1.13)
        const at = (d: number, h: number, side: number): Pos => [
          x + cos * d * reach - sin * side * r,
          y + h * height,
          z + sin * d * reach + cos * side * r,
        ]
        const tip = at(1, 1, 0),
          ridge = at(0.63, 0.27, 0)
        const width = 0.235 - 0.043 * ring
        const center: Pos = ring === 2 ? [1.68, 1.57, 0.77] : [0.69, 0.8, 1.32]
        for (const sign of [-1, 1]) {
          const edge = at(0.58, 0.43, width * sign)
          plants.tri(bulb, edge, ridge, seed, outer, center, 0.19)
          plants.tri(tip, edge, ridge, lip, outer, center, 0.19)
        }
      }
    }
    for (let i = 0; i < 17; i++) {
      const a = (i * TAU) / 17
      const end: Pos = [x + Math.sin(a) * r * 0.16, y + r * rng.range(0.48, 0.72), z + Math.cos(a) * r * 0.16]
      plants.stem(bulb, end, r * 0.022, [1.5, 0.88, 0.23])
    }
    lights.push({ x, y: y + 0.55 * r, z: z + 0.1 * r, size: 1.8 * r, color: [1.43, 0.84, 0.22], star: 0.67 })
    for (let i = 0; i < 7; i++)
      lights.push({
        x: x + rng.range(-0.65, 0.65) * r,
        y: y + r * rng.range(0.84, 1.83),
        z,
        size: r * rng.range(0.14, 0.3),
        color: lip,
        drift: r * 0.27,
        speed: rng.range(0.7, 1.3),
      })
  }

  // Keep an open channel of reflection between the two foreground banks.
  for (const [side, depth, radius] of [
    [-0.38, 6.0, 0.41],
    [0.43, 5.25, 0.36],
    [-0.095, 3.25, 0.28],
    [-0.5, 1.3, 0.24],
    [0.21, 0.2, 0.23],
    [0.63, 1.6, 0.27],
  ]) {
    const x = (CAM_Z - depth) * TAN * aspect * side
    const r = radius * size
    pad(x, depth, 1.07 * r)
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4
      const k = r * rng.range(1.24, 2.5)
      const xx = x + Math.cos(a) * k,
        zz = depth + Math.sin(a) * k
      pad(xx, zz, r * rng.range(0.53, 0.92))
      if (j === 2 || j === 4) flower(xx, zz, r * 0.49, side < 0)
    }
    flower(x, depth, r, side > 0)
  }
}
