import * as T from 'three'
import { shader, type WorldUniforms } from './common'
import { Random, TAU } from '../game/math'

export type Pos = [number, number, number]
const rockVert = /* glsl */ `
attribute vec3 info;
varying vec3 vW, vInfo;
void main(){
  vInfo=info;
  #ifdef USE_INSTANCING
    vW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
  #else
    vW=(modelMatrix*vec4(position,1.)).xyz;
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}
`
const rockFrag = /* glsl */ `
varying vec3 vW, vInfo;
void main(){
  vec3 n = normalize(cross(dFdx(vW),dFdy(vW)));
  vec3 V = normalize(cameraPosition-vW);
  vec2 uv = vec2(vW.x+vW.z*.72,vW.y+vW.z*.38);
  float grain = fbm(uv*1.5+vInfo.x*1.5);
  float moss = noise(uv*8.3+grain*3.);
  float fac = sat(dot(n,normalize(vec3(-vW.x*.16,.68,-.35)))+.04);
  float shade = .14 + .75*fac + .13*grain;
  float detail = .55+.44*grain+.33*moss;
  float near = smoothstep(-15.,2.,vW.z);
  float bounce = .2+.66*pow(1.-sat(dot(n,V)),2.);
  float seam = (1.-smoothstep(.04,.12,abs(grain-.56)))*.11;
  vec3 rock = mix(vec3(.009,.014,.049),uMist*.26,.43+.43*vInfo.x);
  vec3 col = rock*(.43+.56*detail+shade*.53);
  col += (uMist*.39+vec3(.012,.016,.033)) * (shade*detail+seam) * (.45+vInfo.y);
  col += uHaze*bounce*.14*detail*shade;
  col += uTint * (.06+.27*fac)*vInfo.z*(.35+moss*.75);
  col *= mix(1.06,.68,near);
  if (uTitle>.5 && vW.y<lake+.24) col += uHaze*.075*(1.-smoothstep(lake,lake+.24,vW.y));
  if(uTitle<.5) {
    float mossArea=fbm(uv*2.+vec2(11.4,61.));
    float scatter=smoothstep(.56,.79,moss)*smoothstep(.52,.72,mossArea);
    col += uTint*scatter*(.28+.42*fac);
    float points=texture2D(uNoise,uv*.18).g;
    col += uHaze*pow(points,14.)*smoothstep(.55,.78,mossArea)*1.19;
    col*=1.19;
  }
  if(uZone==3.) col += vec3(.25,.32,.38)*pow(max(0.,n.y),3.)*grain;
  col += uHaze*exp(-length(vW-uPointer)*1.8)*(.22+.25*uActive);
  gl_FragColor=vec4(fog(col,vW),1.);
}`

export class RockBuilder {
  private p: number[] = []
  private colors: number[] = []
  constructor(private rng: Random) {}
  face(a: Pos, b: Pos, c: Pos, seed: number, light: number, glow: number) {
    this.p.push(...a, ...b, ...c)
    this.colors.push(seed, light, glow, seed, light, glow, seed, light, glow)
  }
  boulder(x: number, y: number, z: number, w: number, h: number, d: number, lean = 0, glow = 0, sides = 7) {
    const rng = this.rng
    const angles = Array.from({ length: sides }, (_, i) => ((i + rng.range(-0.19, 0.19)) * TAU) / sides)
    const shape = angles.map(() => rng.range(0.73, 1.2))
    const seed = rng.next(),
      shade = rng.range(0.2, 0.88)
    const off = rng.range(-0.4, 0.4)
    let last: Pos[] = []
    for (const [v, r] of [
      [-0.12, 0.74],
      [0.24, 1],
      [0.69, 0.81],
      [0.91, 0.58],
      [1, 0.26],
    ]) {
      const ring = angles.map((angle, i) => {
        const radius = shape[i] * r * rng.range(0.84, 1.17)
        return [
          x + w * Math.cos(angle + v * off) * radius + lean * v,
          y + h * (v + rng.range(-0.09, 0.08)),
          z + d * Math.sin(angle + v * off) * radius,
        ] as Pos
      })
      if (last.length)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides
          this.face(last[i], ring[i], ring[j], seed, shade, glow * v)
          this.face(last[i], ring[j], last[j], seed, shade, glow * v)
        }
      last = ring
    }
    for (let i = 1; i < sides - 1; i++) this.face(last[0], last[i], last[i + 1], seed, shade, glow)
  }
  mesh(u: WorldUniforms) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    geo.setAttribute('info', new T.Float32BufferAttribute(this.colors, 3))
    return new T.Mesh(geo, shader(u, rockVert, rockFrag, { side: T.DoubleSide }))
  }
}

