import { Sound } from './audio/sound'
import { View } from './art/view'
import { Run, STEP } from './game/run'
import { SaveStore, type SaveFile } from './game/save'
import { buy, defaults, growthLevel, type Blessing, type Options } from './game/profile'
import { biomes, events, crystals, type Kind } from './game/content'
import type { Skill } from './game/abilities'
import type { Signals } from './game/signals'
import { Input } from './input'
import { titleScreen } from './ui/title'
import { HUD, offerScreen, victory } from './ui/explore'
import { confirmScreen, menu, showLandscape, specimenScreen, type Tab } from './ui/menu'

export type Mode = 'title' | 'play' | 'menu' | 'offer' | 'confirm' | 'watch' | 'victory' | 'specimen'

export class App {
  readonly store: SaveStore
  readonly file: SaveFile
  readonly audio = new Sound()
  readonly view: View
  readonly input: Input
  readonly hud = new HUD()
  readonly overlay = document.createElement('div')
  readonly warning = document.createElement('div')
  run?: Run
  mode: Mode = 'title'
  tab: Tab = 'config'
  fps = 60
  private last = performance.now()
  private sampleStart = this.last
  private lastSave = this.last
  private lastDraw = 0
  private contextLost = false
  private warningTimer = 0
  private frames = 0
  private accumulator = 0
  private lastClick = 0
  private tabOpen = 0
  private landscape = 0
  private confirmFrom: Mode = 'title'
  readonly gameSignals: Signals
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly ui: HTMLElement,
    debug: boolean,
  ) {
    this.store = new SaveStore(debug ? 'lumina.dev.v1' : undefined)
    this.file = this.store.load()
    this.view = new View(canvas, this.file.profile.options)
    this.input = new Input(
      canvas,
      () => (this.mode === 'play' ? this.run : undefined),
      () => this.wake(),
    )
    this.warning.className = 'warning'
    this.warning.hidden = true
    this.warning.setAttribute('role', 'status')
    this.ui.append(this.hud.el, this.overlay, this.warning)
    this.gameSignals = {
      ...this.view.fx.signals,
      ...this.audio.signals,
      hit: (...args) => {
        this.audio.signals.hit?.(...args)
        this.view.fx.signals.hit?.(...args)
      },
      break: (...args) => {
        this.audio.signals.break?.(...args)
        this.view.fx.signals.break?.(...args)
      },
      pickup: (...args) => {
        this.audio.signals.pickup?.(...args)
        this.view.fx.signals.pickup?.(...args)
      },
      event: (id) => {
        this.hud.notice(events[id].name, events[id].desc)
        this.audio.signals.event?.(id)
      },
      note: (a, b) => this.hud.notice(a, b),
      zone: (id) => this.hud.notice(biomes[id].name),
    }
    this.bind()
    this.title()
    this.error(this.store.error)
    requestAnimationFrame(this.frame)
  }
  get profile() {
    return this.file.profile
  }
  private wake() {
    this.lastClick = performance.now()
    this.audio.wake(this.profile.options)
  }
  private error(s: string) {
    clearTimeout(this.warningTimer)
    this.warning.hidden = !s
    this.warning.textContent = s
  }
  save() {
    if (this.run) this.file.run = this.run.save()
    if (!this.store.write(this.file)) this.error(this.store.error)
    this.lastSave = performance.now()
  }
  private setMode(mode: Mode, html = '') {
    if (this.run) this.run.held = false
    this.input.release()
    this.accumulator = 0
    if (this.mode === 'specimen' && mode !== 'specimen') this.view.specimens.kind = undefined
    this.mode = mode
    this.lastDraw = 0
    this.hud.el.hidden = mode !== 'play'
    this.canvas.classList.toggle('mining', mode === 'play')
    this.overlay.innerHTML = html
    this.tabOpen = performance.now()
  }
  title() {
    this.run = undefined
    this.view.title()
    this.setMode('title', titleScreen(!!this.file.run))
  }
  launch(seed = crypto.getRandomValues(new Uint32Array(1))[0], restore = false, layer = 0) {
    this.hud.reset()
    const state = restore ? this.file.run : undefined
    this.run = new Run(state?.seed ?? seed, this.profile, this.gameSignals, state, layer)
    this.view.play(this.run)
    this.hud.update(this.run, 0, this.fps)
    this.resume()
    this.save()
  }
  resume() {
    const r = this.run
    if (!r) return this.title()
    if (this.tab === 'surface' && this.mode === 'menu') this.view.play(r)
    if (r.won) this.setMode('victory', victory(r))
    else if (r.offer.length) this.setMode('offer', offerScreen(r))
    else this.setMode('play')
  }
  private showSurface(stage: number) {
    if (stage < 0 || stage > growthLevel(this.profile)) return
    this.landscape = stage
    this.view.title(stage, this.mode === 'watch')
    if (this.mode === 'menu') showLandscape(this.overlay, this.profile, stage)
  }
  panel(tab: Tab, stage = growthLevel(this.profile)) {
    if (tab !== 'surface' && this.tab === 'surface') {
      if (this.run) this.view.play(this.run)
      else this.view.title()
    }
    this.tab = tab
    this.setMode('menu', menu(tab, this.profile, this.run))
    if (tab === 'surface') this.showSurface(stage)
    if (tab === 'book') void this.view.specimens.populate(this.overlay)
    this.save()
  }
  private inspect(index: number) {
    if (!this.profile.entries[index]) return
    this.setMode('specimen', specimenScreen(this.profile, index))
    this.view.specimens.open(index as Kind)
  }
  private turnPage(step: number) {
    if (this.mode !== 'specimen') return
    const current = this.view.specimens.kind!
    for (let i = 1; i <= crystals.length; i++) {
      const n = (current + i * step + crystals.length) % crystals.length
      if (this.profile.entries[n]) {
        this.inspect(n)
        return
      }
    }
  }
  private backToBook() {
    const index = this.view.specimens.kind
    this.panel('book')
    this.ui.querySelector<HTMLButtonElement>('[data-specimen="' + index + '"]')?.focus()
  }
  private ask(kind: 'start' | 'end') {
    const r =
      this.run ||
      (this.file.run && new Run(this.file.run.seed, structuredClone(this.profile), {}, this.file.run))
    if (!r) return
    this.confirmFrom = this.mode
    this.setMode('confirm', confirmScreen(kind, r))
  }
  private choose(k: Skill) {
    if (this.mode !== 'offer' || !this.run?.choose(k)) return
    this.resume()
    this.save()
  }
  private options() {
    this.view.configure(this.profile.options)
    this.audio.configure(this.profile.options)
    this.save()
  }
  private action(action: string) {
    switch (action) {
      case 'continue':
        if (this.file.run) this.launch(this.file.run.seed, true)
        break
      case 'start':
        if (this.file.run && !this.file.run.won) this.ask('start')
        else this.launch()
        break
      case 'restart':
        if (this.file.run) new Run(this.file.run.seed, this.profile, {}, this.file.run).bank()
        this.launch()
        break
      case 'config':
      case 'pause':
        this.panel('config')
        break
      case 'close':
        this.resume()
        break
      case 'book':
        this.backToBook()
        break
      case 'previous':
        this.turnPage(-1)
        break
      case 'next':
        this.turnPage(1)
        break
      case 'earlier':
      case 'later':
        this.showSurface(this.landscape + (action === 'earlier' ? -1 : 1))
        break
      case 'watch':
        if (this.tab === 'surface') this.view.title(this.landscape, true)
        this.setMode('watch')
        break
      case 'full':
        this.fullscreen()
        break
      case 'defaults':
        this.profile.options = defaults()
        this.options()
        this.panel('config')
        break
      case 'end':
        this.ask('end')
        break
      case 'cancel':
        this.confirmFrom === 'title' ? this.title() : this.panel(this.tab)
        break
      case 'home':
        this.run?.bank()
        this.run = undefined
        delete this.file.run
        this.save()
        this.panel('surface')
        break
      case 'endless':
        this.run?.keepGoing()
        this.resume()
        this.save()
        break
      case 'save':
        this.save()
        if (!this.store.error) this.title()
        break
    }
  }
  private async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
      else throw Error('fullscreen')
    } catch {
      this.error('このブラウザでは全画面に切り替えられません。')
      this.warningTimer = window.setTimeout(() => this.error(this.store.error), 4200)
    }
  }
  private key(ev: KeyboardEvent) {
    if (ev.repeat) return
    if (
      this.tab === 'surface' &&
      (this.mode === 'menu' || this.mode === 'watch') &&
      (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')
    ) {
      ev.preventDefault()
      this.showSurface(this.landscape + (ev.key === 'ArrowLeft' ? -1 : 1))
      return
    }
    if (this.mode === 'specimen' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'))
      this.turnPage(ev.key === 'ArrowLeft' ? -1 : 1)
    if (ev.key === 'Escape') {
      ev.preventDefault()
      if (this.mode === 'play') this.panel('config')
      else if (this.mode === 'specimen') this.backToBook()
      else if (this.mode === 'watch' && this.tab === 'surface') this.panel('surface', this.landscape)
      else if (this.mode === 'menu' || this.mode === 'watch') this.resume()
      else if (this.mode === 'confirm') this.action('cancel')
    }
    if (
      this.mode === 'offer' &&
      /^[123]$/.test(ev.key) &&
      this.run &&
      performance.now() - this.tabOpen > 130
    ) {
      this.choose(this.run.offer[+ev.key - 1])
    }
    if (this.mode === 'title') {
      const items = Array.from(this.ui.querySelectorAll<HTMLButtonElement>('.menu-item'))
      const i = items.findIndex((el) => el.classList.contains('chosen'))
      const d = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0
      if (d) {
        ev.preventDefault()
        items[(i + d + items.length) % items.length]?.focus()
      } else if (ev.key === 'Enter' && document.activeElement === document.body) {
        ev.preventDefault()
        items[i]?.click()
      }
    }
  }
  private bind() {
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.contextLost = true
      if (this.mode === 'play') this.panel('config')
      else if (this.run) this.save()
      this.error('描画を一時停止しました。復旧を待っています。')
    })
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false
      this.view.resize()
      this.lastDraw = 0
      this.error(this.store.error)
    })
    let hand: { x: number; y: number; pointer: number } | undefined
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'specimen' || !e.isPrimary || e.button !== 0) return
      hand = { x: e.clientX, y: e.clientY, pointer: e.pointerId }
      this.canvas.setPointerCapture(e.pointerId)
      this.view.specimens.drag(0, 0)
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'specimen' || e.pointerId !== hand?.pointer) return
      const f = 5.2 / Math.min(innerWidth, innerHeight)
      this.view.specimens.drag((e.clientX - hand.x) * f, (e.clientY - hand.y) * f)
      hand.x = e.clientX
      hand.y = e.clientY
    })
    this.canvas.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId !== hand?.pointer) return
      hand = undefined
      this.view.specimens.release()
    })
    const highlight = (e: Event) => {
      const btn = (e.target as Element).closest('.menu-item')
      if (!btn) return
      this.ui.querySelectorAll('.menu-item').forEach((el) => el.classList.toggle('chosen', el === btn))
    }
    this.ui.addEventListener('pointerover', highlight)
    this.ui.addEventListener('focusin', highlight)
    window.addEventListener('pointermove', (e) => {
      this.view.px = (e.clientX / innerWidth) * 2 - 1
      this.view.py = 1 - (e.clientY / innerHeight) * 2
    })
    window.addEventListener('pointerdown', () => {
      this.audio.wake(this.profile.options)
      if (this.mode === 'watch' && performance.now() - this.lastClick > 200) {
        if (this.tab === 'surface') this.panel('surface', this.landscape)
        else this.resume()
      }
    })
    window.addEventListener('keydown', (e) => this.key(e))
    this.ui.addEventListener('click', (e) => {
      const el = (e.target as Element).closest('button')
      if (!el || el.disabled) return
      this.wake()
      const { action, tab, skill, gift, quality, specimen } = el.dataset
      if (!skill) this.audio.ui()
      if (action) this.action(action)
      else if (tab) this.panel(tab as Tab)
      else if (specimen !== undefined) this.inspect(Number(specimen))
      else if (skill && performance.now() - this.tabOpen > 128) this.choose(skill as Skill)
      else if (gift && !this.run && buy(this.profile, gift as Blessing)) this.panel('surface', this.landscape)
      else if (quality !== undefined) {
        this.profile.options.quality = Number(quality)
        this.options()
        this.ui
          .querySelectorAll<HTMLButtonElement>('[data-quality]')
          .forEach((b) => b.setAttribute('aria-pressed', String(el === b)))
      }
    })
    this.ui.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement
      const key = el.dataset.setting as keyof Options
      if (!key) return
      if (el.type === 'checkbox') Object.assign(this.profile.options, { [key]: el.checked })
      else {
        Object.assign(this.profile.options, { [key]: +el.value / 100 })
        el.parentElement!.querySelector('output')!.textContent = el.value + '%'
      }
      this.view.configure(this.profile.options)
      this.audio.configure(this.profile.options)
    })
    this.ui.addEventListener('change', () => this.options())
    document.addEventListener('fullscreenchange', () => {
      if (this.mode === 'menu' && this.tab === 'config') this.panel(this.tab)
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.audio.sleep()
      if (document.hidden && this.mode === 'play') this.panel('config')
      this.last = performance.now()
    })
    window.addEventListener('pagehide', () => {
      if (this.run) this.save()
    })
  }
  private frame = (now: number) => {
    const dt = Math.max(0, Math.min((now - this.last) / 1000, 0.2))
    this.last = now
    this.frames++
    if (now - this.sampleStart >= 790) {
      this.fps = (this.frames * 1000) / (now - this.sampleStart)
      this.frames = 0
      this.sampleStart = now
    }
    const r = this.run
    if (r && this.mode === 'play' && !this.contextLost) {
      this.accumulator += dt
      while (this.accumulator >= STEP && !r.paused) {
        r.tick()
        this.accumulator -= STEP
      }
      this.hud.update(r, dt, this.fps)
      if (r.paused) {
        this.resume()
        this.save()
      } else if (now - this.lastSave > 4400) this.save()
    }
    this.audio.update(r, this.mode === 'play')
    const still =
      this.mode === 'offer' ||
      this.mode === 'confirm' ||
      this.mode === 'victory' ||
      (this.mode === 'menu' && this.tab !== 'surface')
    if (!this.contextLost && (!still || !this.lastDraw || now - this.lastDraw >= 1000 / 15)) {
      const drawStep = this.lastDraw ? Math.min(0.2, (now - this.lastDraw) / 1000) : dt
      this.view.draw(drawStep, this.mode === 'play')
      this.lastDraw = now
    }
    requestAnimationFrame(this.frame)
  }
}
