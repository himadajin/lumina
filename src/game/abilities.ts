import { Random } from './math'

export type Family = '光源' | '光学' | '崩壊' | '精霊' | '採光'
export interface AbilityInfo {
  name: string
  family: Family
  max: number
  desc: (rank: number) => string
  at?: number
  needs?: string
  weight?: number
}
export const abilities = {
  power: {
    name: '輝度',
    family: '光源',
    max: 6,
    desc: (n) => `すべての攻撃の威力が ${Math.round(100 * 1.36 ** n)}% になる。`,
  },
  haste: { name: '脈動', family: '光源', max: 5, desc: (n) => `光の照射速度が ${22 * n}% 上がる。` },
  area: {
    name: '光芒',
    family: '光源',
    max: 5,
    desc: (n) => `照射点から半径 ${(0.53 + 0.39 * n).toFixed(1)} m にも光が届く。`,
    weight: 1.55,
  },
  focus: {
    name: '集光',
    family: '光学',
    max: 4,
    desc: (n) => `同じ結晶に照射し続けると威力が最大 ${1 + n} 倍になる。`,
  },
  through: {
    name: '貫通',
    family: '光学',
    max: 4,
    desc: (n) => `照射した結晶の奥へ光が通り、さらに ${n} 個を砕く。`,
  },
  double: {
    name: '多重照射',
    family: '光学',
    max: 4,
    desc: (n) => `照射する光線が ${n + 1} 本に増える。`,
    at: 3,
    weight: 1.4,
  },
  reflect: {
    name: '反射',
    family: '光学',
    max: 4,
    desc: (n) => `光線が近くの結晶へ ${n} 回跳ね返る。`,
    weight: 1.3,
  },
  refract: {
    name: '屈折',
    family: '光学',
    max: 3,
    desc: (n) => `結晶の内側で光が曲がり、斜め奥の ${n} 個を撃つ。`,
    at: 3,
  },
  spectrum: {
    name: '分光',
    family: '光学',
    max: 3,
    desc: (n) => `光線が ${n + 1} 色に分かれ、周囲の結晶を撃つ。`,
    at: 4,
  },
  resonance: {
    name: '共鳴',
    family: '光学',
    max: 4,
    desc: (n) => `砕いた結晶と同じ色の結晶に最大 ${n + 1} 個まで振動が伝わる。`,
    at: 2,
  },
  trail: {
    name: '残光',
    family: '光学',
    max: 4,
    desc: (n) => `照射した場所に ${(1 + n * 0.5).toFixed(1)} 秒間、結晶を削る光が残る。`,
  },
  blast: {
    name: '爆砕',
    family: '崩壊',
    max: 4,
    desc: (n) => `結晶を砕くと半径 ${(1.03 + n * 0.34).toFixed(1)} m に爆風が広がる。`,
    at: 2,
    weight: 1.34,
  },
  cascade: {
    name: '誘爆',
    family: '崩壊',
    max: 3,
    desc: (n) => `爆風で砕けた結晶も爆発する。威力は元の ${45 + n * 15}%。`,
    needs: 'blast',
  },
  shard: {
    name: '破片射出',
    family: '崩壊',
    max: 4,
    desc: (n) => `破片が近くの結晶を最大 ${n + 1} 個まで撃ち抜く。`,
  },
  halo: {
    name: '光輪',
    family: '崩壊',
    max: 4,
    desc: (n) => `結晶の束を ${10 - n * 2} 組砕くたびに、光の衝撃波を放つ。`,
    at: 3,
  },
  gravity: {
    name: '重力崩壊',
    family: '崩壊',
    max: 3,
    desc: (n) => `${10 - n * 2} 秒ごとに結晶を引き寄せ、まとめて圧壊させる。`,
    at: 7,
  },
  sprite: {
    name: '光の精霊',
    family: '精霊',
    max: 4,
    desc: (n) => `精霊が ${(0.76 - 0.12 * n).toFixed(2)} 秒ごとに結晶を自動で撃つ。`,
    at: 3,
    weight: 1.6,
  },
  flock: {
    name: '精霊の増殖',
    family: '精霊',
    max: 4,
    desc: (n) => `自動攻撃する精霊が ${n + 1} 体になる。`,
    needs: 'sprite',
    weight: 1.45,
  },
  rain: {
    name: '光雨',
    family: '精霊',
    max: 4,
    desc: (n) => `毎秒 ${n * 2} 本の光の雨が結晶に降り注ぐ。`,
    at: 5,
    weight: 1.24,
  },
  moon: {
    name: '月光',
    family: '精霊',
    max: 4,
    desc: (n) => `月明かりが半径 ${(1.25 + n * 0.54).toFixed(1)} m をゆっくりなぞって削る。`,
    at: 6,
  },
  sun: {
    name: '日輪',
    family: '精霊',
    max: 3,
    desc: (n) => `空を巡る太陽が ${n * 2} 本の光線を自動で放つ。`,
    at: 8,
  },
  nova: {
    name: '超新星',
    family: '精霊',
    max: 3,
    desc: (n) => `光を ${160 - n * 32} 粒回収するたび、広い範囲を吹き飛ばす。`,
    at: 8,
  },
  harvest: {
    name: '豊穣',
    family: '採光',
    max: 5,
    desc: (n) => `回収する光の量が ${n * 30}% 増える。成長も早くなる。`,
  },
  magnet: {
    name: '引き潮',
    family: '採光',
    max: 3,
    desc: (n) => `光の回収が ${n * 45}% 速くなり、照準が届く距離も延びる。`,
  },
  echo: {
    name: '光の複製',
    family: '採光',
    max: 3,
    desc: (n) => `結晶を砕くと ${n * 17}% の確率で光の量が2倍になる。`,
    at: 4,
  },
  luck: {
    name: '星の導き',
    family: '採光',
    max: 3,
    desc: (n) => `通常の光が ${n * 8}% の確率で価値が3倍の希少光になる。`,
    at: 2,
  },
} satisfies Record<string, AbilityInfo>
export type Skill = keyof typeof abilities
export type Build = Partial<Record<Skill, number>>
export const skillIds = Object.keys(abilities) as Skill[]
export const repeatable: Skill[] = ['power', 'harvest', 'haste']

