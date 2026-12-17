import * as T from 'three'
import { Random } from '../game/math'

import { DESIGN } from '../game/space'
export { DESIGN, FOV, TAN, CAM_Z } from '../game/space'
export const LAKE = -2.18

export function noiseTexture() {
  const data = new Uint8Array(256 * 256 * 4)
  const rng = new Random(17)
  for (let i = 0; i < data.length; i++) data[i] = rng.int(256)
  const tex = new T.DataTexture(data, 256, 256)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function uniforms() {
  return {
    uSim: { value: 0 },
    uHeight: { value: 800 },
    uTime: { value: 0 },
    uAspect: { value: DESIGN },
    uNoise: { value: noiseTexture() },
    uTint: { value: new T.Vector3(0.09, 0.57, 0.94) },
    uMist: { value: new T.Vector3(0.105, 0.226, 0.49) },
    uHaze: { value: new T.Vector3(0.24, 0.65, 0.89) },
    uFlash: { value: 0 },
    uTide: { value: 0 },
    uAurora: { value: 0 },
    uShift: { value: 0 },
    uSurface: { value: -1 },
    uTitle: { value: 1 },
    uZone: { value: 0 },
    uReduce: { value: 1 },
    uDetail: { value: 1 },
    uPointer: { value: new T.Vector3(100, 100, 100) },
    uEvent: { value: new T.Vector3() },
    uWell: { value: new T.Vector3() },
    uActive: { value: 0 },
    uExhibit: { value: 0 },
  }
}

export type WorldUniforms = ReturnType<typeof uniforms>

export const glsl = /* glsl */ `
uniform float uTime, uAspect, uShift, uSurface, uTitle, uZone, uDetail, uFlash, uTide, uAurora, uReduce, uActive, uExhibit;
uniform vec3 uTint, uMist, uHaze, uPointer, uWell, uEvent;
uniform sampler2D uNoise;
const float lake = ${LAKE};
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return texture2D(uNoise,(i+f*f*(3.-2.*f)+.5)/256.).r;
}
float fbm(vec2 p) {
  mat2 m = mat2(1.66,1.22,-1.22,1.66);
  float f = .53 * noise(p); p = m*p;
  f += .275 * noise(p); p = m*p;
  f += .135 * noise(p); p = m*p;
  return f + .06 * noise(p);
}
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3,p3.yzx + 33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float sat(float a) { return clamp(a,0.,1.); }
float sq(float x) { return x*x; }
vec3 fog(vec3 col, vec3 p) {
  float z = max(0., -p.z - 1.);
  float d = max(2., 12. - p.z);
  float glow = exp(-2.8*abs(p.y+1.)/d - sq(2.4*p.x/d));
  vec3 mist = mix(uMist, uHaze, clamp(glow * .89,0.,1.));
  if (uTitle<.5) {
    float farZ=max(0.,-p.z);
    float shade=exp(-farZ*.146);
    return col*(.33+.66*shade)*shade + uMist*(.10+.43*(1.-shade));
  }
  return mix(col, mist, 1.-exp(-z*.027));
}
`

export function shader(
  uniforms: WorldUniforms,
  vertexShader: string,
  fragmentShader: string,
  options: T.ShaderMaterialParameters = {},
) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: glsl + vertexShader,
    fragmentShader: glsl + fragmentShader,
    ...options,
  })
}

export function disposeTree(parent: T.Object3D) {
  parent.traverse((node) => {
    if (node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Line) {
      node.geometry.dispose()
      if (Array.isArray(node.material)) node.material.forEach((m: T.Material) => m.dispose())
      else node.material.dispose()
      if (node instanceof T.InstancedMesh) node.dispose()
    }
  })
  parent.clear()
}

export const fullscreen = /* glsl */ `
varying vec2 vUv;
void main() { vUv=uv; gl_Position=vec4(position.xy,1.,1.); }
`

export function screen(material: T.ShaderMaterial, order = -10) {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = order
  material.depthWrite = false
  material.depthTest = false
  return mesh
}
