// A real-time, production-build playthrough. Only mouse input changes game state.
// Run against npm run preview or the self-contained file. No debug hook or clock adjustment.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile, appendFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const portable = process.argv[4] === 'file'
const url = portable
  ? new URL('../output/LUMINA.html', import.meta.url).href
  : process.env.LUMINA_URL || 'http://127.0.0.1:4173/'
const dir = resolve('output/playwright', process.argv[2] || 'playthrough')
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = [],
  warnings = []
const width = 1280,
  height = 800
const page = await browser.newPage({ viewport: { width, height } })
const strategy = process.argv[3] || 'optics'
const strategies = {
  wealth: [
    'harvest',
    'echo',
    'luck',
    'magnet',
    'sprite',
    'rain',
    'flock',
    'double',
    'area',
    'power',
    'spectrum',
    'haste',
    'blast',
    'through',
    'resonance',
  ],
  optics: [
    'sprite',
    'area',
    'double',
    'reflect',
    'spectrum',
    'flock',
    'rain',
    'power',
    'blast',
    'resonance',
    'haste',
    'halo',
    'shard',
    'focus',
  ],
  chain: [
    'blast',
    'cascade',
    'resonance',
    'shard',
    'through',
    'spectrum',
    'power',
    'area',
    'sprite',
    'flock',
    'rain',
    'reflect',
    'double',
    'halo',
    'haste',
  ],
  idle: [
    'sprite',
    'rain',
    'flock',
    'sun',
    'moon',
    'nova',
    'gravity',
    'power',
    'reflect',
    'spectrum',
    'double',
    'area',
    'blast',
    'resonance',
    'haste',
  ],
}
assert.ok(Object.hasOwn(strategies, strategy))
const prefer = strategies[strategy]
const chosen = new Set()
let automatic
const outbound = []
page.on('request', (request) => {
  if (portable && /^https?:/.test(request.url())) outbound.push(request.url())
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
  if (m.type() === 'warning') warnings.push(m.text())
})
const debugLog = (msg) => appendFile(resolve(dir, 'trace.jsonl'), JSON.stringify(msg) + '\n')
const shot = (name) => page.screenshot({ path: resolve(dir, name + '.jpg'), quality: 85 })
const cdp = await page.context().newCDPSession(page)
await cdp.send('Performance.enable')
try {
  await writeFile(resolve(dir, 'trace.jsonl'), '')
  await page.goto(url)
  assert.equal(await page.evaluate(() => typeof window.LUMINA), 'undefined')
  await page.getByRole('button', { name: 'START' }).click()
  const begin = Date.now()
  await page.evaluate(() => {
    const data = (window.renderTimes = [])
    const active = (window.activeTimes = [])
    const hud = document.querySelector('.hud')
    let playing = false
    let prev = performance.now()
    function measure(t) {
      if (t > prev) {
        data.push(t - prev)
        if (playing && !hud.hidden) active.push(t - prev)
      }
      playing = !hud.hidden
      prev = t
      requestAnimationFrame(measure)
    }
    requestAnimationFrame(measure)
  })
  let held = false,
    lastReport = 0,
    lastDepth = -1,
    stuckAt = 0,
    lastBiome = '',
    lastPick = 0,
    success = false
  let aimX = 640,
    aimY = 400,
    frame = 0
  while ((Date.now() - begin) / 1000 < 2700) {
    const t = (Date.now() - begin) / 1000
    const s = await page.evaluate(() => {
      const q = (id) => document.getElementById(id)?.textContent || ''
      return {
        actions: [...document.querySelectorAll('[data-skill]')].map((e) => e.dataset.skill),
        won: !!document.querySelector('.victory'),
        depth: Number(q('metres').replace(/[^0-9]/g, '')),
        zone: q('biome'),
        light: q('amount'),
        lv: q('level'),
        event: q('event'),
        pause: !!document.querySelector('.menu-panel'),
      }
    })
    if (s.won) {
      await page.mouse.up()
      await page.waitForTimeout(600)
      await shot('victory')
      const result = await page.locator('.victory').innerText()
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('lumina.v1')))
      const performanceStats = await page.evaluate(() => {
        const a = window.activeTimes
        const ms = a.reduce((sum, n) => sum + n, 0)
        a.sort((x, y) => x - y)
        return {
          frames: a.length,
          seconds: ms / 1000,
          fps: (1000 * a.length) / ms,
          p95: a[Math.floor(a.length * 0.95)],
          p99: a[Math.floor(a.length * 0.99)],
          max: a.at(-1),
          stallsOver100ms: a.filter((n) => n > 100).length,
        }
      })
      const info = {
        strategy,
        edition: portable ? 'portable' : 'preview',
        automatic,
        performanceStats,
        warnings,
        seconds: t,
        level: save.run.level,
        depth: save.run.depth,
        light: save.run.light,
        seed: save.run.seed,
        broken: save.run.broken,
        time: save.run.time,
        maxChain: save.run.record,
        build: save.run.build,
        evolutions: save.profile.evolutions,
        errors,
        result,
      }
      await writeFile(resolve(dir, 'complete.json'), JSON.stringify(info, null, 2))
      console.log('cleared', info)
      assert.equal(save.run.won, true)
      await page.getByRole('button', { name: '無限に掘り進む' }).click()
      await page.waitForTimeout(2400)
      await shot('beyond')
      assert.ok(
        await page
          .locator('#metres')
          .innerText()
          .then((s) => +s.replace(/[^0-9]/g, '') >= 6000),
      )
      await page.reload()
      await page.locator('[data-action=continue]').click()
      if (await page.locator('[data-skill]').count()) await page.locator('[data-skill]').first().click()
      await page.locator('[data-action=pause]').click()
      const continued = await page.evaluate(() => JSON.parse(localStorage.getItem('lumina.v1')))
      assert.equal(continued.run.endless, true)
      assert.equal(continued.run.seed, save.run.seed)
      assert.ok(continued.run.depth >= 6000)
      await page.locator('[data-tab=log]').click()
      const journal = page.locator('.journal')
      const unlocked = continued.profile.evolutions.toSorted()
      assert.deepEqual(
        await journal
          .locator('.active')
          .evaluateAll((entries) => entries.map((e) => e.dataset.evolution).sort()),
        unlocked,
      )
      await journal.evaluate((s) => s.scrollIntoView({ block: 'start' }))
      await page
        .locator('.menu-panel')
        .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => undefined))
      await shot('evolutions')
      await page.locator('[data-action=end]').click()
      await page.locator('[data-action=home]').click()
      const scene = await page.locator('[data-scene]').innerText()
      const progress = await page.locator('[data-scene-count]').innerText()
      const totalLight = await page.evaluate(
        () => JSON.parse(localStorage.getItem('lumina.v1')).profile.lifetime,
      )
      await page.waitForTimeout(500)
      await shot('return')
      assert.ok(scene.length > 0)
      if (totalLight >= 90_000_000) assert.equal(scene, '星を渡る精霊')
      else if (totalLight >= 24_000_000) assert.equal(scene, '月光の睡蓮')
      await page.locator('[data-action=earlier]').click()
      const previousScene = await page.locator('[data-scene]').innerText()
      assert.notEqual(previousScene, scene)
      await page.locator('[data-action=later]').click()
      assert.equal(await page.locator('[data-scene]').innerText(), scene)
      await page.locator('[data-action=watch]').click()
      await page.waitForTimeout(650)
      await shot('panorama')
      await page.mouse.click(640, 400)
      assert.equal(await page.locator('[data-scene]').innerText(), scene)
      await page.locator('[data-gift=power]').click()
      await page.reload()
      await page.locator('[data-action=start]').click()
      await page.locator('[data-action=pause]').click()
      await page.locator('[data-tab=log]').click()
      assert.equal(await journal.locator('.active').count(), 0)
      assert.equal(await journal.locator('.known').count(), unlocked.length)
      const next = await page.evaluate(() => JSON.parse(localStorage.getItem('lumina.v1')))
      assert.equal(next.run.level, 1)
      assert.equal(next.run.gifts.power, 1)
      assert.equal(next.profile.wins, 1)
      assert.deepEqual(next.profile.evolutions.toSorted(), unlocked)
      info.postClear = {
        resumedDepth: continued.run.depth,
        surface: { scene, progress, previousScene, totalLight },
        unlocked,
        nextLevel: next.run.level,
        gifts: next.run.gifts,
      }
      assert.equal(next.profile.lifetime, totalLight)
      await writeFile(resolve(dir, 'complete.json'), JSON.stringify(info, null, 2))
      console.log('Endless, reload, journal and next expedition passed', info.postClear)
      assert.deepEqual(errors, [])
      assert.deepEqual(outbound, [])
      if (strategy === 'idle') assert.ok(automatic?.end?.depth > automatic?.start.depth)
      success = true
      break
    }
    if (s.actions.length) {
      if (held) await page.mouse.up()
      held = false
      assert.equal(s.actions.length, 3)
      const key = prefer.find((k) => s.actions.includes(k)) || s.actions[0]
      await page.waitForTimeout(3100)
      if (!lastPick) await shot('first-offer')
      await page.locator('[data-skill="' + key + '"]').click()
      chosen.add(key)
      lastPick++
      await debugLog({ sec: t, options: s.actions, choice: key })
      continue
    }
    if (s.pause) throw Error('Unexpected pause')
    if (s.zone !== lastBiome) {
      lastBiome = s.zone
      await shot('zone-' + s.depth)
    }
    if (s.depth !== lastDepth) {
      lastDepth = s.depth
      stuckAt = t
    }
    if (t - lastReport >= 25 || !lastReport) {
      const metrics = await cdp.send('Performance.getMetrics')
      const mem = Math.round(metrics.metrics.find((m) => m.name === 'JSHeapUsedSize').value / 1048576)
      const perf = await page.evaluate(() => {
        const a = window.renderTimes.splice(0)
        const fps = (1000 * a.length) / a.reduce((v, n) => v + n, 0)
        a.sort((x, y) => x - y)
        return { fps: +fps.toFixed(2), p95: a[Math.floor(0.95 * a.length)], max: a.at(-1) }
      })
      const entry = {
        sec: Math.round(t),
        depth: s.depth,
        zone: s.zone,
        level: s.lv,
        light: s.light,
        event: s.event,
        mem,
        ...perf,
      }
      console.log(JSON.stringify(entry))
      await debugLog(entry)
      lastReport = t
    }
    // The automation check uses normal level-up decisions, with no aiming
    // or firing for a full minute. Store the readings visible on the HUD.
    if (
      strategy === 'idle' &&
      !automatic &&
      s.depth >= 1500 &&
      ['sprite', 'rain', 'moon', 'sun'].some((key) => chosen.has(key))
    ) {
      if (held) await page.mouse.up()
      held = false
      automatic = { released: t, skills: [...chosen] }
      await debugLog({ manualBeam: 'released', ...automatic })
    }
    if (automatic && !automatic.end) {
      const reading = { seconds: t, depth: s.depth, light: s.light, level: s.lv }
      // Let the last manual beams and delayed strikes settle before measuring.
      if (!automatic.start && t - automatic.released >= 4) {
        automatic.start = reading
        await shot('automatic-start')
      }
      if (!automatic.start || t - automatic.start.seconds < 60) {
        await page.waitForTimeout(110)
        continue
      }
      automatic.end = reading
      await shot('automatic-end')
      await debugLog({ manualBeam: 'resumed', ...automatic })
    }
    const centre = (t - stuckAt > 5.1 && (t - stuckAt) % 9 > 4) || s.depth >= 5990
    if (!centre) {
      const a = t * 0.85
      aimX = width * (0.5 + 0.34 * Math.sin(a) * Math.cos(t * 0.23))
      aimY = height * (0.51 + 0.31 * Math.sin(t * 0.59))
    } else {
      aimX = width * 0.5
      aimY = height * 0.5
    }
    await page.mouse.move(aimX, aimY)
    if (!held) {
      await page.mouse.down()
      held = true
    }
    if (++frame % 1500 === 0) await shot('progress-' + s.depth)
    await page.waitForTimeout(82)
    if (errors.length > 0) throw Error(errors.join('\n'))
  }
  assert.ok(success, 'Did not clear in 45 minutes')
} catch (e) {
  await shot('error').catch(() => {})
  throw e
} finally {
  await browser.close()
}
