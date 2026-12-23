import type { Graphics } from 'pixi.js';
import type { Building, Prop } from '../structure/types';
import { drawWorldPoly, drawFaceWindow } from './drawIso';
import { box, lettering } from './uraniumSigns';
import { shade } from './palette';

const red = 0xb13d27, cream = 0xffebbc, iron = 0x354349, gold = 0xf5b138;

export function mineProp(g: Graphics, p: Prop) {
  const x = p.x+p.w/2, y = p.y+p.d/2, z = p.elev;
  if (p.mineFixture === 'relay') {
    box(g,x-.55,y-.45,z,1.1,.9,1.6,0x1879ad);
    box(g,x-.5,y-.4,z+1.6,1,.8,.12,cream);
    box(g,x,y,z+1.7,.1,.1,2.1,iron);
    for (const h of [2.4,3,3.6]) box(g,x-.59,y,z+h,1.24,.08,.08,cream);
    box(g,x-.33,y+.46,z+.7,.72,.04,.2,cream);
    box(g,x-.07,y+.46,z+.45,.2,.04,.7,cream);
    return;
  }
  box(g,x-.87,y-.63,z,1.74,1.26,.17,0x754d36);
  for (let j=0;j<6;j++) {
    box(g,x-.73+j%2*.05,y-.54,z+.17+j*.16,1.4,1.1,.16,j%2?0xeb8195:0xffc3c6);
  }
  for (const u of [-.53,.44]) {
    box(g,x+u,y-.56,z+1.13,.09,1.16,.04,cream);
    box(g,x+u,y+.56,z+.18,.09,.04,.99,cream);
  }
  lettering(g,x-.35,y+.58,z+.42,'1981',.048,iron);
}

export const mineWall: NonNullable<Building['placeWall']> = (g,b,s,a) => {
  const south = s.dir === 'south', cs = b.cellSize;
  const x = b.x+(s.gx0+Number(!south))*cs, y = b.y+(s.gy0+Number(south))*cs;
  const first = south?s.gx0:s.gy0, n = (south?s.gx1:s.gy1)+1-first;
  const wood = b.archetypeId === 'uc-careers';
  const paint = (u:number,v:number,w:number,h:number,c:number) =>
    drawFaceWindow(g,x,y,x+(south?n*cs:0),y+(south?0:n*cs),0,2.35,
      u/n,(u+w)/n,v,v+h,south?c:shade(c,.74),a);
  paint(0,0,n,1,wood?0x965733:0x897968);
  for (let i=0;i<n;i++) {
    const k=first+i;
    for (let j=0;j<6;j++) {
      paint(i+j/6,0,.028,1,wood?0x623c2b:0x575353);
      if (!wood) paint(i+j/6,.06,.08,((k*5+j*7)%13)*.036,0x994528);
    }
    const door=south && k===b.w-2;
    if (door || wood || k%3!==0) {
      paint(i+.06,door?0:.39,.88,door ? .82 : .42,cream);
      paint(i+.11,door?0:.43,.78,door ? .76 : .34,iron);
      paint(i+.14,.46,.32,.28,0x6a9399);
    }
    paint(i,.85,1,.12,wood?gold:red);
  }
};

function mast(g:Graphics,x:number,y:number,z:number,a:number) {
  // Four alternating trestles taper towards the beacon.
  for (let i=0;i<4;i++) {
    const r=1.17-i*.22, h=z+2*i, c=i%2?cream:red;
    for (const side of [-1,1]) {
      const point=(u:number,v:number)=>({x:x+u,y:y+side*(r-.11*v),z:h+v});
      for (const dir of [-1,1]) {
        const foot=dir*r, top=dir*(r-.22);
        for (const end of [top,-top])
          drawWorldPoly(g,[point(foot,0),point(foot+.12,0),point(end+.12,2),point(end,2)],c,a);
      }
    }
    for (const side of [-1,1]) {
      box(g,x-r,y+side*r,h,2*r,.12,.13,c,a);
      box(g,x+side*r,y-r,h,.12,2*r,.13,c,a);
      const pt=(v:number,t:number)=>({x:x+side*(r-.11*t),y:y+v,z:h+t});
      for (const dir of [-1,1]) {
        const foot=dir*r, top=-dir*(r-.22);
        drawWorldPoly(g,[pt(foot,0),pt(foot+.1,0),pt(top+.1,2),pt(top,2)],c,a);
      }
    }
  }
  box(g,x-.07,y-.07,z+8,.14,.14,1.6,iron,a);
  box(g,x-.16,y-.16,z+9.6,.32,.32,.36,0xff4223,a);
  for (const [r,c] of [[1.08,iron],[.97,0xb5c6ca],[.75,0xe1dfcc],[.19,red]]) {
    drawWorldPoly(g,Array.from({length:24},(_,i)=>{
      const t=i*Math.PI/12;
      return {x:x+.62+r*Math.cos(t),y:y+.83-.33*r*Math.cos(t),z:z+5.8+r*Math.sin(t)};
    }),c,a);
  }
}

