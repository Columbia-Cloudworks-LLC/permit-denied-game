import type { Graphics } from 'pixi.js';
import type { ShadowLayer } from './shadowLayer';
import { cast, project } from './shadowGeometry';
import { groundZ } from './groundProjection';
import type { Emit, Exhibit, Link } from '../world/exhibit';
import { depthKey, worldToScreen } from '../world/iso';
import { drawOrientedIsoBox, drawWorldPoly } from './drawIso';
import { illuminate } from './lighting';

type Ground = (x: number, y: number) => number;
const frame = 0x24414a, steel = 0x527479, trim = 0xd6ccaf, amber = 0xd79239;
const glass = [0x436976,0x56808a,0x52777c,0x365866];

// Where two corridors cross, both approach the same landing, even if their
// four wall mounts are at different heights. Keep that grade after a break.
function crossing(l: Link, other: Link) {
  const det = l.dx*other.dy - l.dy*other.dx;
  if (Math.abs(det) < .001) return;
  const dx = other.x-l.x, dy = other.y-l.y;
  const u = (dx*other.dy - dy*other.dx)/det, v = (dx*l.dy - dy*l.dx)/det;
  if (u <= 0 || v <= 0 || u >= 1 || v >= 1) return;
  const a = l.a.elev + (l.b.elev-l.a.elev)*u;
  const b = other.a.elev + (other.b.elev-other.a.elev)*v;
  return { u, v, elev:(a+b)/2, x:l.x+l.dx*u, y:l.y+l.dy*u };
}

interface Landing { u: number; elev: number }

function deck(l: Link, mall: boolean, u: number, ground: Ground, joint?: Landing) {
  let elev = l.a.elev + (l.b.elev-l.a.elev)*u;
  if (joint) elev = u < joint.u
    ? l.a.elev + (joint.elev-l.a.elev)*u/joint.u
    : joint.elev + (l.b.elev-joint.elev)*(u-joint.u)/(1-joint.u);
  const base = ground(l.x+l.dx*u, l.y+l.dy*u);
  return base + Math.max(0,elev+(mall ? 2.5 : 3.2)-base)*(1-l.fall*l.fall);
}

