import type { Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import { worldToScreen } from '../world/iso';
import { drawOrientedIsoBox as box, drawOrientedGround as band, headingOffset } from './drawIso';

const ink = 0x263039,
  steel = 0x536772,
  cream = 0xffefd4,
  oak = 0xb67d42,
  red = 0xbb4031;

export function gateSection(
  g: Graphics,
  origin: Point,
  h: number,
  z: number,
  i: number,
  t: number,
  canada: boolean,
  broken: boolean
) {
  const at = (x: number, y: number) => headingOffset(origin.x, origin.y, h, x, y);
  const pt = (x: number, y: number, v: number) => {
    const p = at(x, y);
    const q = worldToScreen(p.x, p.y, z + v);
    return [q.x, q.y];
  };
  const post = (x: number, y: number, v: number, w: number, d: number, r: number, c: number, face = steel) => {
    const q = at(x, y);
    box(g, q.x, q.y, h, w, d, z + v, r, c, face, ink);
  };
  if (broken) {
    for (let k = 0; k < 4; k++) {
      const a = i * 3.88 + k * 5.69;
      const p = at(Math.sin(a) * 0.79, Math.cos(a) * 0.58);
      const l = 0.37 + 0.55 * Math.sin(a) ** 2;
      band(g, p.x, p.y, h + a, l + 0.13, 0.29, ink, 0.29, z + 0.013);
      box(g, p.x, p.y, h + a, l, 0.15, z + 0.03, 0.09, k ? oak : red, k ? 0x71472d : steel, ink);
    }
    return;
  }
  band(g, origin.x, origin.y, h, 1.35, 1.47, ink, 0.3, z + 0.014);
  const near = Math.cos(h) + Math.sin(h) > 0 ? 1 : -1;
  if (canada) {
    // Treated timber sits in steel shoes. The two slopes rise from
    // opposite ends at the same elevation and meet at the hinge.
    for (const side of [-1, 1]) {
      post(side * 0.65, 0, 0, 0.38, 0.42, 0.15, steel);
      const a = at(0, side * 0.073);
      box(g, a.x, a.y, h, 1.52, 0.146, z + 0.68, 0.21, 0xce975c, 0x905932, 0x613f29, 1, false, 0.78 * side);
    }
    post(0, 0, 0.68, 0.34, 0.37, 0.23, steel);
    post(near * 0.26, 0, 0.62, 0.16, 1.454, 0.47, cream, red);
    const x = near * 0.347;
    for (let j = 0; j < 3; j++) {
      const y = j * 0.48 - 0.72;
      g.poly([...pt(x, y, 0.63), ...pt(x, y + 0.22, 0.63), ...pt(x, y + 0.46, 1.066), ...pt(x, y + 0.24, 1.066)]).fill(
        cream
      );
    }
    g.poly([...pt(x, -0.11, 0.64), ...pt(x, 0.11, 0.64), ...pt(x, 0.11, 1.08), ...pt(x, -0.11, 1.08)]).fill(steel);
    const [a, b] = pt(x, 0, 0.87);
    g.circle(a, b, 1.86)
      .fill(ink)
      .circle(a, b - 0.31, 0.94)
      .fill(cream);
  } else {
    post(0, 0, 0, 0.77, 1, 1.03, oak, 0x754b2b);
    post(0, 0, 1.03, 1, 1.23, 0.13, 0xd4ad71, oak);
    post(-0.09, 0, 1.16, 0.48, 0.69, 0.052, cream, cream);
    post(near * 0.44, 0, 0.06, 0.14, 0.95, 1.04, steel, 0x3a5770);
    for (const y of [-0.37, 0, 0.37]) post(near * 0.53, y, 0.59, 0.044, 0.11, 0.31, cream, cream);
  }
  if (Math.abs(i) === 1) return;
  post(0, 0, 1.16, 0.09, 0.09, 0.37, ink);
  post(0, 0, 1.51, 0.24, 0.24, 0.09, steel);
  const [x, y] = pt(0, 0, 1.74);
  const color = Math.sin(8 * t + i) > 0 ? 0xff6932 : 0xffb72d;
  g.circle(x, y, 7.5)
    .fill({ color, alpha: 0.27 })
    .circle(x, y, 3.6)
    .fill(color)
    .circle(x, y - 1, 1.6)
    .fill(cream);
}
