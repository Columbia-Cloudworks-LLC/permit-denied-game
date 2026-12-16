import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { displacedRoofVerts, roofCoverage } from "../../structure/roof";
import { rooftopCells } from "../../structure/rooftop";
import type { Building, RoofSection } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { address } from "../homeStyles";
import { shade } from "../palette";
import {
  archive,
  bounds,
  court,
  exchange,
  finishOf,
  gold,
  graphite,
  ink,
  slab,
  steel,
  studio,
  twins,
  white,
} from "./style";

function parapet(p: Pen, b: Building, i: number, n: number, top: boolean, detail: boolean, snow: boolean) {
  const id = b.archetypeId,
    s = finishOf(b),
    corner = i === 0 || i === n - 1;
  const h =
    id === twins
      ? 0.57
      : id === archive
        ? 0.97
        : id === exchange
          ? top
            ? 1.18
            : 0.56
          : id === studio
            ? 0.48
            : 0.31;
  const cap = snow ? white : s.frame;
  p.box(-0.002, 0.858, 0, 1.004, 0.145, h, s.frame);
  if (id === archive) {
    p.rect(0, 0.08, 1, 0.77, s.face, 1.005);
    if (detail) {
      const circle = (r: number, c: number) =>
        p.poly(
          Array.from({ length: 12 }, (_, k) => {
            const a = (k * Math.PI) / 6;
            return [0.5 + Math.cos(a) * r, 0.482 + 1.55 * Math.sin(a) * r];
          }),
          c,
          1.012,
        );
      circle(0.245, s.trim);
      circle(0.18, ink);
      circle(0.104, 0x4a676b);
      for (let j = 0; j < 4; j++) p.box(0.041 + j * 0.259, 1.018, 0.821, 0.092, 0.135, 0.155, s.frame);
    }
    p.box(-0.008, 0.786, h, 1.016, 0.48, 0.183, cap);
    p.box(-0.008, 0.801, h + 0.183, 1.016, 0.527, 0.081, s.trim);
  } else if (id === exchange) {
    p.rect(0, 0.037, 1, h * 0.89, 0x285c5a, 1.014);
    const center = Math.abs(i + 0.5 - n / 2);
    const rise = top ? (center < 1 ? 1.42 : corner ? 0.83 : 0.35) : corner ? 0.56 : 0.18;
    p.box(0.073, 0.841, 0.017, 0.233, 0.262, h + rise, s.frame);
    p.box(0.1, 0.863, h + rise, 0.172, 0.217, 0.211, s.trim);
    if (detail) {
      p.rect(0.144, 0.113, 0.048, h + rise - 0.186, gold, 1.11);
      p.rect(0.56, 0.087, 0.081, h - 0.135, s.trim, 1.024);
    }
    p.box(0.279, 0.846, h, 0.724, 0.2, 0.105, snow ? white : s.trim);
  } else {
    p.box(-0.008, 0.802, h, 1.016, 0.272, 0.056, cap);
    if (detail) {
      p.rect(0.018, 0.043, 0.969, h * 0.084, ink, 1.011);
      if (id === twins) {
        for (let k = 0; k < 3; k++) p.rect(0.05, 0.149 + 0.115 * k, 0.9, 0.046, ink, 1.02);
        p.rect(0.013, 0.018, 0.043, h, steel, 1.028);
      }
    }
  }
}

function planter(p: Pen, seed: number, detail: boolean, snow: boolean) {
  p.box(0.026, 0.48, 0.018, 0.948, 0.442, 0.292, 0xb78256);
  p.box(0.035, 0.485, 0.31, 0.928, 0.433, 0.065, 0x384533);
  const green = seed > 0.6 ? 0x5d883e : 0x779448;
  p.box(0.039, 0.524, 0.372, 0.926, 0.39, 0.25 + seed * 0.17, snow ? 0xc9d9d4 : green);
  if (!detail) return;
  for (let j = 0; j < 5; j++) {
    const lift = (j * seed + 0.9) % 1;
    p.box(
      0.05 + 0.186 * j,
      0.51 + lift * 0.12,
      0.52,
      0.179,
      0.24,
      0.126 + 0.193 * lift,
      snow ? white : shade(green, 1.04 + lift * 0.28),
    );
    if (lift > 0.32)
      p.box(
        0.045 + j * 0.187,
        0.854,
        0.18 - lift * 0.32,
        0.123,
        0.195,
        0.349 + lift * 0.28,
        shade(green, 0.82 + lift * 0.14),
      );
  }
}

function mechanical(p: Pen, tier: number, frame: number, detail: boolean, snow: boolean) {
  const cap = snow ? white : 0x9dabae;
  p.box(0.016, 0.037, 0.001, 0.97, 0.918, tier, frame);
  p.box(-0.005, 0.017, tier, 1.01, 0.958, 0.102, cap);
  if (detail) {
    for (const q of [p, p.plane((u, h, v = 0) => p.point(v, h, u), 1)]) {
      q.rect(0.078, 0.176, 0.843, tier - 0.268, graphite, 0.991);
      for (let j = 0.244; j < tier - 0.112; j += 0.119) q.rect(0.091, j, 0.815, 0.041, steel, 0.998);
      q.rect(0.475, 0.176, 0.045, tier - 0.233, frame, 1.004);
    }
  }
}

