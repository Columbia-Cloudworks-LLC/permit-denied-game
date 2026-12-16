import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import { heightAt, type Relief } from '../world/elevation';
import type { Emit, Exhibit } from '../world/exhibit';
import { depthKey, worldToScreen } from '../world/iso';
import type { ShadowLayer } from './shadowLayer';
import { attractionBase, attractionShadow, marquee } from './attractionDeck';
import { drawRim, drawCabins } from './fairWheel';
import { drawCow } from './cow';
import { drawIsoBox } from './drawIso';
import { drawWalkways } from './skywalk';
import { DetailPen } from './facadeDetails';

const red = 0xcf4235, teal = 0x257779, gold = 0xf3af33, navy = 0x25364c, cream = 0xffedbc;

function sign(g: Graphics, b: Building, text: string, color: number, striped: boolean, concourse: boolean) {
  if (b.exhibitDeck) return marquee(g,b,text,striped);
  const w = b.w*b.cellSize, y = b.y+b.d*b.cellSize;
  if (concourse) {
    // The two glazed corridors lead into a common headhouse above the shop.
    const h = b.elev+FLOOR_Z;
    drawIsoBox(g,b.x,y-1.45,w,1.45,h,2.2,0x8caba6,0x345b60,0x23434b);
    const windows = new DetailPen(g, (u,v,o=0) => ({x:b.x+u,y:y+o,z:h+v}),1,w);
    for (let i=0;i<8;i++) {
      windows.rect(.08+i*w/8,.31,w/8-.15,1.56,i%3 ? 0x507984 : 0x426476);
      windows.rect(.08+i*w/8,1.29,w/8-.15,.08,0xa4bab1);
    }
    windows.rect(0,.15,w,.1,gold);
    drawIsoBox(g,b.x-.1,y-1.5,w+.2,1.6,h+2.2,.17,0x72938d,navy,teal);
  }
  const z = b.elev + (concourse ? FLOOR_Z+2.12 : b.silos ? 6.5 : b.floors*FLOOR_Z) + (b.roof==='flat' ? .4 : 1.1);
  const pen = new DetailPen(g, (u,v,out=0) => ({x:b.x+u,y:y+out,z:z+v}),1,w);
  for (const x of [.4,w-.65]) pen.rect(x,-1,.18,2,navy);
  pen.box(0,0,.07,w,.22,1.55,navy);
  pen.rect(.07,.16,w-.14,1.36,color,.25);
  pen.rect(.1,.21,w-.2,.08,gold,.26);
  pen.label(text,.45,.92,cream,.28,1);
  if (striped) {
    for (let i=0;i<12;i++) pen.box(i*w/12,.08,-.66,w/12,.72,.34,i%2 ? cream : red);
    for (let i=0;i<10;i++) {
      const u = w*i/10, width = w/10;
      const sag = .54 * Math.sin(Math.PI*i/10);
      pen.poly([[u,-.7-sag],[u+width,-.7-sag],[u+width*.5,-1.44-sag]],[gold,teal,red][i%3],.82);
    }
  }
  if (color===teal && !concourse) {
    // Sun-faded ties and boards over the dark glass.
    for (let i=0;i<3;i++) {
      const u = .1+i*w/3, width = w/3-.2;
      pen.poly([[u,-1.32],[u+width,-2.18],[u+width,-1.92],[u,-1.06]],0xbd885e,.32);
      pen.poly([[u,-2.06],[u+width,-1.21],[u+width,-.98],[u,-1.83]],0xd6ac75,.34);
    }
  }
}

type Ground = (x: number, y: number) => number;

function papers(g: Graphics, b: Building, age: number) {
  for (let i=0;i<60;i++) {
    const u = age-i*.018;
    if (u < 0 || u > 3.6) continue;
    const angle = i*2.39996, r = (2+i%5)*Math.sqrt(u);
    const p = worldToScreen(b.x+b.w*b.cellSize*.5 + r*Math.cos(angle)+u,
      b.y+b.d*b.cellSize*.5 + r*Math.sin(angle), b.elev + Math.max(.1,2+u*(10+i%4)-u*u*4));
    const w = 4*Math.cos(6*u+angle);
    g.poly([p.x-w,p.y-5,p.x+w,p.y-4,p.x+w+2,p.y+4,p.x-w+2,p.y+5])
      .fill({color:i%3 ? 0xfffdf3 : 0xf4d399,alpha:Math.min(1,3.6-u)});
  }
}

function cabinet(g: Graphics, x: number, y: number, z: number) {
  drawIsoBox(g,x,y,1.15,.9,z,2.2,0xffce62,0xba7522,0x895422);
  for (let i=0;i<3;i++) {
    drawIsoBox(g,x+.06,y+.9,1,.08,z+i*.66+.1,.6,cream,0xe8a438,0x895422);
    drawIsoBox(g,x+.34,y+.99,.46,.08,z+i*.66+.38,.12,cream,navy,navy);
  }
}

