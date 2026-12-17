import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEPTH, Run } from '../src/game/run'
import { abilities, stats } from '../src/game/abilities'
import { totalLayers } from '../src/game/content'
import { buy, emptyProfile, giftCost, growthLevel, growthSteps } from '../src/game/profile'
import { parseSave, SaveStore, sanitize, type SaveFile } from '../src/game/save'
import { alive } from '../src/game/targets'

const file = (r: Run): SaveFile => ({ version: 1, profile: r.profile, run: r.save() })
function reload(r: Run) {
  const save = parseSave(JSON.stringify(file(r)))
  return new Run(save.run!.seed, save.profile, {}, save.run)
}
function ticks(r: Run, n: number) {
  for (let i = 0; i < n; i++) r.tick()
}

test('new high-bit seeds and old signed combat seeds both load before a single attack', () => {
  const r = new Run(0xf1abcdef, emptyProfile())
  assert.deepEqual(reload(r).save(), r.save())
  const legacy = file(r)
  legacy.run!.combatRng |= 0
  assert.ok(legacy.run!.combatRng < 0)
  delete legacy.run!.combat
  delete legacy.run!.gifts
  const old = parseSave(JSON.stringify(legacy))
  assert.equal(old.run?.combatRng, r.combat.rng.state)
})

test('shattering a support and saving mid-chain preserves each due strike and settles light only once', () => {
  const r = new Run(0x87654321, emptyProfile())
  const t = r.targets.all.find((t) => t.node.parent < 0 && t.node.kind === 0)!
  r.damage(t, 100, 'hand', t, 0)
  assert.ok(!r.light && r.loot.pending > 0)
  const expected = r.loot.pending
  const other = reload(r)
  assert.deepEqual(r.combat.save(), other.combat.save())
  assert.equal(other.light, expected)
  assert.equal(other.xp, expected)
  assert.equal(other.profile.lifetime, expected)
  assert.equal(other.loot.pending, 0)
  assert.equal(other.combat.nova, r.loot.motes.length)
  assert.equal(reload(other).profile.lifetime, expected)
  ticks(r, 29)
  ticks(other, 29)
  assert.deepEqual(r.front.save(), other.front.save())
  assert.equal(other.broken, r.broken)
  assert.equal(other.light + other.loot.pending, r.light + r.loot.pending)
})

test('a suspended skill choice and its cooldown survive reload', () => {
  const r = new Run(3, emptyProfile())
  r.xp = 1000000
  r.tick()
  assert.equal(r.offer.length, 3)
  const a = reload(r)
  assert.deepEqual(a.offer, r.offer)
  const choice = a.offer[2]
  a.choose(choice)
  const b = reload(a)
  assert.equal(b.build[choice], 1)
  ticks(b, 14 * 60)
  assert.equal(b.offer.length, 0)
  ticks(b, 35)
  assert.equal(b.offer.length, 3)
})

test('one choice can discover two evolutions and both stay in the journal on the next expedition', () => {
  const notes: string[] = []
  const r = new Run(19, emptyProfile(), { note: (name, detail) => notes.push(name + ' ' + detail) })
  r.build = { reflect: 1, double: 2, shard: 1, through: 1 }
  r.level = 7
  r.stats = stats(r.build, r.level, 0)
  r.offer = ['spectrum', 'power', 'haste']
  assert.ok(r.choose('spectrum'))
  assert.deepEqual(r.profile.evolutions, ['rainbow', 'comet'])
  assert.deepEqual(notes, ['2つの進化が発動 虹の回廊・彗星の尾'])
  const again = reload(r)
  again.offer = ['spectrum', 'power', 'haste']
  again.choose('spectrum')
  const next = new Run(20, reload(again).profile)
  assert.equal(next.stats.evolved.size, 0)
  assert.deepEqual(next.profile.evolutions, ['rainbow', 'comet'])
})

test('old saves only credit evolutions built in one expedition, never lifetime skills from different runs', () => {
  const r = new Run(99, emptyProfile())
  r.profile.skills = ['moon', 'sun', 'blast', 'cascade', 'resonance']
  r.build = { moon: 1, sun: 1, blast: 1 }
  const legacy = file(r)
  const state = JSON.stringify(legacy, (k, v) => (k === 'evolutions' ? undefined : v))
  assert.deepEqual(parseSave(state).profile.evolutions, ['eclipse'])
  delete legacy.run
  const noRun = JSON.stringify(legacy, (k, v) => (k === 'evolutions' ? undefined : v))
  assert.deepEqual(parseSave(noRun).profile.evolutions, [])
})

