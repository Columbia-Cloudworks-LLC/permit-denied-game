import type { Graphics } from 'pixi.js';
import { STATE_ESTATES } from '../../world/estateRegions';
import { estateTemplate } from '../../world/estateTemplate';
import { centered, overlaps } from '../../world/parcelSpace';
import { pointOnRoad } from '../../world/roads';
import { surfaceAt } from '../../world/terrain';
import type { Town } from '../../world/town';
import { drawOrientedIsoBox, drawWorldPoly } from '../drawIso';
import { villas, type Villa } from './villas';

interface Dock {
  home: Villa;
  x: number;
  y: number;
  dx: number;
  dy: number;
  bank: number;
  marina: boolean;
}

// Inspect the complete rectangle of water needed by the head, boats and
// pilings. Checking at cell centres also catches a single narrow sandbar.
function clearSlip(t: Town, p: Dock) {
  const { cell, ox, oy, cols, rows } = t.surface;
  const r = p.marina ? 9.2 : 4.1,
    end = p.marina ? 12 : 8;
  const bound = centered(
    p.x + (p.dx * (end + 1)) / 2,
    p.y + (p.dy * (end + 1)) / 2,
    p.dx ? end - 1 : r * 2,
    p.dx ? r * 2 : end - 1,
  );
  if (bound.x < ox || bound.y < oy || bound.x + bound.w >= ox + cols * cell || bound.y + bound.d >= oy + rows * cell)
    return false;
  for (let i = Math.floor((bound.x - ox) / cell); i <= (bound.x + bound.w - ox) / cell; i++)
    for (let j = Math.floor((bound.y - oy) / cell); j <= (bound.y + bound.d - oy) / cell; j++)
      if (surfaceAt(t.surface, ox + (i + 0.5) * cell, oy + (j + 0.5) * cell) !== 'water') return false;
  return true;
}

// Each jetty begins at the edge of the owning plot. Only the elevated
// boardwalk spans the solid bank. This never changes terrain or routing.
function access(t: Town, home: Villa, dx: number, dy: number, offset: number, marina: boolean) {
  const l = home.lot;
  const x = l.x + ((dx + 1) * l.w) / 2 - dy * offset,
    y = l.y + ((dy + 1) * l.d) / 2 + dx * offset;
  if (surfaceAt(t.surface, x, y) === 'water') return;
  for (let i = 1; i <= 15; i++) {
    const u = x + i * dx,
      v = y + i * dy;
    if (surfaceAt(t.surface, u, v) !== 'water') continue;
    const dock = { home, x: u, y: v, dx, dy, bank: i, marina };
    if (!clearSlip(t, dock)) return;
    const strip = centered((x + u) / 2, (y + v) / 2, dx ? i : 2, dy ? i : 2);
    if (t.lots.some((a) => a !== l && overlaps(a, strip)) || t.props.some((a) => overlaps(a, strip))) return;
    for (let j = 0; j <= i; j++) if (pointOnRoad(t.network, x + dx * j, y + dy * j)) return;
    return dock;
  }
}

const cache = new WeakMap<Town, Dock[]>();
export function waterfront(t: Town): Dock[] {
  if (t.frozen) return [];
  const template = estateTemplate(t.regionId);
  if (!template) return [];
  const land = STATE_ESTATES[template]?.[0];
  if (template !== 'HI' && !['keys', 'cape', 'lakes', 'river', 'marsh'].includes(land ?? '')) return [];
  const cached = cache.get(t);
  if (cached) return cached;
  const result: Dock[] = [];
  const homes = villas(t);
  for (const village of t.estateApproach?.villages ?? []) {
    const addresses = homes.filter(({ house: b }) => b.y >= village.north - 14 && b.y < village.south + 14);
    for (const marina of [true, false]) {
      const candidates: Dock[] = [];
      for (const home of addresses) {
        if (result.some((d) => d.home === home)) continue;
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ]) {
          for (const offset of [0, -2.8, 2.8]) {
            const dock = access(t, home, dx, dy, offset, marina);
            if (dock) {
              candidates.push(dock);
              break;
            }
          }
        }
      }
      let placed = 0;
      for (const p of candidates.sort((a, b) => a.bank - b.bank)) {
        if (result.some((q) => p.home === q.home || Math.hypot(p.x - q.x, p.y - q.y) < (q.marina ? 26 : 18)))
          continue;
        result.push(p);
        if (++placed >= (marina ? 1 : 5)) break;
      }
    }
  }
  cache.set(t, result);
  return result;
}

