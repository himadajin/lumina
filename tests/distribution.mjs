// Exercise both published formats with the public interface only.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const dir = 'output/playwright/distribution'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const report = []
const site = 'https://lumina.test/games/lumina/'
const local = pathToFileURL(resolve('output/LUMINA.html')).href
try {
  for (const [edition, url] of [
    ['subdirectory', site],
    ['portable', local],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    const requests = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.route(/^https?:/, async (route) => {
      const address = route.request().url()
      requests.push(address)
      if (edition !== 'subdirectory' || !address.startsWith(site)) return route.abort()
      const file = address.slice(site.length).split('?')[0] || 'index.html'
      const path = resolve('dist', file)
      assert.ok(path.startsWith(resolve('dist') + sep))
      await route.fulfill({ path })
    })
    await page.goto(url + '?debug=play&build=late')
    const start = page.locator('[data-action=start]')
    await start.waitFor()
    const check = await page.evaluate(async () => {
      await document.fonts.ready
      return {
        debug: 'LUMINA' in window || 'lumina' in window,
        font: [...document.fonts].some((face) => face.family === 'Cinzel' && face.status === 'loaded'),
        webgl: !!document.querySelector('#world').getContext('webgl2'),
      }
    })
    assert.deepEqual(check, { debug: false, font: true, webgl: true })
    await start.click()
    const seed = await page.evaluate(() => JSON.parse(localStorage.getItem('lumina.v1')).run.seed)
    await page.mouse.move(640, 362)
    await page.mouse.down()
    // Use the same fast sweep as the 500-seed test. Check the visible payout
    // before reloading so an input failure and a lost save differ.
    let payout = 0
    for (let i = 0; i < 100; i++) {
      await page.mouse.move(640 + Math.sin(i * 0.52) * 110, 361 + Math.sin(i * 0.21) * 85)
      await page.waitForTimeout(85)
      payout = Number((await page.locator('#amount').textContent()).replace(/\D/g, ''))
      if (payout && i >= 19) break
    }
    await page.mouse.up()
    assert.ok(payout > 0, `${edition} seed ${seed} did not pay out before reload`)
    await page.reload()
    await page.locator('[data-action=continue]').click()
    const run = await page.evaluate(() => JSON.parse(localStorage.getItem('lumina.v1')).run)
    assert.equal(run.seed, seed)
    assert.ok(
      run.broken > 0 && run.time > 0 && run.light + run.pending >= payout,
      JSON.stringify({
        edition,
        seed,
        payout,
        resumed: run.light,
        pending: run.pending,
        broken: run.broken,
        seconds: run.time,
      }),
    )
    await page.locator('.hud:not([hidden]), .offer').first().waitFor()
    await page.screenshot({ path: dir + '/' + edition + '.jpg', quality: 88 })
    if (edition === 'portable') assert.equal(requests.length, 0)
    else assert.ok(requests.length >= 4 && requests.every((address) => address.startsWith(site)))
    assert.deepEqual(errors, [])
    const result = {
      edition,
      version: browser.version(),
      ...check,
      requests: requests.length,
      seed,
      payout,
      resumed: run.light + run.pending,
      broken: run.broken,
      errors,
    }
    report.push(result)
    console.log(result)
    await page.close()
  }
  // A newer save must survive loading, starting a run, and navigating away.
  const future = await browser.newPage()
  const unknown = '{"version":999,"profile":{"unreadable":true}}'
  await future.goto(local)
  await future.evaluate((data) => localStorage.setItem('lumina.v1', data), unknown)
  await future.reload()
  await future.locator('.warning:visible').waitFor()
  await future.locator('[data-action=start]').click()
  await future.locator('[data-action=pause]').click()
  await future.reload()
  assert.equal(await future.evaluate(() => localStorage.getItem('lumina.v1')), unknown)
  await future.close()
  report.push({ edition: 'portable', futureSavePreserved: true })
} finally {
  await browser.close()
}

const disabled = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: ['--disable-webgl'],
})
try {
  const page = await disabled.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(local)
  assert.match(await page.locator('.byline').innerText(), /WebGL 2 を利用できません/)
  assert.equal(await page.locator('[data-action=start]').count(), 0)
  assert.deepEqual(errors, [])
  await page.screenshot({ path: dir + '/unsupported.jpg', quality: 88 })
  report.push({ edition: 'portable', noWebGLMessage: true, errors })
  await writeFile(dir + '/report.json', JSON.stringify(report, null, 2))
} finally {
  await disabled.close()
}