test('a geode stays sealed through save and exposes its exact gold cluster only after the shell shatters', () => {
  const r = reload(new Run(73, emptyProfile(), {}, undefined, 2))
  const s = r.front
  const shell = s.special!
  const target = r.targets.get(s, shell.id)!
  const gold = s.nodes.filter((n) => n.hidden)
  assert.equal(gold.length, 27)
  assert.ok(gold.every((n) => n.kind === 7 && n.hp === n.maxHp))
  assert.equal(s.canDescend, false)
  const hidden = r.targets.get(s, gold[0].id)!
  r.damage(hidden, 999, 'hand', hidden, 0)
  assert.equal(hidden.node.hp, hidden.node.maxHp)
  r.damage(target, shell.hp - 1, 'hand', target, 0)
  assert.equal(reload(r).front.special?.hp, 1)
  r.damage(target, 1, 'hand', target, 0)
  assert.equal(s.unlocked, true)
  assert.ok(gold.every((n) => !n.hidden))
  assert.equal(r.active?.id, 'geode')
  const again = reload(r)
  assert.equal(again.active?.id, 'geode')
  assert.equal(again.front.nodes.filter((n) => n.hidden).length, 0)
  assert.equal(again.front.initial, s.initial)
  assert.equal(again.front.special?.hp, 0)
})

test('the rare star stays protected until the surrounding wall has been excavated', () => {
  const r = new Run(26, emptyProfile(), {}, undefined, 16)
  const special = r.front.special!
  const target = r.targets.get(r.front, special.id)!
  assert.equal(special.relic, 'star')
  r.damage(target, 50000, 'hand', target, 0)
  assert.equal(special.hp, special.maxHp)
  for (const t of r.targets.all) {
    if (t.sheet !== r.front || t.node.relic) continue
    r.damage(t, t.node.maxHp, 'cave', t, 0)
    if (r.front.fraction >= 0.235) break
  }
  r.tick()
  assert.equal(r.front.locked, false)
  const o = reload(r)
  assert.equal(o.front.locked, false)
  const opened = o.targets.get(o.front, special.id)!
  o.damage(opened, 50000, 'hand', opened, 0)
  assert.equal(o.active?.id, 'star')
})

test('the core pays out once and a saved victory can start endless play past 6,000 m', () => {
  const r = new Run(64, emptyProfile(), {}, undefined, totalLayers - 1)
  const target = r.targets.get(r.front, r.front.special!.id)!
  assert.ok(r.front.locked)
  for (const t of r.targets.all) {
    if (t.sheet === r.front && !t.node.relic && alive(t)) r.damage(t, 9999, 'cave', t, 0)
  }
  r.tick()
  assert.equal(r.front.locked, false)
  assert.equal(r.moving, -1)
  assert.ok(r.depth < DEPTH)
  r.damage(target, 20000, 'hand', target, 0)
  const after = reload(r)
  ticks(after, 240)
  assert.equal(after.won, true)
  assert.equal(after.depth, DEPTH)
  assert.equal(after.profile.wins, 1)
  assert.ok(after.profile.bestTime > 0)
  const before = after.profile.shards
  assert.ok(before > 0)
  const restored = reload(after)
  assert.equal(restored.bank(), 0)
  assert.equal(restored.profile.shards, before)
  restored.keepGoing()
  ticks(restored, 100)
  assert.equal(restored.front.layer, totalLayers)
  assert.equal(restored.endless, true)
  assert.equal(restored.zone, 0)
  assert.equal(restored.profile.wins, 1)
  assert.equal(restored.profile.shards, before)
})

