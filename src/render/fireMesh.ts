import { preserveEffects } from '../fx/fidelity';
import { Buffer, BufferUsage, Geometry, Mesh, Shader } from 'pixi.js';
import { Plume, SOURCE_LIMIT, RICH_BLASTS, FULL_PATCHES, REDUCED_PATCHES } from './blast';

// One instanced draw for flames, smoke and all the parts of a blast. Each
// patch has its own oriented bounds, so a thin trail shades very few pixels.
const vertex = /* glsl */ `
in vec2 aPosition;
in vec4 aSource;
in vec4 aFlow;
in vec4 aCover;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
uniform vec4 uWorldColorAlpha, uColor;
out vec2 vLocal;
out vec4 vFlow, vShield, vTint;
out float vAge;
void main(){
  vLocal = aPosition * vec2(4.4,4.84)-vec2(2.2,.89);
  vec2 offset=vLocal;
  if (aFlow.x >= ${Plume.Billow}.) {
    vLocal=(aPosition-.5)*2.82;
    float sn=sin(aCover.w), cs=cos(aCover.w);
    offset=mat2(cs,sn,-sn,cs)*(vLocal*vec2(1.,aFlow.x>=${Plume.Jet}.?aFlow.y:1.));
  }
  vec2 point=aSource.xy+offset*vec2(aSource.z,-aSource.z);
  gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(point,1.)).xy,0.,1.);
  vFlow=aFlow;
  vAge=aSource.w;
  vTint=uWorldColorAlpha*uColor;
  vShield=aFlow.x==${Plume.Haze}.?aCover:vec4((point-aCover.xy)/vec2(37.,21.),aCover.zw);
}`;

