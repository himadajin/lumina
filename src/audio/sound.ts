import { biomes, type EventId, type Zone } from '../game/content'
import { clamp, Random } from '../game/math'
import type { Options } from '../game/profile'
import type { Run } from '../game/run'
import type { Signals } from '../game/signals'
import { HALF_X } from '../game/space'
import { Score, note } from './score'
import { Timbres, type Voice } from './timbres'

type Bus = 'music' | 'fx'

class Mixer {
  private master: GainNode
  private music: GainNode
  private fx: GainNode
  private feel: GainNode
  private wind: GainNode
  private water: GainNode
  private beam: GainNode
  private lit = false
  private wet: ConvolverNode
  private bank: Timbres
  private voiceCount = 0
  private rng = new Random(116)
  readonly score: Score
  readonly meter: AnalyserNode
  constructor(
    readonly ctx: AudioContext,
    options: Options,
  ) {
    this.bank = new Timbres(ctx)
    this.master = ctx.createGain()
    this.music = ctx.createGain()
    this.fx = ctx.createGain()
    this.feel = ctx.createGain()
    this.wet = ctx.createConvolver()
    this.wet.buffer = this.bank.impulse()
    const reverb = ctx.createGain()
    reverb.gain.value = 0.38
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 5500
    this.wet.connect(lowpass).connect(reverb).connect(this.master)
    this.music.connect(this.feel)
    this.feel.connect(this.wet)
    this.feel.connect(this.master)
    this.fx.connect(this.wet)
    this.fx.connect(this.master)
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -19
    comp.ratio.value = 5
    comp.attack.value = 0.003
    comp.release.value = 0.24
    comp.knee.value = 13
    this.meter = ctx.createAnalyser()
    this.meter.fftSize = 1024
    this.master.connect(comp).connect(this.meter).connect(ctx.destination)
    this.master.gain.value = this.fx.gain.value = this.music.gain.value = 0
    this.configure(options)
    const bed = (v: Voice, vol: number, bus: Bus = 'music') => {
      const loop = ctx.createBufferSource(),
        g = ctx.createGain()
      loop.buffer = this.bank.banks[v][0]
      loop.loop = true
      loop.connect(g).connect(this[bus])
      g.gain.value = vol
      loop.start()
      return g
    }
    this.beam = bed('beam', 0, 'fx')
    this.wind = bed('air', 0.08)
    this.water = bed('stream', 0.1)
    this.score = new Score({
      pad: (...args) => this.pad(...args),
      key: (hz, gain, pan, when) => this.play('keys', hz, gain, pan, when, 'music'),
    })
  }
  configure(o: Options) {
    const now = this.ctx.currentTime
    for (const [bus, volume] of [
      [this.music, o.bgm],
      [this.fx, o.effects],
      [this.master, o.master],
    ] as const) {
      bus.gain.cancelScheduledValues(now)
      bus.gain.setTargetAtTime(Math.pow(volume, 1.55), now, 0.027)
    }
  }
  cast(held: boolean) {
    if (this.lit === held) return
    this.lit = held
    this.beam.gain.setTargetAtTime(held ? 0.164 : 0, this.ctx.currentTime, held ? 0.072 : 0.042)
  }
  ambience(zone: Zone, active: boolean, quiet: boolean) {
    const now = this.ctx.currentTime
    this.feel.gain.setTargetAtTime(quiet ? 0.025 : active ? 1 : 0.52, now, quiet ? 0.073 : 0.42)
    this.water.gain.setTargetAtTime([0.143, 0.041, 0.075, 0.034, 0.11, 0.008][zone], now, 0.7)
    this.wind.gain.setTargetAtTime([0.072, 0.088, 0.136, 0.18, 0.053, 0.081][zone], now, 0.68)
  }
  private pad(hz: number, duration: number, gain: number, pan: number, when: number) {
    const ctx = this.ctx,
      amp = ctx.createGain(),
      position = ctx.createStereoPanner()
    position.pan.value = pan
    amp.gain.setValueAtTime(0.00001, when)
    amp.gain.linearRampToValueAtTime(gain, when + duration * 0.22)
    amp.gain.linearRampToValueAtTime(gain * 0.71, when + duration * 0.61)
    amp.gain.exponentialRampToValueAtTime(0.00001, when + duration)
    amp.connect(position).connect(this.music)
    for (const detune of [-3.1, 3.1]) {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = hz
      osc.detune.value = detune
      osc.connect(amp)
      osc.start(when)
      osc.stop(when + duration + 0.01)
    }
  }
  play(key: Voice, hz: number, gain: number, pan = 0, when = this.ctx.currentTime, bus: Bus = 'fx') {
    if (this.voiceCount >= 52 && key !== 'crown') return
    const source = this.ctx.createBufferSource(),
      amp = this.ctx.createGain(),
      position = this.ctx.createStereoPanner()
    source.buffer = this.rng.pick(this.bank.banks[key])
    source.playbackRate.value = clamp(this.bank.pitch(key, hz), 0.37, 2.75)
    position.pan.value = clamp(pan, -0.93, 0.93)
    amp.gain.value = gain
    source.connect(amp).connect(position).connect(this[bus])
    this.voiceCount++
    source.onended = () => {
      this.voiceCount--
    }
    source.start(when)
  }
}

