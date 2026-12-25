import type { Graphics } from "pixi.js";
import { worldToScreen } from "../world/iso";
import { drawFaceWindow } from "./drawIso";
import { PAL } from "./palette";

/** Stable 0..1 jitter for a crack vertex, so cached facades redraw the same fracture. */
export const crackJitter = (seed: number, i: number) => {
  const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * A stressed wall shows a fracture per cell: a jagged run from an upper impact point
 * down the face, with one branch, over a darker spall where the blow landed.
 */
export function drawFaceCracks(
  g: Graphics, cells: number, seed: number,
  x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, alpha: number,
): void {
  const at = (u: number, v: number) => worldToScreen(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * v);
  for (let cell = 0; cell < cells; cell++) {
    const s = seed + cell * 13, left = cell / cells, span = 1 / cells;
    const u0 = left + span * (0.3 + crackJitter(s, 0) * 0.4), v0 = 0.62 + crackJitter(s, 1) * 0.22;
    drawFaceWindow(g, x0, y0, x1, y1, z0, z1, u0 - span * 0.07, u0 + span * 0.07, v0 - 0.06, v0 + 0.06, PAL.crack, alpha * 0.3);
    const run = [at(u0, v0)];
    for (let i = 1; i <= 4; i++) run.push(at(u0 + (crackJitter(s, i + 1) - 0.5) * span * 0.34, v0 - i * (v0 - 0.08) / 4));
    g.poly(run.flatMap(p => [p.x, p.y]), false);
    const fork = run[2]!, tip = at(u0 + (crackJitter(s, 7) > 0.5 ? 1 : -1) * span * 0.28, v0 * 0.62 + 0.12);
    g.moveTo(fork.x, fork.y).lineTo(tip.x, tip.y);
    g.stroke({ color: PAL.crack, width: 1.3, alpha: alpha * 0.8, join: "miter" });
  }
}
