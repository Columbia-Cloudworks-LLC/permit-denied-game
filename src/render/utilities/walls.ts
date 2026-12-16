import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import type { Building } from "../../structure/types";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen } from "../facadeDetails";
import { wallLight } from "../lighting";
import { address } from "../homeStyles";
import { shade } from "../palette";
import {
  has,
  office,
  hall,
  pump,
  exchange,
  storage,
  works,
  cream,
  amber,
  terra,
  zinc,
  steel,
  copper,
  glass,
  dark,
  campus,
  accent,
} from "./style";

type Pen = DetailPen;
function pane(p: Pen, x: number, y: number, w: number, h: number, detail: boolean, lit = false) {
  p.rect(x, y, w, h, dark, 0.052);
  p.rect(x + 0.035, y + 0.055, w - 0.07, h - 0.095, lit ? 0xeab868 : glass, 0.062);
  if (detail) {
    p.poly(
      [
        [x + 0.04, y + h - 0.08],
        [x + w - 0.045, y + h - 0.08],
        [x + w - 0.045, y + 0.44 * h],
        [x + 0.04, y + 0.28 * h],
      ],
      lit ? 0xffe8af : 0x79989d,
      0.067,
    );
    p.rect(x + 0.04, y + h * 0.76, w - 0.08, 0.038, steel, 0.075);
    p.rect(x + w * 0.5 - 0.02, y, 0.036, h, dark, 0.08);
    p.box(x - 0.015, 0.03, y - 0.06, w + 0.03, 0.12, 0.077, zinc);
  }
}
function louvers(p: Pen, x: number, z: number, w: number, h: number, detail: boolean) {
  p.box(x, 0.01, z, w, 0.095, h, steel);
  p.rect(x + 0.038, z + 0.053, w - 0.076, h - 0.11, dark, 0.11);
  if (detail)
    for (let i = 0.12; i < h - 0.09; i += 0.13) p.rect(x + 0.046, z + i, w - 0.092, 0.034, zinc, 0.13);
}
function portal(p: Pen, detail: boolean, col: number, glazed: boolean) {
  p.box(0.027, 0.014, 0.02, 0.946, 0.1, 1.98, steel);
  p.rect(0.096, 0.07, 0.808, 1.83, col, 0.122);

  if (glazed) p.rect(0.15, 0.63, 0.7, 1.13, glass, 0.14);
  if (detail) {
    if (glazed) p.rect(0.15, 1.27, 0.7, 0.42, 0x7899a1, 0.15);
    p.rect(0.096, 0.07, 0.808, 0.16, zinc, 0.144);
    p.box(0.19, 0.14, 0.75, 0.066, 0.058, 0.29, cream);
    p.rect(0.49, 0.07, 0.028, 1.83, steel, 0.153);
    p.box(0.3, 0.14, 2, 0.4, 0.09, 0.075, 0xffe3a1);
  }
  p.box(0.01, 0.01, 0, 0.98, 0.41, 0.08, 0xbdb7a5);
}
function canopy(p: Pen, d: number, color: number, post: boolean) {
  if (post) {
    p.box(0.03, d - 0.135, 0, 0.094, 0.092, 2.08, steel);
    p.box(0.015, d - 0.15, 0, 0.125, 0.125, 0.29, zinc);
  }
  p.box(0, 0.012, 1.96, 1, d, 0.13, steel);
  p.box(0, 0.01, 2.06, 1, d + 0.06, 0.18, color);
  p.rect(0, 2.19, 1, 0.041, cream, d + 0.076);
}
function arch(p: Pen, detail: boolean) {
  const curve = (r: number) =>
    Array.from({ length: 13 }, (_, i) => [
      0.5 + Math.cos((i * Math.PI) / 12) * r,
      1.55 + Math.sin((i * Math.PI) / 12) * r,
    ]);
  p.poly(curve(0.47), cream, 0.042);
  p.poly(curve(0.382), dark, 0.055);
  p.poly(curve(0.333), 0x72939b, 0.069);
  pane(p, 0.116, 0.48, 0.768, 1.085, detail);
  if (detail) {
    for (const u of [0.27, 0.5, 0.73]) p.rect(u - 0.018, 0.46, 0.036, 1.12, dark, 0.092);
    for (let z = 0.79; z < 1.5; z += 0.32) p.rect(0.13, z, 0.74, 0.033, steel, 0.088);
    for (const u of [-0.25, 0, 0.25])
      p.poly(
        [
          [0.48, 1.55],
          [0.52, 1.55],
          [0.52 + u, 1.89 - Math.abs(u) * 0.43],
          [0.48 + u, 1.89 - Math.abs(u) * 0.43],
        ],
        steel,
        0.091,
      );
    p.box(0.434, 0.044, 1.872, 0.132, 0.087, 0.172, cream);
  }
}
function storageBay(p: Pen, i: number, row: number, color: number, detail: boolean) {
  const k = i % 3,
    a = k === 0 ? 0.23 : 0,
    w = k === 1 ? 1 : 0.77;
  p.rect(a, 0.065, w, 1.98, dark, 0.032);
  const gap = (i - k) / 3 === row ? 0.73 : 0.085;
  if (gap > 0.1) {
    p.rect(a, 0.08, w, 0.65, 0x1a2326, 0.044);
    if (detail && k !== 0) {
      p.box(0.03, 0.052, 0.09, 0.41, 0.08, 0.32, 0xc58d51);
      p.rect(0.224, 0.11, 0.045, 0.3, cream, 0.14);
      p.box(0.48, 0.052, 0.09, 0.24, 0.08, 0.22, 0x6a8592);
    }
  }
  p.rect(a, gap, w, 1.98 - gap, color, 0.07);
  if (detail) {
    for (let v = gap + 0.075; v < 1.96; v += 0.134) {
      p.rect(a, v, w, 0.023, shade(color, 0.58), 0.08);
      p.rect(a, v + 0.024, w, 0.015, shade(color, 1.3), 0.081);
    }
    if (k === 1) {
      p.box(0.41, 0.08, gap + 0.05, 0.18, 0.065, 0.058, dark);
      p.box(0.265, 0.105, 2.006, 0.47, 0.055, 0.245, 0x243b45);
      p.label(String(101 + Math.floor(i / 3)), 2.045, 0.17, cream, 0.164);
    }
  }
  p.rect(a, gap, w, 0.05, steel, 0.086);
  p.box(0, 0.04, 1.967, 1, 0.1, 0.048, zinc);
  if (k !== 1) {
    const u = k === 0 ? 0.153 : 0.762;
    p.box(u, 0.01, 0.02, 0.085, 0.15, 1.997, cream);
    if (k === 0 && detail) {
      p.box(0.25, 0.088, gap + 0.28, 0.107, 0.045, 0.112, zinc);
      p.rect(0.283, gap + 0.265, 0.046, 0.1, amber, 0.145);
    }
  }
}
function hallBay(p: Pen, i: number, front: boolean, detail: boolean, color: number) {
  const gate = front && i >= 1 && i <= 2;
  if (gate) {
    const x = i === 1 ? 0.1 : 0;
    p.rect(x, 0.39, 0.9, 1.62, dark, 0.03);
    p.rect(x, 0.48, 0.9, 1.45, 0x8b989b, 0.065);
    if (detail) for (let z = 0.56; z < 1.94; z += 0.21) p.rect(x, z, 0.9, 0.04, steel, 0.071);
    p.box(0, 0.02, 0, 1, 0.78, 0.45, 0x91979a);
    p.box(0, 0.806, 0.31, 1, 0.08, 0.12, amber);
    p.box(i === 1 ? 0.09 : 0.81, 0.84, 0.16, 0.09, 0.095, 0.36, dark);
    canopy(p, 1.05, color, false);
  } else if (front && i === 9) {
    portal(p, detail, color, false);
    canopy(p, 0.77, color, false);
  } else {
    if (!front || i === 0 || (i >= 4 && i < 8)) louvers(p, 0.09, 0.64, 0.82, 1.18, detail);
    else if (i === 10) louvers(p, 0.19, 1.1, 0.62, 0.66, detail);
    p.rect(0, 1.96, 1, 0.29, color, 0.045);
    if (detail && i % 3 === 0) {
      p.box(0.019, 0.05, 0.28, 0.045, 0.11, 2.04, zinc);
      p.box(0.019, 0.05, 0.44, 0.14, 0.18, 0.33, steel);
      p.rect(0.048, 0.58, 0.08, 0.078, amber, 0.245);
    }
  }
  if (front && i === 8 && detail) p.label("DATA", 2, 0.19, cream, 0.14);
  if (front && i === 9 && detail) p.label("01", 2.08, 0.2, cream, 0.849);
  if (detail && front && [0, 3, 8, 10].includes(i)) {
    p.box(0.43, 0.62, 0, 0.105, 0.15, 0.84, amber);
    p.rect(0.43, 0.54, 0.105, 0.1, dark, 0.777);
  }
}
function frontage(
  p: Pen,
  b: Building,
  i: number,
  f: number,
  front: boolean,
  color: number,
  detail: boolean,
  lit: boolean,
) {
  const id = b.archetypeId;
  if (id === storage) {
    if (front) storageBay(p, i, Math.floor(address(b, 22) * 4), color, detail);
    else if (i === 1) {
      portal(p, detail, steel, false);
      p.box(0.065, 0.17, 1.96, 0.87, 0.2, 0.1, color);
    } else if (i === 0) louvers(p, 0.25, 1.19, 0.52, 0.58, detail);
    return;
  }
  if (id === hall) return hallBay(p, i, front, detail, color);
  if (id === pump) {
    if (front && i === 2) {
      portal(p, detail, copper, false);
      p.box(0.02, 0.04, 1.99, 0.96, 0.36, 0.1, cream);
    } else if (front && i === 0) louvers(p, 0.16, 0.49, 0.68, 1.32, detail);
    else arch(p, detail);
    p.box(0, 0.01, 2.142, 1, 0.133, 0.115, cream);
    p.box(0.003, 0.014, 0.19, 0.09, 0.12, 1.94, terra);
    if (!front && i === 4) {
      p.box(0.78, 0.08, 0.1, 0.08, 0.12, 2.28, copper);
      p.box(0.77, 0.09, 0.22, 0.13, 0.28, 0.12, steel);
    }
    return;
  }
  if (id === exchange) {
    // Continuous brick piers, limestone bases, recessed spandrels, a fluted crown.
    p.rect(0.127, 0.012, 0.747, 2.34, 0x604334, 0.022);
    if (front && i === 2 && f === 0) {
      portal(p, detail, 0xa5763b, true);
      p.box(0.009, 0.096, 1.97, 0.98, 0.235, 0.27, cream);
      if (detail) p.label("TEL", 2.01, 0.19, dark, 0.35);
    } else if (!f && !front && i > 2) louvers(p, 0.18, 0.52, 0.64, 1.41, detail);
    else {
      pane(p, 0.194, 0.365, 0.61, 1.51, detail, lit);
      for (const u of [0.2, 0.47, 0.74]) p.rect(u, 0.34, 0.042, 1.62, 0xd4bf96, 0.119);
      p.box(0.16, 0.034, 1.9, 0.68, 0.089, 0.13, copper);
      if (detail)
        for (let j = 0; j < 4; j++) p.rect(0.233 + j * 0.146, 2.06, 0.055, 0.238, 0xaf7942, 0.086);
    }
    for (const u of [0, 0.877]) {
      p.box(u, 0.052, 0.012, 0.123, 0.18, 2.34, 0xbe855d);
      if (!f) p.box(u, 0.08, 0, 0.123, 0.198, 0.44, cream);
      if (f === 2) p.box(u, 0.077, 1.95, 0.123, 0.185, 0.52, cream);
    }
    return;
  }
  const ops = id === office,
    wing = id === works && i >= 6 && front;
  const door = !f && front && i === (ops ? 3 : 5);
  if (door) portal(p, detail, color, true);
  else if (!front && i === 0) louvers(p, 0.2, 0.64, 0.6, 1.1, detail);
  else {
    const tall = ops || wing;
    pane(
      p,
      tall ? 0.027 : 0.094,
      tall ? 0.28 : 0.67,
      tall ? 0.946 : 0.812,
      tall ? 1.58 : 1.14,
      detail,
      lit,
    );
    if (detail) {
      p.box(0, 0.022, 0.08, 0.065, 0.1, 2.02, tall ? color : cream);
      if (!tall) p.box(0.049, 0.02, 1.83, 0.91, 0.224, 0.078, cream);
    }
  }
  if (ops || wing || door) {
    const cover = front && (ops ? i >= 1 && i <= 4 : i >= 4 && i <= 8);
    canopy(p, cover ? 1.07 : 0.27, color, cover && (i === (ops ? 1 : 4) || i === (ops ? 4 : 8)));
    if (cover && detail)
      for (const u of [0.28, 0.81]) p.box(u, 0.07, 2.244, 0.026, 1.056, 0.024, shade(color, 0.75));
    if (front && i === (ops ? 2 : 6)) {
      p.box(0.017, 1.07, 1.92, 0.966, 0.14, 0.504, steel);
      p.rect(0.055, 1.971, 0.892, 0.393, color, 1.222);
      if (detail) p.label(ops ? campus(b).name : "WORKS", 2.008, 0.311, cream, 1.243, 0.96);
    }
  } else {
    p.rect(0, 0.26, 1, 0.13, color, 0.054);
    p.box(0, 0, 2.19, 1, 0.1, 0.16, cream);
  }
}

