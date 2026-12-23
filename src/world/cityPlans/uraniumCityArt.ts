import { lettering } from '../../render/uraniumSigns';
import { drawTownProp } from '../../render/uraniumProps';
import { mineProp, mineRoof, mineWall } from '../../render/eldorado';
import { dressWaterworks } from '../../render/waterworks';
import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';
import type { Town } from '../town';

const rust = 0xa04e31, frame = 0xe2d6ae, dark = 0x202c31, green = 0x36675f;
type Roof = NonNullable<Building['placeRoof']>;

// Paint only surviving spans. A broken bay takes its glass and graffiti with it.
const school: NonNullable<Building['placeWall']> = (g,b,s,alpha,detail) => {
  const south = s.dir === 'south', size = b.cellSize;
  const x = b.x + (s.gx0 + Number(!south))*size, y = b.y + (s.gy0 + Number(south))*size;
  const first = south ? s.gx0 : s.gy0;
  const n = (south ? s.gx1 : s.gy1) - first + 1;
  const z = s.floor * FLOOR_Z;
  const paint = (u: number, v: number, w: number, h: number, c: number) =>
    drawFaceWindow(g,x,y,x+(south?n*size:0),y+(south?0:n*size),z,z+FLOOR_Z,
      u/n,(u+w)/n,v,v+h,south ? c : shade(c,.78),alpha);
  const gym = b.archetypeId === 'uc-east' || b.archetypeId === 'uc-west';
  paint(0,0,n,1,s.floor ? 0xc7b99c : rust);
  const band = b.archetypeId === 'uc-art' ? 0x496b81 : b.archetypeId === 'uc-shop' ? 0x894433 : green;
  paint(0,.86,n,.14,band);
  paint(0,.81,n,.05,0xe7aa41);
  for (let i=0; i<n; i++) {
    const k = first+i, seed = k*7 + s.floor*3 + (south ? 0 : 5);
    const entry = south && !s.floor && Math.abs(k-Math.floor(b.w/2)) <= 1;
    paint(i,0,.055,.81,0x735142);
    if (gym && !s.floor && !entry) {
      if (detail) for (let j=1; j<10; j++) paint(i,j*.08,1,.009,0x884332);
    } else {
      const sill = entry ? 0 : gym ? .48 : .25;
      paint(i+.05,sill,.92,.8-sill,frame);
      paint(i+.1,sill+.035,.82,.72-sill,dark);
      if (!entry && seed%3) paint(i+.12,sill+.06,.34,.66-sill,0x608087);
      if (!entry && seed%4) paint(i+.47,sill+.04,.04,.7-sill,frame);
      if (!entry && seed%5 === 0) {
        for (const v of [.32,.56]) paint(i+.03,v,.97,.1,0xab8053);
      }
    }
    if (detail && !s.floor && seed%4 === 1 && !entry) {
      for (let j=0; j<8; j++) paint(i+.1+j*.095,.04+.08*Math.abs(Math.sin(j)),.1,.065,j%3 ? 0x77d8c7 : 0xffc754);
    }
  }
};

const cavedRoof: Roof = (g,{x0,x1,y0,y1,z},alpha,snow) => {
  const w = x1-x0, d = y1-y0;
  if (w<3 || d<3) return;
  const poly = (points: number[][], colour: number) =>
    drawWorldPoly(g,points.map(([u,v,h]) => ({x:x0+w*u,y:y0+d*v,z:z+h})),colour,alpha);
  poly([[.1,.25,.03],[.49,.12,.03],[.56,.29,.03],[.8,.26,.03],[.86,.65,.03],
    [.59,.81,.03],[.42,.67,.03],[.21,.78,.03]],dark);
  for (let j=0; j<6; j++) {
    const u=.2+j*.11, end=j%2 ? .42 : .71;
    poly([[u,.2,.17],[u+.025,.2,.17],[u+.05,end,.04],[u+.025,end,.04]],0xb0855e);
  }
  poly([[.45,.7,.05],[.68,.52,.63],[.83,.62,.52],[.76,.8,.04]],snow ? 0xd8e2df : 0x788688);
};

