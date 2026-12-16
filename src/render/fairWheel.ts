import type { Emit } from '../world/exhibit';
import type { Graphics } from 'pixi.js';
import { shade } from './palette';

const enamel = 0xb32e27, steel = 0x223844, deep = 0x142633, green = 0x126967;
const cream = 0xfbe5af, brass = 0xeaa032, white = 0xfff6d5;
const colors = [0xd7432c, 0xf3a52a, 0x198d89];
const cars = 12, step = Math.PI * 2 / cars;
export const AXLE = 133;

// Coordinates along the wheel, across the axle and down. Both hoops turn
// about the same inclined axis. The cabins stay plumb at every angle.
function rim(a: number, side: number, r = 1) {
  const u = Math.cos(a) * r;
  return [90*u - 9*side, 16*u + 94*r*Math.sin(a) + 7*side];
}

function beam(g: Graphics, x: number, y: number, u: number, v: number, width: number, color: number) {
  const t = width * .5 / Math.hypot(u-x,v-y);
  const dx = (v-y)*t, dy = (x-u)*t;
  g.poly([x-dx,y-dy, x+dx,y+dy, u+dx,v+dy, u-dx,v-dy]).fill(color);
}

function cabin(g: Graphics, color: number) {
  const dark = shade(color,.62);
  // Yoke, seats behind smoked glass, corner stiles and a rolled sill.
  g.poly([-8,11, -1,-1, 2,-1, 8,11],false).stroke({width:2,color:steel});
  g.poly([-13,9, 13,9, 12,26, 5,31, -12,27]).fill(deep);
  g.poly([-10,11, 3,14, 3,22, -10,19]).fill(0x385661);
  g.poly([-10,12, -4,13, -8,19, -10,19]).fill(0x63848a);
  g.poly([6,14, 11,11, 11,18, 6,21]).fill(0x476875);
  g.poly([-12,9, -10,9, -10,21, -12,21, -12,9]).fill(cream);
  g.poly([3,11, 5,11, 5,23, 3,23]).fill(cream);
  g.poly([11,9, 13,9, 13,20, 11,21]).fill(brass);
  g.poly([-13,18, 5,21, 5,30, -10,27, -13,24]).fill(color);
  g.poly([5,21, 13,17, 13,24, 5,30]).fill(dark);
  g.poly([-13,18, 5,21, 13,17, 13,19, 5,23, -13,20]).fill(cream);
  g.poly([-8,23, 0,24, 0,26, -8,25]).fill(dark);
  // A peaked fibreglass roof casts its own narrow eave.
  g.poly([-15,8, -5,3, 15,6, 15,10, 5,15, -15,12]).fill(dark);
  g.poly([-15,8, -6,3, 15,6, 5,12]).fill(color);
  g.poly([-15,8, -6,3, 8,5, -4,6]).fill(shade(color,1.3));
  g.poly([-15,8, 5,12, 15,6, 15,8, 5,14, -15,10]).fill(cream);
  g.circle(-9,7,3.6).fill(steel).circle(-9,7,2.2).fill(cream);
}

/** Paired A frames straddle the wheel. Only the wheel comes off its bearings. */
export function drawTrestle(g: Graphics, x: number, y: number, front: boolean) {
  const side = front ? 1 : -1;
  g.save().translateTransform(x - 17*side,y + 14*side);
  for (const s of [-1,1]) {
    const u = 63*s, v = 11*s;
    g.ellipse(u,v,18,6).fill({color:deep,alpha:.32});
    g.poly([u-12,v-9, u+11,v-6, u+11,v+2, u+4,v+6, u-12,v+3]).fill(steel);
    g.poly([u-12,v-9, u-5,v-13, u+11,v-10, u+5,v-6]).fill(0x80918a);
    g.poly([u-12,v-5, u+5,v-2, u+11,v-6, u+11,v-4, u+5,v+1, u-12,v-2]).fill(brass);
    beam(g,u,v-7,0,-AXLE,12,deep);
    beam(g,u-1,v-9,-1,-AXLE,8,front ? green : steel);
    beam(g,u-4,v-9,-4,-AXLE,2,front ? 0x50aba0 : 0x506e78);
    if (front) {
      beam(g,u*.88,v*.88-21,s*5,-AXLE+13,1.6,brass);
      for (let i=1;i<6;i++) g.circle(u*i/6,-AXLE+(AXLE+v-8)*i/6,1.55).fill(cream);
    }
  }
  beam(g,-51,-35,51,-17,5,steel);
  beam(g,-51,-36,51,-18,1.5,front ? brass : green);
  g.restore();
}

