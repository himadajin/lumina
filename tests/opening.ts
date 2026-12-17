// Repeat a stationary hold and two mouse gestures on the same 500 new caves.
import { mkdirSync, writeFileSync } from 'node:fs'
import { emptyProfile } from '../src/game/profile'
import { Run, STEP } from '../src/game/run'
import { HALF_X, HALF_Y } from '../src/game/space'

const samples = 500
const results = []
for (const gesture of ['sweep', 'hold', 'slow']) {
  const frames: number[] = []
  const broken: number[] = []
  for (let seed = 0; seed < samples; seed++) {
    const r = new Run(seed, emptyProfile())
    r.press(0, 0)
    let first = 0
    for (let i = 0; i < 102; i++) {
      if (gesture === 'sweep') {
        // A 1280 x 720 viewport with a pointer sample every 85 ms.
        const n = Math.floor(i / 5.1)
        r.aim.x = (Math.sin(n * 0.52) * 110 * HALF_X) / 640
        r.aim.y = (-(1 + Math.sin(n * 0.21) * 85) * HALF_Y) / 360
      } else if (gesture === 'slow') {
        r.aim.x = Math.sin(i * STEP * 1.7) * 2.15
        r.aim.y = Math.cos(i * STEP * 1.4) * 1.2
      }
      r.tick()
      if (!first && r.broken) first = i + 1
    }
    if (first) frames.push(first)
    broken.push(r.broken)
  }
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? null
  results.push({
    gesture,
    samples,
    frames: 102,
    seconds: 102 * STEP,
    noBreak: samples - frames.length,
    medianFramesAmongHits: median(frames),
    medianBroken: median(broken),
  })
}
console.table(results)
mkdirSync('output/playwright/opening', { recursive: true })
writeFileSync('output/playwright/opening/report.json', JSON.stringify(results, null, 2))
