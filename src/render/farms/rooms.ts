import type { Graphics } from "pixi.js";
import type { Building, Cell, InteriorFixture } from "../../structure/types";
import { FLOOR_Z } from "../../game/constants";
import { drawTopCap, drawWorldPoly } from "../drawIso";
import { DetailPen } from "../facadeDetails";
import { fixturePen } from "../homeInterior";
import { shade } from "../palette";
import {
  barn,
  dairy,
  elevator,
  farm,
  feed,
  garden,
  glass,
  ink,
  iron,
  ivory,
  oak,
  orchard,
  poultry,
  shed,
  stable,
  straw,
  zinc,
} from "./style";

export function floor(g: Graphics, b: Building, x: number, y: number, z: number, alpha: number, f: number) {
  const id = b.archetypeId,
    cs = b.cellSize,
    n = (x * 3 + y * 5) % 7;
  const mark = (u: number, v: number, w: number, d: number, col: number, a = 1) =>
    drawTopCap(g, b.x + (x + u) * cs, b.y + (y + v) * cs, cs * w, cs * d, z, col, a * alpha);
  const wood = id === barn || id === feed || id === stable;
  const bedding = (id === stable && y !== 2) || (id === barn && (x < 2 || x > 5)) || id === poultry;
  const base = bedding ? 0xc59a52 : wood ? 0x94643f : id === dairy ? 0xcbd6cb : 0x82847b;
  mark(0, 0, 1.01, 1.01, shade(base, 0.96 + 0.013 * n));
  if (bedding) {
    for (let j = 0; j < 6; j++)
      mark(
        ((j * 13 + n * 7) % 19) / 24,
        ((j * 7 + n) % 11) / 12,
        0.09 + (j % 3) * 0.05,
        0.036,
        j % 3 ? 0xf6d273 : 0x866330,
        0.8,
      );
  } else if (wood) {
    for (let j = 0; j < 4; j++) mark(0, j * 0.25, 1, 0.022, 0x51392b, 0.72);
    if (n % 3 === 0) mark(0.48, 0.25, 0.02, 0.25, 0x51392b);
  } else if (id === dairy) {
    mark(0.49, 0, 0.018, 1, iron, 0.4);
    mark(0, 0.49, 1, 0.018, iron, 0.4);
    if (y === 2) {
      mark(0, 0.39, 1, 0.22, ink);
      for (let i = 0; i < 7; i++) mark(i / 7, 0.39, 0.06, 0.22, zinc);
    }
  } else {
    if (!(x % 2)) mark(0.01, 0, 0.022, 1, ink, 0.41);
    if (!(y % 2)) mark(0, 0.01, 1, 0.022, ink, 0.41);
  }
  if (id === shed || id === orchard) {
    if (x % 5 === 0 || x === b.w - 1) mark(0.07, 0, 0.067, 1, straw);
    if (x % 5 === 2 || x % 5 === 4) mark(0.23, 0, 0.29, 1, ink, 0.14);
    if (y === b.d - 1) for (let i = 0; i < 3; i++) mark(i / 3, 0.76, 0.16, 0.122, straw);
  }
  if (id === poultry && y === 1) {
    mark(0, 0.21, 1, 0.13, iron);
    mark(0, 0.63, 1, 0.08, 0x945135);
  }
  if (id === elevator && !f && x < 3 && y >= 3) for (let i = 0; i < 7; i++) mark(i / 7, 0, 0.071, 1, ink);
  if ((id === garden || id === glass) && (x === 2 || x === 3))
    mark(x === 2 ? 0.85 : 0.05, 0, 0.1, 1, 0xafa493);
  if (!x || !y) mark(0, 0, x ? 1 : 0.39, y ? 1 : 0.39, ink, 0.27);
}

