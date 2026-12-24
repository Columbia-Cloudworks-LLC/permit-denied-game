import type { Graphics } from "pixi.js";
import { barnOpening, barnSash } from "./barn";
import { FLOOR_Z } from "../../game/constants";
import type { Building } from "../../structure/types";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen } from "../facadeDetails";
import { address } from "../homeStyles";
import { wallLight } from "../lighting";
import { shade } from "../palette";
import {
  barn,
  dairy,
  elevator,
  farm,
  feed,
  finish,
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

function sash(p: DetailPen, sill: number, h: number, trim: number, detail: boolean, light: boolean) {
  p.box(0.105, 0.015, sill - 0.07, 0.79, 0.09, h + 0.14, trim);
  p.rect(0.16, sill, barnSash.width, h, light ? 0x608792 : 0x253947, 0.11);
  if (detail) {
    p.poly(
      [
        [0.16, sill + h],
        [0.84, sill + h],
        [0.16, sill + h * 0.25],
      ],
      light ? 0x97b4b2 : 0x375563,
      0.112,
    );
    p.rect(0.475, sill, 0.05, h, trim, 0.12);
    p.rect(0.16, sill + h * 0.47, 0.68, 0.05, trim, 0.12);
    p.box(0.075, 0.07, sill - 0.12, 0.85, 0.13, 0.085, trim);
  }
}

function fan(p: DetailPen, z: number, detail: boolean) {
  p.box(0.02, 0.05, z - 0.54, 0.96, 0.26, 1.08, iron);
  const circle = (r: number) =>
    Array.from({ length: 16 }, (_, k) => [
      0.5 + r * Math.cos((k * Math.PI) / 8),
      z + r * 1.15 * Math.sin((k * Math.PI) / 8),
    ]);
  p.poly(circle(0.47), zinc, 0.32);
  p.poly(circle(0.405), 0x172630, 0.33);
  if (detail)
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      p.poly(
        [
          [0.5, z],
          ...[0, 0.53, 0.74].map((v, j) => [
            0.5 + Math.cos(a + v) * (j === 2 ? 0.21 : 0.38),
            z + Math.sin(a + v) * (j === 2 ? 0.24 : 0.43),
          ]),
        ],
        0x8a9893,
        0.34,
      );
    }
  p.poly(circle(0.084), ivory, 0.35);
}

// Each leaf, threshold and piece of the track belongs to one facade cell.
function door(p: DetailPen, paint: number, trim: number, detail: boolean, half = false) {
  const h = half ? 1.04 : 1.85;
  p.rect(0, 0.04, 1, 2.05, 0x241e1c);
  p.box(0.02, 0.04, 0.05, 0.96, 0.12, h, paint);
  if (detail) for (let i = 1; i < 6; i++) p.rect(i / 6, 0.1, 0.021, h - 0.1, shade(paint, 0.47), 0.17);
  for (const x of [0.045, 0.89]) p.rect(x, 0.06, 0.065, h, trim, 0.18);
  for (const z of [0.08, h - 0.035]) p.rect(0.05, z, 0.9, 0.075, trim, 0.18);
  for (const sign of [-1, 1]) {
    const a = sign === 1 ? 0.16 : h - 0.04,
      b = sign === 1 ? h - 0.04 : 0.16;
    p.poly(
      [
        [0.1, a],
        [0.9, b],
        [0.9, b - 0.105],
        [0.1, a - 0.105],
      ],
      trim,
      0.18,
    );
  }
  if (detail) {
    p.box(0.08, 0.18, h * 0.64, 0.17, 0.04, 0.068, iron);
    p.box(0.79, 0.18, h * 0.31, 0.14, 0.04, 0.07, iron);
  }
  p.box(0, 0.075, 2.02, 1, 0.14, 0.09, ink);
}

