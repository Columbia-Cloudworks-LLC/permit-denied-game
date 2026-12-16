import { Graphics, type Container } from "pixi.js";
import type { FieldFeature } from "../../world/terrainFeatures";
import { drawGroundPoly, drawWorldPoly } from "../drawIso";
import { shade } from "../palette";

// One cached surface per bed. A track presses the stem flat. A blade
// removes it, exposing cut stalks and the moist soil below.
export function bed(root: Container, f: FieldFeature, snow: boolean, autumn: boolean) {
  const g = root.addChild(new Graphics());
  let version = -1;
  return () => {
    const v = f.churnRevision ?? 0;
    if (v === version) return;
    version = v;
    g.clear();
    const c = f.cell;
    if (f.state === "tilled") {
      // Past the planted strips the same swath becomes two compacted
      // tread lines or a blade-wide scrape across the turning lane.
      for (let i = 0; i < f.churn.length; i++) {
        const cut = f.churn[i];
        if (!cut) continue;
        const x = f.x + (i % f.cols) * c,
          y = f.y + Math.floor(i / f.cols) * c;
        drawGroundPoly(g, x, y, c, c, cut === 2 ? 0x614226 : 0x493622, 0.49);
        drawGroundPoly(g, x + 0.02, y + 0.07, c - 0.06, 0.084, cut === 2 ? 0xbc9359 : 0x3c2e22, 0.47);
      }
      return;
    }
    drawGroundPoly(g, f.x, f.y, f.w, f.d, snow ? 0xcbc8bb : 0x634329);
    for (let i = 0; i < f.cols; i += 2) {
      const x = f.x + i * c;
      drawGroundPoly(g, x + 0.08, f.y, c * 1.42, f.d, snow ? 0xebece6 : 0x86613c);
      drawGroundPoly(g, x + 0.18, f.y, c * 0.46, f.d, snow ? 0xd1d3cc : 0x4e361e, 0.7);
    }
    for (let j = 0; j < f.rows; j++)
      for (let i = 0; i < f.cols; i++) {
        const x = f.x + (i + 0.5) * c,
          y = f.y + (j + 0.5) * c,
          idx = j * f.cols + i;
        const mark = f.churn[idx],
          seed = (i * 31 + j * 13 + idx * 71) % 23;
        const leaf = snow ? 0xb2a275 : autumn ? 0xada139 : f.crop === "corn" ? 0x88a734 : 0x51973c;
        const h = (f.crop === "corn" ? 1.02 : 0.53) * (0.83 + seed * 0.016);
        if (mark) {
          drawGroundPoly(g, x - c / 2, y - c / 2, c, c, mark === 2 ? 0x412e1d : 0x674329, 0.85);
          for (let k = 0; k < 3; k++)
            drawGroundPoly(
              g,
              x - 0.2 + k * 0.115,
              y - 0.14 + (seed % 4) * 0.034,
              0.072,
              mark === 1 ? 0.31 : 0.083,
              k ? leaf : 0xd4a84c,
            );
        } else if (i % 2 === 0 && !snow) {
          drawGroundPoly(g, x - 0.24, y - 0.05, 0.55, 0.23, 0x232210, 0.54);
          const at = (dx: number, dy: number, z: number) => ({ x: x + dx + 0.19, y: y + dy, z: z * h });
          for (const side of [-1, 1]) {
            drawWorldPoly(
              g,
              [at(0, 0, 0), at(side * 0.38, -0.17, 0.7), at(side * 0.11, 0.145, 0.54), at(0, 0.05, 0)],
              shade(leaf, side === 1 ? 0.87 : 1.25),
            );
            drawWorldPoly(
              g,
              [at(0, 0.03, 0), at(-0.08, side * 0.16, 0.64), at(0.035, side * 0.21, 1), at(0.05, 0, 0.08)],
              shade(leaf, 0.8 + seed * 0.025),
            );
          }
          if (seed % 3 === 1)
            drawWorldPoly(
              g,
              [at(0, 0.1, 0.55), at(0.08, 0.1, 1.15), at(0.16, 0.1, 0.71), at(0.07, 0.11, 0.42)],
              f.crop === "corn" ? 0xf2c94b : 0xe4762b,
            );
        }
      }
  };
}
