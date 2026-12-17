import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  abilities,
  choices,
  evolutions,
  repeatable,
  skillIds,
  stats,
  type Build,
} from '../src/game/abilities'
import { biomes, crystals, layerZone, totalLayers, zoneStart } from '../src/game/content'
import { Sheet, visibleBudCount } from '../src/game/field'
import { LightSwarm, MAX_MOTES } from '../src/game/loot'
import { Random } from '../src/game/math'
import { emptyProfile } from '../src/game/profile'
import { MAX_STRIKES, StrikeQueue } from '../src/game/queue'
import { Run, STEP } from '../src/game/run'
import { aimFromScreen, project, toScreen } from '../src/game/space'
import { point } from '../src/game/targets'

function ticks(r: Run, n: number) {
  for (let i = 0; i < n; i++) r.tick()
}

test('a seed reproduces crystal shape, buds and mineral properties without repeating the next wall', () => {
  const a = new Sheet(11, 1)
  assert.deepEqual(a.nodes, new Sheet(11, 1).nodes)
  assert.notDeepEqual(a.nodes[0], new Sheet(12, 1).nodes[0])
  assert.notDeepEqual(a.nodes[0], new Sheet(11, 2).nodes[0])
  assert.ok(a.groups.length >= 32)
  for (const group of a.groups) {
    const parent = a.nodes[group[0]]
    assert.equal(parent.parent, -1)
    for (const i of group.slice(1)) assert.equal(a.nodes[i].parent, parent.id)
  }
  const r = new Run(12265, emptyProfile())
  assert.ok(r.sheets.flatMap((s) => s.nodes).reduce((n, g) => n + 1 + g.buds.length, 0) > 3000)
})

test('all six biomes and ten minerals appear, the sheet after the core starts a new cycle', () => {
  const kinds = new Set<number>()
  for (const [i, b] of biomes.entries()) {
    const start = zoneStart(i)
    assert.equal(layerZone(start), i)
    assert.equal(layerZone(start + b.layers - 1), i)
    for (let j = 0; j < 5; j++) for (const node of new Sheet(73, start + j).nodes) kinds.add(node.kind)
  }
  assert.equal(kinds.size, crystals.length)
  assert.equal(layerZone(totalLayers), 0)
  assert.equal(new Sheet(98, totalLayers - 1).special?.relic, 'heart')
  assert.notEqual(new Sheet(98, totalLayers * 2 - 1).special?.relic, 'heart')
})

test('aim coordinates are reversible in both orientations, including at screen edges', () => {
  for (const portrait of [false, true])
    for (const [x, y] of [
      [0.43, -0.25],
      [1, 1],
      [-1, 0],
      [0, 0],
    ]) {
      const p = aimFromScreen(x, y, portrait),
        result = toScreen(p.x, p.y, portrait)
      assert.ok(Math.abs(result.x - x) + Math.abs(result.y - y) < 1e-10)
    }
  const p = point(2, 4, 2),
    q = point(0, 0)
  assert.equal(project(p, 0, q), q)
  assert.deepEqual(q, point(2.4, 4.8, 2))
})

test('the nearest visible crystal takes the hit and broken groups no longer block the beam', () => {
  const r = new Run(31, emptyProfile())
  const { targets, front } = r
  const t = targets.all.find((t) => t.sheet === front && t.node.parent < 0 && Math.abs(t.x) < 6)!
  const hit = targets.pick(t.x, t.y)!
  assert.equal(hit.sheet, front)
  r.damage(hit, hit.node.maxHp, 'hand', hit, 0)
  assert.notEqual(targets.pick(t.x, t.y), hit)
  assert.ok(!targets.near(t.x, t.y, 4).includes(hit))
})

test('parent destruction propagates in order to its children, delayed by several frames', () => {
  const r = new Run(995, emptyProfile())
  const parent = r.targets.all.find((t) => t.node.parent < 0 && t.node.kind === 0)!
  const children = r.front.groups[parent.node.cluster].slice(1).map((i) => r.front.nodes[i])
  r.damage(parent, 100, 'hand', parent, 0)
  assert.ok(children.every((n) => n.hp > 0))
  assert.ok(r.combat.queue.heap.length >= children.length)
  ticks(r, 24)
  assert.ok(children.every((n) => n.hp === 0))
  assert.ok(r.broken > children.length)
  assert.equal(r.front.counts[parent.node.cluster], 0)
  assert.equal(r.light, 0)
  assert.ok(r.loot.pending > 0)
})

test('damaged plates shed individual layers before the entire group collapses', () => {
  const n = new Sheet(97, zoneStart(3)).nodes.find((n) => n.kind === 5 && n.hp > 2)!
  const full = visibleBudCount(n)
  n.hp = n.maxHp * 0.5
  assert.equal(visibleBudCount(n), Math.ceil(full / 2))
  n.hp = 0
  assert.equal(visibleBudCount(n), 0)
})

test('strikes preserve chronological and insertion order and reject unbounded recursion', () => {
  const q = new StrikeQueue(),
    t = new Run(3, emptyProfile()).targets.all[0]
  const hit = { target: t, origin: point(0, 0), generation: 0, cause: 'hand' as const, tone: -1 }
  for (const [i, time] of [3, 1, 2, 1, 4, 1].entries()) q.push({ ...hit, time, damage: i })
  assert.equal(q.ready(0.8), undefined)
  assert.deepEqual(
    Array.from({ length: 6 }, () => q.ready(4)?.damage),
    [1, 3, 5, 2, 0, 4],
  )
  q.push({ ...hit, time: 1, damage: 1, generation: 9 })
  assert.equal(q.heap.length, 0)
  for (let i = 0; i < MAX_STRIKES + 50; i++) q.push({ ...hit, time: 1, damage: i })
  assert.equal(q.heap.length, MAX_STRIKES)
})

