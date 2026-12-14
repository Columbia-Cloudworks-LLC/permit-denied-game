import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import type { DecorPiece } from '../../render/cityDecor';
import type { Building } from '../../structure/types';
import { depthKey, worldToScreen } from '../iso';
import type { Town } from '../town';

type XYZ = [number, number, number];
const iron = 0x445563, zinc = 0xc5d3d6, white = 0xf1f1dc, red = 0x983e2b;

// Two grades of flange, pitched in world space and cut to a constant apparent
// width. Even the end braces stay legible when viewed end-on from Park Point.
function beam(g: Graphics, a: XYZ, b: XYZ, width: number, alpha: number, color = zinc) {
  const p = worldToScreen(...a), q = worldToScreen(...b);
  const dx = q.x-p.x, dy = q.y-p.y, s = 1.32 * width / Math.max(.001, Math.hypot(dx, dy));
  const u = -dy*s, v = dx*s;
  function strip(start: number, end: number, color: number) {
    g.poly([p.x+u*start,p.y+v*start, q.x+u*start,q.y+v*start,
      q.x+u*end,q.y+v*end, p.x+u*end,p.y+v*end]).fill({color,alpha});
  }
  strip(-.5,.5,iron);
  strip(-.47,.12,color);
}

function portal(g: Graphics, y: number, dir: number, alpha: number) {
  const foot = y+dir*3.2, top = y+dir*1.6;
  for (const x of [59.15,64.85]) {
    const box = (py: number, z: number, w: number, d: number, h: number, color: number) =>
      drawIsoBox(g,x-w/2,py-d/2,w,d,z,h,color,iron,0x76888e,alpha);
    box((foot+y)/2,0,1.28,3.95,1.1,0xbebbae);
    beam(g,[x,y,1],[x,y,16],12,alpha);
    beam(g,[x,foot,1],[x,top,16],12,alpha);
    for (let j=0; j<5; j++) {
      const a = 1+j*3, b = a+3, v = foot-j*.32*dir;
      beam(g,[x,y,a],[x,v-dir*.32,b],4,alpha);
      beam(g,[x,v,a],[x,y,b],4,alpha);
      beam(g,[x,v,a],[x,y,a],4,alpha);
    }
    // Twin cables, counterweight and sheave above the roadway.
    for (const c of [-.19,.19]) beam(g,[x+c,y-dir*.35,2.1],[x+c,y-dir*.35,15],1.6,alpha,iron);
    box(y+dir*.88,11.7,1.02,1.14,2.1,0x95a1a3);
    box(y+dir*.78,15.1,1.1,2.05,.76,0x73878a);
    box(y+dir*.78,15.84,1.2,2.48,.4,white);
    const wheel = worldToScreen(x,y+dir*.24,16.56);
    for (const [r,color] of [[12,iron],[9,0x98a3a1],[5,iron],[2,white]])
      g.circle(wheel.x,wheel.y,r).fill({color,alpha});
  }
  for (const h of [4.8,7.8,10.8,13.8]) {
    beam(g,[59.15,y,h],[64.85,y,h],5,alpha);
    if (h<13.8) for (const x of [59.15,64.85]) beam(g,[x,y,h],[62,y,h+3],3,alpha);
  }
}

function truss(g: Graphics, i: number, alpha: number) {
  const y = 106 + i*2.6;
  const crown = (n: number) => 14 + 3.65*Math.sin(n*Math.PI/10);
  for (const x of [59.15,64.85]) {
    const light = x<62 ? 0x8ea1a6 : white;
    beam(g,[x,y,13.3],[x,y+2.6,13.3],5,alpha,light);
    beam(g,[x,y,crown(i)],[x,y+2.6,crown(i+1)],6,alpha,light);
    beam(g,[x,y,13.3],[x,y,crown(i)],3.7,alpha);
    beam(g,[x,y,i<5?crown(i):13.3],[x,y+2.6,i<5?13.3:crown(i+1)],4,alpha,light);
    // Low through-truss of the lowered lift span. Keep the lane visible.
    beam(g,[x,y,.25],[x,y+2.6,.25],6,alpha);
    beam(g,[x,y,2.12],[x,y+2.6,2.12],4,alpha);
    beam(g,[x,y,.25],[x,y,2.12],3.3,alpha);
    beam(g,[x,y,i%2?.25:2.12],[x,y+2.6,i%2?2.12:.25],3,alpha);
  }
  beam(g,[59.15,y,crown(i)],[64.85,y,crown(i)],4,alpha);
  beam(g,[59.15,y,crown(i)],[64.85,y+2.6,crown(i+1)],2.7,alpha);
  if (i===5) {
    drawIsoBox(g,63.8,y-1.55,1.85,3.1,2.15,1.85,white,0x718b91,0x35606f,alpha);
    drawIsoBox(g,63.62,y-1.7,2.2,3.4,4,.21,0x556165,iron,iron,alpha);
  }
}

