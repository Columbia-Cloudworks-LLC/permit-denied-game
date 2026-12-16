import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import { heightAt, type Relief } from '../world/elevation';
import type { Emit, Exhibit, Link } from '../world/exhibit';
import { depthKey, worldToScreen } from '../world/iso';
import { drawCow } from './cow';
import { drawIsoBox, drawOrientedIsoBox } from './drawIso';
import { DetailPen } from './facadeDetails';

const red = 0xcf4235, teal = 0x257779, gold = 0xf3af33, navy = 0x25364c, cream = 0xffedbc;

function sign(g: Graphics, b: Building, text: string, color: number, striped: boolean) {
  const w = b.w*b.cellSize, y = b.y+b.d*b.cellSize;
  const z = b.elev + (b.silos ? 6.5 : b.floors*FLOOR_Z) + (b.roof==='flat' ? .4 : 1.1);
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
  if (color===teal) {
    // Sun-faded ties and boards over the dark glass.
    for (let i=0;i<3;i++) {
      const u = .1+i*w/3, width = w/3-.2;
      pen.poly([[u,-1.32],[u+width,-2.18],[u+width,-1.92],[u,-1.06]],0xbd885e,.32);
      pen.poly([[u,-2.06],[u+width,-1.21],[u+width,-.98],[u,-1.83]],0xd6ac75,.34);
    }
  }
}

/** Baskets hang vertically even as the detached rim rolls. */
function wheel(g: Graphics, x: number, y: number, angle: number) {
  const radius = 92;
  g.circle(x,y,radius).stroke({color:navy,width:10});
  g.circle(x,y,radius-10).stroke({color:cream,width:4});
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6 + angle, dx = Math.cos(a)*radius, dy = Math.sin(a)*radius;
    const accent = [red,gold,teal][i%3];
    g.moveTo(x,y).lineTo(x+dx,y+dy).stroke({width:4,color:accent});
    g.moveTo(x+dx-8,y+dy+13).lineTo(x+dx,y+dy).lineTo(x+dx+8,y+dy+13).stroke({width:3,color:navy});
    g.roundRect(x+dx-11,y+dy+10,22,13,4).fill(accent).stroke({width:2,color:navy});
    g.circle(x+dx,y+dy,4).fill(cream);
  }
  g.circle(x,y,17).fill(gold).stroke({color:navy,width:5});
  g.circle(x,y,6).fill(red);
}

type Ground = (x: number, y: number) => number;

// Interpolate between the two wall mounts. Falling panels share their end
// heights so they stay joined as they settle onto uneven ground.
function deck(l: Link, mall: boolean, u: number, ground: Ground) {
  const z = l.a.elev + (l.b.elev - l.a.elev) * u + (mall ? 2.5 : 3.2);
  const base = ground(l.x + l.dx*u, l.y + l.dy*u);
  return base + Math.max(0, z - base) * (1 - l.fall*l.fall);
}

function walk(g: Graphics, l: Link, mall: boolean, ground: Ground) {
  const heading = Math.atan2(l.dy,l.dx), span = Math.hypot(l.dx,l.dy);
  const count = Math.ceil(span / 1.4), unit = span/count;
  for (let i=0;i<count;i++) {
    const j = l.dx + l.dy < 0 ? count - i - 1 : i;
    const u = (j+.5)/count;
    const start = deck(l, mall, j/count, ground), end = deck(l, mall, (j+1)/count, ground);
    const z = (start + end)/2, pitch = (end - start)/unit;
    const x = l.x+l.dx*u, y = l.y+l.dy*u;
    if (i===0 || i===count-1) {
      const base = ground(x,y);
      if (z > base) drawOrientedIsoBox(g,x,y,heading,.24,2,base,z-base,0xafa894,0x726454,0x858b76);
    }
    drawOrientedIsoBox(g,x,y,heading,unit,2.1,z,.22,0x8a9186,navy,teal,1,false,pitch);
    drawOrientedIsoBox(g,x,y,heading,unit-.09,2,z+.22,1.21,0x9ad9dd,0x5599ad,0x417080,.62,false,pitch);
    drawOrientedIsoBox(g,x,y,heading,unit,2.2,z+1.43,.19,mall ? 0xabdfd6 : 0xcfcac2,teal,navy,1,false,pitch);
  }
}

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

export function drawExhibit(e: Exhibit, emit: Emit, field?: Relief) {
  const ground: Ground = (x, y) => field ? heightAt(field, x, y) : 0;
  const {kind,statue:p} = e;
  for (let i=0;i<e.targets.length;i++) {
    const b = e.targets[i], age = e.ages[i];
    const x = b.x+b.w*b.cellSize/2, y = b.y+b.d*b.cellSize/2;
    const front = depthKey(b.x+b.w*b.cellSize,b.y+b.d*b.cellSize,b.elev+20);
    if (age < 0 && !b.fullyDown) emit(x,y,10,front+1300,g => sign(g,b,e.signs[i],kind==='office'?navy:kind==='mall'?teal:red,kind==='fair'), 'exhibit:' + kind + ':' + b.id);
    if (kind==='office' && age>=0 && age<4.8) emit(x,y,13,front+5000,g => papers(g,b,age));
    if (kind==='office' && i===3 && age>=0 && e.ages.every(v => v>=0)) {
      emit(x,y,3,front+10,g => cabinet(g,x,y,b.elev));
    }
  }
  for (const l of e.links) if (l.fall<1) {
    const x = l.x+l.dx*.5, y = l.y+l.dy*.5;
    const mall = kind === 'mall', z = deck(l, mall, .5, ground);
    const radius = Math.hypot(l.dx,l.dy)/2 + 1.1;
    emit(x,y,radius,depthKey(x,y,z+1.5),g => walk(g,l,mall,ground),
      l.fall ? undefined : 'walk:' + l.a.id + ':' + l.b.id + ':' + (field?.revision ?? 0));
  }
  if (kind==='cow' || kind==='fair') {
    const standing = e.ages[0]<0;
    // Only attached figures use the host pad. The simulation slides loose
    // pieces in XY and measures flight above the surface at their new position.
    const base = standing ? e.targets[0].elev : ground(p.x,p.y);
    const z = base + (standing ? FLOOR_Z : p.z);
    const screen = worldToScreen(p.x,p.y,z);
    emit(p.x,p.y,7,depthKey(p.x,p.y,z)+(standing ? 7800 : 1200),g => {
      if (!standing) {
        const q = worldToScreen(p.x,p.y,base);
        g.ellipse(q.x,q.y,87,25).fill({color:0x312821,alpha:.26});
      }
      if (kind==='cow') drawCow(g,screen.x,screen.y,1.12,p.spin);
      else {
        if (standing) g.poly([screen.x-65,screen.y,screen.x,screen.y-119,screen.x+65,screen.y],false)
          .stroke({width:12,color:teal});
        wheel(g,screen.x,screen.y-116,standing ? e.time*.22 : p.spin);
      }
    }, standing && kind==='cow' ? 'exhibit:cow:figure' : undefined);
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
