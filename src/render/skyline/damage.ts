import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellPresent, cellWorldBox, type Building, type Cell } from "../../structure/types";
import type { CoreFloorRect } from "../coreCollapseDraw";
import { DetailPen as Pen } from "../facadeDetails";
import { drawTopCap } from "../drawIso";
import { address } from "../homeStyles";
import { wallLight } from "../lighting";
import { shade } from "../palette";
import { steel, ink, graphite } from "../offices/style";
import { style, needle, plaza, deco, wave, crown, pair, union } from "./style";
import { truss } from "./curtain";
import { projection } from "./windows";

// The only interior piers with collision are the core's real supports.
// Keep the boot and head within their original collision boxes.
export function support(g: Graphics, b: Building, c: Cell, a: number) {
  if (!cellPresent(c) || !c.coreSupport) return;
  const box = cellWorldBox(b, c),
    t = style(b);
  const p = new Pen(g, (x, z, y = 0) => ({ x: box.x + x * box.w, y: box.y + y * box.d, z }), a, 1);
  const cracked = c.state !== "intact";
  p.box(0, 0, 0.016, 1, 1, 0.404, graphite);
  p.box(0.054, 0.054, 0.42, 0.892, 0.892, 1.699, cracked ? steel : t.frame);
  p.box(0, 0, 2.101, 1, 1, 0.241, t.face);
  p.rect(0.061, 0.429, 0.875, 0.152, t.lobby, 0.95);
  if (cracked) {
    p.poly(
      [
        [0.072, 0.661],
        [0.445, 1.451],
        [0.314, 1.663],
        [0.879, 2.118],
        [0.528, 1.586],
        [0.592, 1.368],
      ],
      ink,
      0.961,
    );
    p.rect(0.26, 0.512, 0.056, 1.317, 0x965839, 0.97);
  } else
    for (let j = 0; j < 3; j++) p.rect(0.183 + j * 0.238, 0.612, 0.067, 1.388, shade(t.frame, 0.51), 0.95);
}

// During a core drop, all original wall cells have already detached.
// Draw only remnants on the descending floor, clipped at the pile plane.
export function shell(g: Graphics, b: Building, r: CoreFloorRect, z: number, burial: number) {
  const low = Math.max(0, burial - z);
  if (low >= H) return true;
  const cs = b.cellSize,
    x = b.x + r.x * cs,
    y = b.y + r.y * cs,
    s = style(b),
    id = b.archetypeId;
  const top = r.floor === b.floors - 1;
  const cap = top ? graphite : 0x998979;
  drawTopCap(g, x, y, r.w * cs, r.d * cs, z + H, cap, 1);
  if (top) for (let j = 1; j < r.w; j += 2) drawTopCap(g, x + j * cs, y, 0.061, r.d * cs, z + H, steel, 1);
  for (const front of [true, false]) {
    const n = front ? r.w : r.d,
      frame = wallLight(s.frame, front ? "south" : "east", true);
    for (let i = 0; i < n; i++) {
      const p = new Pen(
        g,
        (u, h, d = 0) => ({
          x: x + (front ? (i + u) * cs : r.w * cs + d),
          y: y + (front ? r.d * cs + d : (i + u) * cs),
          z: z + h,
        }),
        1,
        1,
      );
      const rand = address(b, i * 131 + r.floor * 31 + (front ? 251 : 617));
      const plate = (u: number, lo: number, w: number, hi: number, c: number) => {
        const base = Math.max(lo, low);
        if (base < hi) p.rect(u, base, w, hi - base, c, 0.013);
      };
      plate(-0.003, 0, 1.006, H, ink);
      plate(0, 0, 1, s.home ? 0.341 : 0.26, s.face);
      const pier = id === deco || id === pair || id === plaza ? 0.171 : 0.081;
      plate(0.002, 0, pier, H, frame);
      plate(0, 2.113, 1, H, rand < 0.36 ? graphite : frame);
      if (rand > 0.349) plate(pier, 0.361, 0.934 - pier, 1.976, shade(s.glass, 0.363 + rand * 0.461));
      if (rand > 0.753 && low < 0.44)
        p.poly(
          [
            [pier, 0.451],
            [0.718, 0.543],
            [0.46, 1.026],
            [0.336, 1.31],
            [pier, 1.864],
          ],
          ink,
          0.032,
        );
      plate(0.574, rand < 0.624 ? 1.466 : 0.231, 0.051, 2.193, id === union ? s.trim : steel);
      if (rand < 0.309 && low < 0.27)
        p.poly(
          [
            [0.23, 0.284],
            [0.33, 0.284],
            [0.739, 1.65],
            [0.672, 1.702],
          ],
          steel,
          0.034,
        );
      if (id === needle && r.floor >= 2 && low === 0 && rand > 0.185) truss(p, r.floor, i, n, false);
      if ((id === wave || id === crown) && r.floor >= s.threshold && low < 0.1 && rand > 0.33) {
        const length = projection(id, r.floor, i + 0.5, n, front);
        p.box(0.079, 0, 0.113, 0.52 + rand * 0.365, length * 0.72, 0.146, s.frame);
      }
    }
  }
  return true;
}