// Scale model on the exhibit roof. Keep the frame attached to its original deck.
const headframe: Roof = (g,deck,alpha) => {
  const {gx0,gy0,gx1,gy1,z} = deck;
  if (gx0 > 5 || gx1 < 5 || gy0 > 3 || gy1 < 3) return;
  const x0 = (deck.x0+deck.x1)/2-3.1, y0 = (deck.y0+deck.y1)/2-2.1;
  const box = (x:number,y:number,w:number,d:number,h:number,height:number,c:number) =>
    drawIsoBox(g,x0+x,y0+y,w,d,z+h,height,shade(c,1.2),c,shade(c,.75),alpha);
  for (const y of [1,3]) {
    for (const x of [2,4]) box(x,y,.18,.18,0,3.1,rust);
    for (const dir of [1,-1]) {
      const brace = (x:number,h:number) => ({x:x0+3.1+dir*x,y:y0+y+.19,z:z+h});
      drawWorldPoly(g,[brace(-1,.12),brace(-1,.33),brace(1,3),brace(1,2.79)],rust,alpha);
    }
  }
  for (const y of [1,3]) {
    const pt = (x:number,h:number) => ({x:x0+x,y:y0+y,z:z+h});
    drawWorldPoly(g,[pt(.1,0),pt(.38,0),pt(2.2,3),pt(1.95,3)],rust,alpha);
    drawWorldPoly(g,[pt(.12,0),pt(.19,0),pt(2.98,4.68),pt(2.91,4.68)],dark,alpha);
  }
  box(1.7,.8,2.8,2.6,3,.22,dark);
  box(1.9,1,2.4,2.2,3.22,.22,0xe4ad42);
  box(1.91,3.24,2.4,.09,2.28,.88,green);
  lettering(g,x0+2.05,y0+3.34,z+2.44,'FAY 82',.088,frame,alpha);
  // A pair of winding wheels above the cage.
  for (const y of [1.18,3.02]) {
    for (const [r,c] of [[.74,dark],[.61,rust],[.17,frame]]) {
      drawWorldPoly(g,Array.from({length:18},(_,i) => ({
        x:x0+3.1+r*Math.cos(i*Math.PI/9), y:y0+y, z:z+4.06+r*Math.sin(i*Math.PI/9),
      })),c,alpha);
    }
    for (let i=0; i<8; i++) {
      const pt = (a:number,r:number) => ({x:x0+3.1+r*Math.cos(a),y:y0+y,z:z+4.06+r*Math.sin(a)});
      const a = i*Math.PI/4;
      drawWorldPoly(g,[pt(a,.15),pt(a,.63),pt(a+.12,.63),pt(a+.12,.15)],dark,alpha);
    }
  }
};

export function dress(town: Town) {
  dressWaterworks(town);
  for (const p of town.props) {
    if (p.mineFixture) p.drawSiteProp = mineProp;
    if (p.townFixture) p.drawSiteProp = drawTownProp;
  }
  for (const b of town.buildings) {
    if (b.archetypeId === 'uc-annex' || b.archetypeId === 'uc-fill') continue;
    if (['uc-tower', 'uc-careers', 'uc-mill'].includes(b.archetypeId)) {
      b.placeWall = mineWall;
      b.placeRoof = mineRoof(b);
      b.placeRoofHeight = b.archetypeId === 'uc-tower' ? 10.2 : 5.5;
      b.trimStoreys = true;
      continue;
    }
    if (b.archetypeId === 'uc-split') {
      b.placeWall = vacant;
      b.placeRoof = b.y === 34 ? cavedRoof : poplar;
      b.trimStoreys = true;
      continue;
    }
    if (b.archetypeId === 'uc-hoist') b.placeRoof = headframe;
    else if (b.archetypeId.startsWith('uc-')) {
      b.placeWall = school;
      // One breach per wing, pinned to the same bay as roof panels fall.
      const bay = b.archetypeId === 'uc-east' ? 6 : 3;
      b.placeRoof = (g,deck,alpha,snow) => {
        if (deck.gx0 <= bay && deck.gx1 >= bay && deck.gy0 <= 3 && deck.gy1 >= 3)
          cavedRoof(g,deck,alpha,snow);
      };
      b.trimStoreys = true;
    }
  }
}

