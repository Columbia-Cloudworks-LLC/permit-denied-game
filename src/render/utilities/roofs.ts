import { rooftopSupports } from "../../structure/rooftop";
import { roofPainterDepth } from "../../world/iso";
import type { Graphics } from "pixi.js";
import type { Building, RoofSection, RooftopFixture } from "../../structure/types";
import { displacedRoofVerts } from "../../structure/roof";
import { FLOOR_Z } from "../../game/constants";
import { DetailPen } from "../facadeDetails";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  has,
  pump,
  works,
  hall,
  storage,
  exchange,
  office,
  cream,
  copper,
  zinc,
  steel,
  dark,
  accent,
  glass,
} from "./style";

// Heights measured above an eave. Joints use grid coordinates even at the
// overhang. Every sheet carries its own edge, ribs, ducts and curb equipment.
function rise(b: Building, x: number, y: number) {
  switch (b.archetypeId) {
    case pump:
      return 0.12 + 0.57 * Math.max(0, 2 - Math.abs(2 - x));
    case storage:
      return 0.125 + 0.16 * (3 - y);
    case office:
      return 0.18 + Math.max(0, 3 - y) * 0.17;
    case hall:
      return 0.46;
    default:
      return 0.115;
  }
}
export function gearLift(b: Building, f: RooftopFixture) {
  return rise(b, f.gx + 0.5, f.gy + 0.5) * (f.state === "falling" ? 1 - f.fallT ** 2 : 1);
}
function surface(b: Building, r: RoofSection) {
  const cs = b.cellSize;
  const xs = r.verts.map((v) => Math.round((v.x - b.x) / cs)),
    ys = r.verts.map((v) => Math.round((v.y - b.y) / cs));
  const x = Math.min(...xs),
    y = Math.min(...ys),
    u = Math.max(...xs),
    v = Math.max(...ys);
  const oversail =
    b.archetypeId === pump || b.archetypeId === office || b.archetypeId === storage ? 0.23 : 0.09;
  const ax = x === 0 ? -oversail : 0,
    ay = y === 0 ? -oversail : 0;
  const w = (u - x) * cs + (u === b.w ? oversail : 0) - ax,
    d = (v - y) * cs + (v === b.d ? oversail : 0) - ay;
  const at = (i: number, h: number, j = 0) => {
    const gx = x + i * (u - x),
      gy = y + j * (v - y);
    const p = {
      x: b.x + x * cs + ax + w * i,
      y: b.y + y * cs + ay + d * j,
      z: (r.floor + 1) * FLOOR_Z + rise(b, gx, gy) + h,
    };
    return r.sag || r.state !== "intact" ? displacedRoofVerts(r, [p])[0]! : p;
  };
  return { x, y, u, v, w, d, at };
}
export function shadow(b: Building, r: RoofSection) {
  if (!has(b)) return;
  const { at } = surface(b, r);
  return [at(0, 0, 0), at(1, 0, 0), at(1, 0, 1), at(0, 0, 1)];
}
function mast(p: DetailPen, detail: boolean) {
  p.box(0.11, 0.12, 0, 0.76, 0.69, 0.44, 0x806859);
  p.box(0.06, 0.07, 0.44, 0.86, 0.77, 0.073, cream);
  for (const x of [0.32, 0.61]) p.box(x, 0.36, 0.51, 0.045, 0.054, 1.39, steel);
  p.box(0.455, 0.36, 1.6, 0.06, 0.06, 0.99, steel);
  if (detail) {
    for (let i = 0; i < 5; i++) {
      const z = 0.5 + i * 0.28;
      p.poly(
        [
          [0.33, z],
          [0.37, z],
          [0.64, z + 0.29],
          [0.6, z + 0.29],
        ],
        zinc,
        0.423,
      );
      p.poly(
        [
          [0.6, z],
          [0.64, z],
          [0.37, z + 0.29],
          [0.33, z + 0.29],
        ],
        zinc,
        0.43,
      );
    }
    p.box(0.12, 0.39, 1.75, 0.76, 0.05, 0.049, zinc);
    for (const x of [0.11, 0.79]) p.box(x, 0.42, 1.29, 0.08, 0.069, 0.75, cream);
  }
  p.box(0.43, 0.334, 2.55, 0.11, 0.11, 0.106, 0xeb552e);
}
function dish(p: DetailPen) {
  p.box(0.29, 0.33, 0, 0.36, 0.24, 0.43, steel);
  const ring = (r: number) =>
    Array.from({ length: 20 }, (_, i) =>
      p.point(
        0.48 + Math.cos((i * Math.PI) / 10) * r,
        0.756 + Math.sin((i * Math.PI) / 10) * r,
        0.53 - Math.sin((i * Math.PI) / 10) * r * 0.49,
      ),
    );
  p.world(ring(0.43), steel);
  p.world(ring(0.395), cream);
  p.world(
    [
      p.point(0.14, 0.58, 0.64),
      p.point(0.16, 0.61, 0.64),
      p.point(0.55, 0.88, 0.99),
      p.point(0.83, 0.58, 0.64),
      p.point(0.85, 0.61, 0.64),
      p.point(0.55, 0.95, 0.99),
    ],
    steel,
  );
  p.box(0.47, 0.907, 0.87, 0.148, 0.132, 0.135, dark);
}
function plenum(p: DetailPen, detail: boolean, color: number, snow: boolean) {
  // Intake penthouse spanning the back row of two-cell bays.
  p.box(0, 0.036, 0.026, 1, 0.37, 1.13, color);
  p.box(0.023, 0.39, 0.167, 0.956, 0.023, 0.85, dark);
  if (detail) for (let z = 0.225; z < 1; z += 0.103) p.rect(0.028, z, 0.945, 0.032, zinc, 0.417);
  for (const x of [0.01, 0.336, 0.66, 0.972]) p.box(x, 0.403, 0.1, 0.017, 0.027, 0.98, steel);
  p.box(0, 0.013, 1.15, 1, 0.432, 0.097, snow ? 0xe8eef1 : zinc);
  if (detail) {
    for (const x of [0.13, 0.54, 0.88]) p.box(x, 0.039, 1.25, 0.009, 0.376, 0.023, cream);
    p.box(0.93, 0.439, 0.012, 0.021, 0.165, 0.296, zinc);
  }
}
export function panel(
  g: Graphics,
  b: Building,
  r: RoofSection,
  alpha: number,
  snow: boolean,
  detail: boolean,
) {
  if (!has(b)) return false;
  const id = b.archetypeId,
    { at, x, y, u, v, w, d } = surface(b, r),
    color = accent(b);
  const p = new DetailPen(g, at, alpha, 1);
  const metal = id === pump || id === office || id === storage;
  const top =
    id === pump
      ? copper
      : id === office
        ? 0x526778
        : id === storage
          ? 0xa3b1b4
          : id === hall
            ? 0xc2c7c4
            : id === works
              ? 0x797c78
              : 0x625a56;
  const sheet = snow ? 0xe5edf1 : shade(top, 0.96 + 0.08 * address(b, r.id + 122));
  const edge = metal ? (id === storage ? color : steel) : id === hall ? color : cream;
  // Fill the soffit down to the actual wall, including the triangular gable.
  const base = (i: number, j: number) => at(i, -rise(b, x + (u - x) * i, y + (v - y) * j) - 0.04, j);
  p.world([base(0, 1), base(1, 1), at(1, 0, 1), at(0, 0, 1)], shade(edge, 0.67));
  p.world([base(1, 0), base(1, 1), at(1, 0, 1), at(1, 0, 0)], shade(edge, 0.85));
  p.world([at(0, 0, 0), at(1, 0, 0), at(1, 0, 1), at(0, 0, 1)], sheet);
  if (detail) {
    const count = metal ? Math.round(w / 0.44) : 1;
    for (let i = 0; i < count; i++) {
      const rib = metal ? 0.034 : 0.014;
      if (id === pump) p.box(0, i / count + 0.014, 0, 1, 0.024, rib, shade(sheet, 0.76));
      else p.box(i / count + 0.015, 0, 0, 0.033 / w, 1, rib, shade(sheet, 0.81));
    }
    if (!metal) p.box(0, 0.017, 0, 1, 0.028 / d, 0.007, shade(sheet, 0.84));
    const patch = address(b, 518 + r.id);
    if (patch < 0.22 && !snow) p.box(0.15, 0.22, 0.009, 0.22, 0.38, 0.008, shade(top, 0.89));
  }
  if (id === pump) {
    if (u === 2) p.box(0.919, 0, 0.02, 0.08, 1, 0.094, 0x93ac94);
    if (x === 2 && (y === 1 || y === 2 || y === 3)) {
      p.box(-0.28, 0, 0.032, 0.57, 1, 0.44, steel);
      p.box(0.271, 0, 0.09, 0.029, 1, 0.31, glass);
      for (const j of [0, 0.5]) p.box(0.301, j, 0, 0.035, 0.065, 0.49, cream);
      p.box(-0.333, 0, 0.47, 0.695, 1, 0.095, 0x638f80);
    }
  } else if (id === storage) {
    if (v === b.d) {
      p.box(0, 0.972, -0.114, 1, 0.054, 0.141, zinc);
      if (detail)
        for (let k = 0; k < 2; k++) p.box(0.13 + 0.52 * k, 0.965, -0.144, 0.027, 0.087, 0.135, steel);
    }
  } else if (id === hall) {
    if (!y) plenum(p, detail, color, snow);
    if (detail) {
      for (let k = 0; k < 2; k++) {
        const j = 0.888 + k * 0.045;
        p.box(0, j, 0.04, 1, 0.027, 0.09, k === 0 ? 0x497595 : 0xac694b);
        p.box(0.5, j - 0.005, 0.027, 0.025, 0.036, 0.129, zinc);
      }
      for (const i of [0.092, 0.88]) p.box(i, 0.766, 0.026, 0.084, 0.072, 0.084, steel);
    }
  } else if (id === exchange) {
    if (x === 2 && y === 2) mast(p, detail);
    if (x === 3 && y === 3) dish(p);
    if (x === 3 && y === 1) dish(p);
    if (detail && x === 2 && y > 2) p.box(0.18, 0, 0.01, 0.089, 1, 0.07, zinc);
  } else if (id === works) {
    if (r.floor === 1 && x >= 2 && x < 5 && (y === 2 || y === 3)) {
      p.box(0, 0, 0.01, 1, 1, 0.21, steel);
      p.box(0.045, 0.055, 0.22, 0.91, 0.89, 0.291, 0x68949a);
      p.box(0.441, 0, 0.512, 0.057, 1, 0.038, zinc);
      p.box(0.02, 0.889, 0.51, 0.96, 0.06, 0.042, zinc);
    }
  } else if (id === office && y === 1 && x >= 2 && x <= 4) {
    p.box(0, 0.22, 0.015, 1, 0.56, 0.62, color);
    p.rect(0.059, 0.08, 0.882, 0.487, glass, 0.794);
    p.rect(0.088, 0.354, 0.82, 0.156, 0x80a4ac, 0.8);
    p.rect(0.474, 0.08, 0.047, 0.5, steel, 0.81);
    p.box(0, 0.173, 0.636, 1, 0.689, 0.073, zinc);
  }
  if (!metal) {
    const h = id === exchange ? 0.35 : id === hall ? 0.174 : 0.222;
    const band = (i: number, j: number, l: number, k: number) => {
      p.box(i, j, 0, l, k, h, id === exchange ? 0xac7958 : edge);
      p.box(i, j, h, l, k, 0.054, snow ? 0xffffff : id === works ? copper : zinc);
    };
    if (!x) band(0, 0, 0.132 / w, 1);
    if (!y) band(0, 0, 1, 0.132 / d);
    if (u === b.w || (id === works && u === 6)) band(1 - 0.132 / w, 0, 0.132 / w, 1);
    if (v === b.d) band(0, 1 - 0.132 / d, 1, 0.132 / d);
    if (id === exchange && (u === b.w || v === b.d)) {
      const q = v === b.d;
      p.box(q ? 0.075 : 0.79, q ? 0.79 : 0.075, 0, q ? 0.85 : 0.21, q ? 0.21 : 0.85, 0.49, 0xc6a080);
      p.box(q ? 0.23 : 0.79, q ? 0.79 : 0.23, 0.48, q ? 0.54 : 0.21, q ? 0.21 : 0.54, 0.18, cream);
    }
  }
  return true;
}

// A condenser can occupy the rear half of a two-cell sheet. Paint it after
// the entire bearing panel, including any lip beyond the cell boundary.
export function mountDepth(b: Building, f: RooftopFixture) {
  if (!has(b) || f.fallen || f.state !== "mounted") return -Infinity;
  return (
    Math.max(
      ...rooftopSupports(b, f)
        .filter((r) => r.state !== "gone")
        .map((r) => roofPainterDepth(displacedRoofVerts(r))),
    ) + 5
  );
}
