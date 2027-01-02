import { Buffer, BufferUsage, Geometry, Mesh, Shader } from 'pixi.js';
import { ISO_W, ISO_H, ISO_Z } from '../game/constants';
import { CELL, WATER_LIMIT, type WaterCell } from '../sim/deluge';

// One instanced patch per quad between adjacent samples. The same particle
// state on either side of an edge keeps the moving surface watertight.
const vertex = /* glsl */ `
in vec2 aPosition;
in vec4 aPatch, aNW, aNE, aSW, aSE, aFire, aFlash;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
uniform vec4 uWorldColorAlpha, uColor;
out vec4 vTint, vSurface, vLights;
out vec3 vWorld;
void main(){
 if(aPatch.w<0.){
   vec2 local=(aPosition-.5)*2.;
   vec2 delta=local*aNW.xy;
   vec2 pos=aPatch.xy+vec2(delta.x-delta.y*aNW.z,delta.y);
   gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(pos,1.)).xy,0.,1.);
   vTint=uWorldColorAlpha*uColor;
   vWorld=vec3(local,aPatch.z);
   vSurface=vec4(aNW.w,aNE.xy,-1.);
   vLights=vec4(0.);
   return;
 }
 vec4 w=vec4((1.-aPosition.x)*(1.-aPosition.y),aPosition.x*(1.-aPosition.y),(1.-aPosition.x)*aPosition.y,aPosition.x*aPosition.y);
 vec4 node=w.x*aNW+w.y*aNE+w.z*aSW+w.w*aSE;
 vec2 xy=aPatch.xy+aPosition*${CELL};
 vec2 pos=vec2((xy.x-xy.y)*${ISO_W}.,(xy.x+xy.y)*${ISO_H}.-node.x*${ISO_Z}.);
 gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(pos,1.)).xy,0.,1.);
 vTint=uWorldColorAlpha*uColor;
 vWorld=vec3(xy.x-xy.y,xy.x+xy.y,aPatch.z);
 vSurface=vec4(node.yzw,aPatch.w);
 vLights=vec4(dot(w,aFire),dot(w,aFlash),0.,0.);
}`;

const fragment = /* glsl */ `
precision highp float;
in vec4 vTint,vSurface,vLights;
in vec3 vWorld;
out vec4 finalColor;
float sat(float x){return clamp(x,0.,1.);}
float rand(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float n(vec2 p) {
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y)-.5;
}
void main(){
 vec2 p=vWorld.xy;
 float t=vWorld.z, depth=vSurface.x, froth=vSurface.y, damp=vSurface.z, sun=vSurface.w;
 if(sun<0.){
   float seed=depth;
   vec2 flow=vec2(.51*t,t*1.41);
   vec2 uv=p*vec2(2.6,1.51)+seed+flow;
   vec2 fold=vec2(n(uv),n(uv.yx-17.92));
   float roll=n(uv*2.27+1.7*fold)+.6*n(uv*5.17+fold*3.-.7*flow);
   float detail=n(p*vec2(17.1,10.4)+fold*2.5+seed+flow*2.44);
   float spray=n(p*vec2(46.,39.)+seed+flow*4.31);
   vec2 st=p+vec2(.24*fold.x,.38*fold.y);
   st.x*=1.-.11*p.y;
   float edge=.76-length(st)+.37*roll+.17*detail+.18*spray;
   float tip=sat(.53-.54*p.y+.48*roll+.34*detail+.35*spray);
   float alpha=smoothstep(-.14,.35,edge)*froth*sat(.79+.36*detail+.44*spray+.18*roll);
   vec3 crest=mix(vec3(.08,.36,.51),vec3(.51,.82,.89),sat(.56-.38*p.y+.61*roll+.45*detail));
   crest=mix(crest,vec3(.99,1.,1.),sat(tip*tip+.23*spray+.21*damp));
   finalColor=vec4(crest*mix(vTint.rgb,vec3(1.),.52),1.)*alpha*vTint.a;
   return;
 }
 float wind=n(p*vec2(.93,1.41)+vec2(-.19,.23)*t);
 vec2 q=p*vec2(1.17,5.8)+wind*1.73+vec2(.72,-1.16)*t;
 float r=n(q)+.52*n(q*2.63+vec2(-1.51,.45)*t);
 float fine=n(p*vec2(8.,17.)+vec2(1.4,-2.2)*t+wind*3.);
 // Anchor shallow fingers to patches of ground. Only the crests move,
 // so a receding front leaves the same irregular wet line it arrived on.
 float bank=n(p*vec2(.27,.42)+n(p*.73)*.42);
 float shore=n(p*1.93)+.53*n(p*4.8)+.2*fine;
 float edgeNoise=bank*.92+.38*shore;
 float bed=depth*(1.+clamp(edgeNoise,-.81,.74));
 float water=smoothstep(.004,.042,bed);
 float wet=sat(damp*(.77+.32*shore+.25*bank));
 float wave=smoothstep(.018,.35,depth);
 float sky=sat(.47+.32*wind+.5*r+.18*fine);
 vec3 deep=mix(vec3(.041,.21,.32),vec3(.29,.68,.74),sky);
 vec3 shallows=mix(vec3(.065,.197,.249),vec3(.44,.763,.88),sky);
 vec3 sea=mix(shallows,deep,wave);
 // Ripples break up reflected skylight and stretch nearby flames and beacons.
 float streak=smoothstep(.17,.525,r+.17*wind+.25*fine);
 float mirror=sat(.53+.27*wind+1.07*r+.21*fine);
 sea+=streak*vec3(.29,.32,.36)*(.35+.65*sun);
 sea=mix(sea,vec3(.98,.92,.73),smoothstep(.51,.66,r+.21*wind+.18*fine)*.84);
 sea*=mix(vTint.rgb,vec3(1.),.48);
 sea+=vec3(1.,.42+.27*mirror,.073)*mirror*vLights.x;
 sea+=mix(vec3(.22,.48,1.),vec3(1.,.08,.054),step(0.,vLights.y))*abs(vLights.y)*mirror;
 // Turbulence breaks open into bubbles along the leading edge, then dissipates.
 float curl=n(p*vec2(1.68,2.87)+vec2(-1.8,1.)*t);
 float boil=n(p*vec2(4.,7.)+2.2*curl+vec2(1.,-3.5)*t);
 float foam=froth*(.91+.42*curl+.77*boil+.58*fine+.26*wind);
 float lace=smoothstep(.51,1.02,foam);
 float lip=smoothstep(.009,.026,bed)*(1.-smoothstep(.024,.079,bed));
 float rim=lip*smoothstep(.21,.69,froth+.31*boil+.5*shore+.15*curl+.15);
 // Muddy runoff in ankle-deep water lets grass and lane lines show through.
 float silt=(1.-smoothstep(.034,.16,bed))*sat(.51+.67*bank+.3*curl);
 sea=mix(sea,vec3(.31,.36,.28)*vTint.rgb,silt*.63);
 vec3 white=mix(vec3(.61,.84,.88),vec3(1.,1.,.98),sat(.56+fine+boil+.5*curl))*mix(vTint.rgb,vec3(1.),.29);
 sea=mix(sea,white,sat(lace+.6*rim));
 float a=mix(.46*wet,.56+.33*wave+.13*streak+.27*lace+.12*rim,water);
 vec3 color=mix(vec3(.065,.114,.12)*vTint.rgb,sea,water);
 finalColor=vec4(color,1.)*(min(.96,a)*vTint.a);
}`;

