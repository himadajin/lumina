import * as T from 'three'
import { CAM_Z, DESIGN, LAKE, TAN, type WorldUniforms } from './common'
import { Random, clamp } from '../game/math'
import { gemGarden, type GemPose } from './gems'
import { fireflies, Plants, RockBuilder, type Glint, type Pos } from './terrain'
import { waterfall } from './air'

// Centre is open water. The shore is composed in camera space but each outcrop,
// stem and quartz point has its own world-space geometry and depth.
export function cavern(u: WorldUniforms, aspect: number, zone = 0) {
  const root = new T.Group()
  const rng = new Random(890154)
  const rocks = new RockBuilder(rng)
  const plants = new Plants(rng)
  const gems: GemPose[] = []
  const lights: Glint[] = []
  const falls: Array<[number, number, number, number]> = []
  const width = (z: number) => (CAM_Z - z) * TAN * aspect
  const portrait = clamp((DESIGN - aspect) / (DESIGN - 0.53))
  const fit = 1 - 0.43 * portrait
  const xAt = (nx: number, z: number) => nx * width(z)
  const tones = [
    [0, 0, 0, 9, 2, 1],
    [1, 1, 1, 4, 4, 7],
    [6, 6, 2, 6, 5],
    [3, 3, 3, 0, 2],
    [5, 5, 5, 4],
    [7, 7, 1, 8, 0],
  ][zone]
  const cool: Pos = zone === 4 ? [1.06, 0.54, 0.12] : zone === 1 ? [0.69, 0.25, 1] : [0.06, 0.61, 0.86]
  const warm: Pos = [1.22, 0.83, 0.27]
  function point(
    x: number,
    y: number,
    z: number,
    length: number,
    tilt: number,
    tone: number,
    thickness: number,
    lean = 0,
  ) {
    const w = length * thickness
    const g: GemPose = {
      x,
      y,
      z,
      length,
      width: w,
      thick: w * rng.range(0.77, 1.08),
      tilt,
      lean,
      twist: rng.range(-3, 3),
      cut: zone === 3 ? 'point' : 'prism',
      tone,
      seed: rng.next(),
    }
    gems.push(g)
    if (length > 0.36 && rng.next() > 0.24) {
      const col: Pos = tone === 1 || tone === 4 ? [0.57, 0.24, 0.79] : tone === 5 ? warm : cool
      const t = rng.range(0.64, 0.99)
      lights.push({
        x: x - length * Math.sin(tilt) * t,
        y: y + length * Math.cos(tilt) * t,
        z: z + w + 0.16,
        color: [col[0] * 0.18, col[1] * 0.18, col[2] * 0.18],
        size: length * 1.34,
        star: -1,
      })
      if (rng.next() < 0.56)
        lights.push({
          x: x - length * Math.sin(tilt) * 0.78 + w * 0.39,
          y: y + length * Math.cos(tilt) * 0.78,
          z: z + w * 1.13 + Math.sin(lean) * length * 0.78,
          size: Math.min(length * 0.46, 1.48),
          color: [0.61, 0.97, 1.3],
          star: 1.8,
        })
    }
  }
  function cluster(x: number, y: number, z: number, h: number, tilt: number, tone: number, count: number) {
    point(x, y, z, h, tilt, tone, rng.range(0.114, 0.182), rng.range(-0.22, 0.22))
    for (let i = 0; i < count; i++) {
      const dist = rng.range(-1, 1)
      const a = tilt * 0.72 - dist * rng.range(0.35, 1.23)
      const size = h * rng.range(0.18, 0.81) * (1 - Math.abs(dist) * 0.25)
      const offset = rng.range(-0.12, 0.24) * h
      point(
        x + dist * h * 0.24,
        y - rng.range(0, 0.1) * h,
        z + offset,
        size,
        a,
        rng.next() < 0.73 ? tone : rng.pick(tones),
        rng.range(0.106, 0.245),
        rng.range(-0.37, 0.62),
      )
    }
  }
  function garden(x: number, y: number, z: number, r: number, amount: number, violet: boolean) {
    for (let i = 0; i < amount; i++) {
      const off = rng.range(-1, 1)
      const gx = x + off * r,
        gy = y - r * 0.22 * off * off + r * rng.range(-0.095, 0.087),
        gz = z + r * rng.range(-0.25, 0.35)
      const t = r * rng.range(0.13, 0.35)
      plants.tuft(gx, gy, gz, t, violet || rng.next() < 0.14, rng.range(0.74, 1.22))
      if (rng.next() > 0.31) {
        const h = t * rng.range(0.47, 1.46)
        const col: Pos = violet
          ? [0.66, 0.28, 1.04]
          : rng.next() < 0.76
            ? [0.05, 0.83, 0.98]
            : [0.5, 0.41, 1.08]
        plants.flower(gx, gy, gz, h, col)
        lights.push({
          x: gx,
          y: gy + h,
          z: gz + 0.034,
          color: col,
          size: rng.range(0.1, 0.32) * r,
          star: 0.33,
        })
      }
    }
  }

  // The last ridge is broken into broad masses, then narrow free-standing spires.
  for (let layer = 0; layer < 4; layer++) {
    const z0 = [-84, -53, -31, -17][layer]
    const n = layer < 2 ? 39 : 23
    for (let j = 0; j < n; j++) {
      const t = (j / (n - 1) - 0.5) * 2.25 + rng.range(-0.044, 0.044)
      const z = z0 + rng.range(-4, 4),
        scale = (12 - z) * TAN
      const w = scale * rng.range(0.047, 0.175) * (0.99 - 0.44 * portrait)
      const shore = clamp((Math.abs(t) - 0.045 - layer * 0.103) * 2.33)
      const h = scale * (0.018 + Math.pow(shore, 1.4) * rng.range(0.32, 1.32) + rng.range(0.01, 0.107))
      const x = xAt(t, z)
      rocks.boulder(x, LAKE - 1, z, w, h + 1, w * 0.87, rng.range(-1, 1) * w * 0.58)
      if (rng.next() > 0.36 && shore > 0.18) {
        const size = h * rng.range(0.3, 1.22)
        rocks.boulder(x + w * 0.54, LAKE, z + 0.47, w * 0.39, size, w * 0.54, rng.range(-0.2, 0.2) * size)
      }
      if (rng.next() > 0.44)
        cluster(
          x,
          LAKE + h * 0.68,
          z + w * 0.34,
          h * rng.range(0.16, 0.68),
          rng.range(-0.39, 0.39),
          rng.pick(tones),
          5,
        )
      if (layer > 0 && shore > 0.1 && rng.next() > 0.55)
        falls.push([x + w * 0.22, h * 0.89, z + w * 0.91, w * rng.range(0.24, 0.87)])
    }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const z = rng.range(-24, -6)
      const k = (12 - z) * TAN
      const t = rng.range(0.59, 1.22)
      const x = xAt(side * t, z)
      const w = k * rng.range(0.13, 0.41) * fit,
        h = k * (t - 0.52) * rng.range(1, 2.23)
      rocks.boulder(x, LAKE - 0.58, z, w, h + 0.64, w * 0.91, side * 0.065 * k)
      cluster(
        x,
        LAKE + h * 0.73,
        z + w * 0.39,
        h * rng.range(0.26, 0.74),
        side * rng.range(0.14, 0.61),
        rng.pick(tones),
        6,
      )
      if (j % 3 === 0) falls.push([x, h * 0.71, z + w * 0.95, w * 0.73])
    }
    // Deep alcoves and the silhouette at the roof.
    for (let i = 0; i < 23; i++) {
      const z = rng.range(-12, 3.8)
      const k = (CAM_Z - z) * TAN
      const t = rng.range(0.17, 1.35)
      const x = xAt(t * side, z)
      const y = k * (1.22 + 0.1 * rng.next())
      const w = k * rng.range(0.08, 0.34) * fit
      const h = k * (0.09 + Math.pow(t, 2) * 0.59) * rng.range(0.47, 1.35)
      rocks.boulder(x, y, z, w, -h, w * 0.83, rng.range(-0.26, 0.26) * w, 0.09)
      if (i % 3 === 0 && t > 0.59)
        cluster(x, y - h * 0.67, z, k * 0.19, Math.PI + side * 0.29, rng.pick(tones), 5)
    }
    for (let i = 0; i < 8; i++) {
      const z = rng.range(2.1, 5.9),
        k = (12 - z) * TAN,
        t = rng.range(0.58, 1.21)
      const x = xAt(side * t, z)
      const w = k * rng.range(0.13, 0.32) * fit,
        h = k * (0.17 + t * 0.28) * rng.range(0.58, 1.47)
      rocks.boulder(x, k * 1.25, z, w, -h, w * 0.63, -side * k * 0.07)
      for (let j = 0; j < 6; j++) {
        const cx = x + rng.range(-0.75, 0.75) * w
        const y = k * 1.27 - h * 0.57
        const len = rng.range(0.07, 0.56) * k * (0.62 + 0.49 * t)
        plants.vine(cx, y, z + w * 0.37, len, k * 0.23, j % 3 === 0)
        if (j % 2 === 0)
          lights.push({
            x: cx,
            y: y - len * 0.86,
            z: z + w * 0.44,
            size: k * 0.09,
            color: rng.next() < 0.86 ? cool : warm,
          })
      }
    }
    // Islands frame a narrowing channel leading to the central falls.
    const shore: [number, number, number, number, number][] = [
      [0.58, -7, 0.43, 1.85, 1.88],
      [0.81, -4, 0.38, 2.7, 4.5],
      [0.58, -1.8, 0.25, 0.82, 1.17],
      [0.86, 0.92, 0.31, 1.22, 2.49],
      [0.65, 2.55, 0.205, 0.66, 1.62],
      [0.94, 3.87, 0.29, 1.37, 2.36],
      [0.87, 5.4, 0.26, 0.89, 3.35],
      [0.6, 6.18, 0.215, 0.46, 1.04],
      [0.91, 7.06, 0.32, 0.52, 1.6],
    ]
    for (let j = 0; j < shore.length; j++) {
      const [t, z0, rx, height, crystal] = shore[j]
      const z = z0 + rng.range(-0.25, 0.25)
      const x = xAt(side * (t + rng.range(-0.028, 0.042) + portrait * 0.09), z)
      const w = width(z) * rx
      const h = height * rng.range(0.78, 1.19)
      const y = LAKE + h
      rocks.boulder(x, LAKE - 0.97, z, w, h + 1, w * 0.72, 0.03, 0.56, 10)
      for (let l = 0; l < 16; l++) {
        const q = rng.range(-1, 1)
        const size = w * rng.range(0.105, 0.34)
        const bx = x + q * w * 0.94
        const by = y - h * (0.11 + 0.84 * Math.abs(q) ** 1.91) * rng.range(0.53, 1.18)
        const bz = z + rng.range(0.05, 0.54) * w
        rocks.boulder(bx, by - size, bz, size, size * 1.11, size * 0.92, 0, rng.range(0.08, 0.74))
        if (l % 3 === 0) cluster(bx, by - 0.13 * size, bz, size * 0.78, side * 0.5, rng.pick(tones), 4)
      }
      const big = j === 6 || j === 3
      const tone =
        zone === 0
          ? big
            ? side === 1 && j === 3
              ? 1
              : 0
            : j === 7 || (j === 8 && side === -1)
              ? 1
              : rng.pick(tones)
          : rng.pick(tones)
      const len = crystal * rng.range(0.84, 1.1) * fit * (j === 6 && side === 1 ? 0.84 : 1)
      const tilt = side * (big ? (j === 6 ? 0.34 : 0.18) : rng.range(0.14, 0.8))
      cluster(x, y - 0.14, z, len, tilt, tone, big ? 13 : 9)
      if (big)
        cluster(x + side * len * 0.17, y - 0.37, z - 0.3, len * 0.73, -side * 0.066, zone === 0 ? 9 : tone, 9)
      garden(x, y - 0.075, z + w * 0.34, w * 0.74, j > 4 ? 25 : 15, j % 3 === 2)
      if (j > 4) garden(x - side * w * 0.54, y - 0.17, z + w * 0.43, w * 0.48, 15, j === 7)
    }
    for (let i = 0; i < 13; i++) {
      const z = rng.range(4.5, 7.9),
        x = xAt(side * rng.range(0.61, 1.34), z)
      const h = rng.range(0.13, 0.68),
        w = h * rng.range(0.78, 1.64)
      rocks.boulder(x, LAKE - 0.37, z, w, h + 0.34, w)
      garden(x, LAKE + h * 0.78, z, w * 0.85, 7, i % 3 === 1)
    }
  }
  for (let i = 0; i < 840; i++) {
    const z = rng.range(-31, 8),
      k = (12 - z) * TAN
    const x = xAt(rng.range(-1.14, 1.14), z),
      y = rng.range(LAKE, k * 1.2)
    const isGold = rng.next() < 0.37
    lights.push({
      x,
      y,
      z,
      size: k * rng.range(0.007, 0.05),
      color: isGold ? warm : [0.24, 0.71, 1.06],
      drift: rng.range(0.06, 0.57),
      star: rng.next() < 0.15 ? 1.37 : 0,
      speed: rng.range(0.34, 1.13),
    })
  }
  root.add(rocks.mesh(u), plants.mesh(u), fireflies(u, lights), waterfall(u, falls))
  gemGarden(root, u, gems)
  return root
}