function dock(p: DetailPen, trim: number, detail: boolean, deck: number, roller: boolean, crates = false) {
  p.rect(0, 0, 1, 2.16, ink);
  if (roller) {
    p.rect(0.01, 0.12, 0.98, 1.97, 0x879599);
    if (detail) for (let i = 0; i < 10; i++) p.rect(0.01, 0.19 + i * 0.19, 0.98, 0.034, 0x56666a);
    p.rect(0.08, 1.38, 0.84, 0.34, 0x2a3b40);
    p.rect(0.1, 1.58, 0.8, 0.1, 0x668489);
  } else {
    p.rect(0, 0.12, 1, 0.23, 0x675540);
    p.rect(0.01, 1.9, 0.98, 0.2, 0x846346);
  }
  if (deck) {
    p.box(0, -0.04, 0.025, 1, deck, 0.29, 0x81725b);
    for (const x of [0.09, 0.8]) p.box(x, deck - 0.05, 0.03, 0.11, 0.084, 0.3, ink);
    p.box(0, 0, 0.31, 1, deck, 0.07, 0xd5b68a);
    if (crates && detail)
      for (let i = 0; i < 2; i++) {
        p.box(0.15, 0.04, 0.38 + i * 0.36, 0.7, 0.48, 0.33, oak);
        for (let j = 0; j < 3; j++) p.rect(0.15, 0.47 + i * 0.36 + j * 0.09, 0.7, 0.022, 0x513422, 0.53);
        for (let j = 0; j < 4; j++)
          p.box(0.17 + 0.17 * j, 0.14, 0.7 + i * 0.36, 0.13, 0.16, 0.105, j === 1 ? straw : 0xcf4523);
      }
  }
  p.box(0, 0.02, 2.09, 1, 0.12, 0.16, trim);
}

function canopy(p: DetailPen, trim: number, n: number) {
  const q = p.point;
  p.world([q(0, 2.13, 0), q(1, 2.13, 0), q(1, 2, 0.67), q(0, 2, 0.67)], trim);
  p.rect(0, 1.86, 1, 0.14, shade(trim, 0.68), 0.67);
  if (n % 2 === 0) {
    p.box(0.06, 0.53, 0, 0.082, 0.1, 2.01, ivory);
    p.box(0.03, 0.5, 0, 0.14, 0.16, 0.28, iron);
    p.poly(
      [
        [0.1, 1.36],
        [0.1, 1.5],
        [0.47, 1.9],
        [0.375, 1.9],
      ],
      ivory,
      0.62,
    );
  }
}

function nursery(p: DetailPen, i: number) {
  p.box(0.06, 0.11, 0.05, 0.88, 0.47, 0.32, 0xa95532);
  p.box(0.015, 0.09, 0.32, 0.97, 0.53, 0.09, 0xdd925f);
  for (let j = 0; j < 5; j++) {
    const x = 0.1 + j * 0.18,
      h = 0.54 + ((j * 7 + i) % 5) * 0.072;
    p.box(x, 0.25, 0.4, 0.17, 0.22, h - 0.39, j % 2 ? 0x447343 : 0x639345);
    p.box(x - 0.03, 0.21, h, 0.21, 0.31, 0.09, [0xf1c340, 0xe06752, 0xe3acb2][i % 3]!);
  }
}

