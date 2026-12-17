import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const base = process.env.LUMINA_URL || 'http://127.0.0.1:5173/'
const dir = resolve('output/playwright', process.argv[2] || 'stress')
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = [],
  results = [],
  heap = []
const seed = 12265
const sample = async (p, label, seconds) => {
  const result = await p.evaluate(async (seconds) => {
    const r = lumina.view.renderer
    const frameTimes = [],
      calls = [],
      triangles = [],
      scales = []
    let start = 0,
      last = 0,
      lights = 0,
      attacks = 0,
      maxSave = 0
    r.info.autoReset = false
    for (;;) {
      const now = await new Promise(requestAnimationFrame)
      if (last > 0 && now > last) {
        frameTimes.push(now - last)
        calls.push(r.info.render.calls)
        triangles.push(r.info.render.triangles)
        scales.push(lumina.view.resolution.scale)
        const run = lumina.run
        if (run) {
          attacks = Math.max(attacks, run.combat.queue.heap.length)
          lights = Math.max(lights, run.loot.motes.length)
        }
        if (frameTimes.length % 60 === 0)
          maxSave = Math.max(maxSave, localStorage.getItem('lumina.dev.v1')?.length || 0)
      } else start = now
      r.info.reset()
      last = now
      if (now - start >= seconds * 1000) break
    }
    r.info.autoReset = true
    frameTimes.sort((a, b) => a - b)
    const percentile = (q) => +frameTimes[Math.floor(q * frameTimes.length)].toFixed(2)
    return {
      seconds: (last - start) / 1000,
      frames: frameTimes.length,
      fps: +((frameTimes.length / (last - start)) * 1000).toFixed(2),
      p95: percentile(0.95),
      p99: percentile(0.99),
      max: +frameTimes.at(-1).toFixed(2),
      maxCalls: Math.max(...calls),
      maxTriangles: Math.max(...triangles),
      scale: [scales[0], Math.min(...scales), scales.at(-1)],
      buffer: [lumina.canvas.width, lumina.canvas.height],
      lights,
      attacks,
      maxSave,
      state: LUMINA.state(),
    }
  }, seconds)
  results.push({ label, ...result })
  console.log(label, {
    fps: result.fps,
    p95: result.p95,
    calls: result.maxCalls,
    triangles: result.maxTriangles,
    scale: result.scale,
    lights: result.lights,
    attacks: result.attacks,
    broken: result.state.broken,
  })
  await p.screenshot({ path: resolve(dir, label + '.jpg'), quality: 86 })
  return result
}
try {
  const p = await browser.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Performance.enable')
  const memory = async (round) => {
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    const m = (type) => metrics.find((x) => x.name === type)?.value || 0
    const state = await p.evaluate(() => LUMINA.state())
    const log = {
      round,
      heapMB: +(m('JSHeapUsedSize') / 1048576).toFixed(2),
      nodes: m('Nodes'),
      listeners: m('JSEventListeners'),
      geometries: state.geometries,
      textures: state.textures,
      programs: state.programs,
    }
    heap.push(log)
    console.log('post GC', log)
  }
  const scene = (opt) => p.evaluate((opts) => LUMINA.scenario(opts), { seed, ...opt })
  await p.goto(base + '?debug')
  await p.waitForFunction(() => window.LUMINA)
  await p.waitForTimeout(900)
  await sample(p, 'retina-title', 4)
  const initial = await scene({ zone: 0, level: 25 })
  console.log('retina initial', initial)
  await p.mouse.move(766, 485)
  await p.mouse.down()
  await sample(p, 'retina-early', 7)
  await p.mouse.up()
  await scene({ zone: 5, level: 50, build: 'late' })
  await p.mouse.down()
  const late = await sample(p, 'retina-late', 12)
  await p.mouse.up()
  assert.ok(late.state.broken > 5000)
  const dense = await scene({ zone: 3, density: 1.82, level: 56 })
  console.log('stress initial', dense)
  assert.ok(dense.crystals > 20000)
  results.push({ label: 'generated', initial, dense })
  await sample(p, 'dense-wall', 6)
  await scene({ zone: 3, density: 1.82, level: 56, build: 'late' })
  await p.mouse.down()
  const crush = await sample(p, 'dense-active', 13)
  await p.mouse.up()
  assert.ok(crush.state.broken > 10000)
  assert.ok(crush.lights <= 2600 && crush.attacks <= 3072)
  await p.setViewportSize({ width: 912, height: 580 })
  for (let round = 0; round < 5; round++) {
    for (let zone = 0; zone < 6; zone++) {
      await scene({ zone, build: 'blast', level: 48, seed: 100 * round + zone })
      await p.mouse.move(422, 284)
      await p.mouse.down()
      await p.waitForTimeout(195)
      await p.mouse.up()
    }
    await scene({ zone: 0 })
    await p.waitForTimeout(230)
    await memory((round + 1) * 6)
  }
  assert.ok(heap.at(-1).geometries <= heap[0].geometries + 5)
  assert.ok(heap.at(-1).textures <= heap[0].textures + 2)
  assert.ok(heap.at(-1).heapMB <= heap[0].heapMB + 6)
  assert.deepEqual(errors, [])
} finally {
  await writeFile(resolve(dir, 'report.json'), JSON.stringify({ errors, results, heap }, null, 2))
  await browser.close()
}
