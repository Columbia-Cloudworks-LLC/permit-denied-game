import { beaconLight } from '../../fx/beacon';
export { beaconOn, beaconLight } from '../../fx/beacon';
import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../../game/constants';
import { wallPen } from '../../render/boulevards';
import type { DecorPiece } from '../../render/cityDecor';
import { drawGroundPoly, drawOrientedGround, drawWorldPoly } from '../../render/drawIso';
import { DetailPen } from '../../render/facadeDetails';
import { cast, sweep } from '../../render/shadowGeometry';
import { shade } from '../../render/palette';
import { box, lettering } from '../../render/uraniumSigns';
import type { Building } from '../../structure/types';
import { heightAt } from '../elevation';
import { depthKey, worldToScreen } from '../iso';
import type { Town } from '../town';

const cream = 0xffedc3, ochre = 0xf4aa28, iron = 0x293337, pine = 0x204e46, red = 0x943c29;
type Wall = NonNullable<Building['placeWall']>;
type Roof = NonNullable<Building['placeRoof']>;

const facades: Wall = (g,b,s,alpha,detail) => {
  const p = wallPen(g,b,s,alpha);
  const south = s.dir === 'south', first = south ? s.gx0 : s.gy0;
  const id = b.archetypeId;
  const light = (c: number) => south ? shade(c,.78) : c;
  const full = !first && p.w >= (south ? b.w : b.d) * b.cellSize - .01;
  if (id === 'jv-fronton') {
    // Hand-cut sandstone and red game lines follow the two inner faces,
    // including the short return that opens onto the playing apron.
    p.rect(0,0,p.w,FLOOR_Z,light(0x806552));
    const colors = [0xccad83,0xe0c69d,0xd8b882,0xd7b581,0xba936d];
    for (let j=0; j<6; j++) {
      for (let k=0; k<p.w; k++) {
        const x=k-(j%2)*.5, left=Math.max(x,0);
        p.rect(left,j*FLOOR_Z/6+.012,x+1-left-.012,.376,light(colors[(k*7+first+j*3+s.floor)%5]));
      }
      if (j%2) p.rect(p.w-.5,j*FLOOR_Z/6+.012,.488,.376,light(colors[j%5]));
    }
    if (s.floor) p.rect(0,2.02,p.w,.07,red);
    else p.rect(0,.42,p.w,.08,red);
    return;
  }
  const traffic = id === 'jv-traffic', onion = id === 'jv-onion', stands = id === 'jv-stands';
  const trim = traffic ? 0x165761 : onion ? 0x802d3a : id === 'jv-scenic' ? pine : stands ? 0x712a22 : 0x8d3d27;
  p.rect(0,0,p.w,FLOOR_Z,light(traffic ? 0x8eaaac : stands ? 0x97613e : 0xd9c6a3));
  for (let i=0; i<p.w-.01; i++) {
    const k=i+first;
    if (onion || stands) {
      p.rect(i,0,.11,FLOOR_Z,light(trim));
      if (detail) for (let j=1;j<7;j++) p.rect(i+j/7,0,.025,1.8,light(0xa4886b));
      if (onion && k%4 !== 0) {
        p.rect(i+.04,0,.96,1.7,iron);
        for (let j=0; j<6; j++) p.rect(i+.06,.18+j*.23,.92,.19,light(0x5d6c69));
        p.rect(i,1.14,1,.14,0xcd3123);
      }
    } else {
      const door = !s.floor && k === Math.floor((south ? b.w : b.d)/2);
      const sill = door ? 0 : .48;
      p.rect(i+.06,sill,.88,1.58-sill,iron);
      p.rect(i+.12,sill+.08,.75,1.44-sill,light(traffic ? 0x376073 : 0x668883));
      p.rect(i+.52,sill,.05,1.58-sill,iron);
      if (traffic && s.floor) {
        p.rect(i+.16,.58,.6,.47,iron);
        p.rect(i+.22,.65,.46,.31,k%2 ? 0x7ec9ba : 0xffcb50);
      }
    }
  }
  p.rect(0,1.69,p.w,.66,light(trim));
  p.rect(0,1.68,p.w,.075,ochre);
  if (full && !south && s.floor === b.floors-1) {
    const sign = p.plane((u,v,out) => p.point(p.w-u,v,out),p.w);
    sign.label(b.facadeDetails[0].text!,1.8,.5,cream,.09,1);
  }
};

