import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir = 'output/playwright/audio'
const cases = []
const errors = []
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
const p = await browser.newPage({ viewport: { width: 960, height: 600 } })
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
try {
  await p.goto((process.env.LUMINA_URL || 'http://127.0.0.1:5173/') + '?debug')
  await p.waitForFunction(() => !!window.LUMINA)
  await p.getByRole('button', { name: 'START' }).click()
  const hz = await p.evaluate(async () => {
    const m = window.lumina.audio.mixer,
      ctx = m.ctx
    const source = `class Monitor extends AudioWorkletProcessor {
      process(inputs) {
        const data=inputs[0][0]
        if(data) {
          const a=inputs[0][1]||data
          const samples=new Float32Array(data.length)
          for(let i=0;i<data.length;i++) samples[i]=(data[i]+a[i])/2
          this.port.postMessage(samples,[samples.buffer])
        }
        return true
      }
    }
    registerProcessor('monitor',Monitor)`
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    await ctx.audioWorklet.addModule(url)
    URL.revokeObjectURL(url)
    const monitor = new AudioWorkletNode(ctx, 'monitor')
    window.pcm = []
    monitor.port.onmessage = (e) => window.pcm.push(e.data)
    m.meter.connect(monitor).connect(ctx.destination)
    return ctx.sampleRate
  })
  for (const [scenario, seconds] of [
    [{ level: 9 }, 6],
    [{ level: 32, zone: 1, build: 'blast' }, 5],
    [{ level: 32, zone: 5, build: 'late' }, 5],
    [{ event: 'resonance', level: 35 }, 6],
  ]) {
    await p.evaluate((s) => {
      window.pcm = []
      LUMINA.scenario(s)
    }, scenario)
    const begin = Date.now()
    await p.mouse.move(442, 301)
    if (!scenario.event) await p.mouse.down()
    while ((Date.now() - begin) / 1000 < seconds) {
      const t = (Date.now() - begin) * 0.001
      if (!scenario.event) await p.mouse.move(481 + Math.sin(t * 1.71) * 182, 286 + Math.cos(t * 1.33) * 101)
      await p.waitForTimeout(105)
    }
    await p.mouse.up()
    const result = await p.evaluate(() => {
      const n = window.pcm.length * 128,
        b = new Int16Array(n)
      let j = 0,
        peak = 0,
        sq = 0,
        clips = 0
      for (const a of window.pcm)
        for (const x of a) {
          b[j++] = Math.round(Math.max(-1, Math.min(1, x)) * 32767)
          peak = Math.max(peak, Math.abs(x))
          sq += x * x
          if (Math.abs(x) >= 0.998) clips++
        }
      const bytes = new Uint8Array(b.buffer)
      let s = ''
      for (let i = 0; i < bytes.length; i += 16384) s += String.fromCharCode(...bytes.subarray(i, i + 16384))
      return {
        peak,
        clips,
        rms: Math.sqrt(sq / n),
        data: btoa(s),
        seconds: n / window.lumina.audio.mixer.ctx.sampleRate,
      }
    })
    const { data, ...report } = result
    cases.push({ scenario, ...report })
    console.log(scenario, report)
    const pcm = Buffer.from(data, 'base64')
    const header = Buffer.alloc(44)
    header.write('RIFF')
    header.writeUInt32LE(36 + pcm.length, 4)
    header.write('WAVEfmt ', 8)
    header.writeUInt32LE(16, 16)
    header.writeUInt16LE(1, 20)
    header.writeUInt16LE(1, 22)
    header.writeUInt32LE(hz, 24)
    header.writeUInt32LE(hz * 2, 28)
    header.writeUInt16LE(2, 32)
    header.writeUInt16LE(16, 34)
    header.write('data', 36)
    header.writeUInt32LE(pcm.length, 40)
    await writeFile(
      dir + '/' + (scenario.build || scenario.event || 'early') + '.wav',
      Buffer.concat([header, pcm]),
    )
    assert.ok(result.rms > 0.002 && result.clips === 0)
  }
  await p.evaluate(() => {
    const a = window.lumina
    a.audio.configure({ ...a.profile.options, master: 0 })
  })
  await p.waitForTimeout(560)
  const muted = await p.evaluate(() => {
    const values = new Float32Array(1024)
    window.lumina.audio.mixer.meter.getFloatTimeDomainData(values)
    return Math.max(...values.map(Math.abs))
  })
  console.log('muted peak', muted)
  await writeFile(dir + '/report.json', JSON.stringify({ hz, cases, muted, errors }, null, 2))
  assert.ok(muted < 0.0001)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