// Stable ids keep saves and combat rules independent of menu order and localization.
type Evolution = { name: string; keys: Skill[]; desc: string }
const recipes = {
  rainbow: {
    name: '虹の回廊',
    keys: ['reflect', 'spectrum', 'double'],
    desc: '分かれた虹色の光がもう一度反射する。',
  },
  quake: {
    name: '山鳴り',
    keys: ['blast', 'cascade', 'resonance'],
    desc: '共鳴した結晶から威力の高い爆風が連鎖する。',
  },
  comet: {
    name: '彗星の尾',
    keys: ['shard', 'through', 'spectrum'],
    desc: '破片が分裂し、奥の結晶まで撃ち抜く。',
  },
  ensemble: {
    name: '星の楽団',
    keys: ['sprite', 'flock', 'rain'],
    desc: '精霊と光雨の攻撃速度が2倍になる。',
  },
  river: {
    name: '光の天の川',
    keys: ['harvest', 'echo', 'luck'],
    desc: '複製した光がすべて希少光に変わる。',
  },
  eclipse: { name: '日月の大環', keys: ['moon', 'sun'], desc: '日輪と月光が重なると巨大な波が広がる。' },
} satisfies Record<string, Evolution>
export type EvolutionId = keyof typeof recipes
export const evolutions: (Evolution & { id: EvolutionId })[] = (Object.keys(recipes) as EvolutionId[]).map(
  (id) => ({ id, ...recipes[id] }),
)
export const evolved = (build: Build) =>
  new Set(evolutions.filter((e) => e.keys.every((key) => !!build[key])).map((e) => e.id))
export const getInfo = (key: Skill): AbilityInfo => abilities[key]
export function choices(build: Build, level: number, rng: Random) {
  const pool = skillIds.filter((key) => {
    const a = getInfo(key)
    return (build[key] || 0) < a.max && (a.at || 0) <= level && (!a.needs || build[a.needs as Skill])
  })
  // In deep endless runs a full build can still choose between three paths.
  if (pool.length < 3) for (const key of repeatable) if (!pool.includes(key)) pool.push(key)
  const deck: Skill[] = []
  while (deck.length < 3 && pool.length) {
    const weights = pool.map((key) => {
      const a = getInfo(key)
      const pairing = evolutions.some((e) => e.keys.includes(key) && e.keys.some((k) => build[k]))
      let w = (a.weight || 1) * (build[key] ? 1.2 : 1) * (pairing ? 1.86 : 1)
      if (level < 5 && a.family === '光源') w *= 1.68
      if (level >= 8 && !build.sprite && key === 'sprite') w *= 3.3
      if (!deck.length && a.family === '採光') w = 0
      return w
    })
    let n = rng.next() * weights.reduce((a, b) => a + b, 0)
    let index = weights.findIndex((w) => (n -= w) < 0)
    if (index < 0) index = pool.length - 1
    deck.push(pool.splice(index, 1)[0])
  }
  return deck
}
export const xpFor = (level: number) =>
  Math.round(level === 1 ? 43 : 94 * level ** 1.33 * 1.167 ** (level - 1))
export function stats(build: Build, level: number, initial: number) {
  const b = build
  return {
    power: (1 + initial * 0.12) * 1.36 ** (b.power || 0) * 1.058 ** (level - 1),
    interval: 1 / (8.9 * (1 + 0.22 * (b.haste || 0) + 0.009 * (level - 1))),
    reach: 0.77 + 0.31 * (b.magnet || 0),
    radius: b.area ? 0.53 + 0.39 * b.area : 0,
    gain: 1 + 0.3 * (b.harvest || 0),
    speed: 1 + 0.45 * (b.magnet || 0),
    spirits: b.sprite ? 1 + (b.flock || 0) : 0,
    evolved: evolved(b),
  }
}
