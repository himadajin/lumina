// Relaunch from the persisted data across an expedition. Every checkpoint
// becomes the actual state used to reach the next one, including during waves.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { emptyProfile } from '../src/game/profile'
import { Run } from '../src/game/run'
import { parseSave, type SaveFile } from '../src/game/save'
import { Random } from '../src/game/math'
import type { Skill } from '../src/game/abilities'

const seed = Number(process.argv[2] || 3221225579) >>> 0
const rng = new Random(seed + 131)
const preferred: Skill[] = [
  'sprite',
  'rain',
  'flock',
  'blast',
  'resonance',
  'cascade',
  'area',
  'power',
  'shard',
  'through',
  'spectrum',
  'trail',
  'halo',
  'haste',
]
const report = {
  seed,
  restores: 0,
  pendingPayouts: 0,
  choices: 0,
  inTransit: 0,
  ending: 0,
  maxBytes: 0,
  maxStrikes: 0,
  maxMotes: 0,
  events: {} as Record<string, number>,
}
function roundTrip(r: Run) {
  const data: SaveFile = { version: 1, profile: r.profile, run: r.save() }
  const json = JSON.stringify(data)
  const loaded = parseSave(json)
  const next = new Run(r.seed, loaded.profile, {}, loaded.run)
  const pending = r.loot.pending
  assert.equal(next.light, r.light + pending)
  assert.equal(next.xp, r.xp + pending)
  assert.equal(next.profile.lifetime, r.profile.lifetime + pending)
  assert.equal(next.combat.nova, r.combat.nova + r.loot.motes.length)
  assert.equal(next.loot.pending, 0)
  assert.equal(next.held, false)
  assert.equal(next.front.locked, r.front.locked)
  assert.equal(next.front.destroyed, r.front.destroyed)
  assert.equal(next.front.initial, r.front.initial)
  assert.deepEqual(next.profile, { ...r.profile, lifetime: r.profile.lifetime + pending })
  const expected = {
    ...data.run!,
    light: r.light + pending,
    xp: r.xp + pending,
    pending: 0,
    pendingMotes: 0,
    hammer: r.combat.nova + r.loot.motes.length,
  }
  // JSON drops undefined fields and has just one representation of zero.
  assert.deepEqual(JSON.parse(JSON.stringify(next.save())), JSON.parse(JSON.stringify(expected)))
  report.restores++
  if (pending) report.pendingPayouts++
  if (r.offer.length) report.choices++
  if (r.moving >= 0) report.inTransit++
  if (r.ending) report.ending++
  if (r.active) {
    const id = r.active.id
    report.events[id] = (report.events[id] || 0) + 1
  }
  report.maxBytes = Math.max(report.maxBytes, Buffer.byteLength(json))
  report.maxStrikes = Math.max(report.maxStrikes, r.combat.save().strikes.length)
  report.maxMotes = Math.max(report.maxMotes, r.loot.motes.length)
  return next
}

let r = roundTrip(new Run(seed, emptyProfile()))
let nextEvent: string | undefined
for (let frame = 0; frame < 60 * 2500 && !r.won; frame++) {
  const id = r.active?.id
  const freshEvent = id && nextEvent !== id
  nextEvent = id
  if (frame % 264 === 236 || freshEvent || r.offer.length || (r.ending && !report.ending)) r = roundTrip(r)
  if (r.offer.length) {
    assert.equal(r.offer.length, 3)
    assert.ok(r.choose(preferred.find((k) => r.offer.includes(k)) ?? rng.pick(r.offer)))
  }
  if (frame % 16 === 0 || !r.held) {
    const target =
      r.front.special?.hp && !r.front.locked
        ? r.targets.get(r.front, r.front.special.id)
        : r.targets.auto(rng.next(), r.front)
    if (target) {
      r.aim.x = target.x
      r.aim.y = target.y
    }
  }
  r.held = true
  r.tick()
}
assert.ok(r.won)
r = roundTrip(r)
const cleared = { depth: r.depth, level: r.level, light: r.light, broken: r.broken, banked: r.banked }
r.keepGoing()
for (let i = 0; i < 110; i++) r.tick()
r = roundTrip(r)
assert.ok(r.endless && r.front.layer >= 300)
assert.equal(r.profile.wins, 1)
assert.equal(r.profile.shards, cleared.banked)
assert.ok(report.inTransit > 0 && report.pendingPayouts > 0 && report.ending > 0)
assert.ok(report.events.resonance > 0 && report.events.geode > 0 && report.events.star > 0)
const result = { ...report, cleared, endlessLayer: r.front.layer, evolutions: r.profile.evolutions }
console.log(result)
mkdirSync('output/playwright/recovery', { recursive: true })
writeFileSync('output/playwright/recovery/report.json', JSON.stringify(result, null, 2))
