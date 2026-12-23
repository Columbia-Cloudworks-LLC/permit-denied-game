import type { Graphics } from 'pixi.js';
import type { BasementDeposit } from '../game/basementDeposit';
import { depthKey } from '../world/iso';
import type { DecorPiece } from './cityDecor';
import { drawIsoBox, drawWorldPoly } from './drawIso';
import { shade } from './palette';

function box(g: Graphics, x:number, y:number, w:number, d:number, z:number, h:number, c:number) {
  drawIsoBox(g,x,y,w,d,z,h,c,shade(c,.68),shade(c,.82));
}

export function drawDeposit(run: BasementDeposit): DecorPiece[] {
  const pieces: DecorPiece[] = [];
  const add = (x:number,y:number,w:number,d:number,z:number,draw:(g:Graphics)=>void) =>
    pieces.push({x,y,w,d,h:z+2,cmd:{depth:depthKey(x+w,y+d,z),run:draw}});
  const { x:tx,y:ty,z:tz } = run.flatbed;
  add(tx-2,ty-1,4,2,tz+1,g => {
    for (const x of [tx-1.55,tx+1]) for (const y of [ty-.92,ty+.56])
      box(g,x,y,.62,.36,tz,.58,0x25282c);
    box(g,tx-2,ty-.85,4,1.7,tz+.48,.18,0x594636);
    box(g,tx+.87,ty-.85,1.15,1.7,tz+.66,.65,0xe79720);
    box(g,tx+.9,ty-.8,.98,1.6,tz+1.31,.45,0x284956);
    box(g,tx+.82,ty-.86,1.17,1.72,tz+1.76,.1,0xffc333);
    for (let i=0; i<run.delivered; i++)
      box(g,tx-2,ty-.7+i%4*.35,2.8,.28,tz+.66+Math.floor(i/4)*.26,.24,0xe9af66);
  });
  for (const lot of run.lots) {
    const b=lot.house, x=b.x, y=b.y, z=b.elev, w=b.w*b.cellSize, d=b.d*b.cellSize;
    if (!lot.down) {
      if (!lot.beam && b.cells.every(c=>c.hp===c.maxHp)) {
        const rack=lot.rack;
        add(rack.x-1.5,rack.y-.3,3,.6,z,g=>{
          for (const dx of [-1,.85]) box(g,rack.x+dx,rack.y-.26,.18,.52,z,.35,0x59534a);
          box(g,rack.x-1.5,rack.y-.2,3,.4,z+.35,.28,0xf4b45e);
          for (const dx of [-.85,.7]) box(g,rack.x+dx,rack.y-.21,.1,.42,z+.35,.3,0x235747);
        });
      }
      continue;
    }
    add(x,y,w,d,z,g=>{
      // Recessed floor and two inside faces, clipped to the slab footprint.
      const rim = lot.count >= 9 ? 0x6cc691 : 0xe6aa3b;
      box(g,x,y,w,d,z,.08,0xaaa597);
      box(g,x+.24,y+.24,w-.48,d-.48,z+.08,.03,0x303536);
      const inset = Math.max(.18,1.25-lot.count*.105);
      const face = (pts:number[][],c:number) =>
        drawWorldPoly(g,pts.map(([u,v])=>({x:x+u,y:y+v,z:z+.12})),c,1);
      face([[.25,.25],[w-.25,.25],[w-.25,inset],[inset,inset]],0x636466);
      face([[.25,.25],[inset,inset],[inset,d-.25],[.25,d-.25]],0x797976);
      for (let i=0; i<lot.count; i++) {
        const u=x+1.45+i%5*1.14, v=y+1.55+Math.floor(i/5)*1.73;
        box(g,u,v,1.1,1.47,z+.13,.06,0x837568);
        box(g,u+.15,v+.16,.67,.45,z+.19,.08,0xafa08c);
      }
      for (let i=0; i<10; i++) box(g,x+.28+i*.75,y+d-.25,.64,.19,z+.1,.04,i<lot.count?0x63d9ac:0x474842);
      for (const v of [.9,2.9,4.9]) face([[.12,v-.45],[.92,v],[.12,v+.45]],rim);
    });
    for (const [i,p] of lot.loads.entries()) if (!p.buried) {
      add(p.x-.44,p.y-.44,.88,.88,p.z,g=>{
        box(g,p.x-.44,p.y-.43,.88,.86,p.z,.35,0x867364);
        box(g,p.x-.34,p.y-.24,.62,.52,p.z+.35,.24,i%2 ? 0xe7d4b8 : 0xb6a78d);
        box(g,p.x-.45,p.y-.09,.87,.16,p.z+.59,.09,0xf0b341);
      });
    }
  }
  return pieces;
}
