import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const base = process.env.LUMINA_URL || 'http://127.0.0.1:5173/'
const dir = resolve('output/playwright', process.argv[2] || 'verify')
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = [],
  warnings = [],
  samples = []
const state = (p) => p.evaluate(() => window.LUMINA.state())
const sleep = (p, n) => p.waitForTimeout(n)
const snap = async (p, name) => {
  await p.screenshot({ path: resolve(dir, name + '.png') })
}
const setup = async (viewport = { width: 1440, height: 900 }, touch = false) => {
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 3 : 1,
  })
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text())
    }
    if (m.type() === 'warning') warnings.push(m.text())
  })
  await page.goto(base + '?debug')
  await page.waitForFunction(() => !!window.LUMINA)
  await page.evaluate(() => document.fonts.ready)
  return page
}
const scenario = async (p, opt) => {
  const info = await p.evaluate((opt) => window.LUMINA.scenario(opt), opt)
  await sleep(p, 380)
  return info
}
const sample = async (page, label, count = 120) => {
  const sample = await page.evaluate(async (count) => {
    const t = performance.now(),
      times = []
    let last = t,
      peakQueue = 0,
      peakLights = 0,
      peakRms = 0,
      peakSample = 0
    const data = new Float32Array(1024)
    for (let i = 0; i < count; i++) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      times.push(now - last)
      last = now
      const r = window.lumina.run
      peakQueue = Math.max(peakQueue, r?.combat.queue.heap.length || 0)
      peakLights = Math.max(peakLights, r?.loot.motes.length || 0)
      const meter = window.lumina.audio.mixer?.meter
      if (meter) {
        meter.getFloatTimeDomainData(data)
        let sq = 0
        for (const x of data) {
          sq += x * x
          peakSample = Math.max(peakSample, Math.abs(x))
        }
        peakRms = Math.max(peakRms, Math.sqrt(sq / data.length))
      }
    }
    times.sort((a, b) => a - b)
    return {
      fps: +((1000 * count) / (last - t)).toFixed(1),
      p95ms: +times[Math.floor(count * 0.95)].toFixed(2),
      maxms: +times.at(-1).toFixed(2),
      peakRms: +peakRms.toFixed(4),
      peakSample: +peakSample.toFixed(4),
      peakQueue,
      peakLights,
    }
  }, count)
  const r = await state(page)
  samples.push({ label, ...r, ...sample })
  console.log(label, sample, 'mode', r.mode, 'broken', r.broken)
  return sample
}
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click({ timeout: 5000 })
const chosen = async (p) => {
  await sleep(p, 260)
  await p.locator('[data-skill]').first().click()
  assert.equal((await state(p)).mode, 'play')
}

