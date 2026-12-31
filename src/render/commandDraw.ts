import { postLife } from './postLife';
import type { Point } from '../game/worksSites';
import { offset, range } from '../game/worksSites';
import type { Command } from '../sim/command';
import type { Dozer } from '../vehicle/dozer';
import { worldToScreen } from '../world/iso';
import { cellPresent } from '../structure/types';
import { drawOrientedIsoBox as box, drawOrientedGround as ground } from './drawIso';
import { canadian } from '../game/raidPlan';
import { canadianPass, drawJoint, sweeper } from './jointDraw';
import { slingPoint } from '../sim/jointSupport';
import { leaf } from './jointGround';
import { stationLights } from './postFacilities';
import { placard } from './publicWorks';
import { airSupport, line } from './commandFlight';

const mint = 0x8afadd,
  amber = 0xffb737,
  cream = 0xfff7d0,
  ink = 0x162330,
  red = 0xff6242,
  steel = 0x637678;
const at = (p: Point, z: number) => worldToScreen(p.x, p.y, z);
import type { WorksPiece as Piece } from './worksStreet';

export function drawCommand(c: Command, d: Dozer, piece: Piece) {
  const t = c.w.time,
    a = c.feed,
    base = c.base;
  if (base) {
    postLife(c, piece);
    for (const tower of c.towers) {
      if (tower.broken) continue;
      const post = { x: tower.x + tower.w / 2, y: tower.y + tower.d / 2 };
      piece(post, 9, (g) => {
        const angle = (post.x < 56 ? 0.45 : 2.7) + Math.sin(t * 1.3) * 0.83;
        const lit = !c.w.blackout && !c.captured;
        const top = at(post, 6.62),
          spot = at(offset(post, angle, 11), 0.12);
        if (lit) {
          const beam = base.id===8 ? 0xc2f7ff : cream;
          for (let k=5;k>=1;k--) {
            const r=19+k*9;
            g.poly([top.x,top.y,spot.x+r,spot.y,spot.x,spot.y+r*.47,spot.x-r,spot.y])
              .fill({color:beam,alpha:.022});
            g.ellipse(spot.x,spot.y,r,r*.47).fill({color:beam,alpha:.046});
          }
        }
        box(g, post.x, post.y, angle, 0.85, 0.46, 6.54, 0.42, steel, 0x4f635e, ink);
        const eye = at(offset(post, angle, 0.44), 6.76);
        g.circle(eye.x, eye.y, lit ? 5 : 3).fill(lit ? cream : ink);
        if (lit) g.circle(eye.x, eye.y, 11).fill({ color: cream, alpha: 0.17 });
      });
    }
    const p = c.pad,
      ready = c.cleared,
      tint = ready ? mint : amber;
    piece(p, -6, (g) => {
      const h = at(p, 0.06);
      g.ellipse(h.x, h.y, 150, 75).fill({ color: 0x192b38, alpha: 0.34 }).stroke({ width: 2, color: tint, alpha: 0.7 });
      for (let i = 0; i < 28; i++) {
        const angle = (i * Math.PI) / 14,
          q = offset(p, angle, 4.58);
        ground(g, q.x, q.y, angle + Math.PI / 2, 0.72, 0.38, i % 2 ? ink : tint, 0.93);
      }
      ground(g, p.x - 1.1, p.y, 0, 0.55, 3.3, tint, 0.7);
      ground(g, p.x + 1.1, p.y, 0, 0.55, 3.3, tint, 0.7);
      ground(g, p.x, p.y, 0, 2, 0.57, tint, 0.7);
    });
    const mast = offset(p, Math.PI, 4);
    piece(mast, 11, (g) => {
      const m = at(mast, 0.22),
        n = at(mast, 6);
      line(g, m, n, ink, 6);
      line(g, m, n, cream, 2);
      const h = at(mast, 0.9 + c.flag * 4.9);
      g.poly([
        h.x,
        h.y,
        h.x + 26,
        h.y - 3 + Math.sin(t * 7) * 2,
        h.x + 48,
        h.y + 4,
        h.x + 45,
        h.y + 26,
        h.x + 23,
        h.y + 18,
        h.x,
        h.y + 22,
      ])
        .fill(tint)
        .stroke({ color: ink, width: 1.7 });
      if (c.post) {
        const y = h.y + Math.sin(t * 7);
        g.poly([h.x + 11, y, h.x + 34, y + 2, h.x + 33, y + 22, h.x + 12, y + 19]).fill(cream);
        leaf(g, h.x + 22, y + 10, 8, 0xd82938);
        for (const i of [0, 34])
          g.poly([h.x + i, y + 1, h.x + i + 11, y + 1, h.x + i + 11, y + 21, h.x + i, y + 20]).fill(0xd82938);
      } else
        for (let i = 1; i <= 3; i++) line(g, { x: h.x + 4, y: h.y + i * 4 }, { x: h.x + 22, y: h.y + i * 4 }, ink, 1.4);
      if (ready) {
        if (c.winching) {
          line(g, at(d, (d.elev ?? 0) + 1.45), m, ink, 5);
          line(g, at(d, (d.elev ?? 0) + 1.45), m, amber, 2);
        }
        placard(g, p.x, p.y, 6.4, 'BLADE DOWN ' + Math.round(100 * c.flag) + '%', mint);
      }
    });
    if (ready && range(d, p) > 6)
      piece(d, 15, (g) => {
        const h = Math.atan2(p.y - d.y, p.x - d.x);
        const u = offset(d, h, 3.4 + 0.25 * Math.sin(t * 6));
        for (const sign of [-1, 1]) line(g, at(u, 2.6), at(offset(u, h + Math.PI + sign * 0.58, 0.92), 2.6), mint, 6);
      });
    for (const [i, site] of base.sites.entries()) {
      const b = c.lots[i];
      if (b.retired || !b.cells.some(cellPresent)) continue;
      piece(site, (b.w + b.d) * 0.5 + 0.02, (g) => {
        const { x, y } = site;
        if (b.cells.every(cell => cell.state === 'intact') && b.roofs.every(roof => roof.state === 'intact'))
          stationLights(g, site, t, !c.w.blackout && !c.captured, !!c.jammed);
        if (!a || range(a, site) > 15)
          placard(
            g,
            x,
            y,
            site.kind === 'radar' || site.kind === 'tower' ? 8.28 : 5.9,
            site.label.toUpperCase(),
            site.kind === 'vault' ? 0xff8663 : amber
          );
      });
    }
    const archive = { x: base.archive[0], y: base.archive[1] };
    if (c.safe) piece(archive, 5, (g) => placard(g, archive.x, archive.y, 4.85, 'PRESERVE', mint));
  }
  drawJoint(c, piece, d);
  for (const a of c.flights) {
    if (a.age < 0) continue;
    const danger = !d.fall && a.bursts.some(b => b.tick >= a.age && range(d,b) < b.radius && Math.abs((d.elev ?? 0) - b.z)<3);
    const tone = danger ? red : canadian(a.kind) || a.stolen || a.kind === 'veto' ? mint : amber;
    if (danger) piece(d, 3001, g => {
      const atRisk = at(d, (d.elev ?? 0) + 0.2);
      // Four moving brackets still read against fire and snow without a caption.
      const r = 83 + 7 * Math.sin(a.age * .18);
      for (const sx of [-1,1]) for (const sy of [-1,1]) {
        const x = atRisk.x + sx*r, y = atRisk.y - 16 + sy * r * .55;
        for (const [color,width] of [[ink,7],[red,4]]) {
          g.moveTo(x-sx*23,y).lineTo(x,y).lineTo(x,y-sy*16).stroke({color,width});
        }
      }
    });
    if (a.kind === 'ice' || a.kind === 'aurora') {
      const truck = offset(a, a.angle, (a.age - 92) * .225);
      piece(truck, 0, g => sweeper(g, truck, a.z, a.angle, a.age / 60));
      // Chunks thrown by the plow clear the near lip of a struck building.
      // Contact is driven by resolved burst positions, never the cursor.
      const contact = a.bursts.find(b=>a.age>=b.tick && a.age-b.tick<21 && range(truck,b)<6);
      if (a.age>14 && a.age<166) piece(truck,contact ? 14 : .14,g=>{
        plowSpray(g,truck,a.z,a.angle,a.age,!!contact);
      });
    }
    piece(a, -8, (g) => {
      if (canadian(a.kind)) canadianPass(g, a, c.full, true, d);
      else airSupport(g, a, undefined, true, d);
      const axes = a.kind === 'hornet' || a.kind === 'aurora' ? 2 : a.kind === 'ice' || a.kind === 'strafe' ? 1 : 0;
      for (let j = 0; j < axes; j++) {
        const h = a.angle + (j * Math.PI) / 2;
        // Fit the lane to the unresolved line of cannon hits, keeping the
        // larger terminal charge separate from the approach corridor.
        let reach = 0, half = 0;
        const dx = Math.cos(h), dy = Math.sin(h);
        for (const b of a.bursts) {
          if (b.tick < a.age || b.power >= 150) continue;
          const x = b.x-a.x, y = b.y-a.y;
          if (Math.abs(x*dy-y*dx) > .25) continue;
          half = Math.max(half,b.radius);
          reach = Math.max(reach, Math.abs(x*dx+y*dy)+b.radius*.6);
        }
        if (!half) continue;
        ground(g, a.x, a.y, h, 2*reach, 2*half, tone, 0.065, a.z);
        for (const v of [-1, 1]) {
          const lane = offset(a, h + Math.PI / 2, v * half);
          for (let i = -5; i <= 5; i++) {
            const q = offset(lane, h, i * reach / 5.4);
            ground(g, q.x, q.y, h, 1.57, 0.092, tone, 0.8, a.z + 0.05);
          }
        }
      }
      const widest = a.bursts.reduce((best,b) => b.radius > best.radius ? b : best);
      for (const b of a.bursts) {
        if (a.age > b.tick) continue;
        const p = at(b, b.z + 0.05),
          r = b.radius;
        if (b !== widest || (axes && b.power < 150)) {
          g.ellipse(p.x, p.y, 5.5, 2.75).fill({ color: tone, alpha: 0.83 });
          continue;
        }
        g.ellipse(p.x, p.y, 32 * r, 16 * r).stroke({ color: tone, alpha: 0.77, width: 2.6 });
        for (let j = 0; j < 16; j++) {
          const h = (j * Math.PI) / 8,
            u = offset(b, h, r * 0.84),
            v = offset(b, h, r * 1.06);
          line(g, at(u, b.z), at(v, b.z), j % 4 ? tone : cream, j % 4 ? 2 : 4);
        }
      }
    });
    piece(a.sling ? slingPoint(a) : a, 3000, (g) => {
      if (canadian(a.kind)) canadianPass(g, a, c.full, false, d);
      else airSupport(g, a, undefined, false, d);
    });
  }
}