const antennas: Roof = (g,deck,a) => {
  const {x0,y0,x1,y1,z} = deck;
  if (deck.floor !== 1 || x1-x0 < 5 || y1-y0 < 3) return;
  for (const [x,y,h] of [[x0+1,y0+1,5.2],[x1-1.3,y0+1,3.5],[x0+2.8,y1-1,2.6]]) {
    box(g,x-.4,y-.4,z,.8,.8,.42,iron,a);
    box(g,x,y,z+.4,.115,.115,h,0xbfc4bc,a);
    for (let i=0;i<3;i++) box(g,x-.66+i*.1,y,z+h-i*.48,1.38-i*.2,.085,.085,iron,a);
    box(g,x-.045,y-.045,z+h+.4,.2,.2,.24,0xf44424,a);
  }
  box(g,x1-2.4,y1-.65,z,1.85,.5,.64,0xd4d8c8,a);
  for (let j=0;j<7;j++) box(g,x1-2.28+j*.23,y1-.14,z+.13,.11,.04,.37,iron,a);
};

const coping: Roof = (g,{x0,x1,y0,y1,z},a,snow) => {
  const n = Math.ceil(x1-x0), m = Math.ceil(y1-y0);
  const w = (x1-x0)/n, d = (y1-y0)/m;
  for (let i=0;i<n;i++) for (let j=0;j<m;j++) {
    box(g,x0+i*w,y0+j*d,z,w-.012,d-.012,.19,snow ? 0xe6ebe7 : (i+j)%3 ? 0xb39474 : 0xbfa584,a);
  }
};

const bleachers: Roof = (g,{x0,x1,y0,y1,z},a) => {
  const w = x1-x0, d = (y1-y0)/5;
  for (let i=0; i<5; i++) {
    const h = (5-i)*.32;
    box(g,x0,y0+i*d,z,w,d,h,0x704432,a);
    box(g,x0,y0+i*d,z+h,w,d,.1,i%2 ? 0xb8754c : 0xd3a46e,a);
  }
  for (let i=0;i<w;i+=2) box(g,x0+i,y0,z+1.7,.08,.08,.8,cream,a);
  box(g,x0,y0,z+2.5,w,.08,.07,cream,a);
};

// Open steel trusses above the ribbon-cutting bay. Each bay falls with its roof.
const trusses: Roof = (g,{x0,x1,y0,y1,z},a) => {
  const d = y1-y0;
  if (d<3) return;
  for (let x=x0+.2; x<x1; x+=2) {
    for (const side of [0,1]) {
      const pt=(u:number,h:number)=>({ x,y:y0+(side ? 1-u : u)*d,z:z+h });
      drawWorldPoly(g,[pt(0,0),pt(.5,1.28),pt(.5,1.48),pt(0,.2)],red,a);
      drawWorldPoly(g,[pt(.25,0),pt(.25,.72),pt(.28,.72),pt(.28,0)],iron,a);
    }
  }
  box(g,x0,y0+d/2,z+1.34,x1-x0,.12,.14,iron,a);
};

const ropeGauge: Roof = (g,{x0,x1,y0,y1,z},a) => {
  if (x1-x0 < 4 || y1-y0 < 2) return;
  const mid = (x0+x1)/2;
  box(g,mid-2,y0+1,z,4,.25,.24,iron,a);
  for (let j=0; j<21; j++) box(g,mid-2+j*.19,y0+1.25,z,.05,.04,j%5 ? .13 : .24,cream,a);
  for (const dx of [-1.52,1.52]) box(g,mid+dx,y0+1,z,.12,.12,2.55,iron,a);
  for (let j=0;j<32;j++) {
    const point=(k:number,r:number)=>({
      x:mid+r*Math.cos(k*Math.PI/16),y:y0+1.17,z:z+1.79+r*Math.sin(k*Math.PI/16),
    });
    drawWorldPoly(g,[point(j,1.6),point(j+1,1.6),point(j+1,1.45),point(j,1.45)],j%2 ? ochre : cream,a);
  }
};

const billboard: Roof = (g,{x0,x1,y0,z},a) => {
  if (x1-x0 < 6) return;
  for (const [x,text] of [[x0+.3,'KEEP IT'],[x1-3.3,'SCENIC']] as const) {
    for (const dx of [.35,2.5]) box(g,x+dx,y0+1,z,.12,.12,1.8,iron,a);
    box(g,x,y0+1,z+.9,3,.16,1.25,pine,a);
    lettering(g,x+.22,y0+1.17,z+1.2,text,.09,cream,a);
  }
};

