import * as T from 'three'
import { biomes, type Zone } from '../game/content'
import { Sheet, visibleBudCount, type Crystal } from '../game/field'
import { layerScale, DESIGN, type Cut, type GemPose } from '../game/space'
import { clamp, Random } from '../game/math'
import { disposeTree, type WorldUniforms } from './common'
import { GemBatch, crystalMaterial, cutGeometry } from './gems'
import { Roots } from './roots'
import { finishes, Reliquary } from './relic'
import { fireflies, type Glint, type Pos } from './terrain'

interface Slot {
  batch: WallBatch
  index: number
  pose: GemPose
}

// Each element in the live prefix maps back to its owner's stable slot.
// Swapping the last element into a hole keeps the GPU draw count exact.
export class WallBatch extends GemBatch {
  private live: Slot[] = []
  constructor(
    readonly cut: Cut,
    count: number,
    material: T.ShaderMaterial,
    distant: boolean,
  ) {
    super(cut, count, material, distant)
    this.mesh.count = 0
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  refine() {
    this.mesh.geometry.dispose()
    this.mesh.geometry = cutGeometry(this.cut)
    this.mesh.geometry.setAttribute('trait', this.traits)
  }
  attach(pose: GemPose, visible: boolean): Slot {
    const slot = { batch: this, index: -1, pose }
    if (visible) this.show(slot)
    return slot
  }
  show(slot: Slot, scale = 1) {
    if (slot.index < 0) {
      slot.index = this.live.length
      this.mesh.count = this.live.push(slot)
    }
    this.set(slot.index, slot.pose, scale)
    this.mesh.instanceMatrix.needsUpdate = this.traits.needsUpdate = true
  }
  hide(slot: Slot) {
    const i = slot.index
    if (i < 0) return
    const last = this.live.pop()!
    this.mesh.count = this.live.length
    if (last !== slot) {
      const m = this.mesh.instanceMatrix
      m.copyAt(i, m, last.index)
      this.traits.copyAt(i, this.traits, last.index)
      m.needsUpdate = this.traits.needsUpdate = true
      last.index = i
      this.live[i] = last
    }
    slot.index = -1
  }
}

class Shelf {
  readonly group = new T.Group()
  readonly slots: Slot[][]
  private roots: Roots
  private crown?: Reliquary
  private scale = 1
  private far: boolean
  private batches: WallBatch[] = []
  constructor(
    public sheet: Sheet,
    u: WorldUniforms,
  ) {
    this.far = sheet.offset < -5.9
    this.roots = new Roots(sheet, this.group, u)
    const material = crystalMaterial(u)
    this.slots = sheet.nodes.map(() => [])
    const lists = new Map<Cut, { owner: Crystal; g: GemPose }[]>()
    for (const n of sheet.nodes) {
      for (const g of [n, ...n.buds]) {
        if (!lists.has(g.cut)) lists.set(g.cut, [])
        lists.get(g.cut)!.push({ owner: n, g })
      }
    }
    for (const [cut, instances] of lists) {
      const batch = new WallBatch(cut, instances.length, material, this.far)
      this.batches.push(batch)
      for (const { owner, g } of instances) {
        this.slots[owner.id].push(batch.attach(g, owner.hp > 0 && !owner.hidden))
      }
      this.group.add(batch.mesh)
    }
    const relic = sheet.special
    if (relic?.relic === 'heart' || relic?.relic === 'star')
      this.crown = new Reliquary(sheet, relic, this.group, material)
    for (const n of sheet.nodes) if (n.hp < n.maxHp || n.relic) sheet.dirty.add(n.id)
  }
  sync(time: number) {
    const { sheet } = this
    if (this.far && sheet.offset >= -5.9) {
      this.far = false
      for (const batch of this.batches) batch.refine()
    }
    this.roots.sync(time)
    this.group.position.z = sheet.offset
    this.scale = layerScale(sheet.offset)
    this.group.scale.set(this.scale, this.scale, 1)
    for (const id of sheet.activeHits) {
      sheet.dirty.add(id)
      if (time - sheet.nodes[id].hit > 0.29) sheet.activeHits.delete(id)
    }
    for (const id of sheet.dirty) {
      const n = sheet.nodes[id],
        entries = this.slots[id]
      const last = visibleBudCount(n)
      const hit = clamp(1 - (time - n.hit) * 4.9)
      const damage = 1 - n.hp / n.maxHp
      for (let i = 0; i < entries.length; i++) {
        const slot = entries[i]
        const batch = slot.batch
        if (n.hp <= 0 || n.hidden || i > last) batch.hide(slot)
        else {
          batch.show(slot, 1 - hit * 0.021)
          const index = slot.index
          if (n.relic) batch.traits.setX(index, finishes[n.relic])
          batch.traits.setZ(index, damage).setW(index, hit * hit)
          batch.traits.needsUpdate = true
        }
      }
    }
    if (this.crown && sheet.special) {
      const { batch, index } = this.slots[sheet.special.id][0]
      this.crown.sync(time, batch, index)
    }
    sheet.dirty.clear()
  }
}

export class Mine {
  group = new T.Group()
  features = new T.Group()
  private shelves = new Map<Sheet, Shelf>()
  private dust = new T.Group()
  zone: Zone | undefined
  constructor(private u: WorldUniforms) {
    this.group.add(this.features)
    this.features.add(this.dust)
  }
  resize(aspect: number) {
    const portrait = aspect < 1
    this.group.rotation.z = portrait ? -Math.PI / 2 : 0
    this.group.scale.set(portrait ? 1 / DESIGN : aspect / DESIGN, portrait ? aspect : 1, 1)
  }
  setZone(zone: Zone) {
    const b = biomes[zone]
    this.zone = zone
    this.u.uZone.value = zone
    this.u.uTint.value.set(...b.tint)
    this.u.uHaze.value.set(...b.haze)
    this.u.uMist.value.set(...b.mist)
    disposeTree(this.dust)
    const rng = new Random(zone + 236)
    const dust: Glint[] = []
    for (let i = 0; i < (zone === 3 ? 550 : 285); i++) {
      const wing = zone === 1 && rng.next() < 0.18
      const color: Pos = wing
        ? rng.next() < 0.5
          ? [0.91, 0.44, 1.2]
          : [0.44, 0.91, 1.27]
        : rng.next() < 0.13
          ? [1.1, 0.71, 0.24]
          : b.haze
      dust.push({
        x: rng.range(-9.3, 9.3),
        y: rng.range(-5.38, 5.38),
        z: rng.range(-1, 7),
        size: wing ? rng.range(0.14, 0.32) : rng.range(0.035, 0.26),
        drift: rng.range(0.04, 0.48),
        color,
        speed: rng.range(0.42, 1.64),
        star: wing ? 2 : rng.next() < 0.12 ? 0.95 : 0,
      })
    }
    this.dust.add(fireflies(this.u, dust))
  }
  sync(sheets: Sheet[], time: number) {
    if (sheets[0]?.zone !== undefined && sheets[0].zone !== this.zone) this.setZone(sheets[0].zone)
    for (const [sheet, shelf] of this.shelves)
      if (!sheets.includes(sheet)) {
        this.features.remove(shelf.group)
        disposeTree(shelf.group)
        this.shelves.delete(sheet)
      }
    for (const sheet of sheets) {
      let shelf = this.shelves.get(sheet)
      if (!shelf) {
        shelf = new Shelf(sheet, this.u)
        this.shelves.set(sheet, shelf)
        this.features.add(shelf.group)
      }
      shelf.sync(time)
    }
  }
}
