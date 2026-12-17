// Draw the sampled HUD readings. Runs include level-up decisions and pauses.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const runDirs = process.argv.slice(2)
if (!runDirs.length || runDirs.length > 5) {
  console.error('Usage: node scripts/plot-runs.mjs <run-directory> [<run-directory> ...] (1–5 runs)')
  process.exit(1)
}
const runs = runDirs.map((directory, index) => {
  const read = (file) => readFileSync(join(directory, file), 'utf8')
  const { seconds, depth, automatic } = JSON.parse(read('complete.json'))
  const points = read('trace.jsonl')
    .trim()
    .split('\n')
    .map((row) => JSON.parse(row))
    .filter((entry) => Number.isFinite(entry.depth))
  points.push({ sec: seconds, depth })
  const handsOff = automatic
    ? [automatic.start, automatic.end].map(({ seconds, depth }) => ({ sec: seconds, depth }))
    : []
  points.push(...handsOff)
  points.sort((a, b) => a.sec - b.sec)
  return { id: index + 1, points, handsOff }
})

const lines = [
  ['#82d8ff', '10 5'],
  ['#b5a4ff', ''],
  ['#69ebc7', '3 5'],
  ['#ffd388', ''],
  ['#ff96b8', '13 4 3 4'],
]
const minutes = 2 * Math.ceil(Math.max(...runs.map((run) => run.points.at(-1).sec)) / 120)
const x = (sec) => (88 + (870 * sec) / (minutes * 60)).toFixed(1)
const y = (depth) => (410 - (326 * depth) / 6000).toFixed(1)
const parts = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 488" role="img" aria-labelledby="title desc">',
  '<title id="title">通しプレイの実時間と到達深度</title>',
  '<desc id="desc">約25秒ごとに読み取った深度とクリア時の深度を直線で結び、強化を選ぶ時間も含めた。線の傾きが大きいほど、短い時間でより深く進んだ。</desc>',
  '<rect width="1000" height="488" fill="#09182c" rx="12"/>',
  '<g font-family="Hiragino Sans, Noto Sans CJK JP, sans-serif" font-size="18" fill="#c1d3e6">',
  '<text x="28" y="41" fill="#edf6ff">深度（m）</text>',
  '<text x="958" y="469" text-anchor="end">経過時間（分）</text>',
]
for (let d = 0; d <= 6000; d += 1000) {
  parts.push(
    `<path d="M88 ${y(d)}H958" stroke="#2a435f"/>`,
    `<text x="72" y="${Number(y(d)) + 6}" text-anchor="end">${d.toLocaleString('en')}</text>`,
  )
}
for (let t = 0; t <= minutes; t += minutes > 24 ? 4 : 2) {
  parts.push(
    `<path d="M${x(t * 60)} 84V410" stroke="#1d344f"/>`,
    `<text x="${x(t * 60)}" y="437" text-anchor="middle">${t}</text>`,
  )
}
const diamond = (cx, cy, color) =>
  `<path transform="translate(${cx} ${cy})" d="M0 -7L7 0L0 7L-7 0Z" fill="#09182c" stroke="${color}" stroke-width="3"/>`
if (runs.some(({ handsOff }) => handsOff.length)) {
  parts.push(diamond(790, 34, '#edf6ff'), '<text x="808" y="41" fill="#edf6ff">自動攻撃の区間</text>')
}
for (const [i, { id, points, handsOff }] of runs.entries()) {
  const [color, dash] = lines[i]
  const legend = 144 + i * 123
  const last = points.at(-1)
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : ''
  parts.push(
    `<g fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"${dashAttr}>`,
    `<path d="M${legend} 34h41"/>`,
    `<polyline points="${points.map((p) => x(p.sec) + ',' + y(p.depth)).join(' ')}"/></g>`,
    `<text x="${legend + 54}" y="41" fill="#edf6ff">${id}回目</text>`,
    `<circle cx="${x(last.sec)}" cy="${y(last.depth)}" r="5" fill="${color}"/>`,
  )
  parts.push(...handsOff.map((p) => diamond(x(p.sec), y(p.depth), color)))
}
parts.push('</g>', '</svg>', '')
const output = new URL('../output/', import.meta.url)
mkdirSync(output, { recursive: true })
writeFileSync(new URL('progress.svg', output), parts.join('\n'))