export function drawExhibit(e: Exhibit, emit: Emit, field?: Relief, shadows?: Pick<ShadowLayer,'batch'>) {
  const ground: Ground = (x, y) => field ? heightAt(field, x, y) : 0;
  const {kind,statue:p} = e;
  for (let i=0;i<e.targets.length;i++) {
    const b = e.targets[i], age = e.ages[i];
    const x = b.x+b.w*b.cellSize/2, y = b.y+b.d*b.cellSize/2;
    const front = depthKey(b.x+b.w*b.cellSize,b.y+b.d*b.cellSize,b.elev+20);
    if (age < 0 && !b.fullyDown) {
      const color = kind==='office' ? navy : kind==='mall' ? teal : red;
      emit(x,y,10,front+1300,g => sign(g,b,e.signs[i],color,kind==='fair',kind==='mall' && i===1),
        'exhibit:' + kind + ':' + b.id);
    }
    if (kind==='office' && age>=0 && age<4.8) emit(x,y,13,front+5000,g => papers(g,b,age));
    if (kind==='office' && i===3 && age>=0 && e.ages.every(v => v>=0)) {
      emit(x,y,3,front+10,g => cabinet(g,x,y,b.elev));
    }
  }
  if (e.links.length) drawWalkways(e,emit,ground,field?.revision ?? 0,shadows);
  if (kind==='cow' || kind==='fair') {
    const standing = e.ages[0]<0;
    // Only attached figures use the host pad. The simulation slides loose
    // pieces in XY and measures flight above the surface at their new position.
    const base = standing ? e.targets[0].elev : ground(p.x,p.y);
    const z = base + (standing ? FLOOR_Z : p.z);
    const screen = worldToScreen(p.x,p.y,z);
    const depth = depthKey(p.x,p.y,z)+(standing ? 7800 : 1200);
    if (standing) {
      shadows?.batch('exhibit:' + kind,field?.revision ?? 0,g => attractionShadow(g,p.x,p.y,z,kind==='fair'));
    }
    if (standing && e.targets[0].exhibitDeck) {
      emit(p.x,p.y,7,depth-1,g => attractionBase(g,e.targets[0],screen.x,screen.y,kind==='fair'),
        'exhibit:deck:' + e.targets[0].id);
    }
    // Retain the angular position at release as rolling takes over.
    const angle = (standing ? e.time : e.time-e.ages[0])*.22 + p.spin;
    emit(p.x,p.y,7,depth,g => {
      if (!standing) {
        const q = worldToScreen(p.x,p.y,base);
        g.ellipse(q.x,q.y,87,25).fill({color:0x312821,alpha:.26});
      }
      if (kind==='cow') drawCow(g,screen.x,screen.y,1.12,p.spin);
      else drawRim(g,screen.x,screen.y,angle);
    }, standing && kind==='cow' ? 'exhibit:cow:figure' : undefined);
    if (kind==='fair') drawCabins(emit,p.x,p.y,depth,screen.x,screen.y,angle,standing);
  }
  // A few angular faces and loose kernels read as a granular slope even
  // when the heaps overlap. Shape variation stays attached to each heap.
  for (let i = 0; i < e.heaps.length; i++) {
    const h = e.heaps[i];
    const groundZ = ground(h.x,h.y), z = groundZ + h.z;
    emit(h.x,h.y,2,depthKey(h.x,h.y,z),g => {
      const {x,y} = worldToScreen(h.x,h.y,z);
      const shadowY = h.z ? worldToScreen(h.x,h.y,groundZ).y : y;
      const r = h.size * 32, peak = x + (i % 5 - 2) * 2;
      const top = y - r * (.45 + (i % 4) * .08);
      const left = x - r, right = x + r, base = y + r * .35;
      g.ellipse(x + 2, shadowY + 2, r, r * .36).fill({color:0x684019,alpha:.35});
      g.moveTo(left,y).lineTo(peak,top).lineTo(right,y + 2)
        .lineTo(x + r*.56,base - 2).lineTo(x + r*.12,base + 2)
        .lineTo(x - r*.51,base - 1).closePath().fill(0xc78a32);
      g.moveTo(left,y).lineTo(peak,top).lineTo(x + r*.12,base + 2)
        .lineTo(x - r*.51,base - 1).closePath().fill(0xe7b24a);
      g.moveTo(left,y).lineTo(peak,top).lineTo(x - r*.31,base - 1)
        .lineTo(x - r*.65,base - 4).closePath().fill(0xf7cf70);
      for (let j=0; j<12; j++) {
        const u = ((j*7 + i*3) % 13 - 6) / 6;
        const v = ((j*13 + i*5) % 17) / 17;
        g.rect(x + r*u, y + (1-Math.abs(u))*(v-.56)*r*.8, 2.3, 1.5);
      }
      g.fill({color:0x80501b,alpha:.58});
      for (let j=0; j<8; j++) {
        const u = ((j*5 + i*2) % 9 - 4) / 4;
        g.rect(x + r*u*1.12, y + r*(.45-u*u*.26) + j%3, 2.5, 1.6);
      }
      g.fill(0xeec569);
    });
  }
}
