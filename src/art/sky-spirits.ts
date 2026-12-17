import * as T from 'three'
import { CAM_Z, TAN, shader, type WorldUniforms } from './common'

// Five rays follow a looping path around the tree. Each has a dorsal and
// ventral surface sharing their boundary, plus a long, flexible tail.
export function skySpirits(u: WorldUniforms, anchor: number) {
  const geometry = new T.InstancedBufferGeometry()
  const vertices: number[] = []
  const indices: number[] = []
  function grid(across: number, along: number, side: number) {
    for (let row = 0; row <= along; row++) {
      for (let i = 0; i <= across; i++) {
        const j = vertices.length / 3
        vertices.push((i * 2) / across - 1, row / along, side)
        if (row && i) {
          const above = j - across - 1
          indices.push(above - 1, above, j, above - 1, j, j - 1)
        }
      }
    }
  }
  grid(28, 14, 1)
  grid(28, 14, -1)
  grid(2, 28, 0)
  geometry.setIndex(indices)
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const school = [
    // Angle on path, wingspan factor, altitude, phase of fin beat.
    [0.0, 1.0, 0.48, 0.0],
    [-0.34, 0.49, 0.63, 1.4],
    [-0.47, 0.36, 0.41, 2.6],
    [3.28, 0.76, 0.39, 4.2],
    [2.97, 0.45, 0.5, 5.5],
  ]
  geometry.setAttribute('swimmer', new T.InstancedBufferAttribute(new Float32Array(school.flat()), 4))
  geometry.instanceCount = school.length
  const material = shader(
    u,
    /* glsl */ `
    attribute vec4 swimmer;
    varying vec3 vSkin;
    varying float vLight;
    vec3 orbit(float a) {
      float z=-5.75+6.83*sin(a);
      float h=(${CAM_Z.toFixed(1)}-z)*${TAN};
      float y=swimmer.z+.22*sin(a*2.+.47)+.053*sin(a*4.+swimmer.w);
      return vec3(h*uAspect*(${anchor.toFixed(4)}+.63*cos(a)),h*y,z);
    }
    void main() {
      float s=position.x;
      float t=position.y;
      float side=position.z;
      float wing=abs(s);
      float a=uTime*.235+swimmer.x;
      vec3 center=orbit(a);
      vec3 forward=normalize(orbit(a+.01)-orbit(a-.01));
      vec3 lateral=normalize(cross(forward,vec3(0.,1.,0.)));
      vec3 sky=cross(lateral,forward);
      float roll=.58+.38*sin(2.*a-.84);
      vec3 across=cos(roll)*lateral+sin(roll)*sky;
      vec3 up=cross(across,forward);
      float beat=uTime*2.06+swimmer.w;
      float lobes=.14*exp(-sq((wing-.15)*16.));
      float head=.61-1.12*pow(wing,1.48)+lobes;
      float back=head-lobes-1.47*pow(1.-wing,1.55)-.72*wing*(1.-wing);
      float lengthwise=mix(head,back,t);
      float stroke=sin(beat-2.9*wing-t*1.1);
      float y=.62*wing*wing*stroke+.09*wing-.08*t*t;
      y+=side*.175*sin(t*3.14159)*exp(-4.3*wing)*(1.-wing);
      float span=s*(1.41-.12*stroke*stroke);
      if (side==0.) {
        lengthwise=-.86-2.17*t;
        y=-.08+.29*t*sin(beat-6.*t)+.025*s*(1.-t);
        span=.24*t*sin(beat*.62-5.*t)+.04*s*(1.-t);
      }
      float size=swimmer.y*clamp(uAspect*1.23,.52,1.);
      vec3 p=center+(forward*lengthwise+up*y+across*span)*size;
      vSkin=position;
      vLight=(.86+.18*sin(beat-t*3.+wing))*(.75+.35*sin(a));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
    `,
    /* glsl */ `
    varying vec3 vSkin;
    varying float vLight;
    void main() {
      float s=abs(vSkin.x),t=vSkin.y;
      float seam=exp(-27.*min(t,1.-t));
      float spine=exp(-s*11.);
      float ripple=t+.24*sin(4.4*s);
      float vein=pow(.5+.5*cos(42.*ripple),16.)*s;
      vec3 blue=mix(vec3(.034,.24,.61),vec3(.21,1.12,1.39),spine+.47*seam);
      vec3 c=mix(blue,vec3(.52,.25,.8),.58*s);
      float pearl=exp(-1.8*sq((t-.35+.12*sin(s*10.))*18.))*pow(.5+.5*cos(s*60.),3.);
      c+=vec3(.42,.91,1.)*(1.7*pearl+vein*.6+.34*seam);
      c+=vec3(1.32,.83,.31)*(seam*.67+pow(s,7.));
      if(vSkin.z==0.) c=mix(vec3(1.1,1.63,1.47),vec3(.21,.56,.85),t);
      gl_FragColor=vec4(c*vLight,1.);
    }`,
    { side: T.DoubleSide },
  )
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}
