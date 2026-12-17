export const crystals = [
  {
    name: '水晶',
    desc: '六角の柱に光を蓄える。根元の大きな結晶を砕くと小さな結晶も一緒に崩れる。',
    hp: 1,
    value: 1,
    tone: 0,
    cut: 'prism',
  },
  {
    name: '紫水晶',
    desc: '同じ色の結晶と音を交わし、離れた仲間にも振動を伝える。',
    hp: 1.07,
    value: 1.24,
    tone: 1,
    cut: 'prism',
  },
  {
    name: '蛍石',
    desc: '淡い緑の立方体。小さな立方体に割れ、光を多めに残す。',
    hp: 0.84,
    value: 1.32,
    tone: 2,
    cut: 'cube',
  },
  {
    name: '方解石',
    desc: '斜めにずれた層に沿って割れ、裂け目の先まで光が走る。',
    hp: 1.08,
    value: 1.16,
    tone: 3,
    cut: 'rhomboid',
  },
  {
    name: '針状結晶',
    desc: '針のように細い結晶の束。砕けた針は近くの結晶に突き刺さる。',
    hp: 0.64,
    value: 0.78,
    tone: 0,
    cut: 'point',
  },
  {
    name: '板状結晶',
    desc: '重なる薄い結晶。外側から一枚ずつはがれていく。',
    hp: 1.23,
    value: 1.34,
    tone: 3,
    cut: 'flake',
  },
  {
    name: '花状結晶',
    desc: '花弁を広げるように育つ。砕けると全方向に光の波を放つ。',
    hp: 1.25,
    value: 1.56,
    tone: 4,
    cut: 'leaf',
  },
  {
    name: '太陽晶',
    desc: '暖かな光が濃縮された希少な結晶。黄金の光があふれ出す。',
    hp: 1.58,
    value: 6,
    tone: 5,
    cut: 'prism',
  },
  {
    name: '虹晶',
    desc: '見る角度によって色が変わる。解放された光が七色に分かれて飛ぶ。',
    hp: 1.8,
    value: 3.6,
    tone: 8,
    cut: 'gem',
  },
  {
    name: '星晶',
    desc: '小さな星空を閉じ込めた多面体。巨大な星晶には、星の海への道が眠っている。',
    hp: 2.3,
    value: 5,
    tone: 7,
    cut: 'gem',
  },
] as const

export type Zone = 0 | 1 | 2 | 3 | 4 | 5
export type Kind = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type RGB = [number, number, number]
export interface Biome {
  name: string
  kinds: Kind[]
  tones: number[]
  layers: number
  tint: RGB
  mist: RGB
  haze: RGB
  durability: number
  worth: number
  root: number
  gravity: number
  density: number
  hue: string
}
export const biomes: Biome[] = [
  {
    name: '蒼晶洞窟',
    kinds: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 1, 2],
    tones: [0, 0, 0, 0, 0, 9, 9, 9],
    tint: [0.09, 0.57, 0.94],
    mist: [0.105, 0.226, 0.49],
    haze: [0.24, 0.65, 0.89],
    durability: 1,
    worth: 1,
    layers: 12,
    root: 50,
    gravity: 1,
    density: 1,
    hue: '#83eeff',
  },
  {
    name: '紫晶の庭',
    kinds: [1, 1, 1, 1, 1, 0, 0, 4, 6, 6, 6],
    tones: [1, 1, 1, 4, 4, 7],
    tint: [0.68, 0.22, 0.85],
    mist: [0.28, 0.11, 0.45],
    haze: [0.74, 0.46, 0.96],
    durability: 1.07,
    worth: 1.9,
    layers: 24,
    root: 53,
    gravity: 0.83,
    density: 1.16,
    hue: '#e3b2ff',
  },
  {
    name: '翠光の森',
    kinds: [0, 0, 0, 2, 2, 2, 3, 3, 4, 6],
    tones: [6, 6, 2, 6, 6, 0],
    tint: [0.06, 0.7, 0.49],
    mist: [0.025, 0.24, 0.28],
    haze: [0.23, 0.87, 0.61],
    durability: 1.36,
    worth: 3.7,
    layers: 36,
    root: 48,
    gravity: 1.12,
    density: 1.23,
    hue: '#97ffd2',
  },
  {
    name: '白銀の氷宮',
    kinds: [0, 0, 3, 4, 4, 4, 4, 4, 5, 5, 5],
    tones: [3, 3, 3, 0, 3, 9],
    tint: [0.34, 0.64, 0.96],
    mist: [0.16, 0.26, 0.47],
    haze: [0.67, 0.84, 1],
    durability: 0.76,
    worth: 5.8,
    layers: 55,
    root: 55,
    gravity: 1.36,
    density: 1.48,
    hue: '#d5f6ff',
  },
  {
    name: '黄金の深淵',
    kinds: [7, 7, 7, 7, 7, 0, 3, 3, 5, 8],
    tones: [5, 5, 5, 5, 4, 9],
    tint: [0.95, 0.48, 0.11],
    mist: [0.31, 0.116, 0.094],
    haze: [1, 0.62, 0.23],
    durability: 1.5,
    worth: 9.8,
    layers: 75,
    root: 46,
    gravity: 1.22,
    density: 1.32,
    hue: '#ffe59d',
  },
  {
    name: '星海',
    kinds: [9, 9, 9, 0, 0, 1, 4, 6, 8, 9, 0],
    tones: [7, 7, 0, 1, 9, 7],
    tint: [0.41, 0.37, 0.99],
    mist: [0.109, 0.075, 0.32],
    haze: [0.43, 0.48, 0.99],
    durability: 1.32,
    worth: 27,
    layers: 98,
    root: 57,
    gravity: 0.14,
    density: 1.45,
    hue: '#c9c2ff',
  },
]

export const totalLayers = biomes.reduce((n, b) => n + b.layers, 0)
export const zoneStart = (zone: number) => biomes.slice(0, zone).reduce((n, b) => n + b.layers, 0)
export function layerZone(layer: number): Zone {
  let i = layer % totalLayers
  for (let z = 0; z < biomes.length; z++) {
    if (i < biomes[z].layers) return z as Zone
    i -= biomes[z].layers
  }
  return 5
}
export type EventId = 'tide' | 'resonance' | 'aurora' | 'rain' | 'geode' | 'star'
export const events = {
  tide: { name: '光の満ち潮', desc: '獲得する光が3倍', duration: 18 },
  resonance: { name: '大共鳴', desc: '結晶の鼓動がひとつになる', duration: 6.2 },
  aurora: { name: '極光', desc: 'すべての光線が分裂し、反射する', duration: 17 },
  rain: { name: '流星雨', desc: '流れ星が結晶に降り注ぐ', duration: 15 },
  geode: { name: '黄金の晶洞', desc: '外殻の奥から太陽晶が現れた', duration: 14 },
  star: { name: '星の祝福', desc: '星晶から光があふれ出す', duration: 13 },
} as const
export type Relic = 'geode' | 'resonance' | 'star' | 'heart'
export const relics = { geode: '黄金の晶洞', resonance: '共鳴結晶', star: '巨大な星晶', heart: '星海の核' }