function corridor(g: Graphics, l: Link, mall: boolean, ground: Ground, first: number, last: number, joint?: Landing) {
  const heading = Math.atan2(l.dy,l.dx), span = Math.hypot(l.dx,l.dy);
  const count = Math.ceil(span / 1.4), unit = span/count;
  const fx = l.dx/span, fy = l.dy/span, near = fx > fy ? 1 : -1;
  const roof = mall ? 0x376762 : 0x807e74;
  for (let i=first;i<last;i++) {
    const j = l.dx + l.dy < 0 ? count-i-1 : i, u = (j+.5)/count;
    const start = deck(l,mall,j/count,ground,joint), end = deck(l,mall,(j+1)/count,ground,joint);
    const z = (start+end)/2, pitch = (end-start)/unit;
    const x = l.x+l.dx*u, y = l.y+l.dy*u, a = -unit/2, b = unit/2;
    const point = (along: number, across: number, h: number) => ({
      x:x+fx*along-fy*across, y:y+fy*along+fx*across, z:z+h+pitch*along,
    });
    const panel = (h: number, height: number, width: number, color: number, side: number) =>
      drawOrientedIsoBox(g,x,y,heading,unit,width,z+h,height,color,side,side,1,false,pitch);
    const terminal = i===0 || i===count-1;
    if (terminal) {
      const base = ground(x,y);
      // Concrete abutment with a footing, apron and two steel jambs.
      if (z>base) {
        drawOrientedIsoBox(g,x,y,heading,.24,2,base,z-base,steel,0x736a5c,0x988f78);
        drawOrientedIsoBox(g,x,y,heading,.44,2.15,base,Math.min(.3,z-base),0xbcb291,0x7c776a,0x938d7c);
      }
    }
    panel(0,.22,2.1,steel,frame);
    panel(.22,1.64,1.98,frame,glass[j%4]);
    // Reflected sky, diagonal truss, bottom rail and individual glazing bars.
    const side = (s: number, h: number) => point(s,near,h);
    drawWorldPoly(g,[side(a,1.8),side(b,1.8),side(b,1.17),side(a,.97)],0x92cac8,.42);
    if (j%3 !== 1) drawWorldPoly(g,[side(a+.07,.4),side(a+.24,.4),side(.22,1.78),side(0,1.78)],0xcde3d8,.32);
    const lo = j%2 ? .32 : 1.76, hi = 2.08-lo;
    drawWorldPoly(g,[side(a,lo),side(a+.14,lo),side(b,hi),side(b-.14,hi)],mall ? trim : steel);
    drawWorldPoly(g,[side(a,.3),side(b,.3),side(b,.39),side(a,.39)],amber);
    drawWorldPoly(g,[side(a,.23),side(a+.09,.23),side(a+.09,1.86),side(a,1.86)],frame);
    if (terminal) {
      for (const s of [-1,1]) {
        const p = point(0,s*.98,.22);
        drawOrientedIsoBox(g,p.x,p.y,heading,.21,.2,p.z,1.64,steel,trim,0xa69d86);
      }
    }

    if (i===count-1) {
      // Recessed double doors on the end visible above a one-storey roof.
      const end = (d: number, h: number) => point(l.dx+l.dy<0 ? a : b,d,h);
      const face = (s: number,t: number,lo: number,hi: number,color: number) =>
        drawWorldPoly(g,[end(s,lo),end(t,lo),end(t,hi),end(s,hi)],color);
      face(-.99,.99,.22,1.86,frame);
      for (const s of [-.8,.04]) {
        face(s,s+.76,.24,1.71,steel);
        face(s+.075,s+.685,.63,1.61,0x293e4c);
        face(s+.075,s+.685,1.4,1.61,0x618b92);
        face(s+.13,s+.63,.75,.82,trim);
      }
      face(-.99,.99,1.72,1.81,amber);
    }
    // Folded metal edges enclose a continuous band of smoked roof lights.
    panel(1.86,.19,2.2,roof,frame);
    const pane = (s: number, t: number, left: number, right: number, color: number) =>
      drawWorldPoly(g,[point(s,left,2.06),point(t,left,2.06),point(t,right,2.06),point(s,right,2.06)],color);
    if (!terminal && j%5!==0) {
      pane(a,b,-.64,.64,frame);
      pane(a+.075,b-.06,-.54,.54,illuminate([0x32617a,0x48788b,0x3e6f80][j%3],.36));
      pane(a+.07,b-.06,-.54,-.39,0x6c9aaa);
      drawWorldPoly(g,[point(a+.1,-.43,2.07),point(a+.34,-.43,2.07),
        point(.28,.58,2.07),point(.04,.58,2.07)],0xbce5e1,.34);
    } else if (terminal) {
      pane(a+.08,b-.08,-.88,.88,frame);
      pane(a+.16,b-.16,-.8,.8,steel);
      pane(-.08,.08,-.8,.8,amber);
    } else {
      for (let k=0;k<4;k++) pane(a+.14+k*.3,a+.18+k*.3,-.9,.9,steel);
    }
    for (const s of [-1,1]) pane(a,b,.96*s,1.04*s,trim);
    pane(a,a+.06,-1.1,1.1,steel);
    pane(a+.06,a+.095,-1.1,1.1,0xb8c9bb);
  }
}

