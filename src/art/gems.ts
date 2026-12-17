import * as T from 'three'
import { shader, type WorldUniforms } from './common'
import { TAU } from '../game/math'

import type { Cut, GemPose } from '../game/space'
export type { Cut, GemPose } from '../game/space'
type V = [number, number, number]
interface Band {
  y: number
  r: number
  phase?: number
  x?: number
  z?: number
}

// A ring describes a facet boundary. Shared diagonals of quads are excluded
// from the barycentric edge lighting, so the tessellation never shows through.
export function cutGeometry(cut: Cut, distant = false) {
  let n = 6
  let bands: Band[] = [
    { y: 0, r: 0.72 },
    { y: 0.15, r: 0.965 },
    { y: 0.736, r: 1 },
    { y: 1, r: 0, x: 0.17, z: -0.13 },
  ]
  if (cut === 'point')
    bands = [
      { y: 0, r: 0.61 },
      { y: 0.2, r: 0.96 },
      { y: 0.85, r: 0.84 },
      { y: 1, r: 0, x: 0.16 },
    ]
  if (cut === 'leaf') {
    n = 5
    bands = [
      { y: 0, r: 0.18 },
      { y: 0.56, r: 1 },
      { y: 0.81, r: 0.77, phase: 0.16 },
      { y: 1, r: 0, x: 0.21 },
    ]
  }
  if (cut === 'cube' || cut === 'rhomboid' || cut === 'flake') {
    n = 4
    const x = cut === 'rhomboid' ? 0.77 : 0
    const r = cut === 'flake' ? 1.12 : 1.27
    bands = [
      { y: 0, r: r * 0.88 },
      { y: 0.055, r, x: x * 0.06 },
      { y: 0.923, r, x: x * 0.923 },
      { y: 1, r: r * 0.85, x },
    ]
  }
  if (cut === 'gem') {
    n = 7
    bands = [
      { y: 0, r: 0 },
      { y: 0.31, r: 0.9 },
      { y: 0.58, r: 1, phase: 0.24 },
      { y: 0.73, r: 0.85, phase: 0.12 },
      { y: 1, r: 0, x: 0.03 },
    ]
  }
  if (cut === 'shard') {
    n = 3
    bands = [
      { y: 0, r: 0, x: -0.75 },
      { y: 0.4, r: 1 },
      { y: 1, r: 0.14, x: 0.51, z: -0.25 },
    ]
  }
  if (distant) {
    // Silhouettes at the back of the cave need fewer bevels.
    if (cut === 'gem') {
      n = 5
      bands = [bands[0], bands[2], bands[4]]
    } else if (cut === 'prism' || cut === 'point' || cut === 'leaf') {
      n = cut === 'leaf' ? 5 : 4
      bands = [{ y: 0, r: 0.84 }, bands[2], bands[3]]
    } else if (n === 4) bands = [bands[0], bands[3]]
  }
  const points = bands.map((b, k) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i * TAU) / n + (n === 4 ? Math.PI / 4 : 0) + (b.phase || 0)
      const y = b.y + (k === bands.length - 2 && n === 6 ? 0.043 * Math.cos(a + 0.3) : 0)
      return [b.r * Math.cos(a) + (b.x || 0), y, b.r * Math.sin(a) + (b.z || 0)] as V
    }),
  )
  const p: number[] = [],
    e: number[] = []
  function tri(a: V, b: V, c: V, hidden: V = [0, 0, 0]) {
    p.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) e.push(i === j || hidden[j] ? 1 : 0)
  }
  for (let k = 1; k < points.length; k++) {
    const l = points[k - 1],
      h = points[k]
    const split = cut === 'gem' || (cut === 'leaf' && k === 2)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      if (!bands[k].r) tri(l[i], h[i], l[j])
      else if (!bands[k - 1].r) tri(l[i], h[i], h[j])
      else {
        tri(l[i], h[i], h[j], [0, +!split, 0])
        tri(l[i], h[j], l[j], [0, 0, +!split])
      }
    }
  }
  for (const k of [0, bands.length - 1]) {
    if (!bands[k].r) continue
    const ring = points[k],
      { x = 0, y, z = 0 } = bands[k]
    for (let i = 0; i < n; i++)
      tri([x, y, z], ring[k ? (i + 1) % n : i], ring[k ? i : (i + 1) % n], [0, 1, 1])
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geom.setAttribute('edge', new T.Float32BufferAttribute(e, 3))
  return geom
}

