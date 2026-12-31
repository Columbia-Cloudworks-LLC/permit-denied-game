import { suspendedPose } from './cabVisibility';
import { postLife } from './postLife';
import { closingWeather } from './closingWeather';
import { type Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import { centre, offset } from '../game/worksSites';
import type { Dozer } from '../vehicle/dozer';
import type { CapitolSiege } from '../sim/capitolSiege';
import { headingOffset, drawOrientedIsoBox as box } from './drawIso';
import { worldToScreen } from '../world/iso';
import { clamp } from '../game/math';
import { placard } from './publicWorks';
import { drawOttawa } from './ottawaDraw';
import { flyover } from './siegeFlight';
import { gateSection } from './siegeGate';

import type { WorksPiece as Piece } from './worksStreet';
const ink = 0x15232a,
  steel = 0x455453,
  cream = 0xfff3cc,
  amber = 0xffbd3e,
  red = 0xff5334,
  green = 0x9da572;
const point = (p: Point, z: number) => worldToScreen(p.x, p.y, z);
function stroke(g: Graphics, p: Point, q: Point, color: number, width: number, alpha = 1) {
  g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color, width, alpha });
}
function light(g: Graphics, p: Point, color: number, scale = 1) {
  g.circle(p.x, p.y, 9 * scale)
    .fill({ color, alpha: 0.28 })
    .circle(p.x, p.y, 4 * scale)
    .fill(color)
    .circle(p.x, p.y, 1.8 * scale)
    .fill(cream);
}
import { armor } from './armor';

// Prefabricated rescue barriers. Back sections resolve behind the tractor,
// front sections taper to a low sill below the operator. Two sliding wings
// clear the lifting eye as the winch takes up slack.
function shelter(e: import('../sim/capitolSiege').Closing, piece: Piece) {
  const open = clamp((e.time-4.08)/.82,0,1);
  const travel = open*open*(3-2*open);
  for (let i=0; i<8; i++) {
    const delay = .69 + .095 * Math.abs(i-3.5) + (i%2)*.12;
    const fall = clamp((e.time-delay)/.57,0,1);
    if (fall<=0) continue;
    const angle = i*Math.PI/4+Math.PI/8;
    const front = Math.cos(angle)+Math.sin(angle);
    const q = offset(e,angle,2.68+travel*(front>.35 ? 2.46 : 1.32));
    const height = front>1 ? .75 : front>0 ? 1.38 : 2.22;
    const z = e.z+11*(1-fall*fall);
    const h = angle + Math.PI/2 + (i%2 ? 1 : -1)*.09*travel;
    // Landing pad follows the ground, separate from the falling casting.
    piece(q,-5,g=>{
      const at = point(q,e.z+.02);
      g.ellipse(at.x,at.y,35,14).fill({color:ink,alpha:.13+.26*fall});
    });
    piece(q,front>0 ? .15 : -.15,g=>{
      const at=(u:number,v:number,zoff:number)=>{
        const a=headingOffset(q.x,q.y,h,u,v);
        return point(a,z+zoff);
      };
      box(g,q.x,q.y,h,2.19,1.1,z,.19,0x737878,0x39454a,0x596464);
      box(g,q.x,q.y,h,2.12,.91,z+.19,height-.22,0xd3c9ad,0x787a72,0x9b9a90);
      box(g,q.x,q.y,h,2.06,.81,z+height-.03,.09,0xeee8d0,0x858781,0xaaa796);
      for (const side of [-1,1]) {
        const x=side*.8;
        stroke(g,at(x,.46,.2),at(x,.46,height-.05),steel,2.35);
        stroke(g,at(x,-.38,height+.07),at(x,.38,height+.07),ink,4.3);
        stroke(g,at(x,-.36,height+.09),at(x,.36,height+.09),0xa0abb1,1.85);
      }
      for (let j=0;j<6;j++) {
        const x=j*.217-.59;
        const a=at(x-.1,-.33,height+.07), b=at(x+.08,-.33,height+.07);
        const c=at(x+.17,.29,height+.07), d=at(x-.01,.29,height+.07);
        g.poly([a.x,a.y,b.x,b.y,c.x,c.y,d.x,d.y]).fill(j%2 ? ink : amber);
      }
      light(g,at(-.77,0,height+.18),travel>.75?0x72f9c7:amber,.48+.13*Math.sin(e.time*12+i));
      if (front>0) return;
      // Retracting blast doors attached to the high rear sections.
      if (i!==3 && i!==6) return;
      const side=i===3 ? -1 : 1;
      const dir=-Math.PI/4;
      const door=headingOffset(e.x,e.y,dir,side*(1.57+travel*2.9),-.53);
      const top=z+height+.16;
      box(g,door.x,door.y,dir,1.48,2.28,top,.17,0x788386,ink,steel);
      for (let k=-1;k<=1;k++) {
        const rib=headingOffset(door.x,door.y,dir,k*.45,0);
        box(g,rib.x,rib.y,dir,.11,2.32,top+.17,.092,cream,steel,0xa39981);
      }
    });
  }
}

