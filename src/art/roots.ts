import * as T from 'three'
import { Plants, RockBuilder, type Pos } from './terrain'
import type { WorldUniforms } from './common'
import type { Sheet } from '../game/field'
import { mix, Random } from '../game/math'

interface Root {
  pos: T.Vector3
  size: T.Vector3
  q: T.Quaternion
  visibility: number
  index: number
}

export class Roots {
  private batches: T.InstancedMesh[] = []
  private roots: Root[] = []
  private mat = new T.Matrix4()
  private size = new T.Vector3()
  private lastTime = -1
  private revision = -1
  private resting = false

  constructor(
    private sheet: Sheet,
    group: T.Group,
    u: WorldUniforms,
  ) {
    const rng = new Random(277 + sheet.zone)
    const rocks = new RockBuilder(rng),
      plants = new Plants(rng)
    const biome = sheet.zone
    const leaf: Pos =
      biome === 2 ? [0.19, 0.78, 0.41] : biome === 1 ? [0.68, 0.24, 0.78] : [0.024, 0.36, 0.52]
    const flower: Pos = biome === 4 ? [1.2, 0.86, 0.26] : biome === 1 ? [1.2, 0.44, 0.84] : [0.13, 0.92, 1.3]
    rocks.boulder(0, -1.12, -0.85, 1.34, 2.48, 1.12, 0.13, 0.25, 9)
    for (let j = 0; j < 12; j++) {
      const angle = j * 0.5236
      const r = rng.range(0.59, 1.11)
      const x = Math.cos(angle) * r,
        y = Math.sin(angle) * r
      const d = rng.range(0.3, 0.63)
      rocks.boulder(x, y - d, -0.49, d * rng.range(0.71, 1.27), d * 1.95, d * 0.86, d * 0.31, 0.22, 5)
      if (biome !== 3 && biome !== 5) {
        for (let l = 0; l < (biome === 2 ? 9 : 4); l++) {
          const a = angle + rng.range(-0.91, 0.91)
          const size = rng.range(0.16, biome === 2 ? 0.87 : 0.45)
          const h = rng.range(0.34, 0.97)
          plants.leaf(x, y, -0.18, Math.cos(a) * size, Math.sin(a) * size, 0.13, size * 0.12, [
            leaf[0] * h,
            leaf[1] * h,
            leaf[2] * h,
          ])
        }
        if (j % 3 === 1) plants.flower(x, y, -0.028, rng.range(0.18, 0.31), flower)
        if (biome === 2 && j % 4 === 0) plants.vine(x, y, 0.14, 1.8, 0.83, true)
      }
    }
    if (biome === 5) return
    for (const base of [rocks.mesh(u), plants.mesh(u)]) {
      if (!base.geometry.getAttribute('position').count) {
        base.geometry.dispose()
        base.material.dispose()
        continue
      }
      const mesh = new T.InstancedMesh(base.geometry, base.material, sheet.groups.length)
      mesh.frustumCulled = false
      group.add(mesh)
      this.batches.push(mesh)
    }
    for (let i = 0; i < sheet.groups.length; i++) {
      const n = sheet.nodes[sheet.groups[i][0]]
      const sz =
        (rng.range(0.64, 1.02) / sheet.density) * Math.min(1.22, 1.07 - Math.max(0, biome - 1) * 0.064)
      const q = new T.Quaternion().setFromEuler(
        new T.Euler(rng.range(-0.16, 0.16), rng.range(-0.15, 0.15), rng.range(-3.1, 3.1)),
      )
      const root = {
        index: i,
        pos: new T.Vector3(n.x, n.y, n.z - 0.27),
        size: new T.Vector3(sz * 1.16, sz, sz * 0.67),
        q,
        visibility: 1,
      }
      root.visibility = this.target(i)
      this.roots.push(root)
      this.update(root)
    }
  }
  private target(i: number) {
    const left = this.sheet.counts[i],
      group = this.sheet.groups[i]
    if (!left) return 0
    const parent = this.sheet.nodes[group[0]]
    const f = left / group.length
    if (parent.relic) return 0.95
    return Math.sqrt(f) * (parent.hp ? 1 : 0.77)
  }
  private update(root: Root) {
    this.size.copy(root.size).multiplyScalar(root.visibility)
    this.mat.compose(root.pos, root.q, this.size)
    for (const batch of this.batches) {
      batch.setMatrixAt(root.index, this.mat)
      batch.instanceMatrix.needsUpdate = true
    }
  }
  sync(time: number) {
    const dt = time - this.lastTime
    this.lastTime = time
    if (this.revision === this.sheet.revision && this.resting) return
    this.revision = this.sheet.revision
    this.resting = true
    for (const r of this.roots) {
      const target = this.target(r.index)
      if (r.visibility === target) continue
      r.visibility = mix(r.visibility, target, 1 - Math.exp(-Math.max(0, dt) * 10))
      if (Math.abs(r.visibility - target) < 0.008) r.visibility = target
      else this.resting = false
      this.update(r)
    }
  }
}
