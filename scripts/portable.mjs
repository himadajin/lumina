// Pack the single Vite entry point and its local assets into a file:// edition.
// Refuse to produce a partial bundle if the build acquires new dependencies.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'
import assert from 'node:assert/strict'

const read = (file) => readFileSync(join('dist', file), 'utf8')
const asset = (file) => {
  const type = { '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2' }[extname(file)]
  assert.ok(type, 'Unrecognized asset ' + file)
  return 'data:' + type + ';base64,' + readFileSync(join('dist', file)).toString('base64')
}
const escapeEndTag = (text) => text.replace(/<\/script/gi, '<\\/script')
let html = read('index.html')
const entry = /<script type="module"[^>]* src="(\.\/assets\/[^"]+\.js)"><\/script>/
const style = /<link rel="stylesheet"[^>]* href="(\.\/assets\/[^"]+\.css)"\s*\/?>/
assert.ok(entry.test(html) && style.test(html), 'Expected one Vite entry and stylesheet')
html = html
  .replace(entry, (_, file) => '<script type="module">' + escapeEndTag(read(file)) + '</script>')
  .replace(style, (_, file) => {
    const css = read(file).replace(/url\(["']?(\.\/[^)"']+)["']?\)/g, (match, name) => {
      return 'url("' + asset('assets/' + name) + '")'
    })
    return '<style>' + css + '</style>'
  })
  .replace('href="./lumina.svg"', () => 'href="' + asset('lumina.svg') + '"')
const notice = ['three', 'cinzel'].map((name) => read('licenses/' + name + '.txt')).join('\n\n')
html = html.replace(
  '</body>',
  () => '<script type="text/plain" id="licenses">' + escapeEndTag(notice) + '</script>\n  </body>',
)
assert.doesNotMatch(html, /<(script|link)[^>]+(?:src|href)="(?!data:)/i)
assert.doesNotMatch(html, /url\(["']?\.\//)
mkdirSync('output', { recursive: true })
writeFileSync('output/LUMINA.html', html)
console.log('output/LUMINA.html  ' + Buffer.byteLength(html).toLocaleString('en-US') + ' bytes')