function lantern(g: Graphics, x: number, y: number, redRoof: boolean, t: number) {
  const ring = (angle: number, z: number, r: number) => ({
    x:x+Math.cos(angle*Math.PI/6)*r,y:y+Math.sin(angle*Math.PI/6)*r,z,
  });
  const band = (z: number, h: number, low: number, high: number, color: number, shade: number) => {
    for (let i=-1;i<=4;i++) drawWorldPoly(g,[ring(i,z,low),ring(i+1,z,low),
      ring(i+1,z+h,high),ring(i,z+h,high)],i<2?color:shade);
  };
  band(0,5.7,1.04,.61,white,0xaab2b2);
  band(5.7,.34,.85,.95,iron,0x26323b);
  band(6.04,1.05,.52,.52,Math.sin(t*2.4)>.85?0xfff3a4:0x8eb2c3,0x456574);
  band(7.09,.97,.76,0,redRoof?red:iron,redRoof?0x692d25:0x18252d);
}

// Moored self-unloader in the working slip. The deck stays on the water
// datum. An articulated boom swings over the hatches from its aft pivot.
function laker(g: Graphics, t: number) {
  const box = (x: number,y: number,w: number,d: number,z: number,h: number,color: number, side: number) =>
    drawIsoBox(g,x,y,w,d,z,h,color,side,side);
  const contour = [[34.5,83],[40.5,83],[40.5,108],[39,112],[37.5,113],[36,112],[34.5,108]];
  const points = (z: number) => contour.map(([x,y])=>({x,y,z}));
  const top = points(2.25), bottom = points(0);
  for (let k=1;k<5;k++) drawWorldPoly(g,[bottom[k],bottom[k+1],top[k+1],top[k]], k===1?red:0x6a3228);
  drawWorldPoly(g,top,0xb66b4b);
  box(34.76,83.3,5.48,3.65,2.25,2.8,white,0xc8bca9);
  box(36.6,84.5,1.8,1.5,5.05,2.35,iron,0x832b20);
  box(36.6,84.5,1.8,1.5,7.4,.58,0x292b2d,0x3e3f40);
  for (let j=0;j<8;j++) box(35.47,88.6+2.32*j,4.06,1.85,2.25,.36,0x915144,0x5b332c);
  box(35.1,107,4.8,2.26,2.25,2.65,white,0xf2e3c9);
  box(34.82,106.9,5.36,2.65,4.9,.76,white,0x39535d);
  box(34.64,106.75,5.72,2.98,5.66,.19,white,white);
  beam(g,[37.5,108,5.85],[37.5,108,8.6],3,1);
  // Window bands wrap the pilot house. Add coamings, hull wale, side
  // ladders, deck rails and the two white stripes on the funnel.
  for(const y of [83.7,84.75,85.8,107.24,108.31]) {
    const x=y<90?40.23:39.89;
    for(const z of [2.68,3.76]) box(x,y,.06,.67,z,.46,iron,0x36536a);
  }
  for(const x of [35.4,36.29,37.18,38.07,38.96]) {
    for(const y of [86.94,109.25]) for(const z of [2.68,3.76]) box(x,y,.52,.07,z,.46,iron,0x36536a);
    box(x,109.54,.08,.08,4.9,.76,white,white);
  }
  for(const z of [6.25,6.67]) box(36.57,84.47,1.86,1.56,z,.13,white,white);
  for(let j=0;j<16;j++) {
    const y=83.5+1.5*j;
    box(40.38,y,.09,.09,2.25,.52,white,white);
    if(j%4===2) box(40.49,y,.07,.68,1.24,.54,iron,iron);
  }
  beam(g,[40.43,83.5,2.78],[40.43,106,2.78],1.3,1,white);
  box(40.49,83,.05,25,1.96,.27,iron,iron);
  for(const x of [34.67,40.16]) box(x,87,.13,19,2.25,.1,0xdaa860,0xdb9750);
  const a = .34 + .3*Math.sin(t*.38);
  const at = (s: number,z: number): XYZ => [37.5-s*Math.sin(a),87+s*Math.cos(a),z+.18*s];
  for (let i=0;i<10;i++) {
    const s=i*1.48;
    for (const z of [3.1,4.15]) beam(g,at(s,z),at(s+1.48,z),4,1,0xecc471);
    beam(g,at(s,i%2?3.1:4.15),at(s+1.48,i%2?4.15:3.1),3,1,0xeaad49);
  }
}