const fragment = /* glsl */ `
precision highp float;
in vec2 vLocal;
in vec4 vFlow, vShield, vTint;
in float vAge;
out vec4 finalColor;
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise2d(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)*2.-1.;
}
float turb(vec2 p){
 return .78*noise2d(p)+.35*noise2d(mat2(1.63,-1.31,1.31,1.63)*p+17.);
}
vec3 fire(float h) {
 vec3 base=mix(vec3(.38,.066,.013),vec3(1.,.29,.018),smoothstep(.02,.36,h));
 base=mix(base,vec3(1.,.77,.093),smoothstep(.32,.77,h));
 return mix(base,vec3(1.,1.,.86),smoothstep(.70,1.15,h));
}
void paint(vec3 col, float opacity, vec3 light){
 // Negative cover selects a projected guard room instead of a soft cab
 // mask. Its floor and roof are 2.65-unit diamonds, two units apart.
 float cover;
 if(vShield.z<0.){
   vec2 d=abs(vShield.xy*vec2(37.,21.));
   float edge=max(d.x-56.,d.y+.5*d.x-42.);
   cover=smoothstep(-1.2,1.2,edge);
   light*=cover;
 }else{
   // A stack of additive flashes used to bleach the cab even though smoke
   // opacity was cut away. Keep a small warm spill on the outer rails.
   cover=1.-vShield.z*(1.-smoothstep(.84,1.48,length(vShield.xy)));
   light*=.035+.965*cover;
 }
 float a=sat(opacity)*cover;
 finalColor=vec4(a*col+light,a)*(vFlow.z*vTint.a);
}

// Smoothly join neighbouring bulges. x holds their surface height,
// yz the local normal in the projection plane, for diffuse sky light.
vec3 puffs(vec2 p){
 vec2 base=floor(p),f=fract(p);
 vec3 top=vec3(-3.,0.,0.);
 for(int j=-1;j<=1;j++){
   for(int i=-1;i<=1;i++){
     vec2 k=vec2(float(i),float(j)), cell=base+k;
     float a=hash(cell);
     vec2 d=f-k-.19-.62*vec2(a,hash(cell+18.5));
     float h=.49+.12*fract(8.371*a)-dot(d,d);
     float b=sat(.5+(h-top.x)*4.);
     top=mix(top,vec3(h,d),b);
     top.x+=.125*b*(1.-b);
   }
 }
 return top;
}

// Cool each rolling mass from the outside in. Pockets of fire show
// through the seams in the smoke as the launch flash dies away.
void cloud(float mode,float t,vec2 salt){
 vec2 q=vLocal;
 float r2=dot(q,q);
 if(r2>1.95){finalColor=vec4(0.);return;}
 float heat=vFlow.y;
 bool chaff=mode==${Plume.Chaff}.;
 vec2 p=q*(2.38-.36*min(t,1.))+salt-vec2(0.,.96*t);
 vec2 curl=vec2(turb(p+vec2(t*.55,17.1)),turb(p+vec2(33.,-t*.68)));
 vec2 detail=p*4.36+.49*curl;
 float mid=turb(detail);
 float fine=turb(p*12.52+vec2(mid,-.83*t));
 float grain=noise2d(p*31.4+curl);
 float rough=.53*mid+.28*fine+.17*grain;
 vec3 cap=puffs(p+.26*curl+.087*vec2(mid,fine));
 vec3 small=puffs(p*2.79+curl*.36+.15*vec2(fine,mid));
 float rim=cap.x-.39+.54*(small.x-.36);
 float edge=.96-length(q+.1*curl)+.41*rim+.18*rough;
 float density=smoothstep(-.094,.11,edge);
 vec2 normal=.46*q+.5*cap.yz+.17*small.yz;
 float sky=sat(.54+dot(normal,vec2(-.48,.67))+.32*rim+.18*rough+.075*curl.y);
 vec3 soot=mix(vec3(.091,.077,.072),vec3(.51,.478,.45),sky*sky+.05);
 if(chaff) soot=mix(vec3(.27,.203,.135),vec3(.88,.789,.622),sky);
 if(mode==${Plume.Roll}.){
   // Folds on top catch sky light, the underside reflects the fire.
   float volume=sat(1.-.65*r2+.52*rim+.45*rough);
   float under=sat(.62-.72*q.y+.26*curl.y-.43*rim);
   float bounce=heat*(under*.74+.27*rough);
   vec3 ash=mix(vec3(.089,.076,.074),vec3(.56,.535,.502),sky*sky+.07);
   if(heat<0.) {
     ash=mix(vec3(.43,.53,.56),vec3(1.,1.,.975),sat(.31+.76*sky+.21*rough));
     density*=.84;
   } else ash+=vec3(.88,.293,.065)*bounce*heat;
   paint(ash*mix(vTint.rgb,vec3(1.),.43),density*(.49+.51*volume),vec3(0.));
   return;
 }
 float seam=1.-smoothstep(-.17,.07,rim-.18*rough);
 float light=sat(.47+.57*curl.x+.38*curl.y-.3*rim-.49*q.y-.25*r2+.22*mid);
 float strength=heat*(.21+.96*light+.49*rough+.28*seam+.093*fine)+.332*heat*heat;
 vec3 inside=soot+vec3(.72,.205,.048)*heat*(.15+.61*light+.18*seam);
 vec3 lit=mix(inside,fire((strength-.325)*1.13),smoothstep(.36,.79,strength));
 float torn=sat(1.-smoothstep(.55,2.33,t)*(.92-.38*rough-.23*rim));
 paint(lit*mix(vTint.rgb,vec3(1.),.44+.54*sat(strength)),density*torn,vec3(0.));
}
// Short tongues spill past the sill before buoyancy bends them upwards.
// A slower, rolling outer layer catches light from the fast inner sheet.
void lick(bool windowJet,float t,vec2 salt,float fade){
 float side=vShield.w,wind=vFlow.y;
 float x=vLocal.x,y=vLocal.y;
 float phase=salt.x+t*(1.13+.71*fract(salt.y));
 float puff=noise2d(vec2(salt.x,t*1.72+salt.y));
 float root=windowJet?.269:.36+.18*fract(salt.y);
 float lift=max(0.,y);
 float height=(windowJet?1.62:1.49)+.39*fract(salt.x)+.31*puff;
 float push=side*(windowJet?.68+.16*puff:.29)*(1.-exp(-4.61*(lift+.048)));
 float bend=push+wind*lift+.21*lift*sin(phase*1.62-2.31*y)+.039*sin(phase*4.-y*4.);
 float u=x-bend;
 float shine=exp(-3.41*x*x-2.89*(y-.23)*(y-.23));
 vec3 light=vec3(1.,.344,.024)*(shine*(.17+.044*puff)+
   exp(-.84*x*x-.95*y*y)*(.094+.026*puff));
 if(abs(u)>1.61||y>2.94||y<-.81){paint(vec3(0.),0.,light*fade);return;}
 vec2 p=vec2(3.27*u,2.19*y-phase*1.97)+salt;
 vec2 curl=vec2(turb(p+1.3),turb(p.yx+181.));
 vec2 f=p+curl*.49;
 float jag=turb(f*2.31+vec2(.9*t,0.));
 vec3 rolls=puffs(f*.84+vec2(0.,phase*.41));
 float filaments=turb(vec2(u*12.8+1.73*curl.x,2.86*y-phase*3.2)+salt);
 float sparks=turb(f*vec2(5.2,3.2)+curl*1.85);
 float foot=windowJet?y+.083*side*x+.037:y+.053;
 float reach=lift/height;
 float w=root+min(.22,lift*.68)-.17*reach;
 float tongue=abs(u+curl.x*(.098+.125*lift)+jag*.095);
 float edge=turb(f*vec2(6.81,5.09)+curl*1.81+vec2(0.,-t*1.3));
 float field=1.-reach-tongue/max(.15,w)+.33*filaments+.29*curl.y+.29*jag+.3*(rolls.x-.37)+.24*sparks+.14*edge;
 float channel=field+.137*filaments+.117*sparks+.087*curl.x;
 float alpha=smoothstep(-.145,.137,field)*smoothstep(-.048,.083,foot+.044*jag);
 float hot=channel+.25-.29*reach+.1*puff+.12*edge;
 vec3 c=fire(hot*.92);
 float flecks=smoothstep(.81,1.28,jag+sparks*.47)*smoothstep(.43,1.,y);
 c+=vec3(.42,.20,.042)*flecks;
 paint(c,alpha*fade,light*fade);
}
void trail(float mode,float t,vec2 salt){
 vec2 q=vLocal;
 float u=sat(.5+.5*q.x);
 vec2 p=q*vec2(7.,2.1)+salt-vec2(t*3.17,1.65*t);
 float bend=(fract(salt.y*11.7)-.5)*.65;
 float e=turb(p);
 float chips=turb(p*2.82+vec2(e,-e));
 float v=q.y+.18*e+.16*sin(q.x*4.+salt.y)+bend*(1.-q.x*q.x);
 float edge, a;
 vec3 bark;
 if(mode==${Plume.Jet}.){
   float width=mix(.86,.31,u)+.32*e+.26*chips;
   edge=width-abs(v);
   a=smoothstep(-.13,.25,edge)*smoothstep(-1.25,-.4,q.x)*(1.-smoothstep(.85,1.04,q.x));
   a*=sat(1.12+.33*chips+.24*e-.78*t);
   bark=mix(vec3(.086,.073,.063),vec3(.57,.51,.45),sat(.34+.33*v+.46*e+.21*chips+fract(salt.x)*.28));
   bark+=vec3(.7,.19,.01)*sat(.26-t);
   if(fract(salt.y)>.68) {
    bark+=vec3(.31,.304,.27)*u;
    bark+=vec3(2.35,1.62,.62)*smoothstep(.84,.96,u)*(1.-smoothstep(.03,.21,abs(v)))*(1.-smoothstep(.14,.44,t));
   }
 }else{
   edge=1.-length(vec2(q.x,v))+.34*e+.21*chips;
   a=smoothstep(-.15,.35,edge)*(.67+.28*e);
   bark=mix(vec3(.16,.123,.092),vec3(.85,.752,.635),sat(.43+.37*v+.28*e+.17*chips));
 }
 paint(bark*vTint.rgb,a,vec3(0.));
}
void main(){
 float X=vLocal.x, Y=vLocal.y;
 float mode=floor(vFlow.x+.5),t=vAge,seed=vFlow.w;
 vec2 salt=fract(vec2(seed*.37519,seed*.74837))*89.6;
 if(mode>=${Plume.Jet}.){trail(mode,t,salt);return;}
 if(mode>=${Plume.Billow}.){cloud(mode,t,salt);return;}
 if(mode==${Plume.Haze}.){
   float veil=exp(-1.65*X*X-2.4*Y*Y)*smoothstep(-.85,-.46,Y);
   float fog=veil*(.9+.5*turb(vLocal*4.+vec2(t,-2.*t)));
   finalColor=vec4(vShield.rgb*fog*vFlow.z,0.);return;
 }
 bool arc=mode==${Plume.Arc}.;
 float glow=exp(-1.86*X*X-3.3*(Y-.12)*(Y-.12));
 float scatter=exp(-.89*X*X-1.72*Y*Y);
 float fade=(1.-smoothstep(1.72,2.18,abs(X)))*(1.-smoothstep(3.03,3.92,Y))*smoothstep(-.88,-.48,Y);
 if(mode==${Plume.Window}.||mode==${Plume.Crest}.){lick(mode==${Plume.Window}.,t,salt,fade);return;}
 if(arc||mode==${Plume.Flash}.){
    vec3 light=arc?vec3(.26,.73,1.):vec3(1.,.55,.12);
    float flash=arc?1.7*exp(-7.*t)*glow:1.62*exp(-16.*t)*glow+.52*exp(-5.8*t)*scatter;
    paint(vec3(0.),0.,light*flash*fade);
    return;
 }
 bool dust=mode==${Plume.Dust}.,steam=mode==${Plume.Steam}.,cold=steam||mode==${Plume.Smoke}.;
 bool pool=mode==${Plume.Fuel}.,oil=mode==${Plume.Oil}., straw=mode==${Plume.Straw}.;
 float wind=vFlow.y;
 float alt=max(0.,Y);
 float height=fract(salt.y), width=fract(salt.x);
 // Each source breathes at its own rate. The low tongues shear past a
 // slower smoke column and occasionally detach at the crest.
 float speed=(1.33+.76*width)*(oil?.76:straw?1.31:1.);
 float phase=t*speed+seed;
 float pulse=noise2d(vec2(t*1.93+salt.x,salt.y));
 float reach=(.83+.55*height+.24*pulse)*(pool?.92:oil?.83:straw?1.2:1.);
 float root=pool?1.03:cold?.55:(oil?.64:.48)*(.8+.48*width);
 float col=wind*alt+.14*alt*sin(.84*phase-alt+salt.y)+.074*sin(Y*2.-phase*2.);
 float U=X-col;
 vec2 p=vec2(U*3.14,Y*2.63)-vec2(0.,phase*1.21)+salt;
 vec2 warp=vec2(turb(p+vec2(37.1,91.2)),turb(p+vec2(-6,22.9)));
 p+=warp*vec2(.59,.76);
 float e=turb(p), fine=turb(p*2.64+vec2(13.,-86.))+.28*noise2d(p*7.63+warp*1.5);
 if(dust){
    float radius=1.-exp(-5.*t);
    float sheet=length(vec2(X-wind*t+.18*warp.x,(Y-.29*radius-.34*t+.13*warp.y)*1.87));
    float edge=radius*(1.32+.4*e+.21*fine)-sheet;
    float alpha=smoothstep(-.2,.25,edge)*(.67+.29*e)*(1.-smoothstep(.29,2.1,t))*smoothstep(-.46,-.07,Y);
    float shade=sat(.42+.34*Y+.46*e+.21*fine-.2*X);
    paint(mix(vec3(.4,.276,.18),vec3(.97,.83,.6),shade)*vTint.rgb,alpha*fade,vec3(0.));
    return;
 }
 float wob=U+warp.x*(.093+alt*.143)+.067*sin(Y*2.-phase*2.);
 float foot=Y+.16*(1.-X*X/(root*root));
 float fuel=smoothstep(-.076,.061,foot+warp.x*.047+fine*.05);
 vec2 wisps=vec2((8.6+3.2*height)*wob+1.27*warp.x,1.82*alt-phase*2.)+salt.yx;
 float ribbon=turb(wisps);
 float envelope=1.08-abs(wob)/(root+alt*.087)-.78*alt/reach;
 float sparks=turb(wisps*vec2(2.91,4.3)+vec2(0.,.72*phase));
 float front=envelope+.38*e+.26*fine+.23*warp.y+.41*ribbon+.11*pulse+.25*sparks;
 float hot=(front+.132+.063*abs(warp.x))*fuel;
 float density=.85-abs(wob)/(.38+alt*.31)+.49*e+.37*warp.x+.28*fine;
 float shade=sat(.31-.26*wob+.46*e+.22*fine+.063*alt-.22*warp.y);
 // Detached smoke rolls more slowly than the flames feeding it.
 if(alt>.4 && density>0. && !steam){
   vec3 cap=puffs(vec2(U*3.7,alt*3.16-phase*1.75)+salt+warp*.3);
   float turn=smoothstep(.4,1.,alt);
   shade=mix(shade,sat(.36+.19*e+.22*fine+.28*cap.z-.26*cap.y+.26*(cap.x-.34)),turn);
   density+=turn*.48*(cap.x-.32);
 }
 float air=smoothstep(.04,steam?.76:1.1,alt)*(1.-smoothstep(1.17,3.24,alt+.43*e));
 float smoke=sat(density*1.45)*air*(steam?.65:oil?.97:straw?.49:.78);
 vec3 soot=vec3(.13,.105,.11)+shade*vec3(.33,.307,.29);
 if(oil)soot*=.61;
 if(steam)soot=mix(vec3(.66,.71,.75),vec3(.98),shade);
 float energy=cold?0.:smoothstep(.075,.375,hot)*fuel;
 float lit=cold?0.:sat(1.14-alt*.79-abs(wob)*.5+.2*warp.y)*.32;
 vec3 ember=fire(hot*(oil?.81:.91))+(straw?vec3(.05,.14,.061):vec3(0.));
 vec3 color=mix(soot*mix(vTint.rgb,vec3(1.),.28)+lit*vec3(.58,.2,.08),ember,energy);
 float lum=cold?0.:(.25+.088*pulse)*glow+scatter*(pool?.14:oil?.05:.05);
 paint(color,max(smoke,energy)*fade,vec3(1.,.43,.035)*lum*fade);
}`;