const plantVert = /* glsl */ `
attribute vec3 pigment;
attribute float flutter;
varying vec3 vW,vCol;
void main() {
  #ifdef USE_INSTANCING
    vW=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
  #else
    vW=(modelMatrix*vec4(position,1.)).xyz;
  #endif
  vW.x+=sin(uTime*.64+position.y*3.+position.x+position.z*.32)*.023*flutter;
  vCol=pigment;
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}
`
const plantFrag = /* glsl */ `
varying vec3 vW,vCol;
void main() {
  gl_FragColor=vec4(fog(vCol,vW),1.);
}`

export class Plants {
  private p: number[] = []
  private c: number[] = []
  private flutter: number[] = []
  constructor(private rng: Random) {}
  tri(a: Pos, b: Pos, c: Pos, ca: Pos, cb: Pos, cc: Pos, wind = 1) {
    this.p.push(...a, ...b, ...c)
    this.c.push(...ca, ...cb, ...cc)
    this.flutter.push(wind, wind, wind)
  }
  leaf(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    w: number,
    tone: Pos,
    base: Pos = [0.008, 0.027, 0.055],
  ) {
    const curl = this.rng.range(-0.25, 0.25) * dy
    const a: Pos = [x, y, z],
      b: Pos = [x + dx * 0.53 + curl - w, y + dy * 0.6 + dx * 0.17, z + dz * 0.55]
    const c: Pos = [b[0] + w * 2, b[1] - dx * 0.32, b[2] + w * 0.72],
      tip: Pos = [x + dx, y + dy, z + dz]
    const m: Pos = [x + dx * 0.53 + curl, y + dy * 0.61, z + dz * 0.55 + w]
    const hi: Pos = [tone[0] * 0.6, tone[1] * 0.68, tone[2] * 0.74]
    const lo: Pos = [tone[0] * 0.26, tone[1] * 0.3, tone[2] * 0.43]
    this.tri(a, b, m, base, lo, hi)
    this.tri(a, m, c, base, hi, lo)
    this.tri(m, b, tip, hi, lo, tone)
    this.tri(m, tip, c, hi, tone, lo)
  }
  stem(a: Pos, b: Pos, w: number, col: Pos) {
    const c: Pos = [a[0] + w, a[1], a[2]],
      d: Pos = [b[0] + w * 0.86, b[1], b[2]]
    this.tri(a, b, c, col, col, col, 0)
    this.tri(c, b, d, col, col, col, 0)
  }
  tuft(x: number, y: number, z: number, h: number, violet = false, light = 1) {
    const rng = this.rng
    for (let j = 0; j < 12; j++) {
      const ang = rng.range(0, TAU),
        r = rng.range(0.2, 1) * h
      const t = rng.range(0.35, 1.06) * light
      this.leaf(
        x,
        y,
        z,
        r * Math.sin(ang) * 0.91,
        h * rng.range(0.38, 1.2) - r * 0.37,
        r * Math.cos(ang),
        h * rng.range(0.043, 0.15),
        violet ? [0.21 * t, 0.16 * t, 0.49 * t] : [0.014 * t, 0.29 * t, 0.34 * t],
      )
    }
  }
  flower(x: number, y: number, z: number, h: number, tone: Pos) {
    const tx = x + this.rng.range(-0.36, 0.36) * h
    this.stem([x, y, z], [tx, y + h, z], h * 0.025, [0.024, 0.22, 0.26])
    const r = h * this.rng.range(0.12, 0.24)
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.13) * TAU) / 5
      this.leaf(
        tx,
        y + h,
        z,
        Math.cos(a) * r,
        Math.sin(a) * r * 0.68 + r * 0.48,
        Math.sin(a) * r * 0.87,
        r * 0.3,
        tone,
        [0.12, 0.31, 0.48],
      )
    }
  }
  vine(x: number, y: number, z: number, len: number, scale: number, bright = false) {
    const rng = this.rng
    const steps = Math.max(3, Math.ceil(len / (scale * 0.13)))
    let q: Pos = [x, y, z]
    const phase = rng.range(0, TAU)
    for (let j = 1; j <= steps; j++) {
      const t = j / steps
      const pos: Pos = [
        x + scale * (0.14 * Math.sin(t * 6 + phase) + 0.11 * Math.sin(t * 3.3 + phase)),
        y - t * len,
        z + scale * 0.19 * Math.sin(t * 4),
      ]
      this.stem(q, pos, 0.022 * scale, [0.005, 0.048, 0.082])
      const w = scale * rng.range(0.11, 0.29) * (1 - t * 0.48)
      const v = rng.range(0.38, 1.28) * (bright ? 1.55 : 0.7)
      if (rng.next() > 0.17)
        this.leaf(...pos, (j % 2 === 0 ? -1 : 1) * w, -w * rng.range(0.85, 1.93), w * 0.71, w * 0.32, [
          0.02 * v,
          0.2 * v,
          0.23 * v,
        ])
      q = pos
    }
  }
  mesh(u: WorldUniforms) {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    geom.setAttribute('pigment', new T.Float32BufferAttribute(this.c, 3))
    geom.setAttribute('flutter', new T.Float32BufferAttribute(this.flutter, 1))
    return new T.Mesh(geom, shader(u, plantVert, plantFrag, { side: T.DoubleSide }))
  }
}

