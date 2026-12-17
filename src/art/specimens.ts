import * as T from 'three'
import { crystals, type Kind } from '../game/content'
import { clamp, Random, TAU } from '../game/math'
import type { GemPose } from '../game/space'
import { fullscreen, screen, shader, uniforms } from './common'
import { gemGarden } from './gems'
import { tones } from './light'
import { fireflies, type Glint } from './terrain'
import { finishes } from './relic'

// A small collection grown from the same cuts and material as the mine.
// Each species uses its characteristic way of growing.
function specimen(index: Kind, u: ReturnType<typeof uniforms>) {
  const root = new T.Group()
  const def = crystals[index]
  const rng = new Random(382 + index)
  const pieces: GemPose[] = []
  const point = (
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    tilt: number,
    lean: number,
    thick = w,
  ) => {
    pieces.push({
      x,
      y,
      z,
      length: l,
      width: w,
      thick,
      tilt,
      lean,
      cut: def.cut,
      seed: rng.next(),
      twist: rng.range(-0.44, 0.46),
      tone: index === 9 ? finishes.star : def.tone,
    })
  }
  if (index === 2 || index === 3) {
    const calcite = index === 3
    point(calcite ? -0.42 : -0.11, -0.92, 0, 1.98, 1, calcite ? 0.17 : -0.33, 0.39, 0.95)
    point(calcite ? -0.26 : 0.57, -1.03, 0.53, 1.07, 0.54, calcite ? 0.26 : -0.27, 0.38, 0.61)
    point(-0.89, -1, -0.26, 0.86, 0.48, 0.25, 0.37)
  } else if (index === 5) {
    for (let i = -3; i < 4; i++)
      point(0.29 * i, -1.37, 0.07 * i, 2.85 - 0.43 * Math.abs(i), 0.16, -0.16 - 0.09 * i, 0.26, 0.68)
  } else if (index === 6) {
    for (let i = 0; i < 15; i++) {
      const k = i < 8 ? 1 : 0.69
      point(
        0,
        0,
        0,
        1.55 * k,
        0.42 * k,
        (i * TAU) / (i < 8 ? 8 : 7),
        rng.range(0.08, 0.21) + (1 - k) * 1.77,
        0.23,
      )
    }
    point(0, 0, 0, 0.92, 0.43, 0, 1.44)
  } else if (index === 8 || index === 9) {
    point(0, -1.44, 0, 2.94, 1.06, 0.02, 0.17, 1.1)
  } else {
    const count = index === 4 ? 31 : index === 1 ? 16 : 6
    point(0, -1.36, 0, 3.02, index === 4 ? 0.13 : 0.62, -0.09, 0.17)
    for (let i = 0; i < count; i++) {
      const a = (TAU * i) / count,
        d = rng.range(0.16, 0.64)
      const x = Math.sin(a) * d,
        z = Math.cos(a) * d
      const l = rng.range(1.01, index === 4 ? 2.89 : 2.22) - z * 0.56
      point(
        x,
        -1.29,
        z,
        l,
        index === 4 ? rng.range(0.041, 0.13) : l * 0.175,
        -x * 0.81 + 0.1,
        z * 0.69 + 0.16,
      )
    }
  }
  gemGarden(root, u, pieces)
  return root
}

const TILE = 160,
  COLUMNS = 5
