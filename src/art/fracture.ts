import * as T from 'three'
import { type Crystal } from '../game/field'
import { Random, TAU, clamp, mix } from '../game/math'
import { type GemPose, CAM_Z, type Point, type Cut } from '../game/space'
import { type Run } from '../game/run'
import { biomes } from '../game/content'
import { GemBatch, crystalMaterial } from './gems'
import { shader, type WorldUniforms } from './common'
import { tones } from './light'

const CAPACITY = 490
interface Arc {
  x: number
  y: number
  z: number
  destination: Point
  peak: number
}
interface Shard extends GemPose {
  life: number
  end: number
  vx: number
  vy: number
  vz: number
  ax: number
  ay: number
  az: number
  bounced: boolean
  arc?: Arc
}
class Shards {
  private groups: Map<Cut, GemBatch> = new Map()
  private live: Shard[] = []
  private pool: Shard[] = []
  private rng = new Random(164)
  constructor(group: T.Group, u: WorldUniforms) {
    const mat = crystalMaterial(u)
    for (const [cut, n] of [
      ['shard', CAPACITY],
      ['cube', 140],
      ['point', 240],
      ['flake', 140],
    ] as [Cut, number][]) {
      const batch = new GemBatch(cut, n, mat)
      batch.mesh.count = 0
      batch.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.groups.set(cut, batch)
      group.add(batch.mesh)
    }
  }
  clear() {
    for (const f of this.live) f.arc = undefined
    this.pool.push(...this.live)
    this.live.length = 0
    for (const g of this.groups.values()) g.mesh.count = 0
  }
  spawn(p: Point, n: Crystal, from: Point, count: number, chips = false) {
    const rng = this.rng
    const z = clamp(p.z + 0.22, -1, 4.7)
    const k = (CAM_Z - z) / CAM_Z
    const bias = Math.atan2(p.y - from.y, p.x - from.x)
    const small = chips ? 0.32 : 1
    for (let i = 0; i < count && this.live.length < CAPACITY; i++) {
      const f = this.pool.pop() ?? ({} as Shard)
      const pos = rng.range(-0.43, 0.42) * n.length * small
      const a = rng.range(0, TAU)
      f.x = p.x * k - Math.sin(n.tilt) * pos + rng.range(-1, 1) * n.width * 0.59 * small
      f.y = p.y * k + Math.cos(n.tilt) * pos + rng.range(-1, 1) * n.width * 0.59 * small
      f.z = z + rng.range(0.05, 0.41)
      const velocity = rng.range(1.5, 5.83) * small ** 0.38
      f.vx = Math.cos(a) * velocity + Math.cos(bias) * 0.49
      f.vy = Math.sin(a) * velocity + 1.17 + Math.sin(bias) * 0.58
      f.vz = rng.range(1.4, 5.94)
      f.life = 0
      f.end = rng.range(0.4, 0.99) * small ** 0.31
      f.bounced = false
      f.arc = undefined
      f.width = clamp(n.width * rng.range(0.12, 0.51), 0.034, 0.24) * small
      f.length = clamp(n.length * rng.range(0.075, 0.32), 0.064, 0.64) * small
      f.thick = f.width * rng.range(0.52, 1.42)
      f.tilt = n.tilt + rng.range(-0.71, 0.71)
      f.lean = n.lean
      f.twist = n.twist
      f.ax = rng.range(-10, 10)
      f.ay = rng.range(-8, 8)
      f.az = rng.range(-8, 8)
      f.cut =
        n.kind === 2
          ? 'cube'
          : n.kind === 4
            ? 'point'
            : n.kind === 5
              ? 'flake'
              : i % 4 === 0
                ? 'point'
                : 'shard'
      if (n.kind === 2) f.length = f.width * 1.9
      f.tone = n.tone
      f.seed = rng.next()
      this.live.push(f)
    }
  }
  // The same delay drives the visible flight and the deterministic damage
  // queue. Moving walls update the endpoint, even during camera travel.
  launch(from: Point, to: Point, n: Crystal, life: number) {
    const count = this.live.length
    this.spawn(from, n, from, 1)
    if (this.live.length === count) return
    const f = this.live[count]
    f.arc = { x: from.x, y: from.y, z: from.z, destination: to, peak: this.rng.range(0.31, 0.79) }
    f.end = life
    f.width = clamp(n.width * 0.4, 0.075, 0.225)
    f.length = clamp(n.length * 0.28, 0.23, 0.69)
    f.thick = f.width * 0.8
    f.ax *= 0.81
    f.az *= 0.63
    f.tilt = Math.atan2(from.x - to.x, to.y - from.y)
    f.bounced = true
  }
  update(dt: number, r: Run, portrait: boolean) {
    const gravity = biomes[r.zone].gravity
    for (const b of this.groups.values()) b.mesh.count = 0
    for (let i = this.live.length - 1; i >= 0; i--) {
      const f = this.live[i]
      f.life += dt
      if (f.life >= f.end || f.z > 8.3) {
        f.arc = undefined
        this.pool.push(f)
        const last = this.live.pop()!
        if (i < this.live.length) this.live[i] = last
        continue
      }
      if (f.arc) {
        const a = f.arc,
          b = a.destination,
          t = f.life / f.end
        const arc = 4 * t * (1 - t)
        f.z = mix(a.z, b.z, t) + 0.39 + arc * 1.55
        const k = (CAM_Z - f.z) / CAM_Z
        f.x = (mix(a.x, b.x, t) + (portrait ? -arc * a.peak : 0)) * k
        f.y = (mix(a.y, b.y, t) + (portrait ? 0 : arc * a.peak)) * k
      } else {
        f.x += f.vx * dt
        f.y += f.vy * dt
        f.z += f.vz * dt
        if (portrait) f.vx += 16.8 * dt * gravity
        else f.vy -= 16.8 * dt * gravity
        f.vz -= 5.7 * dt * gravity
      }
      f.lean += f.ax * dt
      f.twist += f.ay * dt
      f.tilt += f.az * dt
      // Only large pieces can bounce. Tiny fragments are ballistic.
      if (!f.bounced && f.width > 0.123 && f.life > 0.16 && f.z < 3.3) {
        const k = CAM_Z / (CAM_Z - f.z)
        const other = r.targets.pick(f.x * k, f.y * k, 0, undefined, true)
        if (other && f.z < other.z + other.r + 0.18) {
          f.bounced = true
          f.vz = Math.abs(f.vz) * 0.72 + 0.71
          f.vx *= -0.57
          f.vy = Math.abs(f.vy) * 0.53
          f.ax *= -0.73
        }
      }
      const b = this.groups.get(f.cut)!
      if (b.mesh.count < b.traits.count)
        b.set(b.mesh.count++, f, f.arc ? 1 : clamp((f.end - f.life) / (0.41 * f.end)) ** 0.78)
    }
    for (const b of this.groups.values()) {
      if (!b.mesh.count) continue
      for (const attr of [b.mesh.instanceMatrix, b.traits]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, b.mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}

const MAX_SPARKS = 4200
class Sparks {
  readonly mesh: T.Points
  private pos = new T.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3).setUsage(T.DynamicDrawUsage)
  private speed = new T.BufferAttribute(new Float32Array(MAX_SPARKS * 4), 4).setUsage(T.DynamicDrawUsage)
  private col = new T.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3).setUsage(T.DynamicDrawUsage)
  private cursor = 0
  private rng = new Random(9706)
  constructor(group: T.Group, u: WorldUniforms) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', this.pos)
    geo.setAttribute('speed', this.speed)
    geo.setAttribute('pigment', this.col)
    const mat = shader(
      u,
      /* glsl */ `
      attribute vec4 speed;
      attribute vec3 pigment;
      uniform float uHeight, uSim;
      varying vec3 vCol;
      void main(){
        float t=(uSim-speed.z)/max(.01,speed.w);
        if(t>=1.||t<0.||speed.w<.001){gl_Position=vec4(5.,5.,5.,1.);gl_PointSize=1.;return;}
        vec3 p=position;
        p.xy+=speed.xy*(1.-exp(-t*3.6))*.42;
        if (uAspect<1.) p.x+=1.25*t*t; else p.y-=1.25*t*t;
        vCol=pigment*uReduce*sq(1.-t)*(.72+.4*sin(speed.x*16.+uTime*16.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=clamp((.004+.017*fract(89.*speed.y))*uHeight*(1.-t*.53),1.,36.);
      }
    `,
      /* glsl */ `
      varying vec3 vCol;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        float a=exp(-d*5.)*.41+exp(-d*40.)*1.88;
        gl_FragColor=vec4(vCol*a,1.);
      }
    `,
      { transparent: true, blending: T.AdditiveBlending, depthTest: false, depthWrite: false },
    )
    this.mesh = new T.Points(geo, mat)
    this.mesh.renderOrder = 10
    this.mesh.frustumCulled = false
    group.add(this.mesh)
  }
  clear() {
    this.speed.array.fill(0)
    this.speed.needsUpdate = true
  }
  spawn(p: Point, tone: number, count: number, size: number, time: number) {
    const rgb = tones[tone],
      rng = this.rng
    for (let i = 0; i < count; i++) {
      const k = this.cursor++ % MAX_SPARKS
      const a = rng.range(0, TAU),
        h = rng.range(0.15, 1.2)
      this.pos.setXYZ(k, p.x, p.y, 0)
      const v = rng.range(0.46, 4.6) * size
      this.speed.setXYZW(k, Math.sin(a) * v, Math.cos(a) * v, time, rng.range(0.32, 1.12))
      this.col.setXYZ(k, (rgb[0] + 0.2) * h, (rgb[1] + 0.2) * h, (rgb[2] + 0.2) * h)
    }
    this.pos.needsUpdate = this.speed.needsUpdate = this.col.needsUpdate = true
  }
}