// Peeling clapboard, uncovered studs and a boarded garage on the low wing.
const vacant: NonNullable<Building['placeWall']> = (g,b,s,alpha,detail) => {
  const south = s.dir === 'south', size=b.cellSize;
  const x=b.x+(s.gx0+Number(!south))*size, y=b.y+(s.gy0+Number(south))*size;
  const first=south?s.gx0:s.gy0, count=1+(south?s.gx1:s.gy1)-first, z=s.floor*FLOOR_Z;
  const base = [0x74928a,0xc09b63,0x8796ab,0xbb7358,0xb8b99a,0x83957a][(b.x+Math.floor(b.y/10))%6];
  const side=(u:number,v:number,w:number,h:number,c:number)=>
    drawFaceWindow(g,x,y,x+(south?count*size:0),y+(south?0:count*size),z,z+FLOOR_Z,
      u/count,(u+w)/count,v,v+h,south?c:shade(c,.73),alpha);
  side(0,0,count,1,base);
  side(0,0,count,.11,s.floor?0x58493c:0x746e63);
  side(0,.92,count,.08,0xe5d5ae);
  if (detail) for (let j=1;j<10;j++) side(0,j*.09,.999*count,.014,shade(base,.7));
  for (let i=0;i<count;i++) {
    const bay=i+first, seed=bay+2*s.floor+b.y;
    const garage=south && bay>=5;
    const door=south && !s.floor && bay===2;
    if (seed%4===0 && !door && !garage) {
      side(i,.14,1,.64,0x473329);
      for (let j=0;j<3;j++) side(i+.1+j*.33,.14,.065,.64,0xb89766);
    } else {
      const v=door || garage ? .06 : .29;
      side(i+.06,v,.88,.81-v,frame);
      side(i+.12,v+.035,.76,.72-v,dark);
      if (garage || seed%3===0) {
        for (let j=0;j<3;j++) side(i+.04,v+.08+j*.14,.92,.095,0x9b7550);
      } else if (!door) side(i+.15,.37,.27,.32,0x516c70);
      if (door) {
        side(i+.08,.03,.84,.08,0x76914c);
        for (let j=0;j<6;j++) side(i+.1+j*.13,.09,.04,.04+.045*(j%3),0x97ae54);
      }
    }
  }
};

const poplar: Roof = (g,deck,alpha,snow) => {
  if (deck.floor !== 1 || deck.gx0>2 || deck.gx1<2 || deck.gy0>2 || deck.gy1<2) return;
  const x=(deck.x0+deck.x1)/2,y=(deck.y0+deck.y1)/2;
  const box=(u:number,v:number,w:number,d:number,h:number,height:number,c:number)=>
    drawIsoBox(g,x+u,y+v,w,d,deck.z+h,height,shade(c,1.12),shade(c,.72),c,alpha);
  // Broken sheathing around the trunk, including on narrow split decks.
  drawWorldPoly(g,[[-1,-.4],[-.38,-.75],[.15,-.52],[.86,-.74],[1,.18],[.35,.9],[-.8,.65]]
    .map(([u,v])=>({x:x+u,y:y+v,z:deck.z+.03})),dark,alpha);
  for (const u of [-.63,.48]) box(u,-.7,.1,1.42,.04,.12,0x9b7752);
  box(-.16,-.15,.32,.3,0,2.3,0x88715a);
  for (const [u,v,h,r] of [[-.85,-.57,1.1,1.1],[.04,-.75,1.4,1],[-.6,.03,1.6,1.18],[-.46,-.45,2.39,.95],[-.25,-.26,3.15,.52]]) {
    box(u,v,r,r,h,r*.87,h>2 ? 0x879c49 : 0x536f3b);
    if (snow) box(u,v,r,r,h+r*.87,.08,0xd9e3e7);
  }
};