const harbor: NonNullable<Town['placeDecor']> = (town, dozer, clock) => {
  const pieces: DecorPiece[] = [];
  const add = (x: number,y: number,w: number,d: number,h: number,run: (g: Graphics)=>void) =>
    pieces.push({ x,y,w,d,h,cmd:{depth:depthKey(x+w,y+d,h),run} });
  const fade = (y: number) => Math.abs(dozer.x-62)<5 && Math.abs(dozer.y-y)<7 ? .32 : 1;
  add(58,102,8,5,18,g=>portal(g,106,-1,fade(106)));
  for (let i=0;i<10;i++) {
    const y=106+2.6*i;
    add(58.8,y,7,2.61,18,g=>truss(g,i,fade(y+1.3)));
  }
  add(58,131,8,5,18,g=>portal(g,132,1,fade(132)));
  add(109,103,2,2,9,g=>lantern(g,110,104,false,clock));
  add(111,133,2,2,9,g=>lantern(g,112,134,true,clock+1.2));
  if (!town.frozen) add(27,83,14,30,9,g=>laker(g,clock));
  return pieces;
};

// Masonry pilasters and porch work follow the surviving wall runs. The steep
// roof over the clock only belongs to an unbroken top deck.
const front: NonNullable<Building['placeWall']> = (g, b, s, alpha, detail) => {
  if (b.commandHq || b.monument) return;
  const south = s.dir==='south', size = b.cellSize;
  const school = b.archetypeId==='duluth-central', market = b.archetypeId==='duluth-market';
  if (!school && !market && (south ? s.gy0 !== b.d-1 : s.gx0 !== b.w-1)) return;
  const x = b.x+(s.gx0+Number(!south))*size, y=b.y+(s.gy0+Number(south))*size;
  const length = (1+(south?s.gx1-s.gx0:s.gy1-s.gy0))*size;
  const z = s.floor*FLOOR_Z;
  const strip = (u:number,w:number,v:number,h:number,color:number) =>
    drawFaceWindow(g,x,y,x+(south?length:0),y+(south?0:length),z,z+FLOOR_Z,
      u/length,(u+w)/length,v,v+h,color,alpha);
  const box = (u:number,w:number,v:number,h:number,d:number,top:number,side:number) =>
    drawIsoBox(g,x+(south?u:0),y+(south?0:u),south?w:d,south?d:w,z+v,h,top,side,side,alpha);
  const choice = Math.floor(b.x*3+b.y);
  if (['walkup','cottage','colonial','porch-house'].includes(b.archetypeId)) {
    const clap = [0xa65845,0x5d8086,0xbd914f,0x617863,0x919ca1][choice%5];
    strip(0,length,.76,.24,clap);
    for (let i=0;i<length-.01;i+=size) {
      strip(i,.16,.04,.75,clap);
      if (detail) for(let j=0;j<4;j++) strip(i,size,.79+j*.055,.012,0x584e46);
    }
    box(0,.11,0,FLOOR_Z,.11,white,0xe8e0c8);
    if (s.floor) return;
    // A battered plinth and a timber sill over the downhill stone return.
    box(0,length,0,.28,.15,0xaba18d,0x665e59);
    if (!south || b.archetypeId==='porch-house') return;
    for (let i=0;i<length-.01;i+=size) {
      box(i,size,.24,.14,.74,0xa17a55,0x694933);
      box(i,.1,.37,1.42,.1,white,0xe6d9bf);
      drawIsoBox(g,x+i,y+.61,.11,.11,.37,1.4,white,0x897664,white,alpha);
      box(i,size,1.77,.18,.87,clap,0x494741);
    }
    return;
  }
  const brick = school?0x8c4938:market?0x9e4a30:[0x87452e,0x8d5b42,0x9c5746][choice%3];
  const cap = school?0xb78568:0xe2c7a0;
  strip(0,length,.77,.23,brick);
  for(let u=0;u<length-.02;u+=size) {
    const bay = Math.round(u/size)+(south?s.gx0:s.gy0);
    box(u,.17,0,FLOOR_Z,.14,cap,brick);
    if ((market || school) && s.floor && !(school && s.floor===6)) {
      strip(u+.15,size-.19,.1,.68,0x263742);
      strip(u+.22,size-.34,.22,.48,(bay+s.floor)%5?0x648089:0xc49357);
      strip(u+.59,.065,.1,.68,0x36393a);
      strip(u+.15,size-.19,.55,.038,0x3a4144);
    }
    if (detail || school || market) {
      box(u+.14,size-.15,1.8,.12,.19,cap,0x774937);
      box(u+.14,size-.15,.19,.1,.17,cap,0x815541);
    }
  }
  if (!s.floor || s.floor===b.floors-1 || school || market)
    box(0,length,2.14,.18,.26,cap,brick);
  if (!s.floor && south && b.y>60) box(0,length,1.75,.13,.69,0x345e5a,0x213c3c);
};