export function lining(g: Graphics, b: Building, c: Cell, alpha: number) {
  const n = c.exterior.north,
    id = b.archetypeId,
    cs = b.cellSize;
  const p = new DetailPen(
    g,
    (x, h, d = 0) => ({
      x: b.x + c.gx * cs + (n ? x * cs : 0.16 + d),
      y: b.y + c.gy * cs + (n ? 0.16 + d : x * cs),
      z: c.floor * FLOOR_Z + h * (1 - (c.sag * 0.38) / FLOOR_Z),
    }),
    alpha,
    1,
  );
  const timber = id === barn || id === stable || id === orchard,
    frame = timber ? 0x78502e : iron;
  if (id !== glass) {
    p.rect(0, 0.23, 1, 2.1, timber ? 0xb58a57 : id === dairy ? 0xc0cdc6 : 0x839091, 0.01);
    p.rect(0, 0.22, 1, 0.49, timber ? 0x6f482c : 0x4b6667, 0.02);
    if (((n ? c.gx : c.gy) % 2 === 0 || id === dairy) && id !== poultry) {
      p.rect(0.13, 1.16, 0.73, 0.81, frame);
      p.rect(0.19, 1.23, 0.61, 0.67, b.powerOut ? iron : 0xa7c5c4, 0.07);
      p.rect(0.47, 1.21, 0.05, 0.72, frame, 0.1);
    }
  }
  p.box(0.007, 0, 0.18, 0.097, 0.114, 2.16, frame);
  p.box(0, 0.01, 2.16, 1, 0.13, 0.17, frame);
  if (timber)
    p.poly(
      [
        [0.08, 1.48],
        [0.08, 1.69],
        [0.49, 2.19],
        [0.66, 2.19],
      ],
      frame,
      0.13,
    );
  // Enclosed towers paint just three floor slabs. Bolt the elevator legs
  // and service walk to the back wall of the open headhouse shaft.
  if (id === elevator && !n && c.gy > 0 && c.gy < 5 && c.floor >= 3) {
    if (c.gy === 2 || c.gy === 3) {
      p.box(0.16, 0.11, 0, 0.62, 0.51, FLOOR_Z, 0x963e24);
      for (let j = 0; j < 4; j++) p.box(0.11, 0.09, (j * FLOOR_Z) / 4, 0.72, 0.6, 0.077, zinc);
      if (c.floor === b.floors - 1) {
        p.box(0.06, 0.075, 1.49, 0.88, 0.86, 0.43, straw);
        p.box(0.23, 0.13, 1.92, 0.54, 0.65, 0.23, iron);
      }
    }
    if (c.floor === b.floors - 1) {
      p.box(0, 0.12, 0.03, 1, 1.67, 0.12, iron);
      for (let j = 0; j < 7; j++) p.box(j / 7, 0.13, 0.15, 0.089, 1.63, 0.037, zinc);
      p.box(0.03, 1.71, 0.13, 0.054, 0.058, 0.93, straw);
      for (const h of [0.62, 1.04]) p.box(0, 1.71, h, 1, 0.057, 0.06, straw);
    }
  }
  if (id === poultry || id === dairy) p.box(0, 0.1, 1.38, 1, 0.1, 0.092, id === poultry ? 0xc3693e : zinc);
}

type Box = ReturnType<typeof fixturePen>["box"];
function rack(box: Box, n: number, tiers: number, plants: boolean) {
  for (const u of [0.025, 0.88]) for (const v of [0.01, 0.9]) box(u, v, 0.085, 0.077, 0, 0.96, iron);
  for (let j = 0; j < tiers; j++) {
    const h = 0.16 + (j * 0.82) / tiers;
    box(0, 0, 1, 1, h, 0.073, plants ? 0x965735 : oak);
    for (let i = 0; i < n; i++) {
      const y = (i + 0.06) / n,
        d = 0.84 / n;
      if (plants) {
        for (let k = 0; k < 3; k++) {
          const x = 0.056 + 0.306 * k,
            leaf = 0.51 + ((k * 3 + i) % 4) * 0.09;
          box(x, y, 0.253, d, h + 0.07, 0.25, 0xb55f36);
          box(x - 0.037, y, 0.32, d, h + 0.29, leaf - 0.29, [0x477936, 0x6e993a, 0x316440][(k + i) % 3]!);
          if ((k + i) % 2)
            box(x + 0.033, y + d * 0.22, 0.16, d * 0.46, h + leaf, 0.14, i % 3 ? 0xf8c431 : 0xd64050);
        }
      } else {
        const c = [0xd9c99e, 0xc49350, 0xeee2c4, 0x809276][(i + j) % 4]!;
        box(0.1, y, 0.8, d, h + 0.074, 0.59 / tiers, c);
        box(0.1, y + d * 0.33, 0.81, d * 0.21, h + 0.07, 0.61 / tiers, i % 2 ? 0x9e4229 : 0x386677);
      }
    }
  }
}