try {
  const p = await setup()
  const gpu = await p.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    const d = gl.getExtension('WEBGL_debug_renderer_info')
    return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  })
  console.log('WebGL', gpu)
  await sleep(p, 400)
  await snap(p, '01-title')
  await sample(p, 'title', 90)
  await p.keyboard.press('ArrowDown')
  assert.equal(await p.locator('.menu-item.chosen').innerText(), 'CONFIG')
  await p.keyboard.press('Enter')
  assert.equal((await state(p)).mode, 'menu')
  await sleep(p, 330)
  await snap(p, '02-config')
  await click(p, '中')
  const master = p.locator('input[data-setting="master"]')
  await master.focus()
  await master.press('ArrowLeft')
  const vol = await master.inputValue()
  for (const key of ['stats', 'reduce']) await p.locator(`[data-setting="${key}"]`).check()
  for (const key of ['resolution', 'particles', 'shake', 'bloom', 'bgm', 'effects']) {
    await p.locator(`[data-setting="${key}"]`).press('Home')
  }
  await click(p, 'タイトルへ戻る')
  await p.reload()
  await p.waitForFunction(() => !!window.LUMINA)
  await click(p, 'CONFIG')
  assert.equal(await master.inputValue(), vol)
  assert.equal(await button(p, '中').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await p.evaluate(() => lumina.profile.options), {
    master: Number(vol) / 100,
    bgm: 0,
    effects: 0,
    quality: 1,
    resolution: 0.5,
    particles: 0.2,
    bloom: 0,
    shake: 0,
    reduce: true,
    stats: true,
  })
  await click(p, '設定を初期値に戻す')
  await click(p, 'タイトルへ戻る')
  await click(p, 'START')
  await p.mouse.move(718, 426)
  await sleep(p, 460)
  await snap(p, '03-opening')
  await p.mouse.down()
  await sleep(p, 90)
  await snap(p, '04-hit')
  await sleep(p, 590)
  await snap(p, '05-break')
  await p.mouse.up()
  const audio = await sample(p, 'early', 120)
  assert.ok(audio.peakSample > 0, 'audio silent')
  assert.ok((await state(p)).broken > 0)
  if ((await state(p)).mode === 'offer') await chosen(p)
  await p.keyboard.press('Escape')
  assert.equal((await state(p)).mode, 'menu')
  await sleep(p, 280)
  await snap(p, '06-pause')
  await click(p, '保存してタイトルへ')
  assert.equal((await state(p)).mode, 'title')
  await snap(p, '07-continue')
  await click(p, 'CONTINUE')
  assert.equal((await state(p)).mode, 'play')
  const start = await scenario(p, { seed: 12265 })
  console.log('generated', start)
  await p.mouse.move(715, 411)
  await p.mouse.down()
  await p.waitForFunction(() => LUMINA.state().broken > 0, {}, { timeout: 6000 })
  await sleep(p, 630)
  await snap(p, '08-payout')
  await p.mouse.up()
  await sleep(p, 1200)
  if ((await state(p)).mode === 'offer') await chosen(p)
  const before = await state(p)
  assert.ok(before.light + before.pending > 0)
  await p.reload()
  await p.waitForFunction(() => !!window.LUMINA)
  await click(p, 'CONTINUE')
  const after = await state(p)
  assert.equal(before.broken, after.broken)
  assert.equal(before.seed, after.seed)
  assert.equal(before.light + before.pending, after.light + after.pending)
  await p.evaluate(() => window.LUMINA.offer())
  const pauseTime = (await state(p)).time
  await sleep(p, 550)
  assert.equal((await state(p)).time, pauseTime)
  await snap(p, '09-choice')
  await chosen(p)
  assert.ok(Object.keys((await state(p)).build).length)
  await scenario(p, { seed: 12265, zoom: 2.15 })
  await snap(p, '10-detail')
  for (let i = 0; i < 6; i++) {
    await scenario(p, { seed: 12265, zone: i })
    await snap(p, 'zone-' + i)
  }
  await scenario(p, { seed: 1977, build: 'mid', zone: 2 })
  await p.mouse.move(461, 432)
  await p.mouse.down()
  await sleep(p, 910)
  await snap(p, '11-mid')
  await sample(p, 'mid', 150)
  await p.mouse.up()
  await scenario(p, { seed: 82, build: 'blast', zone: 1 })
  await p.mouse.move(810, 527)
  await p.mouse.down()
  await sleep(p, 590)
  await snap(p, '12-chain')
  await p.mouse.up()
  await sample(p, 'chain', 110)
  for (const event of ['tide', 'aurora', 'rain', 'star', 'resonance']) {
    await scenario(p, { seed: 12265, build: 'start', level: 27, event })
    await sleep(p, event === 'resonance' ? 1080 : 380)
    await snap(p, 'event-' + event)
    if (event === 'resonance') {
      await sleep(p, 1640)
      await snap(p, 'event-cavern')
      const s = await state(p)
      assert.ok(s.broken > 1500)
      console.log('resonance broken', s.broken)
    }
  }
  await scenario(p, { seed: 4, level: 24, relic: 'geode' })
  await snap(p, '13-geode')
  await p.mouse.move(720, 450)
  await p.mouse.down()
  await p.waitForFunction(() => LUMINA.state().event === 'geode', undefined, { timeout: 6500 })
  await p.mouse.up()
  await sleep(p, 300)
  await snap(p, '14-gold')
  await scenario(p, { seed: 4, zone: 5, build: 'late' })
  await p.mouse.move(720, 450)
  await p.mouse.down()
  await sleep(p, 360)
  await snap(p, '15-late')
  await sample(p, 'late', 180)
  await p.mouse.up()
  await scenario(p, { seed: 778, final: true, build: 'optics', level: 39 })
  await snap(p, '16-core')
  await p.evaluate(() => LUMINA.core())
  await p.mouse.move(720, 450)
  await p.mouse.down()
  await p.waitForFunction(() => LUMINA.state().mode === 'victory', undefined, { timeout: 7000 })
  await p.mouse.up()
  await sleep(p, 280)
  await snap(p, '17-won')
  await click(p, '無限に掘り進む')
  await sleep(p, 1770)
  assert.ok((await state(p)).layer >= 300)
  await snap(p, '18-endless')
  await p.keyboard.press('Escape')
  await click(p, '探索を終える')
  await click(p, '地上へ帰る')
  await sleep(p, 420)
  await snap(p, '19-return')
  await p.evaluate(() => LUMINA.surface(7))
  await sleep(p, 420)
  await snap(p, '20-tree')
  await p.locator('[data-gift="power"]').click()
  await click(p, '結晶図鑑')
  await sleep(p, 330)
  await snap(p, '21-collection')
  const count = await p.locator('[data-specimen]').count()
  assert.ok(count >= 2)
  await p.locator('[data-specimen]').first().click()
  await sleep(p, 270)
  assert.equal((await state(p)).mode, 'specimen')
  const specimen = await p.locator('.exhibit h2').innerText()
  await p.mouse.move(721, 470)
  await p.mouse.down()
  await p.mouse.move(958, 469, { steps: 7 })
  await p.mouse.up()
  await snap(p, '21a-gem')
  await click(p, '次の結晶')
  assert.notEqual(await p.locator('.exhibit h2').innerText(), specimen)
  await click(p, '前の結晶')
  assert.equal(await p.locator('.exhibit h2').innerText(), specimen)
  await p.keyboard.press('Escape')
  assert.equal((await state(p)).mode, 'menu')
  await click(p, '記録')
  await sleep(p, 330)
  await snap(p, '22-records')
  await click(p, 'タイトルへ戻る')
  await click(p, 'START')
  assert.equal(await p.evaluate(() => lumina.run.stats.power), 1.12)
  await p.close()

  const phone = await setup({ width: 390, height: 844 }, true)
  await sleep(phone, 470)
  await snap(phone, 'mobile-title')
  await click(phone, 'CONFIG')
  await sleep(phone, 350)
  await snap(phone, 'mobile-config')
  await click(phone, 'タイトルへ戻る')
  await click(phone, 'START')
  await scenario(phone, { seed: 12265 })
  await snap(phone, 'mobile-game')
  const session = await phone.context().newCDPSession(phone)
  const touch = async (type, x = 0, y = 0) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: ['touchEnd', 'touchCancel'].includes(type) ? [] : [{ x, y }],
    })
  await touch('touchStart', 195, 420)
  await sleep(phone, 950)
  await touch('touchMove', 225, 449)
  await sleep(phone, 980)
  await touch('touchEnd')
  const t = await state(phone)
  assert.ok(t.broken > 0)
  console.log('touch', t.broken)
  await phone.evaluate(() => LUMINA.offer())
  await sleep(phone, 280)
  await snap(phone, 'mobile-offer')
  await chosen(phone)
  await sample(phone, 'touch viewport', 90)
  await click(phone, '一時停止・設定')
  await click(phone, '結晶図鑑')
  await phone.locator('[data-specimen]').first().tap()
  assert.equal((await state(phone)).mode, 'specimen')
  await touch('touchStart', 137, 366)
  await touch('touchMove', 236, 490)
  await touch('touchEnd')
  await sleep(phone, 310)
  await snap(phone, 'mobile-gallery')
  await click(phone, '結晶図鑑に戻る')
  await click(phone, '探索を続ける')
  assert.equal((await state(phone)).mode, 'play')
  await scenario(phone, { seed: 9134, level: 30 })
  await touch('touchStart', 212, 432)
  await phone.waitForFunction(() => LUMINA.state().held)
  await touch('touchCancel')
  assert.equal((await state(phone)).held, false)
  const buffer = () => phone.evaluate(() => [lumina.canvas.width, lumina.canvas.height])
  const portrait = await buffer()
  assert.ok(portrait[0] > 390 && portrait[0] < portrait[1])
  const old = await state(phone)
  await phone.setViewportSize({ width: 844, height: 390 })
  await phone.waitForFunction(() => lumina.canvas.width > lumina.canvas.height)
  await touch('touchStart', 422, 195)
  await touch('touchMove', 528, 213)
  await phone.waitForFunction((count) => LUMINA.state().broken > count, old.broken)
  await touch('touchEnd')
  const rotated = await state(phone)
  assert.equal(rotated.seed, old.seed)
  assert.equal(rotated.held, false)
  samples.push({
    label: 'rotation',
    dpr: await phone.evaluate(() => devicePixelRatio),
    portrait,
    landscape: await buffer(),
    broken: rotated.broken,
  })
  await snap(phone, 'mobile-landscape')
  await phone.close()
  console.log('checks complete', errors, warnings.slice(0, 3))
  assert.deepEqual(errors, [])
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages()) {
      console.error(await state(p).catch(() => null))
      await snap(p, 'failure').catch(() => {})
    }
  throw e
} finally {
  await writeFile(resolve(dir, 'report.json'), JSON.stringify({ errors, warnings, samples }, null, 2))
  await browser.close()
}
