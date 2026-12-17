import * as T from 'three'
import { CAM_Z, disposeTree, FOV, uniforms } from './common'
import { Post } from './post'
import { Specimens } from './specimens'
import { Resolution } from './resolution'
import { surface } from './surface'
import { cavern } from './cavern'
import { Lake, lightShafts, sky } from './air'
import { Mine } from './mine'
import { Effects } from './effects'
import { clamp, ease, mix } from '../game/math'
import { biomes, events, type Zone } from '../game/content'
import type { Run } from '../game/run'
import type { Options } from '../game/profile'

const eventTone = { tide: 1, rain: 2, star: 3, geode: 4, resonance: 5, aurora: 6 }
export class View {
  readonly renderer: T.WebGLRenderer
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(FOV, 1, 0.1, 180)
  readonly u = uniforms()
  readonly post: Post
  readonly mine = new Mine(this.u)
  readonly fx = new Effects(this.u)
  private lake = new Lake(this.u)
  private vista = new T.WebGLRenderTarget(1, 1)
  private landscape = new T.Group()
  private aspect = 0
  private phase = 0
  private growth = -1
  private panorama = false
  private vistaZone: Zone = 0
  readonly resolution = new Resolution()
  private catalog?: Specimens
  get specimens() {
    return (this.catalog ??= new Specimens(this.renderer))
  }
  private mobile = matchMedia('(pointer: coarse)').matches
  private staleLandscape = false
  private game?: Run
  private settings: Options
  px = 0
  py = 0

