import type { Graphics } from 'pixi.js';
import { FLOOR_Z, ISO_W, ISO_Z } from '../game/constants';
import type { Building } from '../structure/types';
import { drawIsoBox, drawTopCap } from './drawIso';
import { DetailPen } from './facadeDetails';
import { AXLE, drawTrestle } from './fairWheel';
import { groundZ } from './groundProjection';
import { cast, project } from './shadowGeometry';

const trim = 0xffe4aa, red = 0xb33022, navy = 0x213641, dark = 0x19242e, gold = 0xffb737;

/** Enamel signs follow the two exposed edges of the timber deck. */
export function marquee(g: Graphics, b: Building, text: string, fair: boolean) {
  const w = b.w*b.cellSize, d = b.d*b.cellSize, z = b.elev + FLOOR_Z;
  drawIsoBox(g,b.x+w-.12,b.y+d-.12,.4,.4,z-.27,2.29,gold,navy,navy);
  if (fair) {
    const x = b.x+w, y = b.y+d;
    const p = (o: number, v: number) => ({x:x+o,y:y+v,z:z+.37-.67*(o+v)});
    const corner = new DetailPen(g,(u,v) => p(u,v),1,1);
    corner.poly([[0,0],[.87,0],[0,.87]],trim);
  }
  for (const front of [true,false]) {
    const span = front ? w : d;
    const pen = new DetailPen(g, (u,v,o=0) => ({
      x: b.x+(front ? u : w+o), y: b.y+(front ? d+o : d-u), z:z+v,
    }), 1, span);
    const main = front ? text : fair ? 'TICKETS' : 'GLADYS';
    for (const u of [.23,span-.42]) pen.box(u,0,-.33,.19,.2,1.9,navy);
    pen.box(0,0,.14,span,.28,1.85,navy);
    pen.rect(.08,.22,span-.16,1.68,trim,.29);
    pen.rect(.15,.31,span-.3,1.5,front ? red : 0x13635e,.30);
    const margin = front && !fair ? .26 : 1.04;
    const face = pen.plane((u,v,o=0) => pen.point(margin+u,v,o),span-2*margin);
    const h = Math.min(1.04,(face.w-.2)*1.25/main.length);
    face.label(main,1.06-h/2,h,trim,.35,1);
    if (margin > 1) for (const u of [.63,span-.63]) {
      pen.poly([[u-.3,1.06],[u,1.47],[u+.3,1.06],[u,.65]],gold,.36);
    }
    const lights = Math.round(span/.51);
    for (let i=0;i<lights;i++) {
      const u = .18+(span-.5)*i/(lights-1);
      pen.rect(u,1.88,.13,.12,i%4 ? 0xfff5c6 : gold,.36);
    }
    if (fair) for (let i=0;i<14;i++) {
      const a = i*span/14, c = (i+1)*span/14;
      const stripe = i%2 ? trim : red;
      pen.world([pen.point(a,.22,.24),pen.point(c,.22,.24),pen.point(c,-.21,.87),pen.point(a,-.21,.87)],stripe);
      pen.poly([[a,-.21],[c,-.21],[c,-.43],[(a+c)/2,-.59],[a,-.43]],i%2 ? 0xe5bd82 : 0x95271d,.87);
    }
  }
}

// Local coordinates match the four hoof positions in the full-size casting.
function pasture(g: Graphics, x: number, y: number) {
  g.save().translateTransform(x,y);
  const slab = (v: number, color: number) => {
    g.poly([-107,v-5, -67,v-43, -39,v-48, 78,v-25, 100,v-13,
      63,v+28, 36,v+35, -89,v+10]).fill(color);
  };
  slab(14,0x4c3830);
  slab(11,navy);
  slab(8,red);
  slab(4,trim);
  slab(2,0x365945);
  slab(0,0x789247);
  g.poly([-91,-4,-55,-36, 63,-13, 38,19, 7,19]).fill({color:dark,alpha:.32});
  for (const [u,v] of [[-75,0],[-55,-20],[26,20],[66,-8]]) {
    g.ellipse(u,v,18,5).fill({color:dark,alpha:.39});
    g.poly([u-14,v, u-8,v-6, u+15,v-2, u+10,v+4]).fill(0x495047);
  }
  g.restore();
}

/** Queue rails and striped boarding platform sit between the wheel's feet. */
export function attractionBase(g: Graphics, b: Building, x: number, y: number, fair: boolean) {
  const z = b.elev + FLOOR_Z;
  const w = b.w*b.cellSize, d = b.d*b.cellSize;
  for (let i=0;i<2;i++) {
    const left = b.x+.25+i*(w-.63);
    for (let j=0;j<7;j++) drawIsoBox(g,left,b.y+.25+j*(d-.63)/6,.13,.13,z,.84,trim,navy,dark);
    for (const h of [.4,.84]) drawIsoBox(g,left,b.y+.25,.13,d-.5,z+h,.08,h>.5 ? gold : trim,navy,dark);
  }
  if (!fair) return pasture(g,x,y);
  drawTopCap(g,b.x+1.3,b.y+1.1,w-2.6,d-2.2,z+.05,dark,.3);
  drawIsoBox(g,b.x+1.6,b.y+1.4,w-3.2,d-2.8,z+.05,.36,0x677877,navy,dark);
  for (let i=0;i<9;i++) {
    drawTopCap(g,b.x+1.64+i*(w-3.24)/9,b.y+1.44,(w-3.24)/9-.04,d-2.88,z+.42,0x89958b);
  }
  drawTrestle(g,x,y,false);
}

// Project an upright cut through the exhibit along the active sun. The
// ordinary shadow union keeps overlapping rim, spokes and canopy at one density.
export function attractionShadow(g: Graphics, x: number, y: number, z: number, fair: boolean) {
  const point = (u: number, v: number) => {
    const wx = x + u*.68/ISO_W, wy = y - u*.32/ISO_W;
    return project(wx,wy,Math.max(0,z+(u*.18-v)/ISO_Z-groundZ(wx,wy)));
  };
  if (!fair) {
    cast(g,[[-95,-125],[-61,-161],[26,-145],[87,-177],[117,-153],[133,-105],
      [89,-81],[42,-45],[-21,-41],[-88,-70]].map(([u,v])=>point(u,v)));
    for (const u of [-74,-43,26,66]) {
      cast(g,[point(u-9,-73),point(u+11,-73),point(u+7,.18*u),point(u-7,.18*u)]);
    }
    return;
  }
  const rim = (a: number, r: number) => point(r*Math.cos(a),r*(Math.sin(a)+.18*Math.cos(a))-AXLE);
  for (let i=0;i<24;i++) {
    const a = i*Math.PI/12, b = (i+1)*Math.PI/12;
    cast(g,[rim(a,97),rim(b,97),rim(b,85),rim(a,85)]);
    if (i%2 === 0) cast(g,[rim(a-.019,91),rim(a+.019,91),rim(a,0)]);
  }
  for (const u of [-63,63]) {
    cast(g,[point(u-5,u*.18),point(u+5,u*.18),point(6,-AXLE),point(-6,-AXLE)]);
  }
}