function implement(box: Box, alt: boolean, g: Graphics, f: InteriorFixture, z: number, alpha: number) {
  const red = alt ? 0xb53e25 : 0x507835;
  for (const x of [0.02, 0.73])
    for (const y of [0.05, 0.61]) {
      box(x, y, 0.25, 0.32, 0, 0.47, 0x22282a);
      box(x, y, 0.24, 0.31, 0.45, 0.072, red);
    }
  box(0.17, 0.08, 0.66, 0.79, 0.26, 0.19, iron);
  box(0.25, 0.18, 0.5, 0.71, 0.44, 0.25, red);
  box(0.275, 0.07, 0.45, 0.38, 0.65, 0.74, 0x243f48);
  box(0.31, 0.072, 0.36, 0.39, 0.78, 0.485, 0x71989c);
  box(0.224, 0.028, 0.553, 0.463, 1.39, 0.071, red);
  box(0.32, 0.88, 0.36, 0.04, 0.42, 0.23, ink);
  for (const x of [0.25, 0.66]) box(x, 0.92, 0.092, 0.042, 0.55, 0.081, ivory);
  box(0.23, 0.54, 0.069, 0.067, 0.62, 0.44, iron);
  box(0.04, 0.92, 0.92, 0.094, 0.17, 0.11, straw);
  // The two machines in this shed face the shutter doors. Rotate the hub
  // discs with the fixture if an impact slews it out of its parking space.
  const cs = Math.cos(f.heading),
    sn = Math.sin(f.heading);
  for (const y of [0.215, 0.765]) {
    const r = Math.min(f.d * 0.19, f.h * 0.33) * (1 - f.pose.crush * 0.4);
    for (const [size, col] of [
      [1, ink],
      [0.61, straw],
      [0.26, iron],
    ]) {
      drawWorldPoly(
        g,
        Array.from({ length: 14 }, (_, j) => {
          const a = (j * Math.PI) / 7,
            dx = f.w * 0.49,
            dy = (y - 0.5) * f.d + r * size * Math.cos(a);
          return {
            x: f.x + f.w / 2 + cs * dx - sn * dy,
            y: f.y + f.d / 2 + sn * dx + cs * dy,
            z: z + r + r * size * Math.sin(a),
          };
        }),
        col,
        alpha,
      );
    }
  }
}

function grader(box: Box) {
  for (const x of [0.05, 0.86]) for (const y of [0.08, 0.82]) box(x, y, 0.08, 0.08, 0, 0.51, iron);
  box(0, 0.04, 1, 0.92, 0.46, 0.11, 0x346356);
  for (let i = 0; i < 11; i++) {
    box(i * 0.089, 0.09, 0.049, 0.82, 0.58, 0.084, zinc);
    for (let j = 0; j < 3; j++)
      if ((i + j) % 4)
        box(i * 0.089, 0.14 + j * 0.241, 0.057, 0.14, 0.66, 0.117, (i + j) % 3 === 0 ? 0xe7ae2d : 0xce4624);
  }
  for (const y of [0, 0.9]) box(0, y, 1, 0.09, 0.51, 0.26, 0x326557);
  box(0.23, 0, 0.11, 1, 0.72, 0.37, 0xe4d5b2);
  box(0.25, 0.98, 0.07, 0.1, 0.81, 0.14, ink);
}

function vat(g: Graphics, f: InteriorFixture, z: number, alpha: number, box: Box) {
  const at = (a: number, h: number, r = 0.442) => ({
    x: f.x + f.w * (0.5 + r * Math.cos(a)),
    y: f.y + f.d * (0.5 + r * Math.sin(a)),
    z: z + f.h * h * (1 - 0.4 * f.pose.crush),
  });
  for (const x of [0.23, 0.7]) for (const y of [0.21, 0.7]) box(x, y, 0.081, 0.081, 0, 0.26, iron);
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10,
      c = ((i + 1) * Math.PI) / 10;
    const side = (lo: number, hi: number, color: number) =>
      drawWorldPoly(g, [at(a, lo), at(c, lo), at(c, hi), at(a, hi)], color, alpha);
    if (i < 7 || i >= 17) {
      side(0.17, 0.88, shade(0xb9cbcb, 0.8 + 0.28 * Math.cos(2 * a)));
      side(0.22, 0.27, iron);
      side(0.8, 0.842, ivory);
    }
    drawWorldPoly(
      g,
      [at(a, 0.88), at(c, 0.88), at(0, 1, 0)],
      shade(zinc, 0.96 + 0.11 * Math.cos(a)),
      alpha,
    );
  }
  box(0.38, 0.38, 0.24, 0.24, 0.98, 0.09, iron);
  box(0.457, 0.45, 0.09, 0.099, 1.05, 0.21, zinc);
  box(0.459, 0, 0.088, 0.49, 1.22, 0.077, zinc);
}