export function wall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  if (!has(b) || s.visual === "broken-edge") return false;
  const front = s.dir === "south",
    cs = b.cellSize,
    f = s.floor,
    id = b.archetypeId;
  const lo = front ? s.gx0 : s.gy0,
    hi = front ? s.gx1 : s.gy1;
  const cell = (i: number) => b.grid[f]?.[front ? i : s.gx0]?.[front ? s.gy0 : i];
  for (let i = lo; i <= hi; i++) {
    const c = cell(i);
    if (!c?.exterior[s.dir] || c.cladding?.hp === 0) return false;
  }
  const color = accent(b),
    brick = id === pump || id === exchange;
  for (let i = lo; i <= hi; i++) {
    const c = cell(i)!,
      point = (u: number, z: number, d = 0) => ({
        x: b.x + (c.gx + (front ? u : 1)) * cs + (front ? 0 : d),
        y: b.y + (c.gy + (front ? 1 : u)) * cs + (front ? d : 0),
        z: f * H + z * (1 - (c.sag * 0.38) / H),
      });
    const p = new DetailPen(g, point, alpha, 1),
      seed = i + f * 17 + (front ? 0 : 64);
    const tone = wallLight(
      shade(
        brick ? color : id === hall ? 0xb5bec3 : id === works ? 0xc6ad82 : cream,
        0.938 + 0.085 * address(b, seed),
      ),
      s.dir,
      s.visual === "cracked",
    );
    p.rect(-0.004, 0, 1.008, H, tone, 0);
    if (detail) {
      if (brick) {
        for (let row = 1; row < 15; row++) {
          p.rect(0, row * 0.157, 1, 0.012, shade(tone, 1.29), 0.009);
          const u = (row % 2) * 0.215;
          p.rect(u, row * 0.157, 0.014, 0.15, shade(tone, 1.31), 0.01);
          if (row % 3 === 0) p.rect(u + 0.31, row * 0.157 + 0.01, 0.32, 0.139, shade(tone, 0.88), 0.011);
        }
      } else if (id === storage || id === hall) {
        for (let u = 0; u < 1; u += 0.125) p.rect(u, 0.13, 0.022, 2.21, shade(tone, 0.82), 0.012);
      }
      const u = address(b, seed + 111);
      p.rect(u * 0.88, 0.17, 0.042, u * 0.72, shade(tone, 0.81), 0.018);
    }
    if (!f) p.box(0, 0, 0, 1, 0.078, 0.185, brick ? cream : 0x918c80);
    p.rect(0, 2.21, 1, 0.14, shade(tone, 0.6), 0.025);
    frontage(p, b, i, f, front, color, detail, !b.powerOut && address(b, seed + 82) < 0.14);
    if (s.visual === "cracked")
      p.poly(
        [
          [0.08, 2.3],
          [0.54, 1.34],
          [0.36, 1.32],
          [0.74, 0.25],
          [0.46, 1.23],
          [0.65, 1.3],
        ],
        dark,
        0.288,
      );
  }
  return true;
}
