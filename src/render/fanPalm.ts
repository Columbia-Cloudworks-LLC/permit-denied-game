import type { Graphics } from 'pixi.js';
import type { Prop } from '../structure/types';
import { treeTilt } from '../sim/trees';
import { drawWorldPoly } from './drawIso';

/** A skirt of folded leaves on the boulevard palm. Rotate every vertex
 * about the same root as the catalog trunk and its eventual log. */
export function fanPalm(g: Graphics, p: Prop) {
  const h = p.assetId === 'sabal-palm' ? 3.36 : 2.96;
  const cx = p.x + p.w / 2, cy = p.y + p.d / 2;
  const tilt = treeTilt(p), c = Math.cos(tilt), s = Math.sin(tilt);
  const dx = p.tree?.dirX ?? 1, dy = p.tree?.dirY ?? 0;
  const point = (x: number, y: number, z: number) => {
    const along = x * dx + y * dy, delta = along * (c - 1) + z * s;
    return { x: cx + x + dx * delta, y: cy + y + dy * delta, z: p.elev + Math.max(0, z * c - along * s) };
  };
  palmCrown(g, point, h, Math.sin(cx * 83 + cy * 23), 1);
}

export function palmCrown(
  g: Graphics,
  point: (x: number, y: number, z: number) => { x: number; y: number; z: number },
  h: number, phase: number, alpha: number,
) {
  // Paired trunk facets taper below the crown.
  for (const side of [-1, 1]) {
    const stem = (r: number, z: number) => point(side * r, -side * r, z);
    drawWorldPoly(g, [point(0, 0, 0), stem(.115, 0), stem(.058, h), point(0, 0, h)],
      side === 1 ? 0xa97643 : 0x5c3829, alpha);
  }
  for (let i = 0; i < 11; i++) {
    const a = phase + i * 2.4, reach = i < 7 ? 1.16 + Math.sin(a * 3) * .18 : .73;
    const frond = (r: number, w: number, rise: number) =>
      point(r * reach * Math.cos(a) - w * Math.sin(a), r * reach * Math.sin(a) + w * Math.cos(a), h + rise);
    const root = frond(0, 0, -.15), ridge = frond(.57, 0, .31), tip = frond(1, 0, i < 7 ? -.38 : .47);
    drawWorldPoly(g, [root, frond(.61, -.19, .04), tip, ridge], i < 7 ? 0x30532c : 0x55763a, alpha);
    drawWorldPoly(g, [root, ridge, tip, frond(.61, .2, .05)], i < 7 ? 0x618837 : 0x99ac49, alpha);
  }
}