const STRIDE = 28;
export function waterShader() {
  return Shader.from({ gl: { vertex, fragment }, resources: {} });
}
export class WaterSurface {
  private count = 0;
  private data = new Float32Array(STRIDE * 4);
  private buffer = new Buffer({
    data: this.data,
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
    shrinkToFit: false,
  });
  private attr(i: number) {
    return { buffer: this.buffer, format: 'float32x4' as const, stride: STRIDE * 4, offset: i * 16, instance: true };
  }
  private geom = new Geometry({
    attributes: {
      aPosition: { buffer: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), format: 'float32x2' },
      aPatch: this.attr(0),
      aNW: this.attr(1),
      aNE: this.attr(2),
      aSW: this.attr(3),
      aSE: this.attr(4),
      aFire: this.attr(5),
      aFlash: this.attr(6),
    },
    indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]),
  });
  private shader = waterShader();
  readonly mesh = new Mesh({ geometry: this.geom, shader: this.shader });
  constructor(limit = WATER_LIMIT * 4) {
    this.data = new Float32Array(STRIDE * limit);
    this.buffer.data = this.data;
    this.mesh.once('destroyed', () => {
      this.geom.destroy(true);
      this.shader.destroy(false);
    });
  }
  plume(
    x: number,
    y: number,
    age: number,
    seed: number,
    sx: number,
    sy: number,
    lean: number,
    alpha: number,
    froth = 0,
  ) {
    if (this.count * STRIDE >= this.data.length || alpha <= 0 || sy < 0.7) return;
    this.data.set([x, y, age, -1, sx, sy, lean, seed, alpha, froth], this.count++ * STRIDE);
  }
  add(
    x: number,
    y: number,
    z: number,
    time: number,
    sun: number,
    corners: (WaterCell | undefined)[],
    light: Map<WaterCell, number>,
    flash: Map<WaterCell, number>,
  ) {
    const p = this.count++ * STRIDE;
    const a = this.data;
    a[p] = x;
    a[p + 1] = y;
    a[p + 2] = time;
    a[p + 3] = sun;
    for (let i = 0; i < 4; i++) {
      const c = corners[i],
        h = c?.h ?? 0;
      const j = p + 4 + i * 4;
      a[j] = (c?.z ?? z) + Math.min(1.15, h * 0.8);
      a[j + 1] = h;
      a[j + 2] = c ? Math.min(1, c.foam + Math.min(0.55, (c.u * c.u + c.v * c.v) * 0.013) * Math.min(1, h * 17)) : 0;
      a[j + 3] = c?.wet ?? 0;
      a[p + 20 + i] = c && light.size ? (light.get(c) ?? 0) : 0;
      a[p + 24 + i] = c && flash.size ? (flash.get(c) ?? 0) : 0;
    }
  }
  submit() {
    this.mesh.visible = this.count > 0;
    if (this.count) {
      this.geom.instanceCount = this.count;
      this.buffer.update(this.count * STRIDE * 4);
    }
    this.count = 0;
  }
}
