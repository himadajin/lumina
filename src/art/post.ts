import * as T from 'three'
import { fullscreen, screen } from './common'

const down = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map;
uniform vec2 stepPx;
uniform float extract;
void main() {
  vec3 c = vec3(0.);
  for (int i=-1;i<=1;i+=2) for (int j=-1;j<=1;j+=2) {
    vec3 t = texture2D(map, vUv + vec2(float(i),float(j))*stepPx).rgb;
    float peak = max(t.r,max(t.g,t.b));
    float compress = 1.0/(1.+max(0.,peak-1.05)*.93);
    c += t * mix(1.,compress*smoothstep(.55,1.32,peak),extract);
  }
  gl_FragColor = vec4(c*.25,1.);
}`
const up = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map;
uniform vec2 stepPx;
void main() {
  vec3 c = texture2D(map,vUv+stepPx*vec2(-1.,0.)).rgb + texture2D(map,vUv+stepPx*vec2(1.,0.)).rgb;
  c += texture2D(map,vUv+stepPx*vec2(0.,-1.)).rgb + texture2D(map,vUv+stepPx*vec2(0.,1.)).rgb;
  gl_FragColor = vec4(c*.235,1.);
}`
const finish = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map, shine, vista;
uniform float reveal;
uniform float glow, flash, aa;
uniform vec2 pixel;
float brightness(vec3 c) {return dot(c,vec3(.28,.57,.15));}
vec3 contour(vec3 c) {
  // Follow a high-contrast edge by a few texels, preserving thin highlights.
  vec2 d=pixel*.69;
  vec3 a=texture2D(map,vUv-d).rgb;
  vec3 b=texture2D(map,vUv+d*vec2(1.,-1.)).rgb;
  vec3 e=texture2D(map,vUv+d).rgb;
  vec3 f=texture2D(map,vUv+d*vec2(-1.,1.)).rgb;
  vec4 l=vec4(brightness(a),brightness(b),brightness(e),brightness(f));
  float lo=min(min(l.x,l.y),min(l.z,l.w));
  float hi=max(max(l.x,l.y),max(l.z,l.w));
  if(hi-lo<max(.043,hi*.093)) return c;
  vec2 along=vec2((l.w+l.z)-(l.x+l.y),(l.x+l.w)-(l.y+l.z));
  vec2 stepDir=pixel*clamp(along/(min(abs(along.x),abs(along.y))+.043),vec2(-4.),vec2(4.));
  vec3 filtered=.5*(texture2D(map,vUv+stepDir*.25).rgb+texture2D(map,vUv-stepDir*.25).rgb);
  vec3 near=(a+b+e+f)*.25;
  float strength=smoothstep(.045,.28,hi-lo);
  return mix(c,mix(filtered,near,.18),.67*strength);
}
void main(){
  vec3 c = texture2D(map,vUv).rgb;
  if(aa>.5) c=contour(c);
  vec3 b = texture2D(shine,vUv).rgb;
  if(reveal>.001) {
    float d=length(vUv-.5);
    float k=smoothstep(d-.20,d+.26,reveal*1.34-.26);
    c=mix(c,texture2D(vista,vUv).rgb,k);
    b*=1.-k*.43;
  }
  vec2 p = vUv-.5;
  c += b*glow*.243 + flash*vec3(.23,.32,.38);
  // Preserve hue under additive bursts instead of clamping all channels to white.
  float peak=max(c.r,max(c.g,c.b));
  float den=1.+.51*max(0.,peak-1.16);
  c*=mix(1.,1./den,smoothstep(1.18,2.65,peak));
  vec3 w = max(c - .79, vec3(0.));
  c = min(c,vec3(.79)) + .21*(1.-exp(-w*4.75));
  c *= 1.-.47*dot(p,p);
  float d = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor = vec4(c + (d-.5)/255.,1.);
}`

// Artistic shaders work in display RGB with extended highlights throughout this pass.
export class Post {
  readonly frame: T.WebGLRenderTarget
  private levels: T.WebGLRenderTarget[]
  private camera = new T.OrthographicCamera()
  private inputs = {
    aa: { value: 1 },
    pixel: { value: new T.Vector2() },
    vista: { value: null as T.Texture | null },
    reveal: { value: 0 },
    map: { value: null as T.Texture | null },
    stepPx: { value: new T.Vector2() },
    extract: { value: 0 },
    shine: { value: null as T.Texture | null },
    glow: { value: 0.7 },
    flash: { value: 0 },
  }
  private shrink = screen(
    new T.ShaderMaterial({ vertexShader: fullscreen, fragmentShader: down, uniforms: this.inputs }),
  )
  private spread = screen(
    new T.ShaderMaterial({
      vertexShader: fullscreen,
      fragmentShader: up,
      uniforms: this.inputs,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  )
  private compose = screen(
    new T.ShaderMaterial({ vertexShader: fullscreen, fragmentShader: finish, uniforms: this.inputs }),
  )
  private steps = 5

  constructor(private renderer: T.WebGLRenderer) {
    const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
    this.frame = new T.WebGLRenderTarget(1, 1, { type })
    this.levels = Array.from({ length: 5 }, () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }))
  }
  resize(w: number, h: number, quality: number) {
    this.inputs.aa.value = quality === 0 ? 0 : 1
    this.inputs.pixel.value.set(1 / w, 1 / h)
    this.frame.setSize(w, h)
    this.steps = quality === 0 ? 4 : 5
    let scale = quality === 0 ? 0.25 : 0.5
    for (const level of this.levels) {
      level.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
      scale *= 0.5
    }
  }
  overlook(texture: T.Texture, weight: number) {
    this.inputs.vista.value = texture
    this.inputs.reveal.value = weight
  }
  draw(scene: T.Scene, camera: T.Camera, glow: number, flash: number) {
    const r = this.renderer,
      inputs = this.inputs
    r.setRenderTarget(this.frame)
    r.render(scene, camera)
    r.autoClear = false
    if (glow > 0.001) {
      for (let i = 0; i < this.steps; i++) {
        const from = i === 0 ? this.frame : this.levels[i - 1]
        inputs.map.value = from.texture
        inputs.extract.value = i === 0 ? 1 : 0
        inputs.stepPx.value.set(0.69 / from.width, 0.69 / from.height)
        r.setRenderTarget(this.levels[i])
        r.render(this.shrink, this.camera)
      }
      for (let i = this.steps - 1; i > 0; i--) {
        const from = this.levels[i]
        inputs.map.value = from.texture
        inputs.stepPx.value.set(1.14 / from.width, 1.14 / from.height)
        r.setRenderTarget(this.levels[i - 1])
        r.render(this.spread, this.camera)
      }
    }
    inputs.map.value = this.frame.texture
    inputs.shine.value = this.levels[0].texture
    inputs.glow.value = glow
    inputs.flash.value = flash
    r.setRenderTarget(null)
    r.render(this.compose, this.camera)
    r.autoClear = true
  }
}