// Span the two shoulders diagonally so neither footing blocks a lane.
// Keep the low point at the beacon picked by the ending camera.
const posts = [{x:68.7,y:108.4}, {x:83.3,y:115.6}] as const;

function mileZero(g: Graphics, z: number, clock: number) {
  const [left,right] = posts.map(({x,y}) => worldToScreen(x,y,z+8.58));
  const mid = worldToScreen(76,112,z+7.47);
  for (const {x,y} of posts) {
    box(g,x-.24,y-.24,z-.3,.48,.48,.86,0x91877b);
    box(g,x-.26,y-.26,z+.48,.52,.52,.08,0xc5baa6);
    box(g,x-.1,y-.1,z+.54,.2,.2,8.12,0x675042);
    for (const h of [.66,8.18,8.52]) box(g,x-.14,y-.14,z+h,.28,.28,.13,iron);
    box(g,x-.16,y-.16,z+8.65,.32,.32,.065,0xb5a88e);
  }
  const control = 2*mid.y-(left.y+right.y)/2;
  g.moveTo(left.x,left.y).quadraticCurveTo(mid.x,control,right.x,right.y).stroke({width:2.2,color:iron});
  box(g,75.4,111.4,z+4.65,1.2,1.2,1.7,ochre);
  // Folded cap, suspension nut and weather seal.
  box(g,75.36,111.36,z+6.28,1.28,1.28,.11,0x7b511e);
  box(g,75.38,111.38,z+6.39,1.24,1.24,.055,ochre);
  box(g,75.8,111.8,z+6.44,.4,.4,.12,iron);
  box(g,75.93,111.93,z+6.56,.14,.14,.91,iron);
  box(g,75.9,111.9,z+7.35,.2,.2,.19,0x655241);
  box(g,75.89,111.89,z+7.53,.22,.22,.04,0xe3cb90);
  const glow = beaconLight(clock);
  for (const dir of [-1, 1]) {
    const pt = worldToScreen(76 + (dir > 0 ? .63 : 0), 112 + (dir < 0 ? .63 : 0),z+5.48);
    const color = 0xffb419;
    // Face the lights down their own streets. Carry the top part of
    // each rim out over the glass as a projecting curved visor.
    const rim = (a: number, r: number, depth = 0) => {
      const u = Math.cos(a)*r;
      return [pt.x+u+dir*depth,pt.y+1.18*Math.sin(a)*r-.43*dir*u+depth*.5] as const;
    };
    const arc = (radius: number, depth: number) => Array.from({length:13},
      (_,i)=>rim(Math.PI*(1+i/12),radius,depth));
    g.ellipse(pt.x,pt.y,10.5,11.8).fill(iron);
    g.ellipse(pt.x,pt.y+.55,8.8,10).fill(0x9c5a18);
    g.ellipse(pt.x,pt.y,8,9.5).fill(0x542714);
    g.ellipse(pt.x,pt.y,8,9.5).fill({color,alpha:glow});
    g.ellipse(pt.x,pt.y,6.5,8).stroke({color:0xffcf75,width:.85,alpha:.28});
    for (const u of [-4,-2,0,2,4])
      g.moveTo(pt.x+u,pt.y-6).lineTo(pt.x+u,pt.y+6).stroke({width:.84,color:0xffdd99,alpha:.14});
    const outer = arc(10.25,4.25);
    g.poly([...arc(10.25,0),...outer.slice().reverse()].flat()).fill(dir>0?0x2a3231:0x394649);
    for (let i=0;i<12;i++) {
      const [a,b] = outer[i]!, [c,d] = outer[i+1]!;
      g.moveTo(a,b).lineTo(c,d).stroke({width:1.65,color:iron});
    }
    g.ellipse(pt.x-2.5,pt.y-3,2.7,1.4).fill({color:0xffebb7,alpha:.3});
    if (glow > .002) {
      for (let i=1;i<=6;i++)
        g.circle(pt.x,pt.y,7+i*4).fill({color,alpha:(.159-.023*i)*glow});
      g.ellipse(pt.x,pt.y,5,7).fill({color:0xfff6a1,alpha:glow*glow});
    }
  }
  const {x,y} = posts[1];
  box(g,x-1.66,y+.1,z+2.35,3.32,.12,1.12,pine);
  box(g,x-1.66,y+.1,z+3.47,3.32,.12,.06,cream);
  lettering(g,x-1.38,y+.24,z+2.49,'YTURRI',.12,cream);
}