test('bank, buy and growth respect balances and do not apply new gifts to a suspended run', () => {
  const p = emptyProfile()
  assert.equal(buy(p, 'power'), false)
  const a = new Run(123, p)
  a.light = 5000000
  const award = a.bank()
  assert.equal(a.bank(), 0)
  assert.equal(p.shards, award)
  const cost = giftCost(p, 'power')
  assert.equal(buy(p, 'power'), true)
  assert.equal(p.shards, award - cost)
  assert.ok(giftCost(p, 'power') > cost)
  assert.equal(buy(p, 'spirit'), true)
  assert.equal(buy(p, 'spirit'), false)
  const suspended = reload(a)
  assert.deepEqual(suspended.gifts, { power: 0, spirit: 0, fortune: 0 })
  assert.equal(suspended.build.sprite, undefined)
  assert.equal(suspended.stats.power, 1)
  const next = new Run(321, p)
  assert.equal(next.stats.power, 1.12)
  assert.equal(next.build.sprite, 1)
  for (const [i, n] of growthSteps.entries()) {
    p.lifetime = n
    assert.equal(growthLevel(p), i)
  }
})

test('returning to the surface keeps each growth threshold, including the old world tree and both new views', () => {
  const p = emptyProfile()
  for (const [index, threshold] of growthSteps.entries()) {
    if (index > 0) {
      p.lifetime = threshold - 1
      assert.equal(growthLevel(p), index - 1)
    }
    p.lifetime = threshold
    const saved = parseSave(JSON.stringify({ version: 1, profile: p }))
    assert.equal(growthLevel(saved.profile), index)
  }
  p.lifetime = 5_300_000
  assert.equal(growthLevel(p), 7)
  p.lifetime = 32_182_310
  assert.equal(growthLevel(p), 8)
  p.lifetime *= 3
  assert.equal(growthLevel(p), 9)
  p.shards = 92
  assert.ok(buy(p, 'spirit'))
  assert.equal(growthLevel(p), 9)
})

test('timers, wakes and an active phenomenon survive a save without duplicating an automatic volley', () => {
  const r = new Run(102, emptyProfile())
  r.build = { sprite: 2, flock: 2, rain: 1, trail: 1 }
  r.stats = stats(r.build, 1, 0)
  r.cycle.begin('aurora')
  r.press(0, 0)
  r.tick()
  assert.ok(r.combat.wakes.length > 0)
  const again = reload(r)
  assert.deepEqual(again.combat.save(), r.combat.save())
  assert.deepEqual(again.active, r.active)
  assert.equal(again.held, false)
  r.held = false
  ticks(r, 3)
  ticks(again, 3)
  assert.deepEqual(again.combat.save(), r.combat.save())
})

test('unknown versions, impossible indices, invalid skill ranks and malformed combat data are rejected', () => {
  const s = file(new Run(0x12345, emptyProfile()))
  assert.throws(() => parseSave('{'))
  assert.throws(() => parseSave(JSON.stringify({ ...s, version: 12 })))
  for (const mutate of [
    (x: SaveFile) => x.profile.visits.push(50),
    (x: SaveFile) => x.profile.evolutions.push('comet', 'comet'),
    (x: SaveFile) => Object.assign(x.profile, { evolutions: ['unknown'] }),
    (x: SaveFile) => (x.profile.gifts.power = 77),
    (x: SaveFile) => (x.run!.build.flock = abilities.flock.max + 1),
    (x: SaveFile) => (x.run!.sheets[1].layer += 10),
    (x: SaveFile) => x.run!.sheets[0].damage.push([2, 1], [2, 1]),
    (x: SaveFile) => x.run!.combat!.strikes.push([1, 0, 7, 3, 'beam', 1, 0, 0, 0, 74]),
    (x: SaveFile) => (x.run!.combat!.timers.hand = -10),
    (x: SaveFile) => (x.run!.offer = ['sun', 'sun', 'sun']),
  ]) {
    const invalid = structuredClone(s)
    mutate(invalid)
    assert.throws(() => parseSave(JSON.stringify(invalid)))
  }
  assert.equal(sanitize({ master: 9 }).master, 1)
  assert.equal(sanitize({ resolution: 0 }).resolution, 0.5)
  assert.equal(sanitize({ quality: 90 }).quality, 2)
})

test('a storage error keeps a corrupt or future save intact while allowing an in-memory session', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let writes = 0
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => '{"version":8}',
        setItem: () => {
          writes++
        },
      },
    })
    const store = new SaveStore()
    const current = store.load()
    assert.ok(store.error)
    assert.equal(store.write(current), false)
    assert.equal(writes, 0)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
