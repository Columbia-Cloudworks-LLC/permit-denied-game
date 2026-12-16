import { FLOOR_Z } from "../../game/constants";
import type { Building } from "../../structure/types";
import { depthKey } from "../../world/iso";
import type { InteriorCmd, LocalFade } from "../interiorDraw";
import { DetailPen } from "../facadeDetails";
import { shade } from "../palette";
import { address } from "../homeStyles";
import { oak, iron, straw } from "./style";

// Paint each plank bay at its own column depth. The middle two columns are
// always open. A deck can still be standing well after the roof has peeled.
export function loft(b: Building, cmds: InteriorCmd[], fade: LocalFade, reveal: boolean) {
  const cs = b.cellSize;
  for (const t of b.loft!) {
    if (t.state === "gone") continue;
    const y = b.y + t.gy * cs;
    const drop = t.fallT * t.fallT;
    const z = FLOOR_Z * (1 - drop) + 0.025;
    for (let i = -1; i <= 1; i++) {
      const u = t.gx + i,
        x = b.x + u * cs;
      const alpha = fade("loft:" + u + ":" + t.gy, x, y, cs, cs, z - 0.18, z + 0.7);
      const depth = depthKey(x + cs * 0.74, y + cs * 0.74, z);
      const salt = address(b, 73 * u + 11 * t.gy);
      const sag = (t.gx === 1 ? 1 : -1) * (drop * (1 - drop) * 0.69 + (t.strain ?? 0) * 0.22);
      const point = (s: number, h: number, d = 0) => ({
        x: x + s * cs,
        y: y + d * cs,
        z: z + h - sag * (i + s - 0.5),
      });
      cmds.push({
        kind: "floor",
        floor: 1,
        depth,
        paintAlpha: alpha,
        run(g) {
          const p = new DetailPen(g, point, alpha, 1);
          p.box(0, 0.81, -0.18, 1, 0.15, 0.15, 0x61432e);
          p.box(0, 0, -0.08, 1, 1, 0.093, 0x60391f);
          for (let k = 0; k < 4; k++) {
            p.box(
              0,
              k * 0.25,
              0.012,
              0.993,
              0.234,
              0.046,
              shade(oak, 0.84 + salt * 0.15 + (k % 3) * 0.045),
            );
            if (reveal) p.box(0.1, 0.065 + k * 0.25, 0.057, 0.026, 0.029, 0.01, iron);
          }
          if (u === 2 || u === 5) {
            const edge = u === 2 ? 0.91 : 0;
            p.box(edge, 0, -0.15, 0.09, 1, 0.22, 0x59301c);
            if (t.gy % 3 !== 0) {
              p.box(edge, 0.03, 0.06, 0.068, 0.088, 0.46, oak);
              for (const h of [0.27, 0.49]) p.box(edge, 0, h, 0.068, 1, 0.055, 0xa16d3f);
            }
          }
        },
      });
      if (i !== 0 || t.state !== "intact" || !(t.gy % 3)) continue;
      cmds.push({
        kind: "fixture",
        floor: 1,
        depth: depth + 0.1,
        paintAlpha: alpha,
        run(g) {
          const p = new DetailPen(g, point, alpha, 1);
          for (let l = 0; l < (salt > 0.46 ? 2 : 1); l++) {
            const h = 0.058 + 0.44 * l;
            p.box(0.01, 0.065, h, 0.98, 0.85, 0.44, shade(straw, 0.9 + 0.15 * salt));
            for (let k = 0; k < 5; k++)
              p.rect(0.04, h + 0.033 + k * 0.079, 0.9, 0.022, k % 2 ? 0xcc8d32 : 0xe9b750, 0.921);
            for (const x of [0.2, 0.76]) p.box(x, 0.057, h, 0.039, 0.87, 0.446, 0x805631);
          }
        },
      });
    }
  }
}