function rosette(g: Graphics, x: number, y: number, angle: number) {
  g.save().translateTransform(x,y);
  // Riveted brass star on a scalloped enamel hub.
  g.ellipse(2,-1,18,19).fill(deep);
  g.ellipse(0,0,17,18).fill(brass);
  g.ellipse(0,0,14.5,15.5).fill(enamel);
  const star = [];
  for (let i=0;i<10;i++) {
    const a = angle - Math.PI/2 + i*Math.PI/5, r = i%2 ? 6 : 13;
    star.push(Math.cos(a)*r,Math.sin(a)*r);
  }
  g.poly(star).fill(white);
  g.circle(0,0,4).fill(steel).circle(-1,-1,2).fill(brass);
  g.restore();
}

export function drawRim(g: Graphics, x: number, y: number, angle: number) {
  g.save().translateTransform(x,y-AXLE);
  // The lattice runs between two concentric steel channels. Batch the
  // members of each colour into one stroke as the spoke angle changes.
  for (const side of [-1,1]) {
    const near = side === 1;
    const ring = (r: number, width: number, color: number) => {
      const xy = [];
      for (let j=0;j<cars*4;j++) xy.push(...rim(j*step/4,side,r));
      g.poly(xy).stroke({color,width});
    };
    ring(1,5,near ? enamel : steel);
    ring(.875,3,near ? brass : steel);
    for (let i=0;i<cars;i++) {
      const a = angle + i*step;
      const [u,v] = rim(a,side), [m,n] = rim(a+step/2,side,.875);
      const [s,t] = rim(a+step,side);
      g.moveTo(u,v).lineTo(m,n).lineTo(s,t);
    }
    g.stroke({width:1.65,color:near ? cream : 0x936039});
    for (let i=0;i<cars;i++) {
      const a = angle + i*step, [u,v] = rim(a,side);
      const [s,t] = rim(a+step/2,side,.875);
      g.moveTo(-9*side,7*side).lineTo(u,v);
      if (near) g.moveTo(-9,7).lineTo(s,t);
    }
    g.stroke({width:near ? 1.75 : 2.4,color:near ? cream : steel});
    if (!near) for (let i=0;i<cars;i++) {
      const [u,v] = rim(angle+i*step,-1);
      beam(g,u,v,u-18,v+14,3,steel);
    }
  }
  for (let i=0;i<cars;i++) {
    const a = angle + i*step;
    for (let j=1;j<4;j++) {
      const [s,t] = rim(a+step*j/4,1);
      g.circle(s,t,1.55);
    }
    g.fill(white);
  }
  g.restore();
}

// A suspended cabin translates without rotating. Let the renderer move its
// cached graphics, including when the wheel comes loose and rolls away.
export function drawCabins(emit: Emit, wx: number, wy: number, depth: number, x: number, y: number, angle: number, mounted: boolean) {
  for (let i=0;i<cars;i++) {
    const [u,v] = rim(angle+i*step,0);
    emit(wx,wy,7,depth+.1,g => cabin(g,colors[i%3]),'exhibit:fair:car:'+i,x+u,y-AXLE+v);
  }
  if (mounted) emit(wx,wy,7,depth+.2,g => drawTrestle(g,x,y,true),'exhibit:fair:trestle');
  emit(wx,wy,7,depth+.3,g => rosette(g,x-(mounted ? 17 : 9),y-AXLE+(mounted ? 14 : 7),angle));
}
