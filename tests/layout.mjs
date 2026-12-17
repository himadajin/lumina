import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const dir = resolve('output/playwright', process.argv[2] || 'layouts')
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const url = process.env.LUMINA_URL || 'http://127.0.0.1:5173/'
const cases = [
  [320, 568],
  [390, 844],
  [568, 320],
  [667, 375],
  [820, 1180],
  [1024, 768],
  [1280, 720],
  [1920, 1080],
  [2560, 1080],
]
const findings = [],
  errors = [],
  readings = []
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.goto(url + '?debug')
  await p.waitForFunction(() => window.LUMINA)
  await p.evaluate(() => document.fonts.ready)
  for (const [width, height] of cases) {
    const id = width + 'x' + height
    await p.setViewportSize({ width, height })
    await p.evaluate(() => {
      LUMINA.scenario({ seed: 12, level: 37 })
      lumina.title()
    })
    const examine = async (stage, selectors) => {
      await p.waitForTimeout(310)
      const data = await p.evaluate((selectors) => {
        const issues = []
        for (const el of document.querySelectorAll(selectors)) {
          const a = el.getBoundingClientRect()
          if (a.left < -0.5 || a.right > innerWidth + 0.5 || a.top < -0.5 || a.bottom > innerHeight + 0.5)
            issues.push([el.className, Array.from([a.left, a.top, a.width, a.height], Math.round)])
        }
        for (const el of document.querySelectorAll('.pane-body,.veil,.skill,.cards,.tabs,.pane')) {
          if (el.scrollWidth > el.clientWidth + 2)
            issues.push(['overflow ' + el.className, el.scrollWidth - el.clientWidth])
        }
        const rect = (s) => document.querySelector(s)?.getBoundingClientRect()
        function overlap(a, b) {
          const x = rect(a),
            y = rect(b)
          return x && y && x.right > y.left && x.left < y.right && x.top < y.bottom && x.bottom > y.top
        }
        if (overlap('.identity', '.title nav')) issues.push(['title menu collision'])
        if (overlap('.light-readout', '.depth')) issues.push(['amount and depth collision'])
        return { issues, canvas: [lumina.canvas.width, lumina.canvas.height] }
      }, selectors)
      if (data.issues.length) findings.push({ id, stage, issues: data.issues })
      readings.push({ id, stage, ...data })
      if (width <= 667 || stage === 'title' || data.issues.length)
        await p.screenshot({ path: resolve(dir, id + '-' + stage + '.png') })
    }
    await examine('title', '.identity,h1,.menu-item')
    await p.locator('[data-action=config]').click()
    await examine('config', '.pane,.tabs,.actions')
    await p.locator('[data-action=close]').last().click()
    await p.evaluate(() => {
      LUMINA.scenario({ seed: 12265, level: 45, zone: 4 })
      lumina.run.light = 34119704
      lumina.hud.reset()
    })
    await examine('play', '.light-readout,.depth,.pause,.xp')
    await p.evaluate(() => {
      const r = lumina.run
      r.build = { sprite: 1, rain: 1, blast: 3, resonance: 1, through: 2, shard: 1, reflect: 1, double: 1 }
      r.offer = ['flock', 'cascade', 'spectrum']
      lumina.resume()
    })
    await examine('offer', '.panel-title,.skill')
    const dual = p.locator('[data-skill=spectrum]')
    assert.match(await dual.innerText(), /虹の回廊・彗星の尾/)
    await dual.click()
    await p.keyboard.press('Escape')
    await examine('pause', '.pane,.tabs,.actions')
    await p.locator('[data-tab=log]').click()
    assert.equal(await p.locator('.journal .active').count(), 2)
    assert.match(await p.locator('[data-evolution=ensemble]').innerText(), /あと 精霊の増殖/)
    await p.locator('.journal').evaluate((section) => section.scrollIntoView({ block: 'start' }))
    await examine('journal', '.pane,.tabs,.actions')
    if (width === 1280) await p.screenshot({ path: resolve(dir, 'journal.png') })
    await p.locator('[data-tab=surface]').click()
    await examine('surface', '.pane,.tabs,.actions')
    console.log(
      id,
      findings.filter((f) => f.id === id),
    )
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.evaluate(() => LUMINA.scenario({ seed: 15972, level: 26, build: 'mid' }))
  await p.waitForTimeout(550)
  await p.evaluate(() => {
    const gl = lumina.canvas.getContext('webgl2')
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) throw Error('WEBGL_lose_context unavailable')
    window.restored = false
    lumina.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        window.restored = true
      },
      { once: true },
    )
    ext.loseContext()
    setTimeout(() => ext.restoreContext(), 420)
  })
  await p.waitForFunction(() => window.restored)
  assert.equal(await p.evaluate(() => lumina.mode), 'menu')
  await p.locator('[data-action=close]').last().click()
  await p.waitForTimeout(1100)
  assert.equal(await p.evaluate(() => lumina.run.seed), 15972)
  await p.screenshot({ path: resolve(dir, 'restored.png') })
  console.log('WebGL context restored')
  await p.locator('[data-action=pause]').click()
  await p.locator('[data-action=full]').click()
  if (await p.evaluate(() => !!document.fullscreenElement)) {
    await p.locator('[data-action=full]').click()
    await p.waitForFunction(() => !document.fullscreenElement)
    console.log('fullscreen toggled')
  }
  await p.locator('[data-action=watch]').click()
  assert.equal(await p.evaluate(() => lumina.mode), 'watch')
  await p.waitForTimeout(320)
  await p.mouse.click(600, 420)
  assert.equal(await p.evaluate(() => lumina.mode), 'play')
  await p.locator('[data-action=pause]').click()
  await p.locator('[data-action=save]').click()
  await p.locator('[data-action=start]').click()
  await p.locator('[data-action=cancel]').click()
  await p.locator('[data-action=continue]').click()
  assert.equal(await p.evaluate(() => lumina.run.seed), 15972)
  await p.locator('[data-action=pause]').click()
  await p.locator('[data-action=save]').click()
  await p.locator('[data-action=start]').click()
  await p.locator('[data-action=restart]').click()
  assert.equal(await p.evaluate(() => lumina.run.level), 1)
  console.log('watch, resume, cancel and restart passed')
  assert.deepEqual(errors, [])
  assert.deepEqual(findings, [])
} finally {
  await writeFile(resolve(dir, 'layout.json'), JSON.stringify({ findings, errors, readings }, null, 2))
  await browser.close()
}