export function fixture(g: Graphics, b: Building, f: InteriorFixture, z: number, alpha: number) {
  if (!farm(b) || f.broken) return false;
  const { box } = fixturePen(g, f, z, alpha),
    id = b.archetypeId,
    k = f.kind;
  if (k === "partition") {
    const pen = id === stable || id === poultry || id === barn;
    const h = id === poultry ? 0.57 : 1;
    for (const x of [0.03, 0.86])
      for (const y of [0.02, 0.9]) box(x, y, 0.12, 0.084, 0, h, pen ? 0x704529 : iron);
    if (!pen) box(0, 0, 1, 1, 0, 0.46, id === dairy ? 0x92afad : oak);
    for (let i = 0; i < 3; i++) box(0, 0, 1, 1, h * (0.19 + i * 0.34), 0.067, pen ? oak : zinc);
    if (id === stable || id === barn) {
      box(0, 0, 1, 1, 0.02, 0.43, 0x955932);
      for (let i = 0; i < 8; i++) box(0.08, i / 8, 0.94, 0.034, 0.4, 0.56, iron);
      box(0, 0, 1, 1, 0.93, 0.084, oak);
    }
  } else if (id === shed && k === "machine") implement(box, f.x - b.x > 5, g, f, z, alpha);
  else if (id === orchard && k === "machine") grader(box);
  else if (id === dairy && k === "dairy-vat") vat(g, f, z, alpha, box);
  else if (id === dairy && k === "bottling-line") {
    for (const x of [0.08, 0.48, 0.88]) box(x, 0.19, 0.057, 0.62, 0, 0.54, iron);
    box(0, 0, 1, 1, 0.44, 0.18, 0x487887);
    for (let i = 0; i < 17; i++) {
      box(0.02 + i * 0.057, 0.34, 0.032, 0.31, 0.63, 0.37, ivory);
      box(0.028 + i * 0.057, 0.39, 0.016, 0.2, 1, 0.06, 0x427687);
    }
    box(0.35, 0, 0.08, 1, 0.62, 0.68, zinc);
  } else if (id === elevator && k === "machine") {
    box(0.06, 0.11, 0.88, 0.82, 0, 0.2, iron);
    for (const x of [0.15, 0.67]) {
      box(x, 0.26, 0.22, 0.41, 0.17, 1.32, 0x9c4d2b);
      for (let j = 0; j < 5; j++) box(x - 0.02, 0.7, 0.23 + j * 0.22, 0.27, 0.13, 0.11, zinc);
    }
    box(0.05, 0.15, 0.91, 0.71, 1.42, 0.16, straw);
  } else if (k === "nursery-bench") rack(box, id === garden ? 8 : 5, 1, true);
  else if (id === feed && (k === "shelf" || k === "rack" || k === "pallet"))
    rack(box, k === "rack" ? 6 : 3, k === "pallet" ? 1 : 3, false);
  else if (id === orchard && k === "pallet") {
    for (let i = 0; i < 5; i++) {
      box(0, i * 0.2, 1, 0.18, 0, 0.88, oak);
      for (let j = 0; j < 4; j++) box(0, i * 0.2, 1.02, 0.18, 0.11 + j * 0.19, 0.032, 0x714627);
      for (let j = 0; j < 3; j++)
        box(0.1 + j * 0.27, i * 0.2 + 0.039, 0.24, 0.101, 0.89, 0.17, i % 2 ? 0xcd4325 : 0xe2a337);
    }
  } else if (id === poultry && k === "pallet") {
    box(0.456, 0.43, 0.088, 0.14, 0.09, 0.82, zinc);
    box(0.12, 0.07, 0.76, 0.86, 0.04, 0.18, 0xa63822);
    box(0.27, 0.17, 0.46, 0.66, 0.22, 0.51, ivory);
    box(0.22, 0.14, 0.56, 0.72, 0.72, 0.1, 0xaf462d);
  } else if (id === barn || id === stable) {
    const n = k === "shelf" ? 6 : id === barn ? 3 : 1;
    for (let j = 0; j < n; j++) {
      box(0.01, j / n, 0.98, 0.955 / n, 0.02, 0.88, shade(straw, 0.85 + (j % 3) * 0.08));
      for (const x of [0.2, 0.76]) box(x, j / n, 0.036, 0.96 / n, 0.01, 0.9, 0x9d6d32);
    }
  } else return false;
  return true;
}
