import type { Kind } from './content'
import type { EvolutionId, Skill } from './abilities'

export interface Options {
  master: number
  bgm: number
  effects: number
  quality: number
  resolution: number
  particles: number
  bloom: number
  shake: number
  reduce: boolean
  stats: boolean
}
export function defaults(): Options {
  return {
    master: 0.64,
    bgm: 0.56,
    effects: 0.71,
    quality: 2,
    resolution: 1,
    particles: 1,
    bloom: 0.77,
    shake: 0.66,
    reduce: false,
    stats: false,
  }
}
export const blessings = {
  power: { name: '光の芯', desc: '最初から攻撃力が12%上がる。', cost: 6, max: 5 },
  fortune: { name: '光の器', desc: 'すべての光の獲得量が10%増える。', cost: 7, max: 5 },
  spirit: { name: '道連れ', desc: '光の精霊を1体連れて出発する。', cost: 80, max: 1 },
}
export type Blessing = keyof typeof blessings
export interface Profile {
  options: Options
  shards: number
  lifetime: number
  record: number
  bestChain: number
  total: number
  wins: number
  entries: number[]
  visits: number[]
  skills: Skill[]
  evolutions: EvolutionId[]
  gifts: Record<Blessing, number>
  bestTime: number
}
export const emptyProfile = (): Profile => ({
  options: defaults(),
  shards: 0,
  lifetime: 0,
  record: 0,
  bestChain: 0,
  total: 0,
  wins: 0,
  bestTime: 0,
  entries: Array(10).fill(0),
  visits: [0],
  skills: [],
  evolutions: [],
  gifts: { power: 0, fortune: 0, spirit: 0 },
})
export function discover(profile: Profile, kind: Kind, count: number) {
  profile.total += count
  profile.entries[kind] += count
}
export function rememberEvolutions(profile: Profile, active: ReadonlySet<EvolutionId>) {
  for (const id of active) if (!profile.evolutions.includes(id)) profile.evolutions.push(id)
}
export function giftCost(p: Profile, id: Blessing) {
  return Math.ceil(blessings[id].cost * 2.85 ** p.gifts[id])
}
export function buy(p: Profile, id: Blessing) {
  const cost = giftCost(p, id)
  if (!blessings[id] || p.shards < cost || p.gifts[id] >= blessings[id].max) return false
  p.shards -= cost
  p.gifts[id]++
  return true
}
// Existing stages retain their thresholds so that old saves keep every view.
// A typical first clear yields 32–40 million light. The last reward can also
// be reached in a single expedition with a dedicated light-gathering build.
export const landscapes = [
  { light: 0, name: '眠る小島' },
  { light: 300, name: '花咲く岸辺' },
  { light: 3_000, name: '小さな若木' },
  { light: 16_000, name: '光の草原' },
  { light: 75_000, name: '芽吹きの森' },
  { light: 330_000, name: '星降る林' },
  { light: 1_300_000, name: '天を仰ぐ樹' },
  { light: 5_300_000, name: '世界樹' },
  { light: 24_000_000, name: '月光の睡蓮' },
  { light: 90_000_000, name: '星を渡る精霊' },
] as const
export const growthSteps = landscapes.map((s) => s.light)
export const growthLevel = (p: Profile) => growthSteps.filter((n) => p.lifetime >= n).length - 1
