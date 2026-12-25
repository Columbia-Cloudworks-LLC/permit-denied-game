import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import { coveredSupport, supportWear } from '../structure/covered';
import { cellPresent, cellWorldBox, type Building, type Cell } from '../structure/types';
import { drawIsoBox, drawWorldPoly } from './drawIso';
import { crackJitter } from './wallCracks';

// Chip through the finish just above the blade, exposing courses of brick.
// Keep the edge and the mortar joints in place as the opening grows.
export function courtSpall(g: Graphics, b: Building, c: Cell, south: boolean, alpha: number) {
  if (c.hp >= c.maxHp || !cellPresent(c) || !coveredSupport(b, c) ||
      !(south ? c.exterior.south && c.gy < b.d - 1 : c.exterior.east && c.gx < b.w - 1)) return false;
  const stage = supportWear(c), cs = b.cellSize;
  const seed = c.gx * 11 + c.gy * 17;
  const radius = .16 + stage * .055;
  // The neighbouring doorway's awning projects over the right half of this
  // bay. Start at the exposed jamb, then widen towards the door.
  const besideEntry = south && b.grid[0][c.gx + 1]?.[c.gy]?.doorS;
  const center = besideEntry ? Math.max(.27, radius) : .44 + .12 * crackJitter(seed, 3);
  const flip = seed % 2 ? 1 : -1;
  function face(color: number, ...points: [number, number][]) {
    drawWorldPoly(g, points.map(([u, z]) => {
      const offset = center + flip * u * radius;
      return { x: b.x + (c.gx + (south ? offset : 1)) * cs, y: b.y + (c.gy + (south ? 1 : offset)) * cs, z };
    }), color, alpha);
  }
  const hi = 1.61 + stage * .13, lo = .93 - stage * .15;
  face(0x312421, [-1, 1.31], [-.8, hi-.18], [-.39, hi-.21], [-.24, hi], [.23, hi-.08],
    [.34, hi-.3], [.76, hi-.24], [.82, 1.13], [1, .91], [.48, .85], [.42, lo], [-.6, lo+.07],
    [-.54, .95], [-.92, .9]);
  face(0xffe1ae, [-1, 1.31], [-.8, hi-.18], [-.39, hi-.21], [-.24, hi], [.23, hi-.08],
    [-.1, hi-.19], [-.18, hi-.37], [-.64, hi-.38], [-.71, 1.18]);
  face(0xc57546, [-.59, 1.01], [-.57, 1.23], [.08, 1.26], [.1, 1.06]);
  face(0xffcf94, [-.59, 1.2], [-.53, 1.29], [.1, 1.31], [.08, 1.24]);
  if (stage >= 2) {
    face(0x9e4c33, [.12, 1.35], [.12, 1.55], [.68, 1.55], [.62, 1.32]);
    face(0x251e21, [-.35, hi-.1], [-.64, hi+.04], [-.47, hi+.08], [-.93, 2.34],
      [-.26, hi+.06], [-.43, hi+.01], [-.1, hi-.15]);
  }
  if (stage >= 3) {
    face(0xf0d3a4, [.48, .85], [.42, lo], [.16, lo+.08], [.21, .78]);
    face(0x1d1b1c, [.26, hi-.16], [.58, hi+.07], [.7, hi+.01], [1, 2.35],
      [.77, hi-.12], [.6, hi-.07], [.34, hi-.31]);
    face(0xbf6f49, [-.57, 1.48], [-.52, 1.76], [-.02, 1.8], [-.02, 1.5]);
  }
  if (stage >= 4) {
    face(0x171716, [-.58, lo+.07], [-.49, 1.46], [.46, 1.32], [.2, .93], [.32, lo]);
    face(0xffd5a2, [.35, hi-.24], [.76, hi-.24], [.82, 1.13], [.55, 1.42], [.6, hi-.4]);
  }
  if (stage >= 5) face(0x171716, [-.52, 1.22], [-.49, 1.79], [.1, 1.81], [.11, 1.58], [.56, 1.52], [.39, 1.09]);
  return true;
}

// The head and foot stay on the socket. Fold the steel between them, with
// a bright torn flange on one side and a recessed web on the other.
export function buckledPost(g: Graphics, b: Building, c: Cell) {
  if (c.hp >= c.maxHp || !cellPresent(c) || !coveredSupport(b, c)) return false;
  const { x, y, w, d } = cellWorldBox(b, c);
  const stage = supportWear(c);
  const bend = (.068 + .108 * stage) * ((c.gx + c.gy) % 2 ? 1 : -1);
  const edge = (u: number, v: number, z: number, shift: number) => ({
    x: x + w * u + shift * bend, y: y + d * v - shift * bend * .5, z,
  });
  function fold(z: number, offset: number, top: number, end: number, left: number, right: number) {
    const a = (u: number, v: number) => edge(u, v, z, offset);
    const t = (u: number, v: number) => edge(u, v, top, end);
    drawWorldPoly(g, [a(1,0), a(1,1), t(1,1), t(1,0)], right);
    drawWorldPoly(g, [a(0,1), a(1,1), t(1,1), t(0,1)], left);
    drawWorldPoly(g, [a(.78,1), a(1,1), t(1,1), t(.78,1)], 0xe0d4ae);
  }
  const kink = 1.5 + .063 * stage;
  // The bent underside stands out against the shaded ceiling even when
  // the blade is still covering the foot of the post.
  fold(0, 0, kink-.3, 1, 0x51433c, 0x978067);
  fold(kink-.3, 1, kink, .79, 0x221d20, 0x44302c);
  fold(kink, .79, kink+.16, 1, 0xffedc2, 0xd89757);
  fold(kink+.16, 1, FLOOR_Z, 0, 0x282f32, 0xe7e1c6);
  drawIsoBox(g, x-.09, y-.09, .5, .5, FLOOR_Z-.14, .14, 0x908e7a, 0x2b2620, 0x4c4844);
  if (stage >= 3) {
    drawWorldPoly(g, [edge(0,1,kink,1), edge(1,1,kink+.16,1), edge(1,1,kink-.22,1.38),
      edge(0,1,kink-.42,1.32)], 0x302927);
    drawWorldPoly(g, [edge(0,1,kink,1), edge(1,1,kink+.16,1), edge(1,1,kink+.03,1.4),
      edge(0,1,kink-.16,1.32)], 0xffca85);
  }
  drawIsoBox(g, x-.09, y-.09, .5, .5, 0, .16, 0x786959, 0x363639, 0x584337);
  return true;
}
