import * as T from 'three'
import { MAX_MOTES } from '../game/loot'
import { shader, type WorldUniforms } from './common'
import type { Pos } from './terrain'

export const tones: Pos[] = [
  [0.13, 0.79, 1.35],
  [0.74, 0.25, 1.38],
  [0.1, 1.12, 0.87],
  [0.85, 1.12, 1.35],
  [1.38, 0.34, 0.78],
  [1.45, 0.77, 0.11],
  [0.24, 1.21, 0.46],
  [0.55, 0.47, 1.4],
  [1.08, 0.63, 1.35],
  [0.23, 0.45, 1.31],
]
export const ivory: Pos = [1.43, 1.21, 0.71]

export class GlowBatch {
  readonly mesh: T.Points
  private positions = new T.BufferAttribute(new Float32Array((MAX_MOTES + 512) * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  private colors = new T.BufferAttribute(new Float32Array((MAX_MOTES + 512) * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  private props = new T.BufferAttribute(new Float32Array((MAX_MOTES + 512) * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  private count = 0
  constructor(u: WorldUniforms) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', this.positions)
    geo.setAttribute('pigment', this.colors)
    geo.setAttribute('props', this.props)
    const mat = shader(
      u,
      /* glsl */ `
      attribute vec3 pigment, props;
      uniform float uHeight;
      varying vec3 vCol;
      varying vec2 vKind;
      void main() {
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        float scale=uAspect<1.?uAspect*.62:1.;
        gl_PointSize=clamp(props.x*scale*uHeight*.094,1.,488.);
        vCol=pigment;
        vKind=props.yz;
      }
    `,
      /* glsl */ `
      varying vec3 vCol;
      varying vec2 vKind;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        float d=length(p);
        float type=vKind.x, seed=vKind.y;
        float alpha=exp(-sq(d)*6.5)*.17+exp(-sq(d)*39.)*.55;
        float heart=exp(-sq(d)*162.);
        vec3 color=vCol;
        if(type<.5) {
          float angle=atan(p.y,p.x)+seed;
          float ruby=d*(.86+.15*cos(angle*4.));
          alpha += .62*(1.-smoothstep(.09,.31,ruby));
          heart*=1.46;
        } else if(type<1.5) {
          alpha = pow(sat(1.-d*d),3.)*.55;
          heart=0.;
        } else if(type<2.5) {
          alpha+=pow(max(0.,1.-min(abs(p.x)*2.,abs(p.y)*2.6)-d),6.)*1.58;
        } else {
          float ring=abs(d-.72);
          alpha=.3*exp(-d*d*1.7)+exp(-ring*52.)*.42;
          heart=.02;
        }
        gl_FragColor=vec4((color*alpha+mix(color,vec3(1.),.56)*heart)*(1.-smoothstep(.74,1.,d)),1.);
      }
    `,
      { blending: T.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false },
    )
    this.mesh = new T.Points(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 14
  }
  add(x: number, y: number, size: number, col: Pos, intensity: number, type = 0, spin = 0) {
    const i = this.count
    if (i >= this.positions.count) return
    this.positions.setXYZ(i, x, y, 0)
    this.colors.setXYZ(i, col[0] * intensity, col[1] * intensity, col[2] * intensity)
    this.props.setXYZ(i, size, type, spin)
    this.count++
  }
  commit() {
    this.mesh.geometry.setDrawRange(0, this.count)
    for (const a of [this.positions, this.colors, this.props]) {
      a.clearUpdateRanges()
      if (this.count) a.addUpdateRange(0, this.count * a.itemSize)
      a.needsUpdate = true
    }
    this.count = 0
  }
}

const MAX_SEGMENTS = 7800
export class Ribbons {
  readonly mesh: T.Mesh
  private pos = new T.BufferAttribute(new Float32Array(MAX_SEGMENTS * 4 * 3), 3).setUsage(T.DynamicDrawUsage)
  private colors = new T.BufferAttribute(new Float32Array(MAX_SEGMENTS * 4 * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  private count = 0
  constructor(u: WorldUniforms) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', this.pos)
    geo.setAttribute('pigment', this.colors)
    const sides = new Float32Array(MAX_SEGMENTS * 4)
    const indices = new Uint16Array(MAX_SEGMENTS * 6)
    for (let i = 0; i < MAX_SEGMENTS; i++) {
      const k = i * 4
      sides.set([-1, 1, 1, -1], k)
      indices.set([k, k + 1, k + 2, k, k + 2, k + 3], i * 6)
    }
    geo.setAttribute('side', new T.BufferAttribute(sides, 1))
    geo.setIndex(new T.BufferAttribute(indices, 1))
    const mat = shader(
      u,
      /* glsl */ `
      attribute vec3 pigment;
      attribute float side;
      varying vec3 vCol;
      varying float vS;
      void main() {
        vCol=pigment;vS=side;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      /* glsl */ `
      varying vec3 vCol;
      varying float vS;
      void main() {
        float r=abs(vS);
        vec3 col=vCol*exp(-5.*r*r)*.64+vCol*exp(-38.*r*r);
        gl_FragColor=vec4(col,1.);
      }`,
      {
        side: T.DoubleSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      },
    )
    mat.forceSinglePass = true
    this.mesh = new T.Mesh(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 12
  }
  line(
    x: number,
    y: number,
    tx: number,
    ty: number,
    width: number,
    c: Pos,
    intensity: number,
    fade = 1,
    end = 1,
  ) {
    if (this.count >= MAX_SEGMENTS) return
    const dx = tx - x,
      dy = ty - y
    const len = Math.sqrt(dx * dx + dy * dy)
    if (len < 0.0002) return
    const ox = (dy / len) * width,
      oy = (-dx / len) * width
    const k = this.count++ * 4
    this.pos.setXYZ(k, x - ox, y - oy, 0)
    this.pos.setXYZ(k + 1, x + ox, y + oy, 0)
    this.pos.setXYZ(k + 2, tx + ox * end, ty + oy * end, 0)
    this.pos.setXYZ(k + 3, tx - ox * end, ty - oy * end, 0)
    for (let j = 0; j < 4; j++) {
      const f = intensity * (j < 2 ? 1 : fade)
      this.colors.setXYZ(k + j, c[0] * f, c[1] * f, c[2] * f)
    }
  }
  commit() {
    this.mesh.geometry.setDrawRange(0, this.count * 6)
    for (const a of [this.pos, this.colors]) {
      a.clearUpdateRanges()
      if (this.count) a.addUpdateRange(0, this.count * 12)
      a.needsUpdate = true
    }
    this.count = 0
  }
}

// Compact animated cursor. The sprite is a procedural core, two swept wings
// and diffraction spikes, measured in screen pixels to keep touch targets legible.
export function makeWisp(u: WorldUniforms) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0], 3))
  const mat = shader(
    u,
    /* glsl */ `
    uniform float uHeight;
    void main(){
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(uHeight*(uAspect<1.?.124:.15),69.,260.);
    }
  `,
    /* glsl */ `
    void main(){
      vec2 q=gl_PointCoord-.5;
      float t=uTime;
      float r=length(q);
      float a=atan(q.y,q.x);
      float f=.5+.5*sin(t*3.9);
      float k=uActive*.025;
      float disc=1.-smoothstep(.049+k,.077+k,r);
      float aura=exp(-r*r*33.)*.47+exp(-r*r*148.)*.61;
      vec2 p=vec2(abs(q.x),q.y);
      p.y+=.011*f+sin(p.x*13.)*p.x*.2;
      float wing=length(vec2((p.x-.113)*.69,(p.y+.076+(.56+f*.33)*(p.x-.113))*2.6));
      float shine=pow(max(0.,1.-min(abs(q.x)*7.,abs(q.y)*9.)-r*1.72),6.);
      float loop=abs(r-(.147+.015*f+k*2.));
      float trace=exp(-loop*185.)*smoothstep(.48,.94,cos(a*3.-t*2.69));
      vec3 gold=vec3(1.26,.71,.14);
      vec3 c=gold*aura+vec3(1.35,1.21,1.)*(disc+shine*1.2+trace*.76);
      c+=mix(gold,vec3(1.48,1.28,.82),.61)*(1.-smoothstep(.035,.095,wing));
      float alpha=sat(disc+aura*.78+.67*(1.-smoothstep(.027,.11,wing))+shine+trace);
      gl_FragColor=vec4(c,alpha);
    }
  `,
    {
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
    },
  )
  const p = new T.Points(geo, mat)
  p.frustumCulled = false
  p.renderOrder = 19
  return p
}
