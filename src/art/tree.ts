import * as T from 'three'
import { Random, TAU } from '../game/math'
import { shader, type WorldUniforms } from './common'
import type { Glint, Plants } from './terrain'

const barkVertex = /* glsl */ `
  attribute float groove;
  varying vec3 vW;
  varying float vGroove;
  void main(){
    vW=position;
    vGroove=groove;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`
const barkFragment = /* glsl */ `
  varying vec3 vW;
  varying float vGroove;
  void main(){
    vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));
    float light=sat(dot(n,normalize(vec3(-.6,.62,-.24)))+.29);
    float grain=fbm(vec2(vW.x+vW.z,vW.y*.21)*12.);
    vec3 col=mix(vec3(.025,.032,.104),vec3(.105,.236,.28),light)*(.64+.68*grain);
    float vein=pow(sat(vGroove),9.)*(.28+.78*grain);
    col += vec3(.55,.37,.12)*vein;
    gl_FragColor=vec4(col,1.);
  }
`

const leafVertex = /* glsl */ `
  attribute vec3 pigment;
  varying vec3 vColor;
  void main(){
    vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
    float ripple=sin(world.x*3.53+world.y*1.83+uTime*1.2);
    world.xy+=vec2(.039,.022)*ripple*position.y;
    vColor=pigment*(.16+.94*position.y)*(.93+.13*ripple);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
  }
`
const leafFragment = /* glsl */ `
  varying vec3 vColor;
  void main(){gl_FragColor=vec4(vColor,1.);}
`