// All trim, landscape trays, ducts and service screens use the same pivot
// as the supporting membrane. Actual machines keep their own debris path.
export function panel(
  g: Graphics,
  b: Building,
  r: RoofSection,
  alpha: number,
  snow: boolean,
  detail: boolean,
) {
  if (r.state === "gone") return false;
  const { gx: x, gy: y } = roofCoverage(r)[0]!,
    f = r.floor,
    cs = b.cellSize,
    id = b.archetypeId,
    tier = bounds(b, f),
    s = finishOf(b),
    top = f === b.floors - 1;
  const p = new Pen(
    g,
    (u, h, v = 0) => {
      const pt = { x: b.x + (x + u) * cs, y: b.y + (y + v) * cs, z: (f + 1) * H + h };
      return r.state === "intact" && !r.sag ? pt : displacedRoofVerts(r, [pt])[0]!;
    },
    alpha,
    1,
  );
  const dx = x - tier.x,
    dy = y - tier.y,
    right = dx === tier.w - 1,
    front = dy === tier.d - 1;
  const seed = address(b, 71 * x + 47 * y + 353 * f);
  const color = snow
    ? 0xdfebe9
    : !top
      ? id === court
        ? 0xa48c72
        : 0x867d6e
      : id === slab
        ? 0x93a7a4
        : id === archive
          ? 0x795d52
          : id === exchange
            ? 0x527e74
            : 0x626874;
  const roof = shade(color, 0.966 + seed * 0.061);
  p.box(-0.004, -0.004, -0.171, 1.008, 1.008, 0.173, roof);
  if (detail) {
    const seam = shade(roof, 0.745);
    p.box(0.014, 0, 0.004, 0.024, 1, 0.008, seam);
    if (!top || dy % 2 === 1) p.box(0.006, 0.948, 0.003, 0.994, 0.027, 0.005, seam);
    if (!snow && seed < 0.137) {
      p.box(0.141, 0.137, 0.006, 0.66, 0.652, 0.012, seam);
      p.box(0.162, 0.196, 0.019, 0.614, 0.568, 0.009, shade(roof, 0.92));
    }
    if (front || right)
      p.box(
        right ? 0.72 : 0.015,
        front ? 0.686 : 0.016,
        0.005,
        right ? 0.166 : 0.973,
        front ? 0.187 : 0.969,
        0.007,
        seam,
      );
    if ((front && dx === 1) || (right && dy === 1)) {
      p.box(0.673, 0.624, 0.011, 0.181, 0.209, 0.016, ink);
      for (let j = 0; j < 3; j++) p.box(0.69 + j * 0.052, 0.631, 0.028, 0.013, 0.18, 0.012, steel);
    }
  }
  const turn = p.plane((u, h, v = 0) => p.point(v, h, u), 1);
  if (!dx) p.box(0.001, 0, 0.012, 0.112, 1, 0.252, s.frame);
  if (!dy) p.box(0, 0.001, 0.01, 1, 0.114, 0.252, s.frame);
  if (front) parapet(p, b, dx, tier.w, top, detail, snow);
  if (right) parapet(turn, b, dy, tier.d, top, detail, snow);
  const mounted = b.rooftop.some(
    (q) => q.floor === f && rooftopCells(q).some((v) => v.gx === x && v.gy === y),
  );
  if (mounted) return true;
  if (id === court && (!top || front || right)) {
    if (front || right) planter(front ? p : turn, seed, detail, snow);
    else if (detail && dy === 0) p.box(0.074, 0.329, 0.012, 0.842, 0.528, 0.27, 0x668344);
    return true;
  }
  if (top) {
    const center = Math.floor(tier.w / 2);
    if ((dy === 1 || (id === twins && dy === 2)) && Math.abs(dx - center) <= 1) {
      const high = id === twins ? 1.92 : id === exchange ? 2.29 : id === slab ? 1.16 : 1.43;
      mechanical(p, high, s.frame, detail, snow);
    } else if (dy === 2 && tier.d >= 5 && dx === center - 1) {
      p.box(0.125, 0.013, 0, 0.385, 0.955, 0.436, steel);
      for (let j = 0; j < 3; j++) p.box(0.095, 0.147 + j * 0.321, 0.435, 0.44, 0.038, 0.027, white);
    } else if (id === twins && dx === 1 && dy === 1) mechanical(p, 1.46, s.frame, detail, snow);
    else if (id === studio && dy === 3 && dx > 0 && dx < tier.w - 1) {
      p.box(0.069, 0.163, 0, 0.862, 0.674, 0.199, ink);
      p.box(0.098, 0.193, 0.195, 0.804, 0.604, 0.081, 0x80acbb);
      p.box(0.476, 0.193, 0.276, 0.056, 0.605, 0.026, white);
    }
  }
  return true;
}