function pharmacy(g: Graphics) {
  // Paint on the east face of the exposed basalt. Reverse world y so
  // the lettering reads left to right from the southeast camera.
  // The broken cap follows the stepped collision bluff behind the painted face.
  for (let i=0;i<16;i++) {
    const y=57+i*1.55, x=42.8+Math.sin(i*1.61);
    const z=5.3+Math.cos(i*1.35)+.65*Math.sin(i*3.5);
    const rim = [{x,y,z},{x:x+2.6,y:y-.48,z:z+.85},{x:49.5,y,z:4.28},
      {x:49.8,y:y+1.79,z:4.54},{x:x+.36,y:y+1.97,z:z-.26}];
    for (let j=0;j<5;j++) {
      const u=rim[j], v=rim[(j+1)%5];
      drawWorldPoly(g,[u,v,{...v,z:0},{...u,z:0}],j%2 ? 0x675348 : 0x786252);
    }
    drawWorldPoly(g,rim,i%2 ? 0x96806b : 0xa18d74);
  }
  for (let i=0;i<21;i++) {
    const h=5.1+.42*Math.sin(i*1.82)+.39*Math.cos(i);
    box(g,49.2,59+i,0,1.72+.15*Math.sin(i),1.04,h,i%3 ? 0x655750 : 0x574d48);
  }
  const rock = new DetailPen(g,(u,v,out=0)=>({x:51.1+out,y:79.6-u,z:v}),.86,20);
  rock.label('PHARMACY',1.08,2.9,0xf3ebcc,.05,.93);
}

function onion(g: Graphics, x:number, y:number, z:number, t:number) {
  const p=worldToScreen(x,y,z);
  const a=t*9;
  g.ellipse(p.x,p.y+10,15,6).fill({color:iron,alpha:.32});
  g.circle(p.x,p.y,12).fill(0xb96224);
  g.ellipse(p.x-2,p.y-2,9,10).fill(0xe6a445);
  g.ellipse(p.x-4,p.y-4,4,6).fill(0xffd886);
  for (const da of [-.2,.15,.35]) g.moveTo(p.x+10*Math.cos(a),p.y+10*Math.sin(a))
    .lineTo(p.x+18*Math.cos(a+da),p.y+18*Math.sin(a+da)).stroke({width:2,color:0x77813a});
}