export const gemVertex = /* glsl */ `
attribute vec3 edge;
attribute vec4 trait;
varying vec3 vW, vLocal, vEdge, vEye, vScale;
flat varying vec4 vTrait;
flat varying float vFar;
void main(){
  vec3 p = position;
  float s = trait.y;
  p.xz += (vec2(fract(s*37.),fract(s*68.))-.5)*.52*smoothstep(.72,1.,p.y);
  p.xz *= 1.+.10*sin(vec2(21.,34.)*s+p.zx*2.1);
  mat4 m = modelMatrix * instanceMatrix;
  vec3 w = (m * vec4(p,1.)).xyz;
  if(uWell.z>0. && uTitle<.5) {
    vec2 center = uWell.xy*(12.-w.z)/12.;
    w.xy=mix(w.xy,center,uWell.z*.58*exp(-length(center-w.xy)*.48));
  }
  mat3 basis = mat3(m);
  vec3 localEye = (cameraPosition-w)*basis;
  vec3 sizes = vec3(length(basis[0]),length(basis[1]),length(basis[2]));
  vScale = sizes/max(sizes.x,.0001);
  vEye = normalize(localEye / max(sizes,vec3(.00001)));
  vW=w;
  vLocal=p;
  vEdge=edge;
  vTrait=trait;
  vFar=modelMatrix[3].z < -5.9 && uTitle<.5 ? 1.:0.;
  gl_Position = projectionMatrix * viewMatrix * vec4(w,1.);
}
`

export const palette = /* glsl */ `
void palette(float tone, float seed, out vec3 dark, out vec3 body, out vec3 light) {
  float s=fract(seed*37.59);
  if (tone<.5) {
    dark=mix(vec3(.012,.035,.20),vec3(.04,.063,.28),s);
    body=mix(vec3(.018,.24,.85),vec3(.025,.68,.91),s);
    light=mix(vec3(.24,.94,1.22),vec3(.59,1.24,1.3),s);
  } else if(tone<1.5) {
    dark=vec3(.083,.019,.22);
    body=mix(vec3(.29,.089,.76),vec3(.61,.17,.85),s);
    light=mix(vec3(.63,.46,1.35),vec3(1.2,.60,1.35),s);
  } else if(tone<2.5) {
    dark=vec3(.008,.08,.16);
    body=mix(vec3(.025,.66,.57),vec3(.06,.72,.8),s);
    light=vec3(.48,1.36,1.13);
  } else if(tone<3.5) {
    dark=vec3(.045,.068,.24); body=vec3(.35,.56,.85);
    light=vec3(1.06,1.22,1.38);
  } else if(tone<4.5) {
    dark=vec3(.21,.027,.12); body=mix(vec3(.94,.21,.52),vec3(.85,.29,.86),s);
    light=vec3(1.4,.83,1.1);
  } else if(tone<5.5) {
    dark=vec3(.23,.064,.02); body=mix(vec3(1.,.39,.028),vec3(.98,.63,.092),s);
    light=vec3(1.55,1.24,.51);
  } else if(tone<6.5) {
    dark=vec3(.006,.073,.09); body=mix(vec3(.028,.56,.26),vec3(.05,.62,.43),s);
    light=vec3(.52,1.35,.75);
  } else if(tone<7.5) {
    dark=vec3(.015,.012,.11); body=vec3(.18,.11,.54);
    light=mix(vec3(.52,.75,1.55),vec3(1.24,.76,1.54),s);
  } else if(tone<8.5) {
    dark=vec3(.05,.035,.18);
    body=.51+.43*cos(vec3(.7,2.8,4.9)+s*6.28+uTime*.47);
    light=.83+body*.63;
  } else {
    dark=vec3(.018,.027,.15); body=mix(vec3(.055,.14,.55),vec3(.12,.19,.79),s);
    light=vec3(.32,.71,1.32);
  }
}
`

