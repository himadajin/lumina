import * as T from 'three'
import { Random, TAU, clamp } from '../game/math'
import { CAM_Z, LAKE, TAN, type WorldUniforms } from './common'
import { Plants, RockBuilder, fireflies, type Glint, type Pos } from './terrain'
import { worldTree } from './tree'
import { lilies } from './lilies'
import { skySpirits } from './sky-spirits'

export function surface(u: WorldUniforms, aspect: number, growth: number, panorama = false) {
  // The later unlocks add life to the lake and sky without moving a mature tree.
  const stage = Math.min(7, growth)
  const root = new T.Group()
  const rng = new Random(78831)
  const rocks = new RockBuilder(rng),
    plants = new Plants(rng),
    lights: Glint[] = []
  const portrait = aspect < 0.93
  const width = (z: number) => (CAM_Z - z) * TAN * aspect
  const f = clamp(aspect / 0.9, 0.53, 1)
  const z = -5.86
  const anchor = portrait || panorama ? 0 : -0.315
  const center = width(z) * anchor
  const y = LAKE + 0.67
  const scale = [0, 0, 0.23, 0.36, 0.56, 0.74, 0.94, 1.1][stage] * f
  const radius = (3.06 + 0.18 * stage) * f
  // Each mountain ridge is a connected surface. Profile noise is shared by
  // neighbouring triangles, leaving jagged summits above a soft, low shoreline.
  for (let layer = 0; layer < 4; layer++) {
    const depth = [-99, -71, -45, -24][layer]
    const k = (CAM_Z - depth) * TAN
    const cols = 101
    const shape = Array.from({ length: cols }, (_, i) => {
      const t = 2.78 * (i / (cols - 1) - 0.5)
      const slope = 0.5 + 0.5 * Math.cos(11.4 * t + layer * 2.8)
      const h = 0.18 * Math.abs(t) + 0.08 * slope + 0.05 * Math.sin(27 * t + layer) + rng.range(-0.034, 0.029)
      return Math.max(0.027, (0.18 + h) * (1 - layer * 0.23))
    })
    let last: Pos[] = []
    for (let row = 0; row < 7; row++) {
      const pts: Pos[] = []
      const q = row / 6
      for (let i = 0; i < cols; i++) {
        const t = 2.78 * (i / (cols - 1) - 0.5)
        const x = width(depth) * (t + rng.range(-0.01, 0.01))
        const height = LAKE - 0.77 + k * shape[i] * q + 0.77 * q
        const pos: Pos = [x, height, depth + (1 - q) * k * 0.33 + k * rng.range(-0.035, 0.035)]
        pts.push(pos)
        if (row > 0 && i > 0) {
          const f = 0.24 + 0.27 * rng.next()
          rocks.face(last[i - 1], pts[i - 1], pos, f, 0.39, 0.04)
          rocks.face(last[i - 1], pos, last[i], f, 0.43, 0.04)
        }
        if (row === 6 && layer > 1 && stage >= 3) {
          for (let j = 0; j < 5; j++) {
            const ax = x + rng.range(-0.036, 0.036) * k,
              size = k * rng.range(0.018, 0.063),
              w = size * rng.range(0.14, 0.29)
            const low = height - k * 0.021
            for (let m = 0; m < 3; m++) {
              const span = w * (1 - m * 0.26)
              rocks.face(
                [ax - span, low + m * size * 0.17, pos[2]],
                [ax, low + size * (0.69 + 0.16 * m), pos[2] + 0.05],
                [ax + span, low + m * size * 0.17, pos[2]],
                0.08,
                0.17,
                0.02,
              )
            }
          }
        }
      }
      last = pts
    }
  }
  rocks.boulder(center, LAKE - 1.49, z, radius, 2.04, radius * 0.65, 0.22, 0.83, 18)
  for (let i = 0; i < 94; i++) {
    const a = rng.range(0, TAU),
      rad = Math.sqrt(rng.next())
    const x = Math.cos(a) * radius * rad
    const dz = Math.sin(a) * radius * 0.57 * rad
    const h = 0.59 * (1 - rad * rad) + rng.range(0.08, 0.26)
    const w = rng.range(0.21, 0.77) * f
    rocks.boulder(center + x, LAKE - 0.77, z + dz, w, h + 0.61, w * 0.79, 0.02, 0.55, 6)
  }
  for (let j = 0; j < 280 + stage * 106; j++) {
    const a = rng.range(0, TAU),
      rad = Math.sqrt(rng.next())
    const x = center + Math.cos(a) * radius * rad
    const az = z + Math.sin(a) * radius * 0.59 * rad
    const y0 = y - rad ** 2 * 0.64 + rng.range(-0.13, 0.14)
    if (j < 26 + stage * 62)
      plants.tuft(x, y0, az, rng.range(0.12, 0.33), rng.next() < 0.19, stage >= 3 ? 1.75 : 0.87)
    if (j < stage * 39) {
      const h = rng.range(0.18, 0.51)
      const hue = rng.pick<Pos>([
        [1, 0.47, 0.62],
        [1.2, 0.87, 0.32],
        [0.29, 0.91, 1.2],
        [0.72, 0.53, 1.11],
      ])
      plants.flower(x, y0, az, h, hue)
      lights.push({ x, y: y0 + h, z: az + 0.018, size: rng.range(0.13, 0.53), color: hue, star: 0.42 })
    }
  }
  if (stage > 1) worldTree(root, u, plants, lights, new T.Vector3(center, y, z), scale, stage)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const az = rng.range(2.46, 8.44)
      const x = side * width(az) * rng.range(0.54, 1.32)
      const w = rng.range(0.21, 1.34) * f
      const h = rng.range(0.067, 0.44)
      rocks.boulder(x, LAKE - 0.72, az, w, h + 0.72, w * 0.83, 0.08, 0.61, 9)
      for (let k = 0; k < 11; k++) {
        const ax = x + w * rng.range(-0.58, 0.55)
        const ah = LAKE + h - 0.096
        const depth = az + w * rng.range(-0.21, 0.44)
        plants.tuft(ax, ah, depth, rng.range(0.17, 0.46), rng.next() < 0.2, 1.34)
        if (k < stage) {
          const flower: Pos = k % 2 ? [0.42, 0.93, 1.22] : [1.4, 0.66, 0.37]
          const height = rng.range(0.16, 0.37)
          plants.flower(ax, ah, depth, height, flower)
          lights.push({ x: ax, y: ah + height, z: depth + 0.036, color: flower, size: rng.range(0.09, 0.31) })
        }
      }
    }
  }
  const gold: Pos = [1.16, 0.77, 0.21]
  for (let i = 0; i < 100 + stage * 86; i++) {
    const az = rng.range(-28, 6.88),
      k = (12 - az) * TAN
    lights.push({
      x: rng.range(-1.1, 1.1) * width(az),
      y: rng.range(LAKE, k * 1.32),
      z: az,
      size: k * rng.range(0.009, 0.043),
      color: rng.next() < 0.5 ? gold : [0.68, 0.85, 1.17],
      drift: rng.range(0.1, 0.6),
      star: rng.next() < 0.23 ? 1.8 : 0,
      speed: rng.range(0.32, 1.05),
    })
  }
  if (stage > 4) {
    for (let i = 0; i < 260; i++) {
      const t = i / 260
      const a = t * TAU * 2.47
      const d = scale * (2.2 + t * 2.4)
      lights.push({
        x: center + Math.cos(a) * d + rng.range(-0.13, 0.13),
        y: y + scale * (t * 7.6 + 0.63 * Math.cos(a)) + rng.range(-0.13, 0.13),
        z: z + Math.sin(a) * d,
        size: scale * rng.range(0.08, 0.29),
        color: gold,
        drift: 0.12,
        star: 1.18,
      })
    }
  }
  if (growth >= 8) lilies(plants, lights, aspect)
  if (growth >= 9) root.add(skySpirits(u, anchor))
  root.add(rocks.mesh(u), plants.mesh(u), fireflies(u, lights))
  return root
}