export function dress(town: Town) {
  const roofs: Record<string,Roof> = {
    'jv-fronton': coping, 'jv-rope': ropeGauge, 'jv-traffic': antennas, 'jv-stands': bleachers, 'jv-onion': trusses, 'jv-scenic': billboard,
  };
  for (const b of town.buildings) if (b.archetypeId.startsWith('jv-')) {
    b.placeWall=facades;
    b.placeRoof=roofs[b.archetypeId];
    if (b.archetypeId === 'jv-traffic') b.placeRoofHeight=6;
  }
  town.placeGround = g => {
    // Asphalt pulled back from the shoulders, hay windrows and scored dirt.
    drawGroundPoly(g,60,99,10,7,0x7e7768);
    for (let x=61; x<=69; x+=2) drawGroundPoly(g,x,106,.085,2,cream);
    for (let j=0; j<6; j++) {
      drawGroundPoly(g,7,97+j*2.65,38,1.24,0x7f9f47,.65);
      drawGroundPoly(g,78,142+j*2,44,.86,0x91af51,.62);
    }
    drawGroundPoly(g,28,11,26,16,0xbb8858);
    for (let j=0;j<24;j++) drawGroundPoly(g,29,12+j*.58,24,.06,0x91643c,.39);
    // The concrete court and service lines survive the walls.
    drawGroundPoly(g,97,74,11,8,0x9e9d8b);
    for (const y of [74.2,77,81.8]) drawGroundPoly(g,97,y,11,.09,cream);
    for (const x of [97.15,104,107.8]) drawGroundPoly(g,x,74,.09,8,cream);
    for (const r of [1,.86]) for (let i=0;i<48;i++) {
      const a = Math.PI*i/24;
      drawOrientedGround(g,41+12*r*Math.cos(a),19+7*r*Math.sin(a),Math.atan2(7*Math.cos(a),-12*Math.sin(a)),
        1.67,.34,0x835133,.42);
    }
    for (let j=0;j<6;j++) drawGroundPoly(g,84+j*2,49.2,.08,3,cream);
  };
  const depot = town.buildings.find(b=>b.archetypeId === 'jv-onion')!;
  let spilled: number | undefined;
  town.placeShade = layer => layer.batch('mile-zero', 1, g => {
    for (const {x,y} of posts) {
      cast(g,sweep(x,y,.48,.48,0,0,.56));
      cast(g,sweep(x,y,.2,.2,0,.54,8.7));
    }
    for (let i=0; i<16; i++) {
      const u = i/8-1, v = u+.125;
      cast(g,sweep(76 + 7.3*u,112 + 3.6*u,.07,.085,0,
        7.47+1.11*u*u,7.47+1.11*v*v,7.3/8,3.6/8),.58);
    }
    const {x,y} = posts[1];
    cast(g,sweep(x,y+.16,3.32,.12,0,2.35,3.53));
    cast(g,sweep(76,112,1.28,1.28,0,4.65,6.44));
    cast(g,sweep(76,112,.14,.14,0,6.44,7.56));
  }, true);
  town.placeDecor = (t,_,clock) => {
    const pieces: DecorPiece[] = [];
    const add = (x:number,y:number,w:number,d:number,h:number,run:(g:Graphics)=>void) =>
      pieces.push({x,y,w,d,h,cmd:{depth:depthKey(x+w,y+d,h),run}});
    add(68,108,18,9,10,g=>mileZero(g,heightAt(t.terrain,76,112),clock));
    add(41,56,10.5,28,10,pharmacy);
    add(66,14,6,1,11,g=>{
      const z=heightAt(t.terrain,69,14);
      for (const x of [67,71]) box(g,x,14,z-.25,.16,.16,3.65,iron);
      box(g,66,14,z+1.12,6,.16,2.32,pine);
      lettering(g,66.27,14.17,z+2.35,'JORDAN VALLEY',.105,cream);
      lettering(g,67.41,14.17,z+1.46,'POP 174',.112,cream);
      box(g,66,14,z+3.44,6,.16,.09,cream);
    });
    // The motel sign and the arena name are visible on the highway approach.
    add(81,22,4,1,10,g=>{
      const z=heightAt(t.terrain,83,22);
      box(g,82.92,22,z,.18,.18,5,iron);
      box(g,81.2,22,z+3.4,3.6,.25,1.36,red);
      lettering(g,81.4,22.26,z+3.57,'MOTEL',.157,cream);
      box(g,81.6,22,z+4.76,2.8,.23,.84,pine);
      lettering(g,81.86,22.24,z+4.85,'OWYHEE',.09,cream);
    });
    add(37,26,8,1.4,10,g=>{
      const z=heightAt(t.terrain,41,27);
      for(const x of [37.6,44.2]) box(g,x,27,z-.48,.22,.25,5.42,red);
      box(g,37.3,27,z+3.68,7.42,.28,1.5,red);
      lettering(g,37.6,27.29,z+3.91,'BIG LOOP',.16,cream);
      box(g,37.3,27,z+5.18,7.42,.38,.1,cream);
    });
    for (const y of [11,27]) add(28,y,26,.2,7,g=>{
      for (let x=28;x<54;x+=2) {
        if (y===27 && x>=38 && x<44) continue;
        const z=heightAt(t.terrain,x,y);
        box(g,x,y,z-.25,.15,.15,1.75,iron);
        for (const h of [.53,1.24]) box(g,x,y,z+h,2,.11,.1,cream);
      }
    });
    // A summer hatch intermittently crosses the highway south of the depot.
    const hatch = clock % 36;
    if (town.season === 'summer' && hatch >= 11 && hatch < 19) {
      const x = 69 + (hatch-11)*1.75;
      add(x-2,52,4,5,3,g=>{
        for (let i=0;i<54;i++) {
          const u=x+1.9*Math.sin(i*1.43), v=54+2.2*Math.cos(i*3.02);
          const pt=worldToScreen(u,v,heightAt(t.terrain,u,v)+.13*Math.abs(Math.sin(i+clock*7)));
          g.ellipse(pt.x,pt.y,2.3,1.35).fill(i%3 ? 0x412622 : 0x694032);
        }
      });
    }
    if (depot.fullyDown || depot.retired) {
      spilled ??= clock;
      const elapsed = Math.min(2.2,clock-spilled);
      const y = 49+5*(1-(1-elapsed/2.2)**2);
      add(88,y,1,1,3,g=>onion(g,88.5,y,heightAt(t.terrain,88.5,y)+.84,elapsed));
    }
    return pieces;
  };
}