function spires(b: Building): NonNullable<Building['placeRoof']> {
  return (g,d,alpha,snow) => {
    if (d.floor!==7 && d.floor!==3) return;
    const tower = d.floor===7, x = tower?4:d.gx0<4?0:8, y=tower?2:1;
    if (d.gx0>x || d.gx1<x+2 || d.gy0>y || d.gy1<4) return;
    const v = (i:number,j:number,h:number) => ({x:b.x+(x+i)*b.cellSize,y:b.y+(y+j)*b.cellSize,z:d.z+h});
    const apex = v(1.5,1.5,tower?3.7:2.6), edge=tower?3:4;
    drawWorldPoly(g,[v(0,edge,0),v(3,edge,0),apex],snow?0xb8c3c9:0x313c42,alpha);
    drawWorldPoly(g,[v(3,0,0),v(3,edge,0),apex],snow?white:0x5c6968,alpha);
  };
}

const quays: NonNullable<Town['placeGround']> = g => {
  for(const [x,y,w] of [[66,102,46],[66,132,48],[48,102,10],[48,132,10]]) {
    drawGroundPoly(g,x,y,w,4,0x837c71);
    for(let i=0;i<w;i+=2) {
      drawGroundPoly(g,x+i,y+.09,1.94,3.82,i%6?0xc5bead:0xb6b0a4);
      drawIsoBox(g,x+i,y===102?105.66:132,1.97,.34,0,.34,white,0x68635c,0x958775);
    }
  }
  for(const x of [30.1,43]) for(let y=82;y<106;y+=2) {
    drawGroundPoly(g,x,y,1.9,2,0x6d6963);
    drawGroundPoly(g,x+.08,y+.06,1.74,1.88,0xa4927c);
    drawGroundPoly(g,x+.87,y+.11,.14,1.14,0xebbb57);
  }
  // Short plank returns at the slip and a striped apron at the market.
  for (const x of [31.36,43]) for(let i=0;i<48;i++) {
    drawGroundPoly(g,x,82+i*.5,.64,.47,i%3?0x925e3d:0xc09364);
    if(i%5===0) drawIsoBox(g,x+.17,82+i*.5,.29,.32,0,.36,0xddbd8b,0x563b33,0x886343);
  }
  drawGroundPoly(g,45,80,13,15,0x908676,.86);
  drawGroundPoly(g,46,81,11.8,13,0x685d55,.57);
  for(let i=0;i<6;i++) drawGroundPoly(g,46.35+i*2.15,81.2,.085,3.15,0xe7c170);
  drawGroundPoly(g,65.8,90.5,14.5,5.2,0x6d6963);
  for(let i=0;i<7;i++) drawGroundPoly(g,66+i*2.24,91,.11,4,0xc8ad7e);
  for(const x of [25,26,27,28,29]) for(const y of [84,92,100]) {
    drawGroundPoly(g,x,y,.51,.21,0xe7b254);
  }
  // Retain the long flank above Second Street in staggered stone courses.
  for(let i=0;i<12;i++) {
    const x=39+i*1.5;
    drawIsoBox(g,x,30,1.45,.39,0,.51,0xcdb596,0x7f695f,0x846853);
    drawIsoBox(g,x,30,1.48,.44,.51,.11,0xdfccb0,0x967f6b,0xaf906f);
    drawGroundPoly(g,55.4,23+i*.55,1.8,.49,0xb8ada0);
  }
  for(let y=106;y<132;y+=.5) {
    drawGroundPoly(g,59.6,y,4.8,.065,0x171f28,.5);
    for(const x of [59.2,64.4]) drawGroundPoly(g,x,y,.4,.49,0x87979c);
  }
};

export function dress(town: Town) {
  town.placeDecor = harbor;
  town.placeGround = quays;
  for(const b of town.buildings) {
    b.placeWall = front;
    if (b.archetypeId==='duluth-central') b.placeRoof = spires(b);
  }
}
