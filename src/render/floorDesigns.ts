import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import type { InteriorFloorSpan } from '../structure/interior';
import { FLOOR_Z } from '../game/constants';
import { drawTopCap } from './drawIso';

/** Paint clipped into the slab, with no collision, health, mass or debris lifetime. */
export function drawFloorDesigns(g: Graphics, b: Building, span: InteriorFloorSpan, alpha: number): void {
  const cs = b.cellSize, bw = b.w * cs, bd = b.d * cs;
  for (const room of b.layout.rooms) {
    if (room.floor !== span.floor) continue;
    for (const lane of room.floorDesigns ?? []) {
      const x = b.x + (room.x + lane.x * room.w) * bw;
      const y = b.y + (room.y + lane.y * room.d) * bd;
      const w = lane.w * room.w * bw, d = lane.d * room.d * bd;
      const paint = (u: number, v: number, uw: number, vd: number, color: number) => {
        const left = Math.max(x + u*w, b.x + span.gx0*cs), right = Math.min(x + (u+uw)*w, b.x + (span.gx1+1)*cs);
        const top = Math.max(y + v*d, b.y + span.gy0*cs), bottom = Math.min(y + (v+vd)*d, b.y + (span.gy1+1)*cs);
        if (right > left && bottom > top) drawTopCap(g, left, top, right-left, bottom-top, span.floor*FLOOR_Z+.182, color, alpha);
      };
      if (lane.kind === 'court') {
        paint(0,0,1,1,0xfff3c8);
        paint(.02,.012,.96,.976,0xd69b57);
        paint(0,.493,1,.014,0xfff3c8);
        for(const end of [0,.78]) paint(.29,end,.42,.22,0x255099);
        paint(.4,.45,.2,.1,0x255099);
        paint(.44,.47,.12,.06,0xfff3c8);
        continue;
      }
      if (lane.kind === 'rink') {
        for(const [offset,c] of [[0,0x352566],[.04,0xfa52a7],[.06,0x332755],[.14,0x45eeea],[.16,0x684297]] as const)
          paint(offset,offset,1-2*offset,1-2*offset,c);
        continue;
      }
      if (lane.kind === 'wash-track') {
        paint(0,0,1,1,0x344656);
        for(const rail of [.04,.88]) paint(rail,0,.08,1,0xffc232);
        for(let i=0;i<12;i++) paint(.12,i/12,.76,.02,0x809199);
        continue;
      }
      if (lane.kind === 'putting-green') {
        paint(0,0,1,1,0xf0ce84);
        paint(.04,.04,.92,.92,0x389045);
        paint(.47,.83,.06,.06,0x123226);
        continue;
      }
      if (lane.kind === 'kart-grid') {
        for(let i=0;i<10;i++) for(let j=0;j<2;j++)
          paint(i/10,j/2,.1,.5,(i+j)%2 ? 0x222326 : 0xf2f0dc);
        continue;
      }
      paint(0,0,1,1,0x574533); paint(.09,0,.82,1,0xcda06b);
      for (const u of [.23,.36,.49,.62,.75]) paint(u,0,.008,1,0x9c744c);
      paint(.09,.89,.82,.012,0x49392f);
      for (let i=0;i<5;i++) paint(.26+i*.12,.68+Math.abs(i-2)*.018,.025,.014,0x49392f);
    }
  }
}
