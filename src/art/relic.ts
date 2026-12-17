import * as T from 'three'
import type { Sheet, Crystal } from '../game/field'
import { clamp, ease, Random, TAU } from '../game/math'
import type { GemPose } from '../game/space'
import { GemBatch } from './gems'

// These material slots are separate from the ten mineral tones. Only the
// central gem and its protective plates use the more expensive interior.
export const finishes = { geode: 10, resonance: 11, star: 12, heart: 13, crust: 14 } as const

/** The dark petals grow around the star and peel back as the wall falls. */
export class Reliquary {
  private plates: GemBatch
  private petals: GemPose[] = []
  private last = -1
  private open = 0
  private gem: GemPose

  constructor(
    private sheet: Sheet,
    private node: Crystal,
    parent: T.Group,
    material: T.ShaderMaterial,
  ) {
    const rng = new Random(sheet.layer * 6431 + 290)
    this.gem = { ...node }
    this.open = sheet.exposure
    const count = node.relic === 'heart' ? 18 : 14
    this.plates = new GemBatch('prism', count, material)
    const mesh = this.plates.mesh
    parent.add(mesh)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count + rng.range(-0.08, 0.08)
      this.petals.push({
        ...node,
        x: Math.cos(a),
        y: Math.sin(a),
        z: rng.range(0.5, 1.15),
        twist: rng.range(0, TAU),
        tilt: a + Math.PI / 2,
        lean: rng.range(0.28, 0.72),
        length: node.length * rng.range(0.31, 0.47),
        width: node.width * rng.range(0.25, 0.48),
        thick: node.width * rng.range(0.18, 0.37),
        cut: 'prism',
        seed: rng.next(),
        tone: finishes.crust,
      })
    }
  }

  sync(time: number, batch: GemBatch, index: number) {
    const { sheet, node, plates, gem } = this
    const dt = this.last < 0 ? 0 : Math.max(0, time - this.last)
    this.last = time
    if (!node.hp) {
      plates.mesh.visible = false
      return
    }
    this.open += (sheet.exposure - this.open) * (1 - Math.exp(-dt * 9))
    const amount = ease(this.open)
    const size = 0.73 + 0.27 * amount
    gem.twist = node.twist + time * 0.13
    gem.length = node.length * size
    gem.y = node.y * size
    gem.z = node.z - 0.64 * (1 - amount)
    gem.width = node.width * size
    gem.thick = node.thick * size
    batch.set(index, gem)
    batch.traits.setXYZW(
      index,
      finishes[node.relic!],
      node.seed,
      1 - node.hp / node.maxHp,
      clamp(1 - (time - node.hit) * 4.9) ** 2,
    )
    batch.mesh.instanceMatrix.needsUpdate = batch.traits.needsUpdate = true
    plates.mesh.visible = amount < 0.999
    if (!plates.mesh.visible) return

    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i]
      const v = ease((this.open - 0.17 * p.seed) / (0.76 + 0.07 * p.seed))
      const a = p.tilt - Math.PI * 0.5
      const reach = 1 + 0.46 * v + 0.075 * Math.sin(time + i)
      p.x = Math.cos(a) * node.width * reach
      p.y = Math.sin(a) * node.length * 0.39 * reach
      p.z = node.z + node.thick * (0.29 + 0.33 * p.seed) + v * 0.48
      const pose = { ...p, tilt: p.tilt + v * 1.42, lean: p.lean * (1 - v) }
      plates.set(i, pose, 1 - v)
    }
    plates.mesh.instanceMatrix.needsUpdate = true
    plates.traits.needsUpdate = true
  }
}