const gemFragment = /* glsl */ `
varying vec3 vW, vLocal, vEdge, vEye, vScale;
flat varying vec4 vTrait;
flat varying float vFar;
${palette}
float vein(vec2 p) {
  vec2 a=floor(p);
  vec2 f=fract(p);
  float n=10., m=10.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) {
    vec2 k=vec2(float(i),float(j));
    vec2 t=k+texture2D(uNoise,(a+k+.5)/256.).rg*.8+.1-f;
    float d=dot(t,t);
    m=min(m,max(n,d)); n=min(n,d);
  }
  return sqrt(m)-sqrt(n);
}
void main(){
  vec3 p = vLocal;
  float finish=vTrait.x, s=vTrait.y, crack=vTrait.z, hit=vTrait.w;
  float tone=finish<9.5?finish:finish<10.5?9.:finish<11.5?1.:finish<13.5?7.:9.;
  vec3 dark,body,light;
  palette(tone,s,dark,body,light);
  vec3 N = normalize(cross(dFdx(vW),dFdy(vW)));
  vec3 V = normalize(cameraPosition-vW);
  vec3 R = reflect(-V,N);
  float ndv = sat(abs(dot(N,V)));
  float fresnel = pow(1.-ndv,3.);
  vec3 d = vEdge/(fwidth(vEdge)+.00001);
  float edge = 1.-smoothstep(.06,1.17,min(min(d.x,d.y),d.z));
  float h=sat(p.y);
  float side = dot(N,normalize(vec3(-.61,.77,.48)));
  float base = .38 + .35*side + .21*sin(9.*N.x+4.*N.z+5.*s);
  if(vFar>.5) {
    float glint=sat(.5+.45*side+.2*R.y);
    vec3 muted=mix(dark,body,sat(base+.11*h))*(.42+.37*h);
    muted+=light*(.28*edge+.35*fresnel+.13*glint*glint+.29*hit);
    gl_FragColor=vec4(fog(muted,vW),1.);
    return;
  }
  // Intersect a refracted ray with the opposite side of a hexagonal
  // quartz envelope. Both the cap and the side faces contribute internal planes.
  vec3 n = normalize(cross(dFdx(p*vScale),dFdy(p*vScale)));
  vec3 ray = refract(-normalize(vEye), n, .69) / max(vScale,vec3(.04));
  float depth = 3.8;
  vec2 plane=vec2(.8660254,.5);
  for(int i=0;i<6;i++){
    float b0=dot(plane,p.xz);
    float r0=dot(plane,ray.xz);
    float sideDepth=(.92-b0)/max(.001,r0);
    float capSlope=r0+3.47*ray.y;
    float capDepth=(3.57-b0-3.47*p.y)/max(.001,capSlope);
    // Only outward intersections count. Near-zero denominators on planes
    // behind the ray otherwise create a subpixel row of false inclusions.
    if(r0>.001 && sideDepth>.01) depth=min(depth,sideDepth);
    if(capSlope>.001 && capDepth>.01) depth=min(depth,capDepth);
    plane=mat2(.5,.8660254,-.8660254,.5)*plane;
  }
  if(ray.y<-.001) depth=min(depth,-p.y/ray.y);
  vec3 back = p+ray*depth;
  vec2 ca=abs(back.xz);
  float backEdge = min(abs(ca.x-.57735*ca.y),abs(ca.y-1.732*ca.x));
  float internal = smoothstep(.0,.24,backEdge)*(.4+.6*sat(depth*.72));
  float bands = smoothstep(.48,.51,fract(dot(back,vec3(1.52,3.51,.84))+.44*s));
  float flash = pow(sat(1.-abs(dot(back,vec3(.69,2.41,-.37))-1.63)),13.);
  float u = dot(back,vec3(.49,1.86,.38)) + s*12.;
  float a = fract(u+.11*R.x);
  float b = fract(dot(back,vec3(-.38,2.68,.66)) + s*21.);
  float c = fract(dot(p,vec3(.49,1.12,-.45)) + s*31.+R.y*.27);
  float facet = .12*step(.39,a)+.13*step(a,b)+.15*b+.06*step(c,.36);
  float core = sat(1.-length(p.xz*.61+back.xz*.27));
  float bottom = smoothstep(.02,.4,h);
  float transmission = .18+bottom*(.55 + .28*h);
  float env = smoothstep(.08,.98,R.y*.7+.41) + .24*smoothstep(.25,.91,R.x);
  float strip = pow(sat(1.-abs(R.y*.72+R.x*.39-.31)),26.);
  float stripes = .5+.5*sin(p.x*21.+p.z*38.+h*2.+s*77.);
  float f = noise(vec2(p.x*8.+p.z*12.+s*81.,h*3.));
  float dust = pow(texture2D(uNoise,(vec2(p.x+p.z*.41,h*3.)*46.+s*71.)/256.).r,20.);
  float sheen = pow(sat(1.-abs(a-.48)*2.),15.)*.19 + pow(c,11.)*.13;
  float level = sat(base*.76 + facet - .17 + .14*f + .075*stripes + .22*core + internal*.11);
  vec3 col = mix(dark,body,level*level*1.05);
  col = mix(col,light,sat(.29*env*env + .34*strip + .42*sheen + .035*core));
  col *= transmission*(.54+.39*fract(13.3*s))*(.79+.21*internal+.14*bands);
  col += light * (.24*flash + .13*pow(internal,4.) + .084*step(.25,back.z)) * bottom;
  col += mix(vec3(.24,.035,.49),dark,.37)*(.5+.4*bands)*(1.-smoothstep(.23,.67,h));
  col += light * (.22*core*.8 + .15*pow(b,8.) + .085*pow(a,12.)) * bottom;
  col += light * (.62*fresnel + (.21+.19*env+.20*core)*edge + dust*.5) * (.21+.79*bottom);
  col += vec3(.64,.83,1.) * (pow(sat(dot(R,normalize(vec3(-.3,.77,.59)))),22.)*.84 + strip*.14)*bottom;
  col *= 1.-.22*smoothstep(.7,.81,h);
  col += light * .23*pow(h,8.);
  col += vec3(.64,.84,1.)*.28*edge*pow(h,2.)*smoothstep(.08,.7,R.y);
  // Internal fissures and tiny inclusions catch the refracted skylight.
  vec2 section=vec2(back.z*.62+back.x*.76,back.y*4.3);
  float mineral=noise(section*5.7+vec2(s*27.,s*41.));
  float band=abs(fract((section.y-.58*section.x)*5.4+.42*mineral)-.5);
  float cleft=1.-smoothstep(.002,.061,band);
  float pore=pow(texture2D(uNoise,(section*26.+53.*s)/256.).b,12.);
  float subsurface=smoothstep(.64,.91,mineral)*.16 + .33*cleft*smoothstep(.65,.87,mineral);
  col += light*(subsurface+pore*.34)*(.3+.7*h);
  col *= .89+.132*mineral;
  float mantle=pow(sat(1.-abs(h-.73)*21.),3.);
  col+=.27*mantle*light*env*pow(sat(.5+.45*R.x),2.);
  float thinLine=pow(sat(1.-abs(R.y-R.z*.22+.27)),68.);
  col+=vec3(.63,.87,1.)*thinLine*.29*(.34+.66*h);
  // Cool shadowing at the base leaves the crystal anchored to its substrate.
  col *= mix(.79,1.,smoothstep(.02,.32,h));
  if (tone>6.5 && tone<7.5) {
    float stars = pow(texture2D(uNoise,(back.xy*vec2(84.,167.)+s*42.)/256.).g,15.);
    col += vec3(.98,.9,1.4)*stars*1.7;
  }
  if (tone>7.5 && tone<8.5) {
    vec3 prism=.52+.47*cos(vec3(1.,3.,5.)+h*8.6+back.z*2.75+R.x*1.83+uTime*.47);
    col = col*(.56+.42*prism)+prism*(.17+.27*internal+.22*core);
  }
  if(finish>9.5) {
    if(finish<10.5) {
      // Basalt shell with narrow, warm veins signalling the sun crystals inside.
      vec2 seam=vec2(p.x+.66*p.z,p.y*2.1)+vec2(s*16.,s*9.);
      float ore=fbm(seam*5.2);
      float fault=vein(2.1*seam+.18*ore);
      col=col*.31+vec3(.11,.06,.04)*ore;
      col+=vec3(1.52,.84,.16)*(1.-smoothstep(.0,.029+.021*crack,fault))*(.33+.97*ore);
      col+=vec3(.91,.42,.10)*edge*(.36+.46*ore);
      col+=vec3(.66,.29,.02)*pow(ore,5.);
    } else if(finish<11.5) {
      float echo=sin(19.*h-1.8*uTime+4.*back.z);
      float rim=pow(sat(1.-abs(back.x-.06*sin(h*9.+uTime))),7.);
      col=col*vec3(.72,.58,1.07)+vec3(.76,.48,.97)*rim*(.9+.36*echo);
      col+=vec3(.17,.87,1.)*(pow(.5+.5*echo,10.)*.38+edge*.31);
    } else if(finish<13.5) {
      // Several depths of stars, drawn through the refracted facets.
      bool heart=finish>12.5;
      vec2 q=vec2(.72*p.x+.41*p.z,(h-.5)*2.22);
      vec2 space=q*.78+vec2(back.x+.33*back.z,back.y-.5)*.53;
      float cloud=fbm(space*3.4+vec2(.024*uTime,1.6));
      float arm=exp(-abs(space.y-space.x*.62-.29*cloud+.12)*4.6);
      vec2 sky=space*vec2(48.,66.)+vec2(.72*uTime,79.*s);
      float dots=pow(texture2D(uNoise,sky/256.).g,17.);
      float fine=pow(texture2D(uNoise,(space*121.+vec2(11.,uTime*.21))/256.).a,22.);
      vec3 rim=heart?vec3(1.42,.95,.51):vec3(.61,.92,1.45);
      vec3 milky=mix(vec3(.044,.065,.31),vec3(.49,.19,.89),cloud);
      milky+=vec3(.23,.55,.82)*arm*cloud;
      milky+=vec3(.42,.91,1.24)*sq(arm)*pow(cloud,3.)*3.;
      col=col*.31+milky*(.19+arm*.46)+rim*(dots*3.6+fine*2.21);
      col+=rim*(.41*edge+.25*fresnel+.10*strip);
      float shell=abs(length(q*vec2(1.06,.82))-.52-.1*cloud);
      col+=rim*(.36+.25*cloud)*exp(-shell*64.);
      if(heart) {
        vec3 pearl=.55+.51*cos(vec3(.2,2.6,4.4)+11.*h+R.x*3.61+uTime*.63);
        col+=pearl*(.055+.12*core+.38*fresnel);
        col+=vec3(1.32,.83,.34)*exp(-abs(q.x+.17*q.y)*14.)*2.26*exp(-sq(q.y)*6.8);
      }
    } else {
      col*=vec3(.42,.35,.64);
      col+=vec3(.76,.57,1.12)*(.45*edge+.29*fresnel+.13*strip);
      col+=vec3(.96,.74,.41)*pow(mineral,6.)*1.35;
    }
  }
  if(crack>.01) {
    vec2 q=vec2(p.x+p.z*.62,h*3.7)+s*31.;
    float v=vein(q*1.72+noise(q*17.9)*.049);
    float leak=1.-smoothstep(.001,.014+.025*crack,v);
    float reveal=smoothstep(.58-crack*.52,.83,noise(q*2.3)+crack*.49);
    col *= 1.-.23*reveal*(1.-smoothstep(.022,.063,v));
    col += (light+.56)*leak*sqrt(crack)*reveal;
    col += light*sq(crack)*.135;
  }
  float heat = exp(-3.4*length(vW-uPointer))*(finish>9.5?.4:1.);
  col += (light+.48) * (hit*.20 + heat*(.18+uActive*.25) + uTide*.146)*uReduce;
  if (uTitle<.5) {
    float lightPool=.44+.58*fbm(vW.xy*.21+vec2(vW.z*.055,1.43));
    float inner=pow(sat(.62*core+.4*internal+.18*f),3.);
    col=col*lightPool*(.63+.24*side+.13*level)+dark*.23;
    col+=light*((finish<9.5?.21:.055)*inner+.16*edge)*(.3+.7*bottom);
    col+=light*.21*pow(sat(dot(R,normalize(vec3(.2,.7,.64)))),18.);
    col+=vec3(.56,.91,1.23)*pow(sat(dot(R,normalize(vec3(-.52,.44,.76)))),62.)*.68;
    col+=light*(heat*(.14+uActive*.21)+hit*.21)*uReduce;
    if(uEvent.x==5.) {
      float lull=smoothstep(0.,.32,uEvent.y)*(1.-smoothstep(.54,1.43,uEvent.y));
      col*=1.-.41*lull*uReduce;
    }
    float diffuseTip=smoothstep(.04,.74,side);
    col*=.91+.09*diffuseTip;
    if(tone>2.5 && tone<3.5) col*=vec3(.87,.92,.98);
    if(tone>4.5 && tone<5.5) col*=vec3(.91,.83,.79);
  }
  if(uExhibit>.5) {
    float peak=max(col.r,max(col.g,col.b));
    col*=.94/(1.+.42*max(0.,peak-.84));
  }
  col = fog(col,vW);
  gl_FragColor=vec4(col,1.);
}
`

