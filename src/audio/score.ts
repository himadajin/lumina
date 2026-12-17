import { Random } from '../game/math'
import { biomes, type EventId, type Zone } from '../game/content'
import { frequency } from './timbres'

const scale = [0, 2, 4, 7, 9]
export const note = (root: number, index: number) =>
  frequency(root + scale[((index % 5) + 5) % 5] + Math.floor(index / 5) * 12)
const roots = [0, -2, -4, -1, -3, -2, -4, -1]
const melody = [0, 2, 4, 7, 6, 4, 2, 1, 0, 4, 3, 1, 6, 4, 3, 2]
interface Instrument {
  pad: (hz: number, duration: number, amplitude: number, pan: number, when: number) => void
  key: (hz: number, amplitude: number, pan: number, when: number) => void
}

export class Score {
  private next = 0
  private beat = 0
  private rng = new Random(58883)
  private zone: Zone = 0
  private event?: EventId
  constructor(private synth: Instrument) {}
  tick(now: number, zone: Zone, event?: EventId, paused = false) {
    if (this.zone !== zone || this.event !== event) {
      this.next = now + 0.06
      this.beat = 0
      this.zone = zone
      this.event = event
    }
    if (this.next < now - 0.24) this.next = now + 0.035
    while (this.next < now + 0.16) {
      const n = this.beat,
        bar = Math.floor(n / 16)
      const beat = n % 16
      const root = biomes[zone].root
      const gr = roots[bar % roots.length]
      const offset = event === 'star' ? 2 : event === 'aurora' ? 1 : 0
      const energized = !!event && !paused
      const eighth = energized ? 0.287 : [0.48, 0.417, 0.514, 0.443, 0.372, 0.542][zone]
      if (!beat) {
        const chord = [gr - 5, gr, gr + 2, gr + 4, gr + 6]
        for (let j = 0; j < chord.length; j++) {
          this.synth.pad(
            note(root, chord[j]),
            eighth * 21,
            [0.078, 0.082, 0.057, 0.038, 0.025][j],
            (j % 2 ? 1 : -1) * 0.16 * j,
            this.next + j * 0.037,
          )
        }
      }
      if (energized) {
        const seq =
          event === 'tide'
            ? [0, 2, 4, 5, 7, 4, 2, 4]
            : event === 'rain'
              ? [7, 5, 3, 4, 2, 3, 1, 2]
              : [0, 4, 2, 6, 4, 9, 7, 6]
        const degree = gr + seq[beat % 8] + offset
        this.synth.key(
          note(root, degree + 3),
          beat % 4 === 0 ? 0.106 : 0.056,
          Math.sin(n * 0.84) * 0.68,
          this.next,
        )
        if (beat % 4 === 0) this.synth.key(note(root, gr - 3), 0.14, 0, this.next)
      } else if ((beat % 4 === 0 || beat === 7 || beat === 14) && this.rng.next() > (paused ? 0.63 : 0.29)) {
        const degree = melody[(bar * 3 + Math.floor(beat / 2) + zone * 2) % melody.length]
        this.synth.key(
          note(root, degree + 3),
          this.rng.range(0.046, 0.104),
          this.rng.range(-0.75, 0.75),
          this.next,
        )
        if (beat === 0 && this.rng.next() < 0.51)
          this.synth.key(note(root, degree + 5), 0.041, 0.37, this.next + 0.18)
      }
      this.beat++
      this.next += eighth
    }
  }
}