// Boughs follow curved spines with a parallel-transported cross section. As a
// result the grooves stay continuous even where a branch turns almost sideways.
export function worldTree(
  root: T.Group,
  u: WorldUniforms,
  plants: Plants,
  lights: Glint[],
  base: T.Vector3,
  scale: number,
  stage: number,
) {
  const rng = new Random(227541)
  const p: number[] = [],
    grooves: number[] = []
  const leafTransforms: T.Matrix4[] = [],
    pigments: number[] = []
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z).multiplyScalar(scale).add(base)
  const q = new T.Quaternion(),
    euler = new T.Euler()
  const place = (origin: T.Vector3, off: T.Vector3) => origin.clone().add(off.multiplyScalar(scale))
  function bough(points: T.Vector3[], w: number, end: number, steps: number) {
    const spine = new T.CatmullRomCurve3(points)
    const frames = spine.computeFrenetFrames(steps, false)
    const sides = w > 0.1 ? 10 : 6
    const profile = Array.from({ length: sides }, () => rng.range(0.78, 1.26))
    const veins = Array.from({ length: sides }, () => rng.range(0.35, 1.12))
    let last: T.Vector3[] = []
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        center = spine.getPointAt(t)
      const ring: T.Vector3[] = []
      for (let i = 0; i < sides; i++) {
        const a = ((i + 0.18 * Math.sin(t * 8) + t * 0.35) * TAU) / sides
        const r = (w + (end - w) * t) * scale * profile[i]
        ring.push(
          center
            .clone()
            .addScaledVector(frames.normals[j], Math.sin(a) * r)
            .addScaledVector(frames.binormals[j], Math.cos(a) * r),
        )
      }
      if (j > 0)
        for (let i = 0; i < sides; i++) {
          const k = (i + 1) % sides
          for (const x of [last[i], ring[i], ring[k], last[i], ring[k], last[k]]) p.push(x.x, x.y, x.z)
          grooves.push(veins[i], veins[i], veins[k], veins[i], veins[k], veins[k])
        }
      last = ring
    }
  }
  function foliage(at: T.Vector3, r: number, warm: number) {
    const count = stage < 4 ? 64 : stage < 6 ? 105 : 153
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, TAU),
        s = Math.sqrt(rng.next())
      const dx = Math.sin(a) * r * s,
        dz = Math.cos(a) * r * s * 0.78
      const y = rng.range(-0.15, 0.31) * r + r * (0.3 - s * s * 0.46)
      const pt = place(at, new T.Vector3(dx, y, dz))
      const h = scale * rng.range(0.16, 0.46)
      q.setFromEuler(
        euler.set(rng.range(-1.14, 1.14), rng.range(0, TAU), -dx * 1.59 + rng.range(-1.39, 1.39), 'ZXY'),
      )
      leafTransforms.push(new T.Matrix4().compose(pt, q, new T.Vector3(h * 0.26, h, h * 0.13)))
      const f = rng.range(0.52, 1.13) * (0.84 + y * 0.69)
      const rose = warm > 0.72 || rng.next() < 0.17
      if (rose) pigments.push(0.73 * f, 0.35 * f, 0.82 * f)
      else pigments.push(0.085 * f, 0.67 * f, (warm * 0.32 + 0.65) * f)
      if (i % 23 === 0)
        lights.push({
          x: pt.x,
          y: pt.y + h * 0.42,
          z: pt.z + 0.04,
          size: rng.range(0.15, 0.56) * scale,
          color: rose ? [1.19, 0.66, 0.39] : [0.35, 0.99, 1.08],
          star: 0.69,
        })
    }
    if (stage >= 4 && rng.next() < 0.78) {
      const a = at.x + rng.range(-0.5, 0.5) * r * scale
      const h = rng.range(0.43, 1.86) * scale
      const offset = r * 0.38 * scale
      plants.vine(a, at.y, at.z + offset, h, 0.45 * scale, true)
      for (let i = 0; i < 7; i++)
        lights.push({
          x: a + rng.range(-0.09, 0.09) * scale,
          y: at.y - i * 0.143 * h,
          z: at.z + offset + 0.03,
          size: rng.range(0.09, 0.24) * scale,
          color: [0.93, 0.7, 0.29],
          drift: 0.046 * scale,
        })
    }
  }
  function fork(start: T.Vector3, dx: number, dy: number, dz: number, w: number, depth: number) {
    const dest = place(start, new T.Vector3(dx, dy, dz))
    const joint = place(
      start,
      new T.Vector3(dx * rng.range(0.36, 0.84), dy * rng.range(0.09, 0.61), dz * 0.41),
    )
    const mid = place(start, new T.Vector3(dx * 0.21, dy * 0.24, dz * 0.14))
    bough([start, mid, joint, dest], w, w * 0.39, depth > 0 ? 6 : 4)
    if (depth > 0) {
      for (const dir of [-1, 1]) {
        const a = Math.atan2(dx, dy) + dir * rng.range(0.46, 0.95)
        const len = Math.hypot(dx, dy, dz) * rng.range(0.47, 0.71)
        fork(
          dest,
          Math.sin(a) * len,
          0.21 + Math.abs(Math.cos(a)) * len,
          rng.range(-0.94, 0.94) * len,
          w * 0.47,
          depth - 1,
        )
      }
      if (rng.next() < 0.64) foliage(dest, 0.83, rng.next())
    } else foliage(dest, rng.range(0.71, 1.13), rng.next())
  }
  const axis = [
    v(0, -0.19, 0),
    v(-0.19, 0.86, 0.08),
    v(0.16, 1.71, 0.06),
    v(0.11, 2.29, -0.02),
    v(-0.28, 2.94, 0),
    v(-0.31, 3.42, -0.09),
    v(0.22, 4.14, 0),
    v(0.08, 4.94, 0),
  ]
  bough(axis, 0.42, 0.061, 28)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10,
      k = Math.cos(a),
      s = Math.sin(a)
    bough(
      [
        v(-0.06, 0.98, 0),
        v(k * 0.47, 0.31, s * 0.41),
        v(k * 1.04, 0.085, s * 0.84),
        v(k * rng.range(1.6, 2.75), -0.18, s * 1.18),
      ],
      0.19,
      0.021,
      9,
    )
  }
  const depth = stage < 4 ? 1 : 2
  fork(axis[2], -1.72, 0.96, -0.24, 0.22, depth)
  fork(axis[2], 1.88, 1.24, 0.49, 0.21, depth)
  fork(axis[3], 0.96, 0.83, -1.23, 0.16, depth)
  fork(axis[4], -1.56, 0.94, 0.27, 0.15, depth)
  fork(axis[5], 1.28, 0.83, -0.34, 0.14, depth)
  fork(axis[6], -1.14, 0.94, -0.78, 0.11, depth)
  fork(axis[6], 0.78, 0.91, 0.12, 0.12, depth)
  fork(axis[7], 0.14, 0.66, -0.1, 0.062, 1)
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  shape.setAttribute('groove', new T.Float32BufferAttribute(grooves, 1))
  root.add(new T.Mesh(shape, shader(u, barkVertex, barkFragment, { side: T.DoubleSide })))
  const leaf = new T.BufferGeometry()
  leaf.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, 0, -0.66, 0.51, 0, 0, 0.58, 1, 0.68, 0.52, 0, 0, 1, 0.08], 3),
  )
  leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 2, 4, 2, 3, 4])
  leaf.setAttribute('pigment', new T.InstancedBufferAttribute(new Float32Array(pigments), 3))
  const mesh = new T.InstancedMesh(
    leaf,
    shader(u, leafVertex, leafFragment, { side: T.DoubleSide }),
    leafTransforms.length,
  )
  leafTransforms.forEach((m, i) => mesh.setMatrixAt(i, m))
  mesh.frustumCulled = false
  root.add(mesh)
}