export function crystalMaterial(u: WorldUniforms) {
  return shader(u, gemVertex, gemFragment)
}

const quat = new T.Quaternion(),
  euler = new T.Euler(),
  vec = new T.Vector3(),
  size = new T.Vector3()
export function poseMatrix(gem: GemPose, m: T.Matrix4, scale = 1) {
  vec.set(gem.x, gem.y, gem.z)
  quat.setFromEuler(euler.set(gem.lean, gem.twist, gem.tilt, 'ZXY'))
  size.set(gem.width, gem.length, gem.thick).multiplyScalar(scale)
  return m.compose(vec, quat, size)
}

export class GemBatch {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>
  readonly traits: T.InstancedBufferAttribute
  private mat = new T.Matrix4()

  constructor(cut: Cut, count: number, material: T.ShaderMaterial, distant = false) {
    const geom = cutGeometry(cut, distant)
    this.traits = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    this.traits.setUsage(T.DynamicDrawUsage)
    geom.setAttribute('trait', this.traits)
    this.mesh = new T.InstancedMesh(geom, material, count)
    this.mesh.frustumCulled = false
  }
  set(i: number, gem: GemPose, scale = 1) {
    this.mesh.setMatrixAt(i, poseMatrix(gem, this.mat, scale))
    this.traits.setXYZW(i, gem.tone, gem.seed, 0, 0)
  }
}

export function gemGarden(parent: T.Object3D, u: WorldUniforms, gems: GemPose[]) {
  const material = crystalMaterial(u)
  const groups = new Map<Cut, GemPose[]>()
  for (const g of gems) {
    if (!groups.has(g.cut)) groups.set(g.cut, [])
    groups.get(g.cut)!.push(g)
  }
  for (const [cut, set] of groups) {
    const batch = new GemBatch(cut, set.length, material)
    set.forEach((g, i) => batch.set(i, g))
    parent.add(batch.mesh)
  }
}
