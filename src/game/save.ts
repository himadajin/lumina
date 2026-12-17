import {
  blessings,
  defaults,
  emptyProfile,
  rememberEvolutions,
  type Blessing,
  type Profile,
  type Options,
} from './profile'
import type { RunState } from './run'
import { clamp } from './math'
import { abilities, evolutions, evolved, repeatable, skillIds, type Skill } from './abilities'
import { biomes, events, relics } from './content'
import { MAX_STRIKES } from './queue'
import { MAX_MOTES } from './loot'
import { GAP, type Point } from './space'
import type { CombatState } from './combat'

const KEY = 'lumina.v1'
export interface SaveFile {
  version: 1
  profile: Profile
  run?: RunState
}
export const fresh = (): SaveFile => ({ version: 1, profile: emptyProfile() })
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const integer = (v: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(v) && v >= 0 && v <= max
const skill = (v: unknown): v is Skill => skillIds.includes(v as Skill)
const position = (p: Point) => p && [p.x, p.y, p.z].every(Number.isFinite)
const eventId = (v: unknown) => typeof v === 'string' && Object.hasOwn(events, v)
const validGifts = (g: Profile['gifts']) =>
  g && (Object.keys(blessings) as Blessing[]).every((k) => integer(g[k], blessings[k].max))
function validCombat(c: CombatState, layer: number) {
  if (
    !integer(c.halo, 10) ||
    !Object.values(c.timers).every(finite) ||
    !Array.isArray(c.wakes) ||
    c.wakes.length > 32 ||
    !c.wakes.every((w) => position(w) && finite(w.end) && finite(w.next))
  )
    return false
  if (!Array.isArray(c.strikes) || c.strikes.length > MAX_STRIKES) return false
  return c.strikes.every(
    ([time, s, id, damage, cause, g, x, y, z, tone]) =>
      finite(time) &&
      (s === layer || s === layer + 1) &&
      integer(id, 10000) &&
      finite(damage) &&
      integer(g, 8) &&
      ['hand', 'beam', 'blast', 'shard', 'pulse', 'cave', 'fall', 'spirit', 'wave'].includes(cause) &&
      [x, y, z].every(Number.isFinite) &&
      integer(tone + 1, 10),
  )
}

export function sanitize(opts: Partial<Options>): Options {
  const d = defaults()
  for (const k of [
    'master',
    'bgm',
    'effects',
    'quality',
    'resolution',
    'particles',
    'bloom',
    'shake',
  ] as const) {
    if (finite(opts[k]))
      d[k] = clamp(opts[k], 0, k === 'bloom' || k === 'particles' || k === 'resolution' ? 1.5 : 1)
  }
  d.quality = finite(opts.quality) ? Math.round(clamp(opts.quality, 0, 2)) : 2
  d.resolution = clamp(d.resolution, 0.5, 1.25)
  d.particles = clamp(d.particles, 0.2, 1.5)
  d.stats = opts.stats === true
  d.reduce = opts.reduce === true
  return d
}
export function parseSave(json: string): SaveFile {
  const file = JSON.parse(json) as SaveFile
  if (file?.version !== 1 || !file.profile) throw Error('未対応のセーブ形式です')
  const p = file.profile
  // Version 1 originally tracked individual skills only. Avoid combining skills
  // from different expeditions when building the new journal.
  if (p.evolutions === undefined) p.evolutions = []
  if (
    ![p.lifetime, p.shards, p.record, p.bestChain, p.total, p.wins, p.bestTime].every(finite) ||
    !validGifts(p.gifts) ||
    !Array.isArray(p.entries) ||
    p.entries.length !== 10 ||
    !p.entries.every(finite) ||
    !Array.isArray(p.skills) ||
    !p.skills.every(skill) ||
    !Array.isArray(p.evolutions) ||
    p.evolutions.length > evolutions.length ||
    !p.evolutions.every((id) => evolutions.some((e) => e.id === id)) ||
    new Set(p.evolutions).size !== p.evolutions.length ||
    !Array.isArray(p.visits) ||
    !p.visits.every((i) => integer(i, biomes.length - 1))
  )
    throw Error('記録を読み込めません')
  p.options = sanitize(p.options || {})
  const r = file.run
  if (r) {
    // Earlier saves could contain a signed XOR seed before the first attack.
    if (Number.isInteger(r.combatRng) && r.combatRng < 0 && r.combatRng >= -0x80000000) r.combatRng >>>= 0
    if (
      ![
        r.time,
        r.light,
        r.depth,
        r.broken,
        r.xp,
        r.pending,
        r.record,
        r.chain,
        r.banked,
        r.charge,
        r.motion,
        r.hammer,
        r.ending,
      ].every(finite) ||
      ![r.seed, r.rng, r.combatRng].every((n) => integer(n, 0xffffffff)) ||
      !integer(r.level, 1000) ||
      !r.level ||
      !Array.isArray(r.offer) ||
      !r.offer.every(skill) ||
      r.offer.length > 3 ||
      new Set(r.offer).size !== r.offer.length ||
      !Array.isArray(r.sheets) ||
      r.sheets.length !== 3 ||
      ![r.moving, r.lastBreak, r.offered ?? 0].every(Number.isFinite) ||
      r.moving > r.time ||
      r.motion > GAP ||
      !position(r.aim) ||
      !eventId(r.lastEvent) ||
      r.charge > 1 ||
      typeof r.won !== 'boolean' ||
      typeof r.endless !== 'boolean' ||
      (r.won && r.endless) ||
      !r.build ||
      Array.isArray(r.build) ||
      typeof r.build !== 'object' ||
      !Object.entries(r.build).every(
        ([id, rank]) => skill(id) && integer(rank, repeatable.includes(id) ? 1000 : abilities[id].max),
      ) ||
      (r.event &&
        (!eventId(r.event.id) ||
          !finite(r.event.start) ||
          !integer(r.event.layer) ||
          !position(r.event.at))) ||
      (r.combat && !validCombat(r.combat, r.sheets[0].layer)) ||
      (r.gifts && !validGifts(r.gifts)) ||
      !integer(r.pendingMotes ?? 0, MAX_MOTES) ||
      !finite(r.freeze ?? 0) ||
      (r.freeze ?? 0) > 1 ||
      !finite(r.flare ?? 0)
    )
      throw Error('探索データが不正です')
    for (const [i, s] of r.sheets.entries()) {
      if (
        !integer(s.layer) ||
        s.layer !== r.sheets[0].layer + i ||
        typeof s.unlocked !== 'boolean' ||
        (s.density !== undefined && (!finite(s.density) || s.density < 1 || s.density > 2.25)) ||
        (s.relic !== undefined && !Object.hasOwn(relics, s.relic)) ||
        !Array.isArray(s.damage) ||
        s.damage.length > 10000 ||
        !s.damage.every(([id, hp]) => integer(id, 10000) && finite(hp)) ||
        new Set(s.damage.map(([id]) => id)).size !== s.damage.length
      )
        throw Error('地形を読み込めません')
    }
    rememberEvolutions(p, evolved(r.build))
  }
  return file
}
export class SaveStore {
  error = ''
  constructor(private key = KEY) {}
  load(): SaveFile {
    try {
      const file = localStorage.getItem(this.key)
      if (file) return parseSave(file)
    } catch {
      this.error = '保存データを読み込めません。新しい探索はこのタブでのみ有効です。'
    }
    return fresh()
  }
  write(file: SaveFile) {
    if (this.error) return false
    try {
      localStorage.setItem(this.key, JSON.stringify(file))
      return true
    } catch {
      this.error = '保存できません。ブラウザの空き容量と保存設定をご確認ください。'
      return false
    }
  }
}