// Octagonal lantern over the shared hall. Radial mullions divide the skylight.
function lantern(g: Graphics, x: number, y: number, z: number) {
  const p = worldToScreen(x,y,z);
  g.save().translateTransform(p.x,p.y);
  const ring = (r: number, top: number) => Array.from({length:8},(_,i) => {
    const a = (i+.5)*Math.PI/4;
    return [r*Math.cos(a),r*.5*Math.sin(a)-top];
  });
  g.poly(ring(64,-2).flat()).fill(frame);
  g.poly(ring(64,3).flat()).fill(0x72a39b);
  g.poly(ring(59,4).flat()).fill(frame);
  const outer = ring(55,5), inner = ring(17,19);
  const rail = ring(36,12);
  for (let i=0;i<8;i++) {
    const j = (i+1)%8;
    g.poly([...outer[i],...outer[j],...inner[j],...inner[i]])
      .fill([0x527e88,0x3c6374,0x396475,0x4c7982,0x7faeaf,0x73979a,0x679296,0x456f83][i])
      .stroke({width:1.7,color:frame});
  }
  g.poly(rail.flat()).stroke({width:1.4,color:0x94aba6});
  g.poly(inner.flat()).fill(amber);
  g.poly(ring(16,22).flat()).fill(trim);
  g.poly(ring(11,22).flat()).fill(steel);
  g.restore();
}

// Roof, floor and the two sides between them cast a single fused silhouette.
function bridgeShade(g: Graphics, l: Link, mall: boolean, ground: Ground, landing?: Landing) {
  const half = 1.1 / Math.hypot(l.dx,l.dy);
  const edge = (u: number, s: number, h: number) => {
    const x = l.x+l.dx*u-s*l.dy*half, y = l.y+l.dy*u+s*l.dx*half;
    return project(x, y, Math.max(0,deck(l,mall,u,ground,landing)+h-groundZ(x,y)));
  };
  const steps = Math.ceil(Math.hypot(l.dx,l.dy)/4);
  for (let i=0;i<steps;i++) {
    const a = i/steps, b = (i+1)/steps;
    const strip = (h: number) => [edge(a,1,h),edge(b,1,h),edge(b,-1,h),edge(a,-1,h)];
    const top = strip(2.05), base = strip(0);
    cast(g,top);
    cast(g,base);
    for (const j of [0,2]) cast(g,[top[j],top[j+1],base[j+1],base[j]]);
  }
}

export function drawWalkways(e: Exhibit, emit: Emit, ground: Ground, revision: number, shadows?: Pick<ShadowLayer,'batch'>) {
  const mall = e.kind === 'mall';
  const [a,,b] = e.links;
  const joint = mall && b ? crossing(a,b) : undefined;
  let depth = -Infinity;
  for (const l of e.links) if (l.fall < 1) {
    const landing = joint && l === b ? { u:joint.v, elev:joint.elev } : l===a ? joint : undefined;
    const span = Math.hypot(l.dx,l.dy), count = Math.ceil(span/1.4);
    const key = 'walk:' + l.a.id + ':' + l.b.id;
    shadows?.batch(key,l.fall ? undefined : revision,g => bridgeShade(g,l,mall,ground,landing));
    // Depth-sort short sections so traffic can travel beneath a long span
    // without its far end painting on top of a nearer shop.
    for (let first=0; first<count; first+=4) {
      const last = Math.min(first+4,count), mid = (first+last)/(2*count);
      const u = l.dx + l.dy < 0 ? 1-mid : mid;
      const x = l.x+l.dx*u, y = l.y+l.dy*u, z = deck(l,mall,u,ground,landing);
      const radius = (last-first)*span/(2*count)+1.1;
      let order = depthKey(x,y,z+1.5)+2100;
      const shop = e.targets[1];
      if (mall && first === 0 && (l.a === shop ? l.dx+l.dy > 0 : l.b === shop && l.dx+l.dy < 0)) {
        // Both entrances meet the front of the upper concourse, above its glass.
        order = Math.max(order,depthKey(shop.x+shop.w*shop.cellSize,shop.y+shop.d*shop.cellSize,shop.elev+20)+1301);
      }
      emit(x,y,radius,order,g => corridor(g,l,mall,ground,first,last,landing),
        l.fall ? undefined : key + ':' + first + ':' + revision);
      if (landing && Math.abs(landing.u-u)*span < radius+2) depth = Math.max(depth,order);
    }
  }
  if (joint && !a.fall && !b.fall) {
    const {x,y} = joint, z = deck(a,true,joint.u,ground,joint)+2.05;
    emit(x,y,2.5,depth+1,g => lantern(g,x,y,z),'exhibit:lantern:' + revision);
  }
}
