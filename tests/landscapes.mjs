// Check the surface gallery in its own browser profile, including the same
// view when resumed in panorama mode and when inspected during a live run.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.LUMINA_URL || 'http://127.0.0.1:5173/'
const dir = resolve('output/playwright', process.argv[2] || 'landscapes')
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const errors = [],
  warnings = []
const stages = []
const viewports = []
const report = { stages, viewports, errors, warnings }
const shot = async (p, name) => {
  await p.waitForTimeout(380)
  await p.screenshot({ path: resolve(dir, name + '.jpg'), quality: 93 })
}
const setup = async (viewport, touch = false, query = '?debug') => {
  const p = await browser.newPage({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning') warnings.push(m.text())
  })
  p.setDefaultTimeout(8000)
  await p.goto(base + query)
  await p.waitForFunction(() => window.LUMINA)
  await p.evaluate(() => document.fonts.ready)
  return p
}
const inspect = (p) =>
  p.evaluate(() => ({
    name: document.querySelector('[data-scene]')?.innerText,
    index: lumina.view.u.uSurface.value,
    light: lumina.profile.lifetime,
    seeds: lumina.profile.shards,
    mode: lumina.mode,
    geometries: lumina.view.renderer.info.memory.geometries,
    programs: lumina.view.renderer.info.programs.length,
    textures: lumina.view.renderer.info.memory.textures,
  }))
const act = (p, id) => p.locator('[data-action="' + id + '"]').first()
const checkLayout = async (p) => {
  const info = await p.evaluate(() => {
    const body = document.querySelector('.pane-body')
    const title = document.querySelector('[data-scene]')
    const controls = document.querySelector('.landscapes > div')
    return {
      width: innerWidth,
      height: innerHeight,
      overflow: body.scrollWidth - body.clientWidth,
      gap: Math.round(controls.getBoundingClientRect().left - title.getBoundingClientRect().right),
      headerHeight: Math.round(title.getBoundingClientRect().height),
    }
  })
  viewports.push(info)
  assert.ok(info.overflow <= 1 && info.gap >= 0, JSON.stringify(info))
}

try {
  const p = await setup({ width: 1440, height: 900 })
  await p.evaluate(() => LUMINA.surface(0))
  assert.equal(await act(p, 'earlier').isVisible(), false)
  assert.equal((await inspect(p)).name, '眠る小島')
  await p.evaluate(() => LUMINA.surface(7))
  assert.equal((await inspect(p)).name, '世界樹')
  await p.keyboard.press('ArrowRight')
  assert.equal((await inspect(p)).index, 7)
  assert.equal(await act(p, 'later').isDisabled(), true)
  await p.evaluate(() => LUMINA.surface(9))
  const initial = await p.evaluate(() => JSON.stringify(lumina.profile))
  await checkLayout(p)
  for (let i = 9; i >= 0; i--) {
    await shot(p, 'stage-' + i)
    const row = await inspect(p)
    stages.push(row)
    assert.equal(row.index, i)
    assert.ok(row.name)
    assert.equal(await act(p, 'earlier').isDisabled(), i === 0)
    assert.equal(await act(p, 'later').isDisabled(), i === 9)
    if (i) await act(p, 'earlier').click()
  }
  assert.equal(new Set(stages.map((s) => s.name)).size, 10)
  await p.keyboard.press('ArrowLeft')
  assert.equal((await inspect(p)).index, 0)
  for (let i = 1; i <= 8; i++) await act(p, 'later').click()
  await act(p, 'watch').click()
  assert.equal((await inspect(p)).mode, 'watch')
  await shot(p, 'lilies')
  await p.keyboard.press('ArrowRight')
  await shot(p, 'sky')
  assert.equal((await inspect(p)).index, 9)
  for (let i = 1; i <= 4; i++) {
    await p.waitForTimeout(740)
    await shot(p, 'sky-' + i)
  }
  await p.keyboard.press('ArrowLeft')
  await p.keyboard.press('Escape')
  assert.equal((await inspect(p)).name, '月光の睡蓮')
  assert.equal(await p.evaluate(() => JSON.stringify(lumina.profile)), initial)
  await p.locator('[data-gift=power]').click()
  assert.equal((await inspect(p)).seeds, 94)
  assert.equal((await inspect(p)).index, 8)
  await p.reload()
  await p.waitForFunction(() => window.LUMINA)
  await act(p, 'config').click()
  await p.locator('[data-tab=surface]').click()
  assert.equal((await inspect(p)).index, 9)
  assert.equal((await inspect(p)).seeds, 94)
  assert.equal(await p.evaluate(() => lumina.profile.gifts.power), 1)
  report.reopened = await inspect(p)
  await act(p, 'close').click()
  await act(p, 'start').click()
  await p.keyboard.press('Escape')
  await p.locator('[data-tab=surface]').click()
  const saved = await p.evaluate(() => JSON.stringify(lumina.run.save()))
  await act(p, 'earlier').click()
  assert.equal(await p.locator('[data-gift=power]').isDisabled(), true)
  await act(p, 'watch').click()
  await p.waitForTimeout(410)
  await p.mouse.click(520, 520)
  assert.equal((await inspect(p)).name, '月光の睡蓮')
  assert.equal(await p.evaluate(() => JSON.stringify(lumina.run.save())), saved)
  await p.keyboard.press('Escape')
  assert.equal((await inspect(p)).mode, 'play')
  await p.close()
  const phone = await setup({ width: 390, height: 844 }, true, '?debug=surface&stage=9')
  assert.equal((await inspect(phone)).name, '星を渡る精霊')
  await shot(phone, 'phone')
  await checkLayout(phone)
  await act(phone, 'earlier').tap()
  await act(phone, 'watch').tap()
  await shot(phone, 'phone-lilies')
  await phone.touchscreen.tap(126, 310)
  assert.equal((await inspect(phone)).index, 8)
  await act(phone, 'later').tap()
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [820, 1180],
    [844, 390],
    [1024, 768],
  ]) {
    await phone.setViewportSize({ width, height })
    await phone.waitForTimeout(250)
    await checkLayout(phone)
    if (width === 320 || width === 844) await shot(phone, 'phone-' + width)
  }
  await phone.close()
  assert.deepEqual(errors, [])
  assert.deepEqual(warnings, [])
  console.log(
    stages
      .map((s) => s.name)
      .reverse()
      .join(' → '),
  )
  console.log(
    'Revisited landscapes, saved growth, panorama and returning to the run passed.',
    viewports.length,
    'viewports.',
  )
} finally {
  await writeFile(resolve(dir, 'report.json'), JSON.stringify(report, null, 2))
  if (errors.length) console.error(errors.slice(0, 2))
  await browser.close()
}