function bay(
  p: DetailPen,
  b: Building,
  front: boolean,
  i: number,
  f: number,
  trim: number,
  detail: boolean,
) {
  const id = b.archetypeId,
    light = !b.powerOut && address(b, i + f * 39) > 0.48;
  const window = (sill = 0.83, h = 0.91) => sash(p, sill, h, ivory, detail, light);
  const post = (x: number, c = trim) => {
    p.box(x, 0, 0, 0.1, 0.15, 2.27, c);
    p.box(x - 0.012, 0.03, 0, 0.125, 0.15, 0.42, iron);
  };
  if (id === barn) {
    const opening = barnOpening(front, i);
    if (front && i >= 2 && i <= 5) {
      if (opening === "door") door(p, 0xb93220, ivory, detail);
      else {
        p.box(0, 0, 2.02, 1, 0.18, 0.095, iron);
        post(i === 2 ? 0.84 : 0.06, ivory);
      }
    } else if (opening === "window") window(barnSash.sill, barnSash.height);
    else if (!front) post(0.06, 0x9e3525);
  } else if (id === stable) {
    if (front && i % 3 === 1) door(p, 0x355747, ivory, detail, true);
    else if (!front && (i === 1 || i === 2)) door(p, 0x31584a, ivory, detail);
    else {
      if (i % 3 === 0) post(0.04);
      p.rect(0.12, 1.64, 0.76, 0.31, iron);
      if (detail) for (let j = 0; j < 4; j++) p.rect(0.12, 1.64 + j * 0.08, 0.76, 0.028, ivory);
    }
    if (front) {
      p.box(0, 0.025, 2.06, 1, 0.16, 0.2, trim);
      if (i % 3 === 0) {
        p.box(0.1, 0.08, 0.41, 0.8, 0.43, 0.29, 0x64777a);
        p.box(0.08, 0.07, 0.67, 0.84, 0.47, 0.07, zinc);
        p.box(0.13, 0.1, 0.74, 0.74, 0.36, 0.015, 0x4e6561);
      }
    }
  } else if (id === poultry) {
    if (!front) fan(p, 1.21, detail);
    else if (i === 7 || i === 8) door(p, 0x97402c, ivory, detail);
    else {
      const pad = i < 5;
      p.rect(0.01, pad ? 0.45 : 0.93, 0.98, pad ? 1.46 : 0.95, pad ? 0x644d3d : 0x3f514f);
      if (detail)
        for (let j = 0; j < (pad ? 8 : 5); j++)
          p.rect(0.016, (pad ? 0.49 : 0.97) + j * 0.18, 0.97, 0.052, pad ? 0xaa835b : 0x879489);
      p.box(0, 0.02, pad ? 0.39 : 0.82, 1, 0.19, 0.112, zinc);
      if (i % 2 === 0) post(0.02);
    }
  } else if (id === shed || id === orchard) {
    const pack = id === orchard;
    if (front && (pack ? i > 0 && i < 9 : i % 6 > 0 && i % 6 < 5)) {
      dock(p, trim, detail, pack ? 0.94 : 0, !pack || i === 7 || i === 8, pack && (i === 2 || i === 6));
      if (pack) {
        if (i === 1 || i === 4 || i === 7) post(0.04);
        else if (i === 3 || i === 6) canopy(p, 0x597668, i);
      } else {
        p.box(0, 0.025, 2.03, 1, 0.29, 0.16, iron);
        if (i % 6 === 1 || i % 6 === 4) post(i % 6 === 1 ? 0.01 : 0.89, zinc);
      }
    } else if (!front && pack && i % 2 === 1) window(1.16, 0.7);
    else if (!front && !pack && i === 4) door(p, 0x386071, zinc, detail);
    else if (!front && !pack && i === 2) fan(p, 1.27, detail);
    else post(0.05, pack ? 0x63412b : zinc);
  } else if (id === glass) {
    if (front && (i === 2 || i === 3)) {
      p.rect(0.085, 0.1, 0.83, 1.96, 0x487881);
      p.box(0.08, 0, 0.93, 0.84, 0.1, 0.094, ivory);
    }
    p.box(0.002, 0.005, 0, 0.056, 0.065, 2.35, ivory);
    p.box(0, 0.005, 1.31, 1, 0.067, 0.06, ivory);
    if (detail) {
      p.rect(0.48, 0.28, 0.026, 2.07, ivory, 0.03);
      if (!front && i % 3 === 1)
        for (let j = 0; j < 5; j++) p.box(0.085, 0.065, 0.4 + j * 0.13, 0.84, 0.105, 0.07, zinc);
    }
  } else if (id === garden) {
    if (front && [2, 3].includes(i)) dock(p, trim, detail, 0, false);
    else window(0.57, 1.32);
    if (front) canopy(p, i % 2 ? 0xe0bc68 : ivory, i);
    if (detail && (!front || i < 2 || i > 3)) nursery(p, i);
  } else if (id === feed) {
    if (!f) {
      if (front && (i === 2 || i === 3)) door(p, 0x455c52, ivory, detail);
      else if (!front && i < 3) dock(p, trim, detail, 0.93, true);
      else window(0.57, 1.27);
      if (front) canopy(p, 0x466259, i);
    } else if (front && i > 0 && i < 5) {
      p.box(0, 0, 0.44, 1, 0.12, 1.48, 0x283e39);
      p.rect(0, 0.44, 1, 0.06, trim, 0.14);
      p.rect(0, 1.86, 1, 0.06, trim, 0.14);
      p.label("FEED"[i - 1]!, 0.7, 1, trim, 0.14, 1);
    } else if (i % 2 === 0 || front) window();
  } else if (id === dairy) {
    if (front && i === 5) door(p, 0x317482, ivory, detail);
    else if (front && i >= 8 && i < 10) dock(p, trim, detail, 0.64, true);
    else if (!front && i === 1) fan(p, 1.18, detail);
    else window(0.86, 1);
    p.box(0, 0.02, 0.48, 1, 0.08, 0.105, trim);
    if (front && i >= 4 && i <= 6) canopy(p, trim, i);
  } else if (id === elevator) {
    if (!f && front && i < 3) dock(p, trim, detail, 0, true);
    else if (f === 5) window(0.54, 1.12);
    else if (front && f === 4) {
      p.rect(0, 0.02, 1, 2.29, 0x9d3925);
      p.label("COOP"[i]!, 0.61, 1.12, ivory, 0.09, 1);
    } else if (!front && i === 3) {
      for (const u of [0.21, 0.77]) p.box(u, 0.1, 0, 0.064, 0.094, FLOOR_Z, iron);
      for (let j = 0; j < 7; j++) p.box(0.22, 0.13, 0.12 + (j * FLOOR_Z) / 7, 0.59, 0.065, 0.053, zinc);
      if (f % 2 === 1) p.box(0.05, 0.02, 0, 0.96, 0.51, 0.12, iron);
    } else if (i === 0 || (front && i === 3)) p.box(0.1, 0.02, 0, 0.19, 0.19, FLOOR_Z, 0xb2a689);
    else if (f && i === 1) window(1.24, 0.51);
    p.box(0, 0.01, 2.18, 1, 0.094, 0.16, f >= 4 ? trim : 0xcbc6ac);
  }
}

