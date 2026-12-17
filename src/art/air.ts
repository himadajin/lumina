import * as T from 'three'
import { fullscreen, LAKE, screen, shader, type WorldUniforms } from './common'

export function sky(u: WorldUniforms) {
  const background = screen(
    shader(
      u,
      fullscreen,
      /* glsl */ `
    varying vec2 vUv;
    float stars(vec2 p, float threshold) {
      vec2 id = floor(p);
      float h=hash21(id);
      vec2 q = fract(p)-.22-.56*texture2D(uNoise,(id+.5)/256.).rg;
      return step(threshold,h)*exp(-320.*dot(q,q))*(.55+.44*sin(h*886.+uTime*.77));
    }
    void main(){
      vec2 p = (vUv-.5)*vec2(uAspect,1.);
      vec2 uv = p*3.8+vec2(.03*uTime,0.);
      float clouds = fbm(uv*vec2(1.,1.72)+fbm(uv*.94)*2.);
      float plume = fbm(p*vec2(12.,3.1)+clouds*1.17);
      float skyGlow = exp(-length((p-vec2(.065,.075))*vec2(2.8,4.4)));
      float horizon = exp(-abs(p.y+.09)*4.3);
      vec3 col = mix(vec3(.013,.022,.078),uMist,.19+.35*clouds+.53*horizon);
      col += uHaze*(.55*skyGlow+.21*plume*horizon);
      col += vec3(.18,.063,.36)*sq(clouds)*.66;
      float aurora = (.50*uAurora+.14*uTitle) * (.64+.4*sin(p.x*6.3+uTime*.21));
      float k=p.y-.23+.067*sin(p.x*6.+uTime*.34)+.03*sin(p.x*11.-uTime*.34);
      col += aurora*vec3(.04,.72,.62)*exp(-abs(k)*6.)*noise(vec2(p.x*43.+uTime*.14,k));
      if (uZone==5.) col = col*.49+vec3(.40,.15,.56)*pow(clouds,2.)+.18*uHaze*plume;
      if(uTitle<.5 && uZone!=5.) col*=.43+.35*clouds;
      float st = stars(p*73.,.91)+stars(p*129.,.961)*.74;
      col+=vec3(.67,.84,1.17)*st*(.67+uAurora*.62);
      if(uSurface>=0.) {
        float grow=min(1.,uSurface/7.);
        float band=abs(p.y-.19-.35*p.x+.11*(clouds-.5));
        float milk=exp(-band*8.)*clouds*grow;
        float high=smoothstep(-.07,.56,p.y);
        vec3 night=mix(vec3(.48,.42,.64),vec3(.012,.026,.112),sqrt(high));
        vec3 cobalt=mix(vec3(.06,.32,.51),vec3(.026,.024,.16),sqrt(high));
        col=mix(night,cobalt,smoothstep(.14,.28,p.y+.15*clouds));
        col+=milk*mix(vec3(.41,.13,.54),vec3(.14,.67,.82),plume);
        col+=vec3(.41,.18,.54)*pow(clouds,3.)*.62;
        float ribbon=sin(p.x*5.+uTime*.17)*.069+sin(p.x*13.-uTime*.24)*.023;
        col+=vec3(.05,.54,.42)*grow*exp(-abs(p.y-.29+ribbon)*10.)*noise(vec2(p.x*68.,uTime*.23));
        col+=vec3(.64,.82,1.)*(st*(.64+.75*grow)+stars(p*214.,.68)*milk*1.3);
        vec2 m=p-vec2(-uAspect*.386,.38);
        float moon=(1.-smoothstep(.039,.041,length(m)))*smoothstep(.038,.041,length(m-vec2(.019,.014)));
        col+=vec3(1.12,.88,.65)*moon+vec3(.52,.47,.37)*exp(-length(m)*17.);
      }
      gl_FragColor=vec4(col,1.);
    }`,
    ),
  )
  // The opaque prisms and rock already have depth. Shade the sky only
  // through their gaps, before rendering the translucent shafts and motes.
  background.material.depthTest = true
  background.renderOrder = 60
  return background
}