// Each source needs at most one base instance. The buffer is allocated
// once and only the populated prefix is uploaded each frame.
const LIMIT = SOURCE_LIMIT + RICH_BLASTS * FULL_PATCHES + (SOURCE_LIMIT - RICH_BLASTS) * REDUCED_PATCHES,
  STRIDE = 12;
export function fireShader() {
  return Shader.from({ gl: { vertex, fragment }, resources: {} });
}
export class FireMesh {
  private count = 0;
  private words = new Float32Array(LIMIT * STRIDE);
  private buffer = new Buffer({
    data: this.words,
    usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
    shrinkToFit: false,
  });
  private geometry = new Geometry({
    attributes: {
      aPosition: { buffer: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), format: 'float32x2' },
      aSource: { buffer: this.buffer, format: 'float32x4', stride: 48, offset: 0, instance: true },
      aFlow: { buffer: this.buffer, format: 'float32x4', stride: 48, offset: 16, instance: true },
      aCover: { buffer: this.buffer, format: 'float32x4', stride: 48, offset: 32, instance: true },
    },
    indexBuffer: new Uint16Array([0, 1, 2, 1, 3, 2]),
  });
  private shader = fireShader();
  readonly mesh = new Mesh({ geometry: this.geometry, shader: this.shader });
  add(
    x: number,
    y: number,
    scale: number,
    t: number,
    mode: Plume,
    lean: number,
    alpha: number,
    phase: number,
    dx: number,
    dy: number,
    cover: number,
    hue?: number,
    angle = 0,
  ) {
    if (alpha <= 0 || scale <= 0 || (!preserveEffects && (this.count === LIMIT || scale < 1))) return;
    if (this.count * STRIDE === this.words.length) {
      const next = new Float32Array(this.words.length * 2);
      next.set(this.words);
      this.buffer.data = this.words = next;
    }
    if (hue !== undefined) {
      dx = (hue >>> 16) / 255;
      dy = ((hue >>> 8) & 255) / 255;
      cover = (hue & 255) / 255;
    }
    const w = this.words, i = STRIDE * this.count++;
    w[i] = x; w[i+1] = y; w[i+2] = scale; w[i+3] = t;
    w[i+4] = mode; w[i+5] = lean; w[i+6] = alpha; w[i+7] = phase;
    w[i+8] = dx; w[i+9] = dy; w[i+10] = cover; w[i+11] = angle;
  }
  submit() {
    this.mesh.visible = !!this.count;
    if (this.count) {
      this.geometry.instanceCount = this.count;
      this.buffer.update(this.count * STRIDE * 4);
    }
    this.count = 0;
  }
  destroy() {
    this.geometry.destroy();
    this.shader.destroy();
  }
}
