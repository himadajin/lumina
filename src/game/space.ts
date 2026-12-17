export const FOV = 48
export const CAM_Z = 12
export const TAN = Math.tan((FOV * Math.PI) / 360)
export const DESIGN = 16 / 9
export const HALF_Y = CAM_Z * TAN
export const HALF_X = HALF_Y * DESIGN
export const GAP = 4.8
export type Cut = 'prism' | 'cube' | 'rhomboid' | 'leaf' | 'point' | 'gem' | 'flake' | 'shard'
export interface Point {
  x: number
  y: number
  z: number
}
export interface GemPose extends Point {
  length: number
  width: number
  thick: number
  tilt: number
  lean: number
  twist: number
  cut: Cut
  tone: number
  seed: number
}
export function tip(g: GemPose, k = 1): Point {
  const l = g.length * k
  return {
    x: g.x - Math.sin(g.tilt) * Math.cos(g.lean) * l,
    y: g.y + Math.cos(g.tilt) * Math.cos(g.lean) * l,
    z: g.z + Math.sin(g.lean) * l,
  }
}
export function layerScale(offset: number) {
  return 1 + Math.max(0, -offset) * 0.054
}
export function worldPoint(p: Point, offset: number): Point {
  const s = layerScale(offset)
  return { x: p.x * s, y: p.y * s, z: p.z + offset }
}
export function project(p: Point, offset: number, out: Point = { x: 0, y: 0, z: 0 }): Point {
  const k = (CAM_Z * layerScale(offset)) / Math.max(1, CAM_Z - p.z - offset)
  out.x = p.x * k
  out.y = p.y * k
  out.z = p.z + offset
  return out
}

export function aimFromScreen(nx: number, ny: number, portrait: boolean) {
  return portrait ? { x: -ny * HALF_X, y: nx * HALF_Y } : { x: nx * HALF_X, y: ny * HALF_Y }
}
export function toScreen(x: number, y: number, portrait: boolean) {
  return portrait ? { x: y / HALF_Y, y: -x / HALF_X } : { x: x / HALF_X, y: y / HALF_Y }
}