test('large payouts fill but never exceed the mote pool and preserve the exact value', () => {
  const swarm = new LightSwarm(9)
  let sum = 0,
    received = 0,
    arrivals = 0
  const collect = (n: number, _rare: number, count: number) => {
    received += n
    arrivals += count
  }
  for (let i = 0; i < 3000; i++) {
    const value = 1 + ((i * 29) % 123)
    sum += value
    swarm.release(point(3, 2), value, 11, i % 3, 1)
  }
  assert.equal(swarm.motes.length, MAX_MOTES)
  assert.equal(swarm.pending, sum)
  swarm.tick(0.2, 0, 0, collect)
  assert.equal(received, 0)
  assert.ok(swarm.motes.some((m) => m.x !== m.startX && m.y !== m.startY))
  for (let i = 0; i < 80; i++) swarm.tick(STEP, 0, 0, collect)
  assert.equal(received, sum)
  assert.equal(arrivals, MAX_MOTES)
  assert.equal(swarm.pending, 0)
  swarm.flush(collect)
  assert.equal(received, sum)
})

test('the first crack finishes after the cursor leaves, and never pays out a second time', () => {
  const r = new Run(0, emptyProfile())
  r.press(0, 0)
  r.tick()
  const pending = r.combat.save().strikes
  assert.equal(pending.length, 1)
  const [, layer, id] = pending[0]
  const tip = r.sheets[layer].nodes[id]
  assert.ok(tip.hp > 0 && tip.hp < tip.maxHp)
  r.held = false
  r.aim.x = -8
  ticks(r, 18)
  assert.equal(tip.hp, 0)
  assert.ok(r.broken > 0 && r.loot.pending > 0)
  const value = r.loot.pending
  ticks(r, 90)
  assert.equal(r.light, value)
  assert.equal(r.loot.pending, 0)
})

test('a held sweep levels up, freezes time at three choices and cannot double-select', () => {
  const r = new Run(12265, emptyProfile())
  r.press(0, 0)
  for (let i = 0; i < 30 * 60 && !r.paused; i++) {
    r.aim.x = 4 * Math.sin(i / 48)
    r.aim.y = 2 * Math.cos(i / 71)
    r.tick()
  }
  assert.equal(r.level, 2)
  assert.equal(r.held, false)
  assert.equal(r.offer.length, 3)
  assert.equal(new Set(r.offer).size, 3)
  assert.ok(r.broken > 0 && r.light >= 43)
  const s = r.save()
  ticks(r, 600)
  assert.deepEqual(r.save(), s)
  assert.equal(r.choose('flock'), false)
  const selected = r.offer[1]
  assert.equal(r.choose(selected), true)
  assert.equal(r.choose(selected), false)
  r.tick()
  assert.equal(r.build[selected], 1)
  assert.ok(r.time > s.time)
})

test('builds obey prerequisites, six evolutions require every ingredient, endless offers contain three choices', () => {
  const build: Build = {},
    rng = new Random(89)
  for (let level = 2; level < 180; level++) {
    const deck = choices(build, level, rng)
    assert.equal(new Set(deck).size, 3)
    for (const id of deck) {
      if (id === 'flock') assert.ok(build.sprite)
      if (id === 'cascade') assert.ok(build.blast)
      if (!repeatable.includes(id)) assert.ok((build[id] || 0) < abilities[id].max)
    }
    const id = rng.pick(deck)
    build[id] = (build[id] || 0) + 1
  }
  assert.equal(skillIds.length, 26)
  for (const e of evolutions) {
    const b: Build = {}
    for (const key of e.keys) {
      assert.equal(stats(b, 28, 0).evolved.has(e.id), false)
      b[key] = 1
    }
    assert.equal(stats(b, 28, 0).evolved.has(e.id), true)
  }
})

test('evolved shards reach living crystals in the second layer', () => {
  const r = new Run(52, emptyProfile())
  r.build = { shard: 1, spectrum: 1, through: 1 }
  r.stats = stats(r.build, 20, 0)
  const t = r.targets.all.find((t) => Math.abs(t.x) < 3 && Math.abs(t.y) < 3)!
  r.damage(t, 100, 'hand', t, 0)
  assert.ok(r.combat.queue.heap.some((h) => h.cause === 'shard' && h.target.sheet === r.sheets[1]))
})

test('a resonance travels outwards and reveals a vista after breaking thousands of crystals', () => {
  const r = new Run(12265, emptyProfile())
  r.cycle.begin('resonance')
  ticks(r, 40)
  assert.equal(r.broken, 0)
  ticks(r, 48)
  const local = r.broken
  assert.ok(local > 0)
  ticks(r, 115)
  assert.ok(r.broken > local && r.broken > 1800)
  assert.ok(r.cycle.opening > 0.6)
  assert.equal(r.offer.length, 0)
  assert.ok(r.light > 0)
  assert.ok(r.sheets[2].destroyed === 0)
})