  constructor(
    private canvas: HTMLCanvasElement,
    settings: Options,
  ) {
    this.settings = { ...settings }
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.camera.position.z = CAM_Z
    this.post = new Post(this.renderer)
    this.mine.group.add(this.fx.group)
    this.scene.add(sky(this.u), lightShafts(this.u), this.lake.mesh, this.mine.group)
    this.mine.group.visible = false
    this.configure(settings)
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }
  configure(settings: Options) {
    const change =
      this.settings.quality !== settings.quality || this.settings.resolution !== settings.resolution
    this.settings = { ...settings }
    this.u.uReduce.value = settings.reduce ? 0.38 : 1
    this.u.uDetail.value = settings.particles * [0.62, 0.85, 1][settings.quality]
    if (change) {
      this.resolution.reset()
      this.resize()
    }
  }
  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!w || !h) return
    const { quality, resolution } = this.settings
    const aspect = w / h
    const dpr =
      Math.min(devicePixelRatio, [1, 1.25, 1.65][quality], Math.sqrt(2_700_000 / (w * h))) *
      resolution *
      this.resolution.scale
    const width = Math.max(1, Math.round(w * dpr)),
      height = Math.max(1, Math.round(h * dpr))
    this.renderer.setSize(width, height, false)
    this.u.uHeight.value = height
    this.u.uAspect.value = aspect
    this.mine.resize(aspect)
    this.camera.aspect = aspect
    this.frameSurface()
    this.post.resize(width, height, quality)
    if (Math.abs(aspect - this.aspect) > 0.018) {
      this.aspect = aspect
      if (!this.game || this.game.cycle.opening > 0) this.rebuild()
      else this.staleLandscape = true
    }
  }
  private rebuild(growth = this.growth, zone = this.vistaZone, panorama = this.panorama) {
    this.staleLandscape = false
    this.growth = growth
    this.panorama = panorama
    this.vistaZone = zone
    this.scene.remove(this.landscape)
    disposeTree(this.landscape)
    this.landscape =
      growth >= 0 ? surface(this.u, this.aspect, growth, panorama) : cavern(this.u, this.aspect, zone)
    this.landscape.visible = !this.game
    this.scene.add(this.landscape)
  }
  private frameSurface() {
    const h = this.canvas.clientHeight,
      w = this.canvas.clientWidth
    const shift = !this.game && this.growth >= 0 && !this.panorama && w <= 760 && h > w ? 0.245 : 0
    this.u.uShift.value = shift
    if (shift) this.camera.setViewOffset(w, h, 0, shift * h, w, h)
    else this.camera.clearViewOffset()
  }
  title(growth = -1, panorama = false) {
    this.game = undefined
    this.camera.zoom = 1
    this.mine.group.visible = false
    this.mine.sync([], 0)
    this.mine.zone = undefined
    this.fx.reset()
    if (this.staleLandscape || growth !== this.growth || this.vistaZone !== 0 || this.panorama !== panorama)
      this.rebuild(growth, 0, panorama)
    this.frameSurface()
    this.u.uSurface.value = growth
    this.landscape.visible = this.lake.mesh.visible = true
    this.u.uTitle.value = 1
    this.u.uZone.value = 0
    this.u.uPointer.value.set(100, 100, 100)
    this.u.uTint.value.set(...biomes[0].tint)
    this.u.uMist.value.set(...biomes[0].mist)
    this.u.uHaze.value.set(...biomes[0].haze)
    this.u.uFlash.value = this.u.uAurora.value = this.u.uTide.value = 0
    this.u.uEvent.value.set(0, 0, 0)
    this.post.overlook(this.vista.texture, 0)
  }
  play(run: Run) {
    this.game = run
    this.frameSurface()
    this.u.uSurface.value = -1
    this.mine.group.visible = true
    this.landscape.visible = false
    this.lake.mesh.visible = false
    this.u.uTitle.value = 0
    this.mine.sync(run.sheets, run.time)
    this.fx.reset(run)
  }
  private reveal(weight: number, zone: Zone) {
    if (weight > 0.001) {
      const u = this.u
      if (this.staleLandscape || this.vistaZone !== zone || this.growth !== -1) this.rebuild(-1, zone)
      u.uTitle.value = 1
      const previousTide = u.uTide.value
      u.uTide.value = 0
      this.mine.group.visible = false
      this.landscape.visible = this.lake.mesh.visible = true
      const h = u.uHeight.value
      const vh = Math.min(825, h)
      u.uHeight.value = vh
      this.vista.setSize(Math.round(vh * this.camera.aspect), vh)
      this.lake.draw(this.renderer, this.scene, this.camera, u.uHeight, this.settings.quality)
      this.renderer.setRenderTarget(this.vista)
      this.renderer.render(this.scene, this.camera)
      this.landscape.visible = this.lake.mesh.visible = false
      u.uHeight.value = h
      u.uTitle.value = 0
      u.uTide.value = previousTide
      this.mine.group.visible = true
    }
    this.post.overlook(this.vista.texture, weight)
  }
  private playFrame(r: Run, dt: number, pointer: boolean) {
    const { u } = this
    this.mine.sync(r.sheets, r.time)
    const impact = this.fx.update(r, pointer)
    const shake = impact * this.settings.shake * u.uReduce.value
    this.camera.position.set(Math.sin(79 * r.time) * shake, Math.cos(102 * r.time) * shake, CAM_Z)
    const target = r.targets.pick(r.aim.x, r.aim.y, 0.52)
    const z = target?.z ?? 0
    u.uPointer.value.set((r.aim.x * (CAM_Z - z)) / CAM_Z, (r.aim.y * (CAM_Z - z)) / CAM_Z, z)
    this.mine.group.updateMatrixWorld()
    u.uPointer.value.applyMatrix4(this.mine.group.matrixWorld)
    u.uActive.value = r.held ? 1 : 0
    u.uFlash.value = r.flare * u.uReduce.value
    if (r.active) {
      const elapsed = r.cycle.elapsed
      u.uEvent.value.set(
        eventTone[r.active.id],
        elapsed,
        ease(elapsed / 0.56) * ease((events[r.active.id].duration - elapsed) / 0.91),
      )
    } else u.uEvent.value.set(0, 0, 0)
    const f = 1 - Math.exp(-dt * 2.45)
    u.uAurora.value = mix(u.uAurora.value, r.active?.id === 'aurora' ? 1 : r.zone === 5 ? 0.47 : 0, f)
    u.uTide.value = mix(u.uTide.value, r.active?.id === 'tide' || r.active?.id === 'star' ? 1 : 0, f)
    this.reveal(r.cycle.opening, r.zone)
  }
  draw(dt: number, pointer = true) {
    if (pointer && this.game && this.resolution.observe(dt, this.mobile)) this.resize()
    this.phase += dt
    const t = this.phase
    this.u.uTime.value = t
    if (this.catalog?.kind !== undefined) {
      this.catalog.animate(dt, t, this.aspect, this.u.uHeight.value, this.settings.reduce)
      this.post.overlook(this.vista.texture, 0)
      this.post.draw(this.catalog.scene, this.catalog.camera, this.settings.bloom * 0.81, 0)
      return
    }
    if (!this.game) {
      this.camera.position.x = mix(
        this.camera.position.x,
        0.083 * Math.sin(t * 0.16) + this.px * 0.114,
        1 - Math.exp(-dt * 2.5),
      )
      this.camera.position.y = mix(
        this.camera.position.y,
        0.045 * Math.sin(t * 0.27) + this.py * 0.065,
        1 - Math.exp(-dt * 2.5),
      )
      this.camera.position.z = CAM_Z + 0.085 * Math.sin(t * 0.21)
      this.lake.draw(this.renderer, this.scene, this.camera, this.u.uHeight, this.settings.quality)
    } else this.playFrame(this.game, dt, pointer)
    const bloom = this.settings.bloom * (this.settings.reduce ? 0.58 : 1)
    this.post.draw(this.scene, this.camera, clamp(bloom, 0, 1.5), this.u.uFlash.value)
  }
}