// The moving columns use screen-space scattering for their soft outer boundary.
// The geometry remains visible underneath, even at the brightest part of the wave.
export function lightShafts(u: WorldUniforms) {
  return screen(
    shader(
      u,
      fullscreen,
      /* glsl */ `
    varying vec2 vUv;
    void main(){
      vec2 p=(vUv-.5)*vec2(uAspect,1.);
      float t=uTime*.084;
      vec2 origin=vec2(.23,.84);
      float x=(p.x-origin.x)/(origin.y-p.y);
      float rad=length((p-origin)*vec2(.9,1.));
      float f=noise(vec2(x*23.+t,.4))*noise(vec2(x*8.-t,3.2));
      float fine=noise(vec2(x*113.-t,8.))*.2;
      float occlusion=pow(max(0.,1.-rad*.72),1.46)*exp(-abs(x+.39)*1.38);
      float scattering=occlusion*(.26+f*1.5+fine)*(.46+.47*uTitle);
      vec3 light=mix(uHaze,vec3(.68,.82,1.),.48);
      float k=p.y-.19+.103*sin(p.x*4.+uTime*.38)+.036*sin(p.x*11.-uTime*.24);
      float curtain=(.18+.63*noise(vec2(p.x*53.+k*3.,uTime*.32)))*exp(-abs(k)*5.8);
      vec3 ribbon=mix(vec3(.02,.94,.75),vec3(.54,.19,1.),smoothstep(.0,.13,k));
      vec3 atmosphere=light*scattering*.38+ribbon*curtain*uAurora*.64;
      if(uTitle<.5 && uEvent.x>0.) {
        float elapsed=uEvent.y;
        vec3 extra=vec3(0.);
        if(uEvent.x==1.) {
          // Narrow bands of reflected light climb the wall like a rising tide.
          vec2 b=vec2(p.x+elapsed*.043,p.y-elapsed*.163);
          float waves=sin(b.x*5.7+elapsed*.63)*.035+sin(b.x*17.-elapsed*.88)*.013;
          float swell=.58-abs(fract(b.y*1.61+waves+.47)-.5);
          float ray=noise(vec2(p.x*23.+p.y*1.8-elapsed*.39,elapsed*.64));
          float foam=pow(sat((swell-.53)*19.),4.);
          vec3 water=mix(vec3(.03,.34,.47),vec3(.25,.92,.74),ray);
          extra=water*(foam*.29+ray*swell*.48)*(.39+.96*sat(.39-p.y));
        } else if(uEvent.x==3. || uEvent.x==4.) {
          float gold=pow(abs(p.x)+.03,1.85)*1.4+sq(p.y)*1.63;
          float curtain=noise(vec2((p.x-.15*p.y)*28.+elapsed*.31,p.y*2.8-elapsed*.42));
          extra=mix(vec3(1.,.42,.05),vec3(.96,.73,.31),curtain)*gold*curtain*.38;
          if(uEvent.x==3.) {
            float radius=length(p);
            float a=atan(p.y,p.x)+radius*6.1+elapsed*.42;
            float whirl=pow(.5+.5*cos(a*4.),7.);
            extra+=vec3(.68,.42,.76)*whirl*exp(-sq((radius-.44)*3.4))*.16;
          }
        } else if(uEvent.x==6.) {
          float k2=p.y-.25+.18*sin(p.x*3.91+uTime*.56)+.035*sin(p.x*15.+uTime*.39);
          float silk=noise(vec2((p.x+k2*.071)*102.+uTime*.45,uTime*.16));
          extra=mix(vec3(.71,.17,.98),vec3(.12,.94,.56),.5+.5*sin(6.2*p.x+elapsed*.49));
          extra*=exp(-abs(k2)*12.)*(.12+.34*silk);
        }
        atmosphere+=extra*uEvent.z*uReduce;
      }
      gl_FragColor=vec4(atmosphere,1.);
    }`,
      { transparent: true, blending: T.AdditiveBlending },
    ),
    5,
  )
}

