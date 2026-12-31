import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import { vehicleDefinition } from '../vehicle/definitions';
import { drawOrientedGround as ground, drawOrientedIsoBox as box, headingOffset } from './drawIso';
import { placard } from './publicWorks';
import { moves } from '../sim/countyRoster';
import { signs, type Paint } from '../sim/countyStrips';
import { films, gloss } from './roadFilm';
import type { CountyWorks } from '../game/countyWorks';
import type { Point } from '../game/worksSites';
import type { Dozer } from '../vehicle/dozer';

type Piece = (at: Point, shift: number, run: (g: Graphics) => void) => void;
const ink = 0x192428,
  white = 0xfff3cf,
  red = 0xff634b;
const pos = (p: Paint, x: number, y: number) => headingOffset(p.x, p.y, p.angle, x, y);
function stripe(g: Graphics, p: Paint, x: number, y: number, l: number, b: number, c: number, a: number) {
  const q = pos(p, x, y);
  ground(g, q.x, q.y, p.angle, l, b, c, a, p.z + 0.055);
}
function scope(g: Graphics, p: Paint, t: number) {
  const c = moves[p.move].color;
  const x = p.depth / 2,
    y = p.width / 2;
  stripe(g, p, 0, 0, p.depth, p.width, c, 0.13 + 0.08 * (1 - t));
  for (const i of [-1, 1]) {
    stripe(g, p, x * i, 0, 0.09, 2 * y, c, 0.83);
    stripe(g, p, 0, y * i, 2 * x, 0.09, c, 0.83);
    stripe(g, p, x * t * i, 0, 0.18, y * 1.9, white, 0.9);
    for (const j of [-1, 1]) {
      stripe(g, p, (x - 0.27) * i, y * j, 0.76, 0.24, c, 1);
      stripe(g, p, x * i, (y - 0.24) * j, 0.26, 0.75, c, 1);
    }
  }
  for (let i = -3; i <= 3; i++) stripe(g, p, 0, (i * p.width) / 7, 0.4, 0.11, c, 1);
}
export function drawDetail(w: CountyWorks, d: Dozer, piece: Piece) {
  const a = w.detail;
  if (!a) return;
  const blink = Math.floor(w.time * 5) % 2;
  const v = a.lead ?? a.standby;
  const aim = a.lock ?? a.charge;
  if (a.tag && a.tagLive) {
    const l = a.tag.load;
    piece(l, 4, (g) => {
      box(g, l.x, l.y, l.heading, 0.37, 1.52, l.elev + 0.1, 0.53, 0xffaf2f, 0x9e3019, red);
      placard(g, l.x, l.y, l.elev + 2.8, 'BOOT', red);
    });
  }
  if (v && v.status === 'operational') {
    const def = vehicleDefinition(v.definitionId),
      z = v.elev + def.height * v.scale;
    const c = a.disabled ? 0x91c9b8 : a.lead ? moves[a.threat].color : 0xe6b85f;
    const h = v.heading;
    piece(v, 4, (g) => {
      const plate = headingOffset(v.x, v.y, h, -def.length * 0.12, 0);
      const m = a.threat;
      box(g, plate.x, plate.y, h, 1.12, 1.19, z - 0.1, 0.21, ink, 0x475458, ink);
      for (const i of [-1, 1]) {
        const bulb = headingOffset(plate.x, plate.y, h, 0.24, 0.4 * i);
        const col = i === 1 ? red : 0x6cdaff;
        box(g, bulb.x, bulb.y, h, 0.31, 0.31, z + 0.11, 0.19, white, col, col);
        if (a.lead && !a.disabled && blink === (i + 1) / 2) {
          const p = worldToScreen(bulb.x, bulb.y, z + 0.27);
          g.circle(p.x, p.y, 13)
            .fill({ color: col, alpha: 0.19 })
            .circle(p.x, p.y, 5)
            .fill(col)
            .circle(p.x, p.y, 2.5)
            .fill(white);
        }
      }
      const angle = aim?.angle ?? v.heading;
      if (m === 'camera' || m === 'hook') {
        box(g, plate.x, plate.y, h, 0.14, 0.14, z + 0.1, 0.63, white, ink, ink);
        const head = headingOffset(plate.x, plate.y, angle, 0.23, 0);
        box(g, head.x, head.y, angle, 0.82, 0.31, z + 0.62, 0.27, c, 0x552227, ink);
        const lens = headingOffset(head.x, head.y, angle, 0.45, 0);
        box(g, lens.x, lens.y, angle, 0.11, 0.33, z + 0.63, 0.21, white, c, c);
      } else if (signs(m)) {
        box(g, plate.x, plate.y, h, 0.19, 1.4, z + 0.26, 0.8, white, 0xc5391f, 0xc5391f);
        box(g, plate.x, plate.y, h, 0.2, 1.18, z + 0.58, 0.17, white, white, white);
      } else {
        for (const j of [-1, 0, 1]) {
          const q = headingOffset(v.x, v.y, h, -def.length * 0.32, j * 0.39);
          box(g, q.x, q.y, h, 0.72, 0.33, z - 0.16, 0.49, c, 0x46585a, ink);
        }
      }
      if (a.lead) {
        const alert = a.disabled ? 'STUN' : a.charge ? 'RUN' : a.tether ? 'REPO' : a.lock ? 'LOCK' : '';
        if (alert) placard(g,v.x,v.y,z+2.2,alert,c);
        else {
          // Quiet patrols show their tier on the light bar. Only an active
          // pursuit or countermeasure warrants a floating callout.
          const n=Math.min(7,w.tier);
          for (let i=0;i<n;i++) {
            const badge=headingOffset(plate.x,plate.y,h,-.36,(i-(n-1)/2)*.152);
            box(g,badge.x,badge.y,h,.19,.098,z+.12,.06,c,ink,ink);
          }
        }
      }
    });
    if (aim) {
      const distance = Math.hypot(aim.x - v.x, aim.y - v.y);
      const angle = Math.atan2(aim.y - v.y, aim.x - v.x);
      piece(aim, -7, (g) => {
        if (aim.move === 'rush') {
          const p = headingOffset(v.x, v.y, aim.angle, 8, 0);
          ground(g, p.x, p.y, aim.angle, 16, 3, c, 0.29, aim.z + 0.04);
          for (const i of [-1, 1]) {
            const q = headingOffset(p.x, p.y, aim.angle, 0, i * 1.5);
            ground(g, q.x, q.y, aim.angle, 16, 0.14, c, 0.94, aim.z + 0.06);
          }
        } else scope(g, aim, aim.left / aim.duration);
        for (let i = 1; i < distance - 1.3; i += 0.72) {
          const q = headingOffset(v.x, v.y, angle, i + ((w.time * 2) % 0.72), 0);
          ground(g, q.x, q.y, angle, 0.43, 0.12, c, 0.9, aim.z + 0.065);
        }
      });
      piece(aim, 9, (g) => {
        const p = worldToScreen(aim.x, aim.y, aim.z + 1.4);
        const k = aim.left / aim.duration;
        g.arc(p.x, p.y, 32, Math.PI * -0.5, Math.PI * (2 * k - 0.5)).stroke({ width: 5, color: ink, alpha: 0.8 });
        g.arc(p.x, p.y, 32, Math.PI * -0.5, Math.PI * (2 * k - 0.5)).stroke({ width: 3, color: c });
        const lamp = worldToScreen(v.x, v.y, z + 0.76);
        if (aim.move === 'camera' || aim.move === 'hook') {
          g.moveTo(lamp.x, lamp.y).lineTo(p.x, p.y).stroke({ width: 2, color: c, alpha: 0.85 });
        }
      });
    }
    if (a.tether > 0)
      piece(d, 8, (g) => {
        const p = worldToScreen(d.x, d.y, (d.elev ?? 0) + 0.75),
          q = worldToScreen(v.x, v.y, z + 0.46);
        for (const width of [6, 2.5])
          g.moveTo(p.x, p.y)
            .lineTo(q.x, q.y)
            .stroke({ width, color: width === 6 ? ink : red });
        for (let i = 0; i <= 14; i += 2)
          g.circle(p.x + ((q.x - p.x) * i) / 14, p.y + ((q.y - p.y) * i) / 14, 2).fill(white);
      });
  }
  const pinned = a.pinned;
  if (pinned) piece(pinned, 6, (g) => placard(g, pinned.x, pinned.y, pinned.elev + 3.4, 'HELD', 0x91dace));
  for (const film of films(a.terrain.live)) piece(film, -film.depth - 2, (g) => gloss(g, film, w.time));
  for (const p of a.terrain.live) {
    if (!signs(p.move)) continue;
    for (let i = -3; i <= 3; i++) {
      if (!(p.mask & (1 << (i + 3)))) continue;
      const y = (i * p.width) / 7,
        at = pos(p, 0, y);
      piece(at, 0.5, (g) => {
        const x = at.x,
          b = at.y,
          h = p.angle,
          z = p.z + 0.04;
        if (p.move === 'cones') {
          box(g, x, b, h, 0.68, 0.68, z, 0.1, ink, ink, ink);
          for (let l = 0; l < 4; l++) {
            const r = 0.53 - 0.115 * l,
              c = l === 2 ? white : 0xff721d;
            box(g, x, b, h, r, r, z + 0.1 + l * 0.21, 0.21, c, c, l === 2 ? white : 0xc44315);
          }
        } else {
          for (const side of [-1, 1]) {
            const q = pos(p, 0, y + side * 0.4);
            box(g, q.x, q.y, h, 0.45, 0.11, z, 0.84, white, ink, ink);
          }
          box(g, x, b, h, 0.17, 1.11, z + 0.6, 0.42, white, 0xde4720, 0xb3321d);
          box(g, x, b, h, 0.18, 0.62, z + 0.75, 0.13, white, white, white);
        }
      });
    }
  }
}
