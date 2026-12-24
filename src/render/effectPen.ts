import type { Graphics } from 'pixi.js';
import { OverviewMesh } from './overviewMesh';
import type { FaceGraphics } from './solidFace';

// Dedicated effect passes own one stream. Depth-sorted effects can also
// write into the current world stream via FaceGraphics.
export type EffectPen = Graphics | OverviewMesh;
function target(g: EffectPen) {
  return g instanceof OverviewMesh ? g : (g as FaceGraphics).overviewFaces;
}

export function stroke(
  g: EffectPen,
  x: number,
  y: number,
  u: number,
  v: number,
  width: number,
  color: number,
  alpha: number,
  round = false,
) {
  const fast = target(g);
  if (fast) fast.segment(x, y, u, v, width, color, alpha, round);
  else
    (g as Graphics)
      .moveTo(x, y)
      .lineTo(u, v)
      .stroke({ width, color, alpha, cap: round ? 'round' : 'butt' });
}

export function disc(g: EffectPen, x: number, y: number, rx: number, ry: number, color: number, alpha: number) {
  const fast = target(g);
  if (fast) fast.ellipse(x, y, rx, ry, color, alpha);
  else (g as Graphics).ellipse(x, y, rx, ry).fill({ color, alpha });
}

export function flake(g: EffectPen, points: number[], color: number, alpha: number) {
  const fast = target(g);
  if (fast) fast.polygon(points, color, alpha);
  else (g as Graphics).poly(points).fill({ color, alpha });
}
