import './style.css'
import { App } from './app'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!
const ui = document.querySelector<HTMLElement>('#ui')!
const debug = import.meta.env.DEV && new URLSearchParams(location.search).has('debug')

if (canvas.getContext('webgl2', { alpha: false, powerPreference: 'high-performance' })) {
  const app = new App(canvas, ui, debug)
  if (import.meta.env.DEV && debug) void import('./debug').then((module) => module.installDebug(app))
} else {
  ui.innerHTML =
    '<section class="veil"><h2>LUMINA</h2><p class="byline">WebGL 2 を利用できません。ブラウザのハードウェアアクセラレーションを有効にして、もう一度お試しください。</p></section>'
}