const white = 0xfff7df;
export function paintWaterfront(g: Graphics, t: Town) {
  for (const { x, y, dx, dy, bank, marina, home } of waterfront(t)) {
    const heading = Math.atan2(dy, dx);
    const point = (u: number, v: number, z: number) => ({ x: x + u * dx - v * dy, y: y + u * dy + v * dx, z });
    function box(u: number, v: number, w: number, d: number, z: number, h: number, c: number) {
      const q = point(u, v, z);
      drawOrientedIsoBox(g, q.x, q.y, heading, w, d, z, h, c, 0x644732, 0x9b704f);
    }
    function pile(u: number, v: number) {
      box(u, v, 0.27, 0.27, 0, 0.84, 0x9c7456);
      box(u, v, 0.31, 0.31, 0.82, 0.1, white);
    }
    const length = marina ? 11 : 7,
      half = marina ? 1 : 0.69;
    const wood = home.seed % 2 ? 0xc49159 : 0xd2aa75;
    box((length - bank) / 2, 0, length + bank, half * 2, 0.04, 0.26, 0x75523b);
    for (let i = -bank; i < length; i += 0.5) box(i + 0.24, 0, 0.47, half * 2, 0.3, 0.1, i % 3 ? wood : 0xb98859);
    for (let i = length - 2; i >= -bank; i -= 3.5) {
      pile(i, half - 0.08);
      pile(i, 0.08 - half);
    }
    const side = home.seed % 2 ? 1 : -1;
    for (const sign of marina ? [1, -1] : [side]) {
      const span = marina ? 8.85 : 3.8;
      box(length, (sign * span) / 2, 1.42, span, 0.04, 0.27, 0x65503a);
      for (let i = 0.23; i < span; i += 0.48) box(length, sign * i, 1.45, 0.45, 0.31, 0.1, wood);
      for (const i of [0, span - 0.14]) pile(length, sign * i);
      if (!marina && home.seed % 4 === 0) continue;
      // The public landing has transverse berths. A private runabout
      // lies alongside the planks, with a canvas top and teak stern.
      const size = marina ? 1 : 0.64;
      const centre = marina ? 8.25 : 3.79,
        out = sign * (marina ? 5.08 : 2.38);
      const local = (a: number, b: number, z: number) =>
        marina ? point(centre + a, out + sign * b, z) : point(centre + size * b, out + size * a, z);
      function hull(w: number, d: number, z: number, c: number) {
        drawWorldPoly(
          g,
          [
            [-w, -d],
            [w, -d],
            [w, d * 0.45],
            [w * 0.57, d * 0.84],
            [0, d],
            [-w * 0.57, d * 0.84],
            [-w, d * 0.45],
          ].map(([a, b]) => local(a, b, z)),
          c,
        );
      }
      hull(1.46, 3.49, 0.05, 0x234956);
      hull(1.38, 3.4, 0.35, white);
      hull(1.13, 3.1, 0.38, 0xc8905f);
      const cabin = (w: number, d: number, z: number, h: number, c: number) =>
        box(centre, out, size * (marina ? w : d), size * (marina ? d : w), z, h, c);
      cabin(2.18, 3.25, 0.38, 0.1, white);
      cabin(1.97, 2.86, 0.48, 0.52 * size, 0x224f62);
      drawWorldPoly(
        g,
        [local(-0.86, 1.39, 0.46), local(0.86, 1.39, 0.46), local(0.81, 2.02, 0.39), local(-0.81, 2.02, 0.39)],
        0x91baba,
      );
      drawWorldPoly(
        g,
        [local(-1, -2.48, 0.44), local(1, -2.48, 0.44), local(1, -2.07, 0.44), local(-1, -2.07, 0.44)],
        white,
      );
      cabin(2.13, 2.62, 0.48 + 0.52 * size, 0.11, marina ? white : home.seed % 2 ? 0xf6e5c7 : 0x46889b);
    }
  }
}
