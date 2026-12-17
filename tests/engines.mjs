import { chromium, webkit, firefox } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const folder = resolve('output/playwright/engines')
await mkdir(folder, { recursive: true })
const url = process.env.LUMINA_URL || 'http://127.0.0.1:5173/'
const browsers = { chromium, webkit, firefox }
const result = []
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(browsers)
for (const name of names) {
  const settings = { headless: true, timeout: 75000 }
  if (name === 'chromium') settings.channel = process.env.CHROME_CHANNEL || 'chrome'
  const executablePath = process.env[name.toUpperCase() + '_PATH']
  if (executablePath) settings.executablePath = executablePath
  const record = { name, errors: [], warnings: [] }
  result.push(record)
  let browser
  try {
    browser = await browsers[name].launch(settings)
    record.version = browser.version()
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    p.setDefaultTimeout(30000)
    p.on('pageerror', (e) => record.errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') record.errors.push(m.text())
      if (m.type() === 'warning') record.warnings.push(m.text())
    })
    await p.goto(url + '?debug')
    await p.waitForFunction(() => window.LUMINA || document.querySelector('.byline'))
    const shot = async (stage) =>
      p.screenshot({ path: resolve(folder, name + '-' + stage + '.jpg'), quality: 88 })
    await shot('title')
    assert.ok(await p.evaluate(() => !!window.LUMINA), 'WebGL 2 not available')
    await p.locator('[data-action=start]').click()
    await p.evaluate(() => LUMINA.scenario({ seed: 12265 }))
    await p.mouse.move(645, 398)
    await p.mouse.down()
    await p.waitForFunction(() => LUMINA.state().broken > 0)
    await p.mouse.up()
    await p.waitForTimeout(900)
    await shot('play')
    record.start = await p.evaluate(() => LUMINA.state())
    assert.ok(record.start.broken > 0)
    await p.reload()
    await p.waitForFunction(() => window.LUMINA)
    await p.locator('[data-action=continue]').click()
    const a = await p.evaluate(() => LUMINA.state())
    assert.equal(a.seed, 12265)
    assert.ok(a.broken >= record.start.broken)
    if (a.mode === 'offer') await p.locator('[data-skill]').first().click()
    await p.locator('[data-action=pause]').click()
    await p.locator('[data-tab=book]').click()
    await p.locator('[data-specimen]').first().click()
    await p.waitForTimeout(370)
    await shot('collection')
    await p.keyboard.press('Escape')
    await p.locator('[data-action=close]').last().click()
    await p.evaluate(() => LUMINA.scenario({ seed: 456, zone: 2, build: 'late', level: 43, event: 'rain' }))
    await p.waitForTimeout(1200)
    await shot('late')
    record.late = await p.evaluate(() => LUMINA.state())
    assert.ok(record.late.broken > 100)
    await p.evaluate(() => LUMINA.surface(9))
    await p.waitForTimeout(430)
    record.surface = await p.locator('[data-scene]').innerText()
    assert.equal(record.surface, '星を渡る精霊')
    await p.locator('[data-action=watch]').click()
    await p.waitForTimeout(520)
    await shot('surface')
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.press('Escape')
    assert.equal(await p.locator('[data-scene]').innerText(), '月光の睡蓮')
    assert.deepEqual(record.errors, [])
    console.log(name, record.version, 'passed', record.start.broken, record.late.broken)
  } catch (e) {
    record.failure = e.message.slice(0, 1500)
    console.error(name, record.failure, record.errors.slice(0, 2))
    process.exitCode = 1
  } finally {
    await browser?.close()
    await writeFile(
      resolve(folder, names.length === 1 ? name + '-report.json' : 'report.json'),
      JSON.stringify(result, null, 2),
    )
  }
}