// Display rail on the mill roof, with two loaded skips on short lengths of track.
function oreRail(g:Graphics,x:number,y:number,z:number,w:number,i:number,a:number) {
  for (const u of [.15,.65]) box(g,x+u*w,y-.58,z,.12,1.16,.11,0x69432f,a);
  for (const v of [-.38,.38]) box(g,x,y+v,z+.11,w,.09,.1,iron,a);
  if (i!==7 && i!==9) return;
  for (const u of [-.03,.83]) for (const v of [-.38,.38])
    box(g,x+u*w,y+v,z+.21,.22,.14,.26,iron,a);
  box(g,x-.15,y-.45,z+.44,w+.3,.94,.38,0xa26a2b,a);
  box(g,x-.25,y-.54,z+.82,w+.5,1.1,.23,gold,a);
  for (let k=0;k<4;k++) box(g,x-.12+k*w*.25,y-.37+k%2*.22,z+1.05,w*.32,.56,.14+(k+i)%3*.1,iron,a);
}

export function mineRoof(b:Building): NonNullable<Building['placeRoof']> {
  return (g,deck,a,snow) => {
    const {x0,x1,y0,y1,z,gx0,gx1,gy0,gy1}=deck;
    const mill=b.archetypeId==='uc-mill', tv=b.archetypeId==='uc-tower';
    box(g,x0,y0,z,x1-x0,y1-y0,.09,snow?0xe3eaed:mill?0x7c4431:0x756c5c,a);
    for(let u=x0+.21;u<x1;u+=.54) box(g,u,y0,z+.1,.05,y1-y0,.06,mill?0xae6a47:0xbba989,a);
    // Only draw each fixture while its own supporting bay survives.
    const bay=(i:number,j:number)=>gx0<=i && gx1>=i && gy0<=j && gy1>=j;
    const X=(i:number)=>b.x+(i+.5)*b.cellSize, Y=(j:number)=>b.y+(j+.5)*b.cellSize;
    if (tv) {
      if (bay(3,2)) mast(g,X(3),Y(2),z+.15,a);
    } else if (mill) {
      for (let i=5;i<12;i++) if (bay(i,1))
        oreRail(g,X(i)-b.cellSize/2,Y(1),z+.16,b.cellSize,i,a);
      for (const i of [1,3]) if (bay(i,1)) {
        for(let k=0;k<7;k++) box(g,X(i)-.31,Y(1)-.31,z+.12+k*.73,.62,.62,.73,k%2?0x8f4935:0x663f35,a);
        box(g,X(i)-.36,Y(1)-.36,z+5.21,.72,.72,.18,iron,a);
      }
      for (let i=1;i<11;i++) if (bay(i,4)) {
        const u=X(i)-b.cellSize/2, v=Y(4);
        box(g,u,v-1,z+.15,b.cellSize,2,1.33,0x864f39,a);
        box(g,u+.06,v+1,z+.52,b.cellSize-.12,.06,.69,iron,a);
        box(g,u+.1,v+1.06,z+.6,b.cellSize*.32,.03,.51,0x759594,a);
        box(g,u,v-1.1,z+1.48,b.cellSize,2.3,.16,snow?cream:iron,a);
      }
    } else {
      for (const i of [1,6]) if (bay(i,2)) {
        const x=X(i),y=Y(2);
        box(g,x,y,z,.1,.1,1.67,iron,a);
        for(let j=0;j<5;j++) {
          const r=.14+j*.084;
          box(g,x-r,y+j*.2,z+1.61-r,r*2,.21,r*2,cream,a);
        }
        box(g,x-.39,y+1.02,z+1.22,.78,.04,.78,iron,a);
      }
      if (bay(4,3)) {
        const x=X(4)-3.53,y=Y(3);
        box(g,x,y,z+.13,6,.13,1.03,red,a);
        lettering(g,x+.22,y+.14,z+.29,'BRIGHT FUTURES',.1,cream,a);
      }
    }
  };
}