// Parabolic ejecta fan out from the two edges of the breaker blade.
function plowSpray(g: import('pixi.js').Graphics, truck:Point, z:number,h:number,age:number,hit:boolean) {
  const count=hit?42:16;
  for (let i=0;i<count;i++) {
    const side = i%2 ? -1 : 1;
    const v=((age+i*13.51) % 26)/26, lift=(hit ? 5.2 : 1.32)*(.56+.4*Math.cos(i*23));
    const t = offset(truck,h,2.72-v*(4.13+2.1*Math.sin(i)));
    const q = offset(t,h+Math.PI*.5,side*(1.45+v*(2.54+Math.cos(i*7)+(hit?1.32:0))));
    const p = at(q,z+.32+lift*v*(1-v)*4);
    const a=age*.17+i*6.1, sz=(hit?6.6:3.9)*(.65+.34*Math.sin(i*23))*(1-.4*v);
    const dx=sz*Math.cos(a),dy=sz*Math.sin(a);
    g.poly([p.x+dx,p.y+dy,p.x-dx+dy,p.y-dy-dx,p.x-dx,p.y-dy])
      .fill({color:i%3?0xe6ffff:0x81cce4,alpha:.95*(1-v*v)});
    g.poly([p.x+dx,p.y+dy,p.x-dx,p.y-dy,p.x-dy,p.y+dx])
      .fill({color:i%3?0x79c3dd:0x406887,alpha:.86*(1-v*v)});
  }
}
