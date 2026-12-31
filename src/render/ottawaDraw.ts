import type { Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import type { OttawaBattle } from '../sim/ottawaBattle';
import type { Dozer } from '../vehicle/dozer';
import { worldToScreen } from '../world/iso';
import { headingOffset, drawOrientedIsoBox as box } from './drawIso';
import { placard } from './publicWorks';
import { airSupport, line } from './commandFlight';

const ink = 0x11212b,
  steel = 0x425356,
  mint = 0x80ffdc,
  red = 0xff6347,
  snow = 0xfff5dc,
  dust = 0xc3ac74;
const xy = (p: Point, z: number) => worldToScreen(p.x, p.y, z);
import type { WorksPiece as Piece } from './worksStreet';
import { armor } from './armor';
import { ARMOR } from '../vehicle/armor';
function spark(g: Graphics, p: Point, c: number, r = 6) {
  g.circle(p.x, p.y, r * 2.4)
    .fill({ color: c, alpha: 0.23 })
    .circle(p.x, p.y, r)
    .fill(c)
    .circle(p.x, p.y, r * 0.55)
    .fill(snow);
}
function squad(g: Graphics, p: Point, h: number, z: number, t: number) {
  for (const i of [-1, 1]) {
    const q = headingOffset(p.x, p.y, h, -1.6 + Math.sin(t * 2 + i) * 0.35, i * 1.86);
    const boot = xy(q, z),
      belt = xy(q, z + 0.45),
      head = xy(q, z + 0.96);
    const step = 4 * Math.sin(t * 11 + i);
    g.ellipse(boot.x, boot.y, 8, 4).fill({ color: ink, alpha: 0.6 });
    for (const k of [-1, 1]) line(g, belt, { x: boot.x + k * step, y: boot.y + k * 2 }, ink, 4);
    line(g, belt, head, ink, 12);
    line(g, belt, head, 0x73816a, 8);
    const muzzle = xy(headingOffset(q.x, q.y, h, 0.7, i * 0.25), z + 0.76);
    line(g, { x: belt.x, y: belt.y - 4 }, muzzle, ink, 3);
    g.circle(head.x, head.y + 2, 5).fill(0xe4b783);
    g.ellipse(head.x, head.y - 2, 7.3, 5.5)
      .fill(0x82916e)
      .stroke({ width: 1.5, color: ink });
    line(g, { x: head.x - 6, y: head.y }, { x: head.x + 6, y: head.y }, mint, 2);
  }
}
export function drawOttawa(b: OttawaBattle, d: Dozer, piece: Piece) {
  const t = b.s.w.time;
  for (const post of [...b.batteries, b.gun]) {
    const { x, y, z, p, name } = post;
    const cannon = post === b.gun;
    piece(post, 7, (g) => {
      if (p.broken) {
        for (let i = -1; i < 2; i++) box(g, x + i * 0.89, y + 0.4 * i, i * 1.9, 1.24, 0.52, z, 0.45, steel, ink, ink);
        return;
      }
      const a = cannon ? Math.atan2(d.y - y, d.x - x) : t * 0.85 + x;
      box(g, x, y, 0, 3.68, 2.82, z, 0.94, 0x888c77, steel, ink);
      box(g, x, y, a, 2.8, 2.08, z + 0.94, 1.03, 0x696f57, steel, ink);
      box(g, x, y, a, 2.39, 1.99, z + 1.97, 0.29, 0xbf472f, 0x9c3829, ink);
      for (const i of [-1, 1]) {
        const q = headingOffset(x, y, a, cannon ? 2.15 : 1.38, i * 0.51);
        box(
          g,
          q.x,
          q.y,
          a,
          cannon ? 4.3 : 2.4,
          cannon ? 0.45 : 0.28,
          z + 2.14,
          0.4,
          steel,
          ink,
          ink,
          1,
          false,
          cannon ? 0.26 : 0.54
        );
        const end = headingOffset(x, y, a, cannon ? 4.25 : 2.52, i * 0.51);
        spark(g, xy(end, z + 2.8), red, 3.5);
      }
      const pole = headingOffset(x, y, a, -0.85, 0);
      line(g, xy(pole, z + 2), xy(pole, z + 3.83), ink, 5);
      for (let i = -2; i <= 2; i++) {
        const q = headingOffset(pole.x, pole.y, t * 1.4, i * 0.45, 0);
        box(g, q.x, q.y, t * 1.4, 0.39, 0.21, z + 3.43 + 0.06 * i * i, 0.78, i === 0 ? snow : 0x97ac9e, steel, ink);
      }
      spark(g, xy(pole, z + 4.49), Math.sin(6 * t) > 0 ? red : snow, 5);
      placard(g, x, y, z + 6.2, cannon ? 'GUN ' + b.shield + '/2' : name.toUpperCase(), 0xff9775);
    });
  }
  for (const m of b.units) {
    if (m.lost || m.v.status === 'wreck') continue;
    const v = m.v,
      { x, y, elev: z, heading: h } = v,
      ice = v === b.resurface;
    const c = ice ? 0x72d4ff : m.friendly ? mint : red;
    piece(v, m.heavy || ice ? 0 : .008, (g) => {
      if (m.heavy) {
        armor(g, v, z, h, m.aim, m.friendly ? 'abrams' : 'leopard');
      } else if (ice) {
        box(g, x, y, h, 3.74, 2.28, z + 0.64, 1.41, snow, 0xcd3335, 0xb32e30);
        const blade = headingOffset(x, y, h, -2.48, 0);
        box(g, blade.x, blade.y, h, 0.64, 3.16, z, 0.32, 0x85cde5, steel, ink);
        box(g, x, y, h, 2.1, 2, z + 2.06, 0.4, 0xc8302c, 0xaa2720, ink);
        for (const sign of [-1, 1])
          box(g, x, y, h, sign > 0 ? 0.23 : 1.4, sign > 0 ? 1.4 : 0.23, z + 2.47, 0.02, snow, snow, snow);
        if (!b.river)
          for (let i = 0; i < 12; i++) {
            const u = (t * 1.6 + i * 0.1) % 1;
            const q = xy(headingOffset(x, y, h, -2.6 - u * 2.2, Math.sin(i * 4.2) * 1.48), z + 0.13 + u * 0.41);
            g.circle(q.x, q.y, 2.8).fill({ color: 0xc0f5ff, alpha: 1 - u });
          }
      } else if (m.friendly) {
        squad(g, v, h, z, t);
        box(g, x, y, h, 1.43, 1.48, z + 1.8, 0.26, 0x9b995f, steel, ink);
      }
      if (m.heavy) {
        if (b.s.w.watch || (m.friendly && b.arrival < 3))
          placard(g, x, y, z + 3.18, m.name.toUpperCase(), c);
        return;
      }
      const pole = headingOffset(x, y, h, -1.7, 0.66);
      const top = xy(pole, z + (m.heavy ? 4.09 : 3.35));
      line(g, xy(pole, z + 1.71), top, ink, 2);
      const w = 20 + 3 * Math.sin(t * 6);
      g.poly([top.x, top.y, top.x + w, top.y - 1, top.x + w - 5, top.y + 5, top.x + w, top.y + 11, top.x, top.y + 12])
        .fill(c)
        .stroke({ color: ink, width: 1.6 });
      spark(g, top, c, 3.1);
      if (ice || (m.friendly && b.arrival < 5))
        placard(g, x, y, z + 4.75, ice ? 'BLACK ICE' : m.name.toUpperCase(), c);
    }, m.heavy || ice ? v : undefined);
  }
  for (const a of b.shots)
    piece(a.spot, 2400, (g) => {
      const { from, spot, age, duration } = a,
        u = age / duration;
      if (u >= 1) return;
      const heading = Math.atan2(spot.y-from.y,spot.x-from.x);
      const p = a.heavy ? xy(headingOffset(from.x,from.y,heading,ARMOR.muzzle,0),from.z+ARMOR.axis)
          : xy(from, from.z + 1.97),
        q = xy(spot, spot.z + 0.3);
      const path = (v: number) => ({
        x: p.x + (q.x - p.x) * v,
        y: p.y + (q.y - p.y) * v - Math.sin(v * Math.PI) * (a.heavy ? 138 : 58),
      });
      const c = a.friendly ? mint : red;
      g.ellipse(q.x, q.y, a.heavy ? 96 : 54, a.heavy ? 48 : 27)
        .fill({ color: c, alpha: 0.11 })
        .stroke({ color: c, width: 3 });
      for (let i = 1; i < 9; i++)
        line(g, path(Math.max(0, u - i * 0.028)), path(Math.max(0, u - (i - 1) * 0.028)), c, 7 - i * 0.71, 1 - i * 0.1);
      spark(g, path(u), c);
      if (u < 0.18) spark(g, p, 0xffca51, 12 * (1 - u / 0.18));
    });
  for (const a of b.passes) {
    // Split only a close pair. The opening wave already spans both
    // sides of Parliament, so those pilots retain their actual lanes.
    const partner = a.kind === 'strafe' && b.passes.find(other => other !== a && other.kind === 'strafe' &&
      other.age === a.age && Math.hypot(other.x-a.x, other.y-a.y) < 10);
    const side = partner ? (a.y < partner.y ? -1 : 1) : 0;
    const pass = side ? { ...a, lane: side * 1.42, stagger: -side * 1.71 } : a;
    piece(a, -8, g => airSupport(g, pass, undefined, true, d));
    piece(a, 3200, g => airSupport(g, pass, undefined, false, d));
  }
  if (b.river)
    for (const chamber of b.s.w.town.ottawaLocks?.chambers ?? []) {
      const at = { x: 600, y: chamber.y + 4 };
      piece(at, 6, (g) => {
        for (let i = 0; i < 27; i++) {
          const u = (i / 27 + t * 0.82) % 1,
            q = xy(
              { x: 600 + 1.99 * Math.sin(i * 3.17 + t * 0.4), y: chamber.y + 9 - 22 * u },
              0.16 + chamber.i * 1.51 + chamber.head + 0.4 + Math.sin(u * 3.14) * 1.9
            );
          g.ellipse(q.x, q.y, 9 + u * 14, 4.5 + u * 7).fill({
            color: i % 3 ? 0x9eddf4 : 0xe8ffff,
            alpha: 0.75 * (1 - u),
          });
        }
      });
    }
  const { x, y, z } = b.pad;
  piece(b.pad, 2, (g) => {
    const q = xy(b.pad, z + 0.21),
      c = b.cleared ? mint : dust;
    const progress = b.order.flag;
    g.ellipse(q.x, q.y, 156, 78).fill({ color: c, alpha: 0.1 }).stroke({ color: ink, width: 8, alpha: 0.67 });
    for (let i = 0; i < 40; i++) {
      const at = (a: number) => ({
        x: q.x + 156 * Math.cos((a * Math.PI) / 20),
        y: q.y + 78 * Math.sin((a * Math.PI) / 20),
      });
      line(g, at(i), at(i + 0.83), i < 40 * progress ? snow : c, progress > 0 ? 9 : 5);
    }
    for (const sign of [-1, 1]) {
      const a = headingOffset(x, y, 0, sign * 4.35, 0);
      box(g, a.x, a.y, 0, 0.9, 3, z, 1.13, 0xc2c0b4, 0x7f806e, steel);
      box(g, a.x, a.y, 0, 0.75, 2.5, z + 1.14, 0.15, c, steel, ink);
      spark(g, xy(a, z + 1.5), c, 5 + Math.sin(5 * t) * 2);
    }
  });
  if (b.cleared)
    piece(b.pad, 2000, (g) => {
      const a = xy(b.pad, z + 0.67);
      if (b.order.winching) {
        const p = xy(d, (d.elev ?? 0) + 0.78);
        line(g, p, a, ink, 5);
        line(g, p, a, snow, 2);
      }
      placard(
        g,
        x,
        y,
        z + 5.3,
        b.order.flag ? 'SHELTER ' + Math.floor(b.order.flag * 100) + '%' : b.order.winching ? 'BLADE DOWN' : 'WINCH F',
        mint
      );
    });
}