export interface Glint {
  x: number
  y: number
  z: number
  size: number
  color: Pos
  drift?: number
  star?: number
  speed?: number
}
export function fireflies(u: WorldUniforms, set: Glint[]) {
  const pos: number[] = [],
    pigment: number[] = [],
    props: number[] = []
  for (const g of set) {
    pos.push(g.x, g.y, g.z)
    pigment.push(...g.color)
    props.push(g.size, g.drift ?? 0, g.star ?? 0, g.speed ?? 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('pigment', new T.Float32BufferAttribute(pigment, 3))
  geo.setAttribute('props', new T.Float32BufferAttribute(props, 4))
  const mat = shader(
    u,
    /* glsl */ `
    attribute vec3 pigment;
    attribute vec4 props;
    uniform float uHeight;
    varying vec3 vCol;
    varying float vStar, vWing, vFade;
    void main(){
      float s = hash21(position.xy+position.z);
      float t = uTime*props.w;
      vec3 p=position;
      p+=props.y*vec3(sin(t*.34+s*61.),sin(t*.57+s*31.),cos(t*.34+s*48.));
      bool mine=uTitle<.5;
      float size=1.;
      vWing=.2+.8*abs(sin(t*5.8+s*6.28));
      vFade=1.;
      if(mine) {
        bool vertical=uAspect<1.;
        if(uZone==1. && props.z>1.) {
          p.xy+=vec2(.77*cos(t*.89+s*3.6),.53*sin(t*1.28)-.22*sin(t*1.81));
          size=1.6;
        } else if(uZone==2.) {
          p+=vec3(.14*cos(2.8*t),.38*sin(t*.65),.29*cos(t*.5));
        } else if(uZone!=5.) {
          float rate=uZone==3.?.071:uZone==4.?.29:.43;
          float phase=fract(s+t*rate);
          float dist=14.*phase-7.;
          if(vertical) p.x=dist*1.78; else p.y=-dist;
          vFade=smoothstep(0.,.14,phase)*(1.-smoothstep(.86,1.,phase));
          if(uZone==3.) p.x+=.29*cos(t*.84+phase*6.28);
        }
      }
      vec4 eye=modelViewMatrix*vec4(p,1.);
      float blink=.5+.5*sin(s*73.+t*(1.+s*.76));
      float sparkle=pow(blink,5.);
      vCol=pigment*(.39+.53*blink+.52*sparkle);
      vStar=props.z;
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(size*props.x*(.86+.38*sparkle)*uHeight/max(1.,-eye.z),1.,245.);
    }`,
    /* glsl */ `
    varying vec3 vCol;
    varying float vStar, vWing, vFade;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=length(p);
      float a=exp(-r*r*6.)*.20+exp(-r*r*58.)*.37+exp(-r*r*220.)*1.24;
      a+=vStar*pow(max(0.,1.-min(abs(p.x)*2.,abs(p.y)*3.)-r),9.)*.82;
      if(vStar<-.1) a=pow(max(0.,1.-r*r),4.)*.76;
      if(uTitle<.5) {
        if(uZone==1. && vStar>1.) {
          vec2 wing=vec2(abs(p.x)/vWing,p.y);
          float u=length(vec2((wing.x-.39)*1.14,(wing.y+.18+.56*(wing.x-.39))*2.03));
          float l=length((wing-vec2(.25,.19))*vec2(1.37,1.74));
          a=.28*a+.78*(1.-smoothstep(.068,.42,u))+.66*(1.-smoothstep(.023,.27,l));
        } else if((uZone==0.||uZone==4.)&&vStar<.5) {
          float line=exp(-sq(p.x)*293.)*exp(-sq(p.y)*3.8);
          float drop=exp(-dot(p-vec2(0.,.42),p-vec2(0.,.42))*82.);
          a=uZone==0.?.24*line+.57*drop:.43*line+.46*drop;
        } else if(uZone==3.) {
          float angle=atan(p.y,p.x);
          a=.64*a+.28*pow(max(0.,1.-abs(sin(angle*3.))*2.6-r),3.);
        }
      }
      gl_FragColor=vec4(vCol*a*vFade,1.);
    }`,
    { blending: T.AdditiveBlending, depthWrite: false, transparent: true },
  )
  const points = new T.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 3
  return points
}
