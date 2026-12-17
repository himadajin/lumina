import { Random, TAU } from '../game/math'

export type Voice =
  | 'tap'
  | 'chip'
  | 'glass'
  | 'weight'
  | 'crown'
  | 'collect'
  | 'pearl'
  | 'keys'
  | 'stream'
  | 'air'
  | 'shatter'
  | 'beam'
const profiles: Record<
  Exclude<Voice, 'stream' | 'air' | 'shatter' | 'beam'>,
  [number, number, number, number]
> = {
  // Relative decay, fundamental, resonator inharmonicity, impact noise.
  tap: [0.118, 1397, 0.89, 0.31],
  chip: [0.42, 1046, 1.13, 0.32],
  glass: [0.71, 659, 1.31, 0.44],
  weight: [1.04, 330, 1.47, 0.46],
  crown: [1.9, 220, 1.63, 0.53],
  collect: [0.43, 880, 0.48, 0.012],
  pearl: [0.91, 1046, 0.64, 0.017],
  keys: [1.85, 440, 0.36, 0.011],
}
export function frequency(midi: number) {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export class Timbres {
  readonly banks: Record<Voice, AudioBuffer[]>
  private rng = new Random(53921)
  constructor(private ctx: AudioContext) {
    this.banks = {} as Record<Voice, AudioBuffer[]>
    for (const key of Object.keys(profiles) as (keyof typeof profiles)[]) {
      this.banks[key] = Array.from({ length: key === 'keys' || key === 'crown' ? 1 : 3 }, () =>
        this.ring(key),
      )
    }
    this.banks.shatter = Array.from({ length: 5 }, () => this.shatter())
    this.banks.beam = [this.beam()]
    this.banks.stream = [this.noise(true)]
    this.banks.air = [this.noise(false)]
  }
  pitch(key: Voice, hz: number) {
    return key === 'air' || key === 'stream' || key === 'beam'
      ? 1
      : key === 'shatter'
        ? hz
        : hz / profiles[key][1]
  }
  private ring(key: keyof typeof profiles) {
    const [duration, hz, metal, impact] = profiles[key]
    const rng = this.rng
    const rate = 32000
    const out = this.ctx.createBuffer(1, Math.ceil(rate * duration), rate)
    const pcm = out.getChannelData(0)
    const soft = impact < 0.1
    const bass = key === 'weight' || key === 'crown'
    const partials = soft
      ? [
          [1, 0.49, 1],
          [2.005, 0.142, 0.54],
          [3.002, 0.082, 0.67],
          [4.08, 0.022, 0.42],
          [5.01, 0.039, 0.31],
          [7.04, 0.024, 0.29],
        ]
      : [
          [1, 0.27, 1],
          [1.005, 0.088, 0.63],
          [2.012, 0.152, 0.71],
          [2.69, 0.12, 0.61],
          [3.98, 0.075, 0.54],
          [5.911, 0.05, 0.34],
          [7.33, 0.042, 0.19],
        ]
    if (bass) partials.push([0.5, 0.37, 0.71], [0.25, key === 'crown' ? 0.51 : 0.26, 0.93])
    const transients = Array.from({ length: soft ? 0 : bass ? 11 : 5 }, () => ({
      at: rng.range(0.004, duration * 0.38),
      speed: rng.range(61, 185),
      f: rng.range(1620, 6120),
      amp: rng.range(0.03, 0.18),
    }))
    for (const [ratio, gain, decay] of partials) {
      const omega = (TAU * hz * ratio * (ratio > 1.01 ? 1 + metal * rng.range(-0.006, 0.006) : 1)) / rate
      const attenuation = Math.exp(-6.21 / (duration * decay * rate))
      let env = gain
      for (let i = 0; i < pcm.length; i++, env *= attenuation) pcm[i] += Math.sin(i * omega) * env
    }
    let slow = 0,
      prev = 0
    for (let i = 0; i < pcm.length; i++) {
      const t = i / rate
      const n = rng.range(-1, 1)
      slow += 0.035 * (n - slow)
      const grain = (n - prev) * 0.52
      prev = n
      pcm[i] += impact * (grain * Math.exp(-t * 110) + slow * 3.1 * Math.exp(-t * 18))
      const click = soft ? 0.006 : 0.0012
      pcm[i] *= Math.min(1, t / click) * Math.min(1, (duration - t) / 0.019)
      if (bass)
        pcm[i] +=
          0.36 *
          Math.sin(TAU * (104 * t + 1.82 * (1 - Math.exp(-32 * t)))) *
          Math.exp(-10 * t) *
          Math.min(1, t / 0.003)
    }
    for (const e of transients) {
      for (let i = Math.floor(e.at * rate); i < pcm.length; i++) {
        const t = i / rate - e.at
        if (t > 0.145) break
        const gain = e.amp * Math.exp(-t * e.speed) * Math.min(1, Math.max(0, t) * 3100)
        pcm[i] += gain * (Math.sin(t * TAU * e.f) + 0.7 * rng.range(-1, 1))
      }
    }
    return out
  }
  // A shower of tiny impacts. Their spacing grows as the fragments lose
  // energy. The slightly detuned pairs give each shard a different ring.
  private shatter() {
    const rate = 32000,
      rng = this.rng
    const out = this.ctx.createBuffer(1, Math.floor(0.89 * rate), rate)
    const pcm = out.getChannelData(0)
    let low = 0,
      last = 0
    for (let i = 0; i < rate * 0.38; i++) {
      const t = i / rate,
        n = rng.range(-1, 1)
      low += (n - low) * 0.19
      const high = n - last
      const env = 0.47 * Math.exp(-t * 143) + 0.19 * Math.exp(-t * 28)
      pcm[i] += (high * 0.44 + low) * env
      last = n
    }
    for (let j = 0; j < 46; j++) {
      const u = j / 46
      const start = Math.floor(rate * (0.004 + 0.52 * u * u * rng.range(0.72, 1)))
      const freq = rng.range(1590, 6540)
      const amp = rng.range(0.022, 0.114) * (1 - 0.74 * u)
      const duration = rng.range(0.022, 0.138)
      const attack = rng.range(0.00031, 0.00176)
      const decay = 6.8 / duration
      const base = TAU * freq
      const ratio = rng.range(1.52, 1.78)
      let prev = 0
      for (let k = 0; k < duration * rate; k++) {
        const t = k / rate
        const grain = rng.range(-1, 1)
        const click = (grain - prev) * Math.exp(-t * 286) * 1.44
        const bell =
          Math.sin(t * base) + 0.47 * Math.sin(t * base * ratio) + 0.17 * Math.sin(t * base * 2.013)
        pcm[start + k] += amp * (click + bell) * Math.min(1, t / attack) * Math.exp(-decay * t)
        prev = grain
      }
    }
    return out
  }
  private beam() {
    const rate = 22050
    const out = this.ctx.createBuffer(1, rate * 3, rate)
    const pcm = out.getChannelData(0)
    let low = 0,
      slow = 0
    for (let i = 0; i < pcm.length; i++) {
      const t = i / rate
      low += (this.rng.range(-1, 1) - low) * 0.22
      slow += (low - slow) * 0.034
      const shimmer = (low - slow) * 0.34 + 0.038 * Math.sin(TAU * 587 * t) + 0.019 * Math.sin(TAU * 1175 * t)
      pcm[i] = shimmer * (0.74 + 0.15 * Math.cos(TAU * 2 * t) + 0.11 * Math.cos(TAU * 3 * t))
    }
    return out
  }
  private noise(water: boolean) {
    const rate = 22050
    const out = this.ctx.createBuffer(2, rate * 6, rate)
    for (let ch = 0; ch < 2; ch++) {
      const pcm = out.getChannelData(ch)
      let a = 0,
        b = 0
      for (let i = 0; i < pcm.length; i++) {
        a += (this.rng.range(-1, 1) - a) * (water ? 0.19 : 0.037)
        b += (a - b) * 0.021
        pcm[i] = (water ? (a - b) * 0.26 : b * 0.91) * (0.86 + 0.14 * Math.sin(((TAU * i) / pcm.length) * 3))
      }
    }
    return out
  }
  impulse() {
    const rate = this.ctx.sampleRate
    const out = this.ctx.createBuffer(2, Math.floor(rate * 2.86), rate)
    for (let ch = 0; ch < 2; ch++) {
      const pcm = out.getChannelData(ch)
      let a = 0
      for (let i = 0; i < pcm.length; i++) {
        const t = i / rate
        a += (this.rng.range(-1, 1) - a) * 0.49
        pcm[i] = a * Math.exp(-2.35 * t) * Math.min(1, Math.max(0, (t - 0.016) * 81))
      }
      for (const t of [0.027, 0.039, 0.058, 0.107, 0.193])
        pcm[Math.floor(rate * (t + ch * 0.0024))] += 3.5 * Math.exp(-t * 8)
    }
    return out
  }
}