export class Fracture {
  private shards: Shards
  private sparks: Sparks
  private budget = 0
  private launches = 0
  constructor(
    group: T.Group,
    private u: WorldUniforms,
  ) {
    this.shards = new Shards(group, u)
    this.sparks = new Sparks(group, u)
  }
  clear() {
    this.shards.clear()
    this.sparks.clear()
  }
  launch(from: Point, to: Point, n: Crystal, life: number) {
    if (this.launches++ < 13 * this.u.uDetail.value) this.shards.launch(from, to, n, life)
  }
  chip(p: Point, n: Crystal, time: number, final: boolean) {
    this.shards.spawn(p, n, p, final ? 3 : 1, true)
    this.sparks.spawn(p, n.tone, final ? 9 : 4, 0.43, time)
  }
  burst(p: Point, n: Crystal, from: Point, large: boolean, time: number) {
    const load = this.budget
    this.budget += 1
    if (load > 29 && !n.relic) return
    const scale = this.u.uDetail.value * (load > 10 ? 0.35 : 1)
    const nShards = Math.ceil(scale * (large ? 19 : 5 + 2 * n.length))
    this.shards.spawn(p, n, from, nShards)
    this.sparks.spawn(p, n.tone, Math.ceil(scale * (large ? 46 : 19)), large ? 1.27 : 0.85, time)
  }
  update(dt: number, r: Run) {
    this.budget = this.launches = 0
    this.shards.update(dt, r, this.u.uAspect.value < 1)
  }
}
