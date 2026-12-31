import type { Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import { ARMOR } from '../vehicle/armor';
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import { worldToScreen } from '../world/iso';
import { drawOrientedGround } from './drawIso';

export type Livery = 'sentinel' | 'abrams' | 'leopard' | 'escort' | 'chief';
type Vertex = [number, number, number];
const black = 0x162027, iron = 0x394345, steel = 0x727e7b, lamp = 0xffefb8;
const tracks = [-1, 1];
const colors = {
  sentinel: [0x909878, 0x637157, 0x424e3f, 0xffbf58],
  abrams: [0xd3ba87, 0xa3895f, 0x715d45, 0x74ebd4],
  leopard: [0x87966e, 0x657244, 0x3d503b, 0xbc3933],
  escort: [0xabb592, 0x758960, 0x515e47, 0xd93631],
  chief: [0x9dacac, 0x697482, 0x3d4b52, 0xe04332],
};

/** A low tracked chassis. In local space +x points forward and z is height.
 * Project the hull and turret separately so they can turn through one another.
 * All markings, tread pads and wheels are on their supporting planes. */
export function armor(g: Graphics, p: Point, z: number, h: number, aim: number,
  role: Livery = 'sentinel', recoil = 0, wreck = false) {
  const [sun, paint, shade, stripe] = wreck ? [0x84694b,0x56483b,0x342f2d,0xb8733e] : colors[role];
  const chief = role === 'chief', scale = chief ? ARMOR.chiefScale : 1;
  const origin = worldToScreen(p.x, p.y, z);
  let rx = 0, ry = 0;
  function turn(heading: number) {
    rx = Math.cos(heading) - Math.sin(heading);
    ry = Math.cos(heading) + Math.sin(heading);
  }
  function project(a: number, b: number, c: number) {
    return [origin.x + scale * ISO_W * (rx*a - ry*b),
      origin.y + scale * (ISO_H * (ry*a + rx*b) - ISO_Z*c)];
  }
  function face(color: number, ...points: Vertex[]) {
    g.poly(points.flatMap(v => project(...v))).fill(color);
  }
  function filament(a: Vertex, b: Vertex, color: number, width: number) {
    const [x,y] = project(...a), [u,v] = project(...b);
    g.moveTo(x,y).lineTo(u,v).stroke({color, width});
  }
  // Convex plates with sloped sides, clipped front corners and back corners.
  function casting(x: number, y: number, base: number, top: number, length: number,
      width: number, bevel: number, inset: number, color: number, mid: number, low: number,
      shift = 0) {
    const l = length/2, w = width/2, k = bevel;
    const rim = [[l,-w+k],[l,w-k],[l-k,w],[-l+k,w],[-l,w-k],[-l,-w+k],[-l+k,-w],[l-k,-w]];
    const bottom: Vertex[] = rim.map(([a,b]) => [x+a,y+b,base]);
    const roof: Vertex[] = rim.map(([a,b]) => [x+shift+a*(1-inset/l),y+b*(1-inset/w),top]);
    for (let i = 0; i < 8; i++) {
      const j = (i+1)%8, dx = rim[j][0]-rim[i][0], dy = rim[j][1]-rim[i][1];
      if (dy*ry - dx*rx > 0) face(dy*rx + dx*ry > 0 ? mid : low, bottom[i],bottom[j],roof[j],roof[i]);
    }
    face(color, ...roof);
  }
  function disc(center: Vertex, radius: number, color: number, side = false) {
    const points: Vertex[] = [];
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI/6, r = radius * Math.sin(a);
      points.push([center[0]+radius*Math.cos(a), center[1]+(side?0:r), center[2]+(side?r:0)]);
    }
    face(color,...points);
  }
  turn(h);
  const L = ARMOR.length, W = ARMOR.width, deck = ARMOR.deck;
  // Deep contact beneath the two belts, not a billboard behind the gun.
  drawOrientedGround(g,p.x,p.y,h,L*scale,W*scale,black,.32,z+.015);
  // The two belts compress a darker strip at contact. The link phase is
  // derived from signed travel so stationary hulls don't slide at idle.
  const near = rx < 0 ? -1 : 1;
  const phase=('odo' in p && typeof p.odo === 'number' ? p.odo : 0)/.2;
  const step=.2*(phase-Math.floor(phase));
  for (const side of [-1,1]) {
    const half=side*(W/2-.17);
    drawOrientedGround(g,p.x-scale*half*Math.sin(h),p.y+scale*half*Math.cos(h),h,
      (L+.03)*scale,.45*scale,0x101917,.54,z+.012);
  }
  for (const side of [-near,near]) {
    const b = (W/2-.18)*side, y = side*W/2;
    casting(0,b,.045,.54,L-.04,.36,.052,0,iron,black,black);
    if (side === near && Math.abs(rx) > .045) {
      for (let i=-3; i<=3; i++) {
        const x = i*.434;
        disc([x,y,.247],.24,iron,true);
        disc([x,y,.247],.181,paint,true);
        disc([x,y,.247],.124,shade,true);
        disc([x,y,.247],.065,steel,true);
      }
      for (let i=-7; i<=7; i++) {
        const x=i*.2-step+.1;
        filament([x-.08,y,.047],[x+.075,y,.047],iron,1.6);
        if (i%3===0) filament([x-.06,y,.08],[x+.02,y,.08],0x837967,.68);
      }
    }
    const x = Math.sign(ry) * (L/2-.017);
    for (let i=1; i<=4; i++) filament([x,b-.17,i*.105],[x,b+.17,i*.105],iron,1.15);
  }
  casting(0,0,.27,.58,L-.04,W-.39,.14,.01,paint,paint,shade);
  casting(0,0,.53,deck,L,W-.09,.21,.13,sun,paint,shade,-.076);
  // Nose seam, towing shackles and a pair of inset vision blocks.
  if (ry > .02) {
    filament([1.605,-.537,.491],[1.605,.537,.491],iron,1.55);
    filament([1.587,-.526,.591],[1.587,.526,.591],sun,1.15);
    for (const sign of tracks) {
      casting(1.552,sign*.405,.398,.548,.184,.126,.031,.012,steel,iron,black);
      filament([1.634,sign*.405,.447],[1.634,sign*.405,.516],black,1.5);
    }
  }
  for (const sign of tracks)
    casting(1.036,sign*.194,.82,.901,.148,.302,.028,.016,paint,black,iron);
  // Engine grille, stowage, headlamps, reactive side skirts.
  casting(-1.12,0,deck,deck+.05,.66,1.06,.04,0,shade,iron,iron);
  for(let i=-2;i<=2;i++) filament([-1.12+i*.119,-.48,.896],[-1.12+i*.119,.48,.896],black,1.35);
  for (const side of [-near,near]) {
    for(let i=-3;i<=3;i++) {
      const x=i*.435-.032;
      casting(x,.779*side,.37,.763,.414,.164,.028,.018,
        i===-2 ? stripe : sun, i%3 ? paint : shade, shade);
      if (side === near) {
        filament([x-.13,side*.852,.633],[x+.136,side*.852,.633],i===-2?stripe:iron,1.43);
        filament([x-.122,side*.855,.679],[x+.052,side*.855,.679],sun,.78);
      }
    }
    casting(-1.14,side*.625,.789,.972,.61,.24,.035,.02,paint,shade,iron);
    casting(1.22,side*.545,.81,.902,.24,.212,.035,.012,iron,shade,black);
    filament([1.33,side*.46,.91],[1.33,side*.622,.91],lamp,2);
  }
  // Hinged inspection lids, one grated radiator and a second intake.
  for (const side of [-1,1]) {
    const cy=.259*side;
    disc([-1.17,cy,.903],.184,iron);
    disc([-1.17,cy,.908],.133,black);
    for (let i=-2;i<=2;i++) {
      const x=-1.17+i*.053;
      filament([x,cy-.13,.919],[x,cy+.13,.919],i%2?shade:steel,.65);
    }
    for (const a of [-1.38,-1.15,-.92]) {
      filament([a,side*.51,.986],[a,side*.75,.986],iron,1.2);
      filament([a+.028,side*.53,.989],[a+.028,side*.74,.989],sun,.72);
    }
    filament([.79,side*.56,.844],[1.19,side*.43,.844],shade,.92);
    filament([.81,side*.57,.848],[1.13,side*.475,.848],sun,.66);
  }
  if (wreck) {
    // Retain a breached, burned hull and jammed turret instead of falling
    // through to the pristine body of the underlying traffic vehicle.
    disc([0,0,.858],.72,black);
    disc([0,0,.89],.55,iron);
    turn(h+1.08);
    casting(-.14,.12,.86,1.05,1.65,1.16,.19,.045,shade,black,iron);
    casting(-.18,.13,1.05,1.29,1.47,1.04,.22,.11,paint,shade,black);
    disc([-.2,.14,1.301],.34,iron);
    disc([-.2,.14,1.312],.268,black);
    for (let j=0;j<4;j++) {
      const a=j*1.51;
      filament([-.22,.14,1.32],[-.2+.4*Math.cos(a),.14+.35*Math.sin(a),1.31],0x302522,1.23);
    }
    const tip:Vertex=[1.56,.21,.86];
    filament([.43,.14,1.08],tip,black,5.6);
    filament([.46,.132,1.145],tip,steel,1.5);
    filament([-.47,.26,1.331],[-.33,.46,1.348],0xd68648,1.85);
    return;
  }
  // Barrel and traversing ring cast a narrow line on the engine deck.
  const relative = aim - h;
  const maxAbs = (v:number) => Math.max(.01, Math.abs(v));
  const radius = Math.min(1.38 / maxAbs(Math.cos(relative)),.74 / maxAbs(Math.sin(relative)));
  filament([0,0,deck],[radius*Math.cos(relative)-.048,radius*Math.sin(relative),deck],shade,2.25);
  turn(aim);
  const muzzle = ARMOR.muzzle - .19*recoil;
  const gun = () => {
    // Mantlet, stepped thermal jacket, sabot band and a recessed bore.
    casting(.8,0,.93,1.24,.45,.42,.07,.04,shade,iron,black);
    const shaft = (from:number,to:number,w:number,top:number,side:number) =>
      casting((from+to)/2,0,ARMOR.axis-w/2,ARMOR.axis+w/2,to-from,w,.009,0,top,side,black);
    shaft(.87,muzzle,.132,paint,iron);
    shaft(1.04,1.38,.186,sun,shade);
    shaft(muzzle-.29,muzzle-.24,.151,lamp,paint);
    shaft(muzzle-.16,muzzle,.196,steel,iron);
    if (ry>0) face(black,[muzzle,-.065,1.03],[muzzle,.065,1.03],[muzzle,.065,1.15],[muzzle,-.065,1.15]);
  };
  if (ry < 0) gun();
  disc([0,0,.854],.641,iron);
  casting(-.03,0,.863,1.02,1.82,1.28,.25,.025,shade,shade,iron);
  casting(-.03,0,.986,1.336,1.81,1.26,.224,.10,sun,paint,shade,-.094);
  // Turret bustle, optics and raised commander's cupola.
  if (ry < .22) {
    casting(-.87,0,.977,1.276,.29,1.06,.039,.02,paint,shade,iron);
    for (const s of tracks) filament([-.98,s*.31,1.28],[-.78,s*.31,1.28],steel,1.4);
  }
  for (const s of tracks) if (s*rx>.12) {
    for(let j=0; j<3; j++) {
      const f=.108+j*.108;
      casting(f,s*.585,1.083,1.231,.09,.137,.02,.01,iron,steel,black);
    }
  }
  disc([-.44,-.244,1.34],.224,shade);
  disc([-.44,-.244,1.38],.186,iron);
  disc([-.44,-.244,1.414],.148,paint);
  casting(.26,-.32,1.34,ARMOR.height,.365,.184,.02,0,iron,black,shade);
  filament([.426,-.373,1.43],[.426,-.246,1.43],0x97e5fa,1.65);
  // Hatch grips, sight glass and a rain lip. Bright lines on the bevels
  // pick out a low turret against the glacis even in the blue winter light.
  filament([-.52,-.25,1.427],[-.365,-.25,1.427],steel,1.04);
  filament([-.58,-.443,1.34],[.43,-.443,1.34],shade,.9);
  filament([.16,-.399,1.46],[.39,-.399,1.46],steel,1.01);
  if (role==='sentinel') {
    for (const x of [-.24,-.05])
      face(stripe,[x,.017,1.342],[x+.125,.017,1.342],[x+.24,.383,1.342],[x+.115,.383,1.342]);
  }
  // Unit markings stay flush to the roof as the gun traverses.
  if (role === 'abrams') {
    const star: Vertex[] = [];
    for (let j=0;j<10;j++) {
      const r = j%2 ? .118 : .275;
      star.push([r*Math.cos(j*Math.PI/5),.172+r*Math.sin(j*Math.PI/5),1.345]);
    }
    face(0xfff7d7,...star);
  } else if (role !== 'sentinel') {
    const decal = (l:number,r:number,c:number) =>
      face(c,[l,-.036,1.34],[r,-.036,1.34],[r,.43,1.34],[l,.43,1.34]);
    decal(-.592,.302,0xfff5da);
    decal(-.592,-.392,stripe);
    decal(.102,.302,stripe);
    const leaf: Vertex[] = [[-.145,.009,1.35],[-.088,.127,1.35],[.04,.096,1.35],[-.01,.208,1.35],
      [.06,.251,1.35],[-.12,.31,1.35],[-.145,.39,1.35],[-.17,.31,1.35],[-.35,.251,1.35],
      [-.28,.208,1.35],[-.33,.096,1.35],[-.202,.127,1.35]];
    face(stripe,...leaf);
  }
  if (chief) for(const s of [-1,1])
    casting(-.225,s*.638,.932,1.424,1.36,.346,.068,.024,stripe,shade,iron);
  if (ry >= 0) gun();
  const aerial: Vertex = [-.76,-.442,1.974];
  filament([-.743,-.442,1.258],aerial,black,1.02);
  const [x,y] = project(...aerial);
  g.circle(x,y,1.86).fill(role==='escort' || role==='abrams' ? 0x54ffda : stripe);
}