export class Specimens {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(36, 1, 0.05, 60)
  readonly u = uniforms()
  private groups = crystals.map((_, i) => specimen(i as Kind, this.u))
  private display = new T.Group()
  private decor = new T.Group()
  private thumbnails?: Promise<ImageData>
  kind?: Kind
  private turn = 0.32
  private pitch = 0.16
  private touched = false
  private speed = 0
  private idle = 0
  constructor(private renderer: T.WebGLRenderer) {
    this.u.uExhibit.value = 1
    const rng = new Random(7023)
    const lights: Glint[] = []
    for (let i = 0; i < 310; i++)
      lights.push({
        x: rng.range(-9, 9),
        y: rng.range(-4.5, 4.5),
        z: rng.range(-4.4, 2.6),
        color: rng.next() < 0.7 ? [0.32, 0.63, 0.97] : [1.1, 0.81, 0.41],
        size: rng.range(0.04, 0.21),
        speed: rng.range(0.4, 1.13),
        drift: 0.26,
        star: 1.2,
      })
    this.decor.add(fireflies(this.u, lights))
    this.decor.add(
      screen(
        shader(
          this.u,
          fullscreen,
          /* glsl */ `
      varying vec2 vUv;
      void main(){
        vec2 p=(vUv-.5)*vec2(uAspect,1.);
        float d=length(p);
        float grain=fbm(p*6.+vec2(.06*uTime,.01*uTime));
        vec3 bed=mix(vec3(.019,.032,.082),vec3(.028,.089,.177),exp(-d*d*4.));
        float rays=fbm(vec2((p.x-.07)/(1.22-vUv.y)*11.+.047*uTime,p.y));
        bed+=uTint*exp(-d*d*9.)*(.072+.28*grain);
        bed+=vec3(.13,.21,.31)*sq(rays)*smoothstep(-.3,1.,p.y)*1.84;
        gl_FragColor=vec4(bed,1.);
      }`,
        ),
      ),
    )
    this.groups.forEach((g) => this.display.add(g))
    this.scene.add(this.display, this.decor)
    this.camera.position.z = 9.4
  }
  private choose(index: Kind) {
    this.groups.forEach((g, i) => {
      g.visible = i === index
    })
    this.u.uTint.value.set(...tones[crystals[index].tone])
  }
  open(index: Kind) {
    this.kind = index
    this.choose(index)
    this.turn = 0.37
    this.pitch = 0.14
    this.idle = this.speed = 0
    this.touched = false
  }
  drag(x: number, y: number) {
    this.touched = true
    this.idle = 0
    this.turn += x
    this.pitch = clamp(this.pitch + y, -1.4, 1.4)
    this.speed = clamp(x * 30, -2.7, 2.7)
  }
  release() {
    this.touched = false
  }
  animate(dt: number, time: number, aspect: number, height: number, reduce: boolean) {
    this.u.uTime.value = time
    this.u.uReduce.value = reduce ? 0.38 : 1
    this.u.uHeight.value = height
    this.u.uAspect.value = aspect
    this.camera.aspect = aspect
    this.camera.position.z = 9.4 * Math.max(1, 0.72 / aspect)
    this.camera.updateProjectionMatrix()
    if (!this.touched) {
      this.idle += dt
      this.turn += dt * (this.speed + (reduce ? 0 : 0.21 * clamp((this.idle - 0.65) * 1.6)))
      this.speed *= Math.exp(-dt * 5.2)
    }
    this.display.rotation.set(this.pitch, this.turn, 0, 'XYZ')
    this.display.position.y = 0.08 + (reduce ? 0 : Math.sin(time * 1.41) * 0.057)
  }

  // Render the ten thumbnails together. One atlas readback for the lifetime
  // of the app keeps the catalog light and avoids opening more GL contexts.
  private async makeAtlas() {
    const r = this.renderer
    const atlas = new T.WebGLRenderTarget(TILE * COLUMNS, TILE * 2)
    const pixels = new Uint8Array(atlas.width * atlas.height * 4)
    const oldColor = r.getClearColor(new T.Color())
    const oldAlpha = r.getClearAlpha()
    const clear = r.autoClear
    r.setClearColor(0, 0)
    r.setRenderTarget(atlas)
    r.clear()
    r.autoClear = false
    this.decor.visible = false
    this.camera.position.z = 6.06
    this.display.rotation.set(0.21, 0.38, 0)
    for (let i = 0; i < crystals.length; i++) {
      this.choose(i as Kind)
      atlas.viewport.set((i % COLUMNS) * TILE, Math.floor(i / COLUMNS) * TILE, TILE, TILE)
      r.setRenderTarget(atlas)
      r.render(this.scene, this.camera)
    }
    this.decor.visible = true
    r.setRenderTarget(null)
    r.setClearColor(oldColor, oldAlpha)
    r.autoClear = clear
    try {
      await r.readRenderTargetPixelsAsync(atlas, 0, 0, atlas.width, atlas.height, pixels)
      return new ImageData(new Uint8ClampedArray(pixels.buffer), atlas.width, atlas.height)
    } finally {
      atlas.dispose()
    }
  }
  async populate(parent: HTMLElement) {
    const canvases = parent.querySelectorAll<HTMLCanvasElement>('canvas[data-kind]')
    if (!canvases.length) return
    const atlas = await (this.thumbnails ??= this.makeAtlas())
    for (const canvas of canvases) {
      canvas.width = canvas.height = TILE
      const i = Number(canvas.dataset.kind)
      canvas.getContext('2d')?.putImageData(atlas, -(i % COLUMNS) * TILE, -Math.floor(i / COLUMNS) * TILE)
    }
  }
}