function canopy(g:Graphics, q:Point, z:number, side:number, u:number) {
  const anchor=point(q,z+1.42), crown=point(q,z+9.5);
  const x=crown.x+side*21*(1-u), y=crown.y;
  for (let j=-4;j<=4;j++) {
    const dx=j*16, end=y+dx*dx*.0022;
    stroke(g,{x:anchor.x+Math.sign(j)*17,y:anchor.y},{x:x+dx,y:end},cream,1.22,.92);
    const mid=x+dx+8;
    if (j===4) continue;
    const top=y-40+.005*dx*dx;
    g.poly([mid-8,end,mid-6,top+6,mid,top,mid+7,top+5,mid+9,end-1,mid,end-4])
      .fill(j===-1||j===0 ? 0xe2c786 : j%2 ? 0x65725b : 0x869070);
    stroke(g,{x:mid-8,y:end},{x:mid-6,y:top+6},steel,1.2);
    stroke(g,{x:mid-2,y:top+3},{x:mid+5,y:top+6},cream,2,.73);
  }
}

export function drawSiege(s: CapitolSiege, d: Dozer, piece: Piece) {
  const w = s.w,
    t = w.time;
  if (s.end) {
    if (w.command?.base) postLife(w.command,piece);
    closingWeather(s, d, piece);
    const e = s.end;
    const escort = !!s.battle && s.battle.order.rank >= 2;
    piece(d, -8, g => flyover(g, e, d, escort, true));
    if (e.won) shelter(e,piece);
    else for (const side of [-1,1]) {
      const u=clamp((e.time-(side<0?1.8:2.36))/2,0,1);
      if (!u) continue;
      const q = offset(e,-Math.PI/4,side*6.7);
      const z = e.z+(1-u)*25;
      const h = side>0 ? 2.36 : -.78;
      piece(q,2100,g=>{
        if (u<1) canopy(g,q,z,side,u);
        armor(g,q,z,h,h);
      });
    }
    const pose = e.won ? suspendedPose(d,e.time) : d;
    piece(d, 3400, g => flyover(g, e, pose, escort));
    return;
  }
  if (s.battle) drawOttawa(s.battle, d, piece);
  const radio = s.radio;
  if (radio && !s.silent)
    piece(radio, 8, (g) => {
      const h = radio.heading,
        z = radio.elev + 2.43;
      box(g, radio.x, radio.y, h, 2.2, 1.29, z, 0.26, steel, ink, ink);
      for (let i = -2; i <= 2; i++) {
        const q = headingOffset(radio.x, radio.y, h, i * 0.44, (i % 2) * 0.34);
        const a = point(q, z + 0.2),
          b = point(q, z + (i % 2 ? 1.82 : 2.27));
        stroke(g, a, b, ink, 2.6);
        light(g, b, i === (Math.floor(t * 4) % 5) - 2 ? cream : red, 0.65);
      }
      placard(g, radio.x, radio.y, z + 4.25, 'RADIO', amber);
    });
  for (const e of s.column.units) {
    const v = e.v;
    if (e.lost || v.status === 'wreck') continue;
    piece(v, e.tank ? 0 : .008, (g) => {
      const h = v.heading,
        z = v.elev;
      if (e.tank) armor(g, v, z, h, Math.atan2(d.y - v.y, d.x - v.x), s.canada ? 'leopard' : 'sentinel');
      else {
        const limo = e.role === 'Spare' || e.role === 'Stagecoach';
        if (limo) {
          box(g, v.x, v.y, h, 3.54, 1.74, z + 0.51, 0.67, 0x293749, 0x16202c, ink);
          box(g, v.x, v.y, h, 2.41, 1.66, z + 1.16, 0.68, 0x192531, 0x435a69, 0x344352);
          for (const k of [-1, 1]) {
            const post = headingOffset(v.x, v.y, h, k * 0.57, 0);
            box(g, post.x, post.y, h, 0.095, 1.69, z + 1.14, 0.72, ink, ink, ink);
          }
        }
        const y = z + (limo ? 1.88 : e.role === 'Route' || e.role === 'Provost' ? 1.55 : 2.28);
        for (const sign of [-1, 1]) {
          const lamp = headingOffset(v.x, v.y, h, 0, 0.4 * sign);
          light(g, point(lamp, y), Math.sin(t * 14) * sign > 0 ? red : 0x5bbaf7, 0.95);
        }
      }
      if (w.watch && (e === s.column.units[0] || s.focus))
        placard(
          g,
          v.x,
          v.y,
          z + (e.tank ? 3.4 : 4.15),
          e.role.toUpperCase(),
          e === s.column.units[0] ? 0xff8c64 : cream
        );
    }, e.tank ? v : undefined);
  }
  for (const site of w.sites)
    if (!s.battle && !site.power.broken && !s.grid) {
      const q = centre(site.power);
      piece(q, 3, (g) => {
        const a = t * 0.65 + site.number,
          z = site.power.elev + 1.44;
        box(g, q.x, q.y, a, 1, 1, z, 0.55, green, steel, ink);
        for (const sign of [-1, 1]) {
          const b = headingOffset(q.x, q.y, a, 0.6, sign * 0.26);
          box(g, b.x, b.y, a, 1.9, 0.145, z + 0.46, 0.23, steel, ink, ink, 1, false, 0.32);
        }
        light(g, point(q, z + 1), Math.sin(t * 6) > 0 ? red : amber, 0.7);
      });
    }
  for (const p of s.piers)
    if (s.battle ? !p.broken : !s.cut) {
      const q = centre(p);
      piece(q, 8, (g) => placard(g, q.x, q.y, p.elev + 3.8, 'PIER', amber));
    }
  if (s.canada || s.phase >= 1)
    for (const b of s.gates) {
      for (let i = -2; i <= 2; i++) {
        // Each trestle sorts at its own feet. A car can pass in front
        // of the far section while remaining behind the near one.
        const q = headingOffset(b.x, b.y, b.h, 0, i * 1.45);
        piece(q, b.broken ? -2 : .58, g => gateSection(g, q, b.h, b.z, i, t, s.canada, b.broken));
      }
    }
  for (const r of s.rounds)
    piece(r, 2800, (g) => {
      const p = point(r, r.z + 0.14),
        color = r.ours ? amber : red;
      const u = r.age / r.duration,
        R = r.ours ? 201 : 140;
      if (u < 1) {
        // One stationary boundary marks reach. The closing interval on
        // the inside measures time, so a barrage doesn't fill the block
        // with concentric rings and overlapping text labels.
        const at = (a:number,r:number) => ({x:p.x+r*Math.cos(a),y:p.y+.5*r*Math.sin(a)});
        const progress = clamp(u,0,1);
        g.ellipse(p.x,p.y,R,.5*R).fill({color,alpha:.037+.045*progress});
        const count = 32;
        for (let j=0;j<count;j++) {
          const a=j/count*Math.PI*2-Math.PI/2;
          const b=a+Math.PI*1.72/count;
          const left=at(a,R),right=at(b,R);
          stroke(g,left,right,ink,4.8,.61);
          stroke(g,left,right,color,2.35,.98);
          if (j%4===0) stroke(g,left,at(a,R-13),color,3);
          if (j/count<progress) stroke(g,at(a,R-7),at(b,R-7),cream,2.65,.94);
        }
        light(g,at(progress*2*Math.PI-Math.PI/2,R-7),cream,.79);
        const close = Math.min(1,(r.duration-r.age)*1.6);
        const k = 8+15*close;
        for (let i=0;i<4;i++) {
          const angle=i*Math.PI/2+.785;
          stroke(g,at(angle,k),at(angle,k+14),ink,6);
          stroke(g,at(angle,k),at(angle,k+14),color,3.3);
        }
        const head = {x:p.x+310*(1-u), y:p.y-620*(1-u)};
        for (let j=4;j>=0;j--) {
          const trail={x:head.x+j*12,y:head.y-j*24};
          stroke(g,trail,{x:trail.x+12,y:trail.y-24},color,7+j*1.2,.22-j*.04);
          stroke(g,trail,{x:trail.x+12,y:trail.y-24},cream,3-j*.4,.95-j*.2);
        }
        light(g,head,color,1.5);
      }
    });
}