export function waterfall(u: WorldUniforms, falls: Array<[number, number, number, number]>) {
  const a: number[] = [],
    b: number[] = []
  for (const [x, h, z, w] of falls) {
    for (const [s, t] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      a.push(x + (s - 0.5) * w, LAKE + t * h, z)
      b.push(s, t, h, w)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(a, 3))
  geo.setAttribute('fuv', new T.Float32BufferAttribute(b, 4))
  const mat = shader(
    u,
    /* glsl */ `
    attribute vec4 fuv;
    varying vec4 vF;
    varying vec3 vW;
    void main(){
      vF=fuv;
      vW=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    /* glsl */ `
    varying vec4 vF;
    varying vec3 vW;
    void main(){
      float s=vF.x, t=vF.y;
      vec2 uv = vec2(vW.x*8.,vW.y*.56+uTime*1.5);
      float veil=noise(uv)+noise(uv*3.1)*.48;
      float stream=noise(vec2(uv.x*1.3,1.));
      float edge = smoothstep(0.,.22,min(s,1.-s));
      float splash=exp(-t*vF.z*1.22);
      float fade=(1.-smoothstep(.69,1.,t))*smoothstep(0.,.091,t);
      vec3 col=mix(uHaze,vec3(.67,.91,1.),.32);
      gl_FragColor=vec4(col*edge*(splash*.43+(.16+veil*.28+stream*.16)*fade),1.);
    }`,
    { transparent: true, blending: T.AdditiveBlending, depthWrite: false },
  )
  return new T.Mesh(geo, mat)
}

export class Lake {
  readonly target = new T.WebGLRenderTarget(640, 360)
  readonly mesh: T.Mesh
  private reflection = new T.PerspectiveCamera()
  private tick = 0
  constructor(u: WorldUniforms) {
    const mat = shader(
      u,
      /* glsl */ `
      varying vec3 vW;
      varying vec4 vClip;
      void main(){
        vW=(modelMatrix*vec4(position,1.)).xyz;
        vClip=projectionMatrix*viewMatrix*vec4(vW,1.);
        gl_Position=vClip;
      }`,
      /* glsl */ `
      varying vec3 vW;
      varying vec4 vClip;
      uniform sampler2D mirrorMap;
      void main(){
        vec2 uv = vClip.xy/vClip.w*.5+.5;
        uv.y=1.-uv.y+uShift*2.;
        vec2 p=vW.xz;
        float t=uTime;
        float near=smoothstep(-27.,7.,p.y);
        float ripples=noise(p*vec2(1.17,6.8)+vec2(-t*.3,t*.77));
        float layer=noise(p*vec2(.81,3.6)+vec2(.18*t,-.44*t));
        float silk=noise(p*vec2(5.4,13.)+vec2(-.29*t,1.2*t));
        float ring=sin(length(p-vec2(0.,-1.))*11.-t*2.2)*exp(-.41*abs(length(p-vec2(0.,-1.))-2.));
        float wave=(ripples-.5)*.74+(layer-.5)*.87+(silk-.5)*.36+ring*.08;
        vec2 distortion = vec2((layer-.5)*.037,wave*.115)*(.28+.72*near);
        vec3 col=texture2D(mirrorMap,uv+distortion).rgb;
        col *= vec3(.63,.81,.96)*(.84-.31*near);
        col += uTint*(.072+.16*(1.-near));
        float shine = exp(-abs(p.x)*(.54+.33*near));
        col += uHaze*shine*(.21+.39*ripples+.51*max(0.,wave))*(.76-.42*near);
        col += uHaze*pow(max(0.,wave+.28),6.)*.35*(.46+shine);
        col += uHaze*sat((silk-.77)*5.)*sat((wave-.18)*3.2)*.42*near;
        if(uSurface<0. && uZone==0.){
          float edge=exp(-sq((abs(p.x)-3.17+wave*.53)*.69));
          col+=edge*vec3(.11,.29,.34)*sat(.3+wave*1.5)*near;
          col+=vec3(.22,.12,.36)*edge*pow(silk,5.)*near;
        }
        gl_FragColor=vec4(col,1.);
      }`,
      { uniforms: { ...u, mirrorMap: { value: this.target.texture } } },
    )
    this.mesh = new T.Mesh(new T.PlaneGeometry(450, 360), mat)
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.position.set(0, LAKE, -85)
    this.mesh.renderOrder = -2
  }
  draw(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    height: T.IUniform<number>,
    quality: number,
  ) {
    if (this.tick++ % (quality === 2 ? 2 : 3) !== 0) return
    const h = height.value
    const rh = Math.min(640, Math.round(h * (quality === 0 ? 0.28 : 0.48)))
    this.target.setSize(Math.round(rh * camera.aspect), rh)
    this.reflection.copy(camera)
    this.reflection.position.y = 2 * LAKE - camera.position.y
    this.reflection.rotation.x *= -1
    this.mesh.visible = false
    renderer.setRenderTarget(this.target)
    height.value = rh
    renderer.render(scene, this.reflection)
    height.value = h
    this.mesh.visible = true
  }
}