export function wall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  if (!farm(b) || s.visual === "broken-edge") return false;
  const front = s.dir === "south",
    id = b.archetypeId,
    cs = b.cellSize,
    f = s.floor;
  const lo = front ? s.gx0 : s.gy0,
    hi = front ? s.gx1 : s.gy1;
  const cell = (i: number) => b.grid[f]?.[front ? i : s.gx0]?.[front ? s.gy0 : i];
  for (let i = lo; i <= hi; i++) {
    const c = cell(i);
    if (!c?.exterior[s.dir] || c.cladding?.hp === 0) return false;
  }
  const { wall, trim } = finish(b);
  for (let i = lo; i <= hi; i++) {
    const c = cell(i)!;
    const point = (u: number, z: number, d = 0) => ({
      x: b.x + (c.gx + (front ? u : 1)) * cs + (front ? 0 : d),
      y: b.y + (c.gy + (front ? 1 : u)) * cs + (front ? d : 0),
      z: f * FLOOR_Z + z * (1 - (c.sag * 0.38) / FLOOR_Z),
    });
    const p = new DetailPen(g, point, alpha, 1);
    const seed = i + 29 * f + (front ? 0 : 131);
    const col = wallLight(shade(wall, 0.94 + 0.1 * address(b, seed)), s.dir, s.visual === "cracked");
    const timber = id === barn || id === stable || id === orchard || id === feed;
    new DetailPen(g, point, id === glass ? alpha * 0.24 : alpha, 1).rect(-0.004, 0, 1.008, FLOOR_Z, col, 0);
    if (detail && id !== glass) {
      const n = timber ? 6 : id === elevator ? 2 : 4;
      for (let j = 0; j < n; j++) {
        const roll = address(b, 701 + seed * 7 + j);
        p.rect(j / n, 0, 1 / n, FLOOR_Z, shade(col, 0.926 + roll * 0.12), 0.002);
        p.rect(j / n, 0, 0.015, FLOOR_Z, shade(col, 0.67), 0.006);
        if (roll < 0.32) p.rect(j / n + 0.02, 0.09, 0.045, 0.24 + roll * 1.84, shade(col, 0.77), 0.009);
      }
    }
    if (!f) {
      p.box(0, -0.02, 0, 1, 0.09, id === glass ? 0.32 : 0.23, id === poultry ? trim : 0x837c6b);
      p.rect(0, 0.18, 1, 0.07, ink, 0.078);
    }
    p.rect(0, 2.04, 1, 0.31, shade(col, 0.57), 0.02);
    bay(p, b, front, i, f, trim, detail);
    if (i === 0 || i === (front ? (id === elevator ? 4 : b.w) : b.d) - 1)
      p.box(i ? 0.91 : 0, 0.014, 0.06, 0.09, 0.12, 2.29, trim);
    if (s.visual === "cracked")
      p.poly(
        [
          [0.12, 0],
          [0.4, 0.94],
          [0.29, 1.18],
          [0.79, 2.29],
          [0.38, 1.18],
          [0.51, 0.94],
          [0.23, 0],
        ],
        ink,
        0.21,
      );
  }
  return true;
}