export class Sound {
  mixer?: Mixer
  private rng = new Random(741)
  private lastHit = -1
  private lastGlass = -1
  private lastBell = -1
  private lastAmbience = -1
  private quietUntil = 0
  private tone = 0
  private chainTone = 0
  private zone: Zone = 0
  private nextStep = 0
  private breaks = 0
  private lastShower = -1
  private phrase = 0
  private count = 0
  private rare = 0
  private pitch = 0
  private pan = 0

  private transitionFailed(error: unknown) {
    // Firefox rejects a pending suspend when navigation detaches the document.
    // At that point there is no live audio graph left to suspend.
    if (error instanceof DOMException && error.name === 'InvalidStateError' && document.hidden) return
    console.warn('音声の状態を変更できませんでした。', error)
  }
  wake(options: Options) {
    if (!this.mixer && window.AudioContext) {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      this.mixer = new Mixer(ctx, options)
    }
    if (this.mixer?.ctx.state === 'suspended') void this.mixer.ctx.resume().catch(this.transitionFailed)
  }
  configure(options: Options) {
    this.mixer?.configure(options)
  }
  sleep() {
    if (this.mixer?.ctx.state === 'running') void this.mixer.ctx.suspend().catch(this.transitionFailed)
  }
  ui(chosen = false) {
    const mix = this.mixer
    if (!mix) return
    const root = biomes[this.zone].root
    mix.play('keys', note(root, chosen ? 8 : 5), 0.153, 0)
    if (chosen) mix.play('pearl', note(root, 10), 0.096, 0.16, mix.ctx.currentTime + 0.068)
  }
  private chord(offset: number, large = false) {
    const m = this.mixer
    if (!m) return
    const base = biomes[this.zone].root
    const now = m.ctx.currentTime
    for (const [i, n] of [0, 2, 4, 7, 9].entries())
      m.play(
        'keys',
        note(base, n + offset),
        large ? 0.195 : 0.122,
        (i - 2) * 0.2,
        now + i * (large ? 0.114 : 0.074),
      )
  }
  private event(id: EventId) {
    const m = this.mixer
    if (!m) return
    const t = m.ctx.currentTime
    if (id === 'resonance') {
      this.quietUntil = t + 0.68
      m.ambience(this.zone, true, true)
      m.play('crown', note(biomes[this.zone].root, 0), 0.42, 0, t + 0.66)
      for (let i = 0; i < 11; i++)
        m.play(
          'pearl',
          note(biomes[this.zone].root, 2 + i),
          0.11,
          Math.sin(i * 2) * 0.57,
          t + 0.68 + i * 0.116,
        )
    } else this.chord(id === 'geode' ? 3 : 1, id === 'star')
  }
  readonly signals: Signals = {
    hit: (p, _n, final) => {
      const m = this.mixer
      if (!m || m.ctx.currentTime - this.lastHit < 0.147) return
      this.lastHit = m.ctx.currentTime
      m.play(
        'tap',
        note(biomes[this.zone].root, final ? 11 : 8 + this.rng.int(3)),
        final ? 0.143 : 0.071,
        p.x / HALF_X,
      )
    },
    break: (p, n, _o, chain, large) => {
      this.breaks++
      const size = n.relic ? 4 : large ? 3 : n.length > 1.02 ? 2 : 1
      if (size >= this.pitch) {
        this.pitch = size
        this.pan = p.x / HALF_X
      }
      this.chainTone = Math.min(4, Math.floor(Math.log2(1 + chain / 12)))
    },
    pickup: (_v, rare, count) => {
      this.count += count
      this.rare = Math.max(rare, this.rare)
    },
    level: () => this.chord(3),
    chosen: () => this.ui(true),
    clear: () => this.chord(0, true),
    event: (id) => this.event(id),
  }
  update(r: Run | undefined, active: boolean) {
    const m = this.mixer
    if (!m || m.ctx.state !== 'running') return
    const t = m.ctx.currentTime,
      quiet = t < this.quietUntil
    this.zone = r?.zone ?? 0
    const root = biomes[this.zone].root
    if (t - this.lastAmbience > 0.24) {
      m.ambience(this.zone, active || !r, quiet)
      this.lastAmbience = t
    }
    if (!quiet) m.score.tick(t, this.zone, r?.active?.id, !!r && !active)
    m.cast(!!r?.held && active && !quiet)
    if (!active || quiet) {
      this.breaks = this.pitch = this.rare = this.count = 0
      return
    }
    if (this.breaks && (this.pitch === 4 || t - this.lastGlass > 0.062 + this.chainTone * 0.016)) {
      const step = Math.min(3, this.chainTone) + this.rng.int(3)
      const key = (['chip', 'chip', 'glass', 'weight', 'crown'] as const)[this.pitch]
      const degree = [5, 8, 5, 0, -3][this.pitch] + (this.pitch >= 3 ? Math.floor(step * 0.52) : step)
      const level = [0.17, 0.197, 0.224, 0.291, 0.52][this.pitch] / (1 + this.chainTone * 0.095)
      m.play(key, note(root, degree), level, this.pan)
      if (this.pitch >= 2 && (this.pitch === 4 || t - this.lastShower > 0.16 + this.chainTone * 0.027)) {
        const scale = this.pitch >= 3 ? 0.77 : 1.04
        m.play(
          'shatter',
          scale * this.rng.range(0.81, 1.16),
          this.pitch === 4 ? 0.41 : 0.228,
          this.pan * 0.71,
          t + 0.005,
        )
        this.lastShower = t
      }
      if (this.breaks > 4) m.play('chip', note(root, degree + 4), 0.103, -this.pan, t + 0.031)
      this.lastGlass = t
      this.breaks = this.pitch = 0
    }
    if (this.count && t - this.lastBell > 0.103) {
      if (t - this.lastBell > 0.43) this.tone = 0
      const arps = [
        [5, 7, 8, 10, 12, 9],
        [3, 5, 7, 8, 10],
        [7, 9, 10, 12, 8, 10, 13],
        [5, 8, 9, 12, 10],
      ]
      const row = arps[this.phrase]
      const index = row[this.tone++]
      const vol = (this.rare ? 0.114 : 0.087) * this.rng.range(0.67, 1.17)
      const breathe = this.tone >= row.length
      if (breathe) {
        this.tone = 0
        this.phrase = (this.phrase + 1 + this.rng.int(2)) % arps.length
      }
      m.play(this.rare ? 'pearl' : 'collect', note(root, index), vol, ((r?.aim.x ?? 0) / HALF_X) * 0.76)
      if (this.count >= 18 && this.tone % 3 === 0)
        m.play('collect', note(root, index - 3), 0.067, -0.28, t + 0.035)
      this.count = this.rare = 0
      this.lastBell = t + (breathe ? 0.17 : this.rng.range(-0.023, 0.018))
    }
    if (t > this.nextStep) {
      const glass = this.zone === 3 || this.zone === 0
      m.play(
        glass ? 'pearl' : 'keys',
        note(root, this.rng.int(5) + 6),
        0.033,
        this.rng.range(-0.73, 0.73),
        t,
        'music',
      )
      this.nextStep = t + this.rng.range(1.5, 4.6)
    }
  }
}
