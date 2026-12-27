import type { Graphics } from 'pixi.js';
import { drawTopCap, drawWorldPoly } from '../../render/drawIso';
import { box, lettering } from '../../render/uraniumSigns';
import type { Prop } from '../../structure/types';
import { spawnAsset } from '../catalog';
import { depthKey } from '../iso';
import type { Town } from '../town';
import type { DecorPiece } from '../../render/cityDecor';

export type Painter = NonNullable<Prop['drawSiteProp']>;
export const steel = 0x465966,
  silver = 0xaebfc3,
  cream = 0xfff2ca,
  paint = 0xf4b43d;
export const supply = 0x0784c6,
  hot = 0xdf5237;

export function sign(text: string, color: number, width: number): Painter {
  return (g, p) => {
    const { x, y, elev: z } = p,
      unit = Math.min(0.24, (width - 0.6) / (4 * text.length - 1));
    for (const u of [0.55, width - 0.7]) box(g, x + u, y, z, 0.15, 0.18, 2.3, steel);
    box(g, x, y, z + 1.13, width, 0.29, 1.95, steel);
    box(g, x + 0.08, y + 0.3, z + 1.2, width - 0.16, 0.04, 1.82, color);
    box(g, x, y, z + 3.08, width, 0.38, 0.13, cream);
    lettering(g, x + (width - (4 * text.length - 1) * unit) / 2, y + 0.36, z + 2.11 - 3.63 * unit, text, unit, cream);
  };
}

export const fence: Painter = (g, p) => {
  const horizontal = p.w > p.d;
  const rail = (u: number, z: number, w: number, h: number, c: number) =>
    box(
      g,
      p.x + (horizontal ? u : 0),
      p.y + (horizontal ? 0 : u),
      p.elev + z,
      horizontal ? w : 0.12,
      horizontal ? 0.12 : w,
      h,
      c,
    );
  const length = horizontal ? p.w : p.d;
  rail(0, 0, length, 0.37, 0x8d968f);
  for (let i = 0; i < 12; i++) rail((i * length) / 12, 0.36, 0.061, 1.1, steel);
  rail(0, 0.31, 0.14, 1.46, steel);
  rail(0, 1.36, length, 0.12, silver);
  rail(0, 1.61, length, 0.05, steel);
};

export function stand(town: Town, id: string, x: number, y: number, w?: number, d?: number, draw?: Painter) {
  const p = spawnAsset(id, x, y, 0, 0, w && d ? { w, d } : undefined);
  p.x -= p.w / 2;
  p.y -= p.d / 2;
  p.drawSiteProp = draw;
  town.props.push(p);
  return p;
}

export function board(town: Town, x: number, y: number, w: number, text: string, color = 0x165562) {
  const p = stand(town, 'billboard', x, y, w, 0.4, sign(text, color, w));
  p.fragmentColor = color;
  // Sort a full-width panel at the near post, so the host wall cannot cut through the lettering.
  p.siteFront = p.x + p.w + p.y + p.d;
  p.parcelAligned = true;
  return p;
}

export function piece(
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  run: (g: Graphics) => void,
  depth = depthKey(x + w, y + d, h),
): DecorPiece {
  return { x, y, w, d, h, cmd: { depth, run } };
}

/** Draw on the ground or on the face nearest the street. */
export function slab(g: Graphics, x: number, y: number, w: number, d: number, color: number, z = 0.025) {
  drawTopCap(g, x, y, w, d, z, color);
}

export function pavement(g: Graphics, path: number[][], color: number, z = 0.025, alpha = 1) {
  drawWorldPoly(
    g,
    path.map(([x, y]) => ({ x, y, z })),
    color,
    alpha,
  );
}

export function stripe(g: Graphics, x: number, y: number, u: number, v: number, width: number, color: number, z = 0.04) {
  const length = Math.hypot(u - x, v - y) || 1,
    dx = ((y - v) * width) / length,
    dy = ((u - x) * width) / length;
  pavement(
    g,
    [
      [x, y],
      [u, v],
      [u + dx, v + dy],
      [x + dx, y + dy],
    ],
    color,
    z,
  );
}

export function label(g: Graphics, x: number, y: number, z: number, w: number, text: string, color = cream, cap = 0.24) {
  const unit = Math.min(cap, (w - 0.28) / (4 * text.length - 1));
  lettering(g, x + (w - (4 * text.length - 1) * unit) / 2, y, z - 3.625 * unit, text, unit, color);
}
