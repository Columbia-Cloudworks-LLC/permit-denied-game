import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { displacedRoofVerts, roofCoverage } from "../../structure/roof";
import { rooftopCells } from "../../structure/rooftop";
import type { Building, RoofSection } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { address } from "../homeStyles";
import { shade } from "../palette";
import { bounds, gold, graphite, ink, steel, white } from "../offices/style";
import { court, crown, needle, pair, plaza, wave, deco, style, union } from "./style";

function housing(p: Pen, h: number, frame: number, glass: number, detail: boolean, snow: boolean) {
  p.box(0.005, 0.005, 0, 0.99, 0.99, h, frame);
  for (const side of [p, p.plane((u, z, d) => p.point(d ?? 0, z, u), 1)]) {
    side.rect(0.078, 0.163, 0.844, h - 0.298, glass, 1);
    if (detail) {
      for (let j = 0; j < 4; j++)
        side.rect(0.093, 0.228 + (j * (h - 0.312)) / 4, 0.817, 0.048, shade(frame, 0.62), 1.016);
      side.rect(0.441, 0.108, 0.118, h - 0.189, frame, 1.024);
    }
  }
  p.box(-0.009, -0.009, h - 0.065, 1.018, 1.018, 0.111, snow ? white : frame);
}

function mast(p: Pen, z: number, h: number, power: boolean) {
  p.box(0.324, 0.324, z, 0.352, 0.352, 0.385, graphite);
  p.box(0.416, 0.416, z + 0.259, 0.168, 0.168, h * 0.42, steel);
  p.box(0.466, 0.466, z + h * 0.42, 0.068, 0.068, h * 0.58, white);
  for (let i = 0; i < 3; i++)
    p.box(0.462, 0.462, z + h * (0.57 + i * 0.152), 0.076, 0.076, h * 0.073, 0xc14930);
  p.box(0.419, 0.419, z + h, 0.162, 0.162, 0.139, power ? 0xff6237 : graphite);
}

// A stepped pavilion composed of independent castings. Even the narrow
// pinnacle rides the roof section underneath it through the entire drop.
function lantern(p: Pen, b: Building, radius: number, detail: boolean, snow: boolean) {
  const s = style(b),
    tall = b.archetypeId === deco,
    h = radius === 0 ? (tall ? 4.01 : 3.17) : radius === 1 ? 2.374 : 1.032;
  const patina = tall ? 0x408375 : 0x287266;
  housing(p, h, s.frame, b.powerOut ? graphite : 0x66432c, detail, snow);
  for (const q of [p, p.plane((u, z, d = 0) => p.point(d, z, u), 1)]) {
    for (let j = 0; j < 3; j++) {
      const u = 0.095 + 0.321 * j;
      q.rect(u, 0.11, 0.143, h - 0.16, s.trim, 1.032);
      if (detail) q.rect(u + 0.034, 0.218, 0.044, h - 0.444, gold, 1.048);
    }
  }
  if (radius > 0) {
    p.box(0.019, 0.019, h, 0.962, 0.962, 0.166, patina);
    if (radius === 1) p.box(0.104, 0.104, h + 0.162, 0.792, 0.792, 0.261, shade(patina, 1.23));
    return;
  }
  const top = 2.22;
  const v = p.point,
    peak = v(0.5, h + top, 0.5);
  p.world([v(0, h, 1), v(1, h, 1), peak], patina);
  p.world([v(1, h, 1), v(1, h, 0), peak], snow ? white : shade(patina, 1.47));
  p.world([v(0.915, h, 1), v(1, h, 0.915), peak], gold);
  if (!radius) mast(p, h + top - 0.136, tall ? 2.12 : 1.488, !b.powerOut);
}
function rim(p: Pen, b: Building, i: number, n: number, top: boolean, detail: boolean, snow: boolean) {
  const id = b.archetypeId,
    s = style(b);
  const edge = i === 0 || i === n - 1;
  const high =
    id === crown
      ? edge
        ? 2.14
        : 1.54
      : id === deco
        ? edge
          ? 1.66
          : 0.881
        : id === union
          ? 0.98
          : id === plaza
            ? 0.748
            : id === pair && edge
              ? 0.91
              : 0.415;
  const h = top ? high : 0.322;
  p.box(0, 0.863, 0.003, 1, 0.158, h, s.frame);
  p.rect(0.013, 0.099, 0.974, h * 0.48, s.face, 1.027);
  if (top && (id === deco || id === crown || id === union || id === pair)) {
    const ribs = detail ? 4 : 2;
    for (let j = 0; j < ribs; j++) p.rect(j / ribs, 0.054, 0.103, h - 0.05, s.trim, 1.044);
    if (edge && (id === deco || id === crown)) p.box(0.343, 0.823, h, 0.283, 0.191, 0.56, s.trim);
  }
  p.box(0.002, 0.831, h, 0.996, 0.224, 0.097, snow ? white : s.trim);
  if (!detail || top) return;
  for (let j = 0; j < 3; j++) p.box(0.028 + j * 0.345, 0.91, h + 0.082, 0.034, 0.045, 0.316, ink);
  p.rect(0.003, h + 0.391, 0.994, 0.052, graphite, 0.937);
}

// Only authored mounting sites participate. Damage cannot move a finial
// sideways to another tile or grow a replacement above a fallen unit.
const layouts = new WeakMap<Building, { reserved: Set<number>; peaks: { u: number; v: number }[] }>();
export function roofLayout(b: Building) {
  const hit = layouts.get(b);
  if (hit) return hit;
  const reserved = new Set<number>(),
    f = b.floors - 1,
    t = bounds(b, f);
  for (const q of b.rooftop)
    for (const c of rooftopCells(q)) reserved.add((q.floor * b.d + c.gy) * b.w + c.gx);
  const peaks: { u: number; v: number }[] = [];
  const place = (u0: number, v0: number, lo: number, hi: number) => {
    let best = Infinity,
      point;
    for (let u = lo; u <= hi; u++)
      for (let v = 0; v < t.d; v++) {
        if (reserved.has((f * b.d + t.y + v) * b.w + t.x + u)) continue;
        const score = (u - u0) ** 2 + (v - v0) ** 2;
        if (score < best) {
          best = score;
          point = { u, v };
        }
      }
    if (point) peaks.push(point);
  };
  switch (b.archetypeId) {
    case deco:
      place(3, 1, 1, t.w - 2);
      break;
    case pair:
    case needle: {
      const offset = b.archetypeId === pair ? 1 : 0;
      place(offset, 2, 0, 1);
      place(t.w - 1 - offset, 2, t.w - 2, t.w - 1);
    }
  }
  const result = { reserved, peaks };
  layouts.set(b, result);
  return result;
}

export function panel(g: Graphics, b: Building, r: RoofSection, a: number, snow: boolean, detail: boolean) {
  if (r.state === "gone" || b.placeRoof) return false;
  const { gx: x, gy: y } = roofCoverage(r)[0],
    f = r.floor,
    cs = b.cellSize,
    s = style(b),
    id = b.archetypeId;
  const t = bounds(b, f),
    u = x - t.x,
    v = y - t.y,
    top = f === b.floors - 1;
  const p = new Pen(
    g,
    (i, h, j = 0) => {
      const pt = { x: b.x + (x + i) * cs, y: b.y + (y + j) * cs, z: (f + 1) * H + h };
      return r.state === "intact" && !r.sag ? pt : displacedRoofVerts(r, [pt])[0];
    },
    a,
    1,
  );
  const rand = address(b, x * 461 + y * 71 + f),
    color = snow ? 0xdeecef : !top ? 0xb1a18e : id === wave ? 0x859fa7 : id === deco ? 0x507974 : 0x6d737a;
  const deck = shade(color, 0.93 + 0.119 * rand);
  p.box(-0.004, -0.004, -0.141, 1.008, 1.008, 0.15, deck);
  if (detail) {
    p.box(0.02, 0, 0.01, 0.026, 1, 0.008, shade(deck, 0.71));
    if (!top || u % 2) p.box(0, 0.938, 0.01, 1, 0.039, 0.007, shade(deck, 0.78));
    if (rand < 0.083) {
      p.box(0.366, 0.316, 0.019, 0.246, 0.264, 0.022, ink);
      for (let j = 0; j < 3; j++) p.box(0.385 + j * 0.084, 0.326, 0.041, 0.021, 0.247, 0.014, steel);
    }
  }
  const right = u === t.w - 1,
    front = v === t.d - 1;
  if (!u) p.box(0, 0.01, 0.01, 0.134, 0.99, 0.312, s.frame);
  if (!v) p.box(0, 0, 0.016, 1, 0.134, 0.312, s.frame);
  if (front) rim(p, b, u, t.w, top, detail, snow);
  if (right)
    rim(
      p.plane((i, h, j = 0) => p.point(j, h, i), 1),
      b,
      v,
      t.d,
      top,
      detail,
      snow,
    );
  const { reserved, peaks } = roofLayout(b);
  if (reserved.has((f * b.d + y) * b.w + x)) return true;
  if (!top) {
    if (detail && (front || right) && (u + v) % 3 === 0) {
      p.box(0.152, 0.191, 0.016, 0.574, 0.517, 0.313, 0xbf8e6e);
      p.box(0.128, 0.173, 0.337, 0.621, 0.557, 0.283, snow ? white : 0x61844b);
    } else if (detail && rand < 0.14) p.box(0.222, 0.216, 0.009, 0.484, 0.371, 0.137, steel);
    return true;
  }
  if (id === pair || id === deco) {
    const radius = Math.min(...peaks.map((q) => Math.max(Math.abs(u - q.u), Math.abs(v - q.v))));
    if (radius <= (id === pair ? 1 : 2)) lantern(p, b, radius, detail, snow);
  } else if (id === needle && peaks.some((q) => q.u === u && q.v === v)) {
    housing(p, 1.18, s.frame, ink, detail, snow);
    mast(p, 1.19, 7.21, !b.powerOut);
  } else if (id === crown && u > 0 && u < t.w - 1) {
    housing(p, 2.01, s.trim, b.powerOut ? graphite : 0x7ccac3, detail, snow);
  } else if (id === union && (u === 1 || u === 2) && v > 0 && v < t.d - 1) {
    housing(p, 2.163, s.frame, ink, detail, snow);
    if (v === 2 && u === 1) mast(p, 2.21, 2.58, !b.powerOut);
  } else if (id === plaza && v === 2 && u > 0 && u < 5) housing(p, 1.44, s.frame, s.face, detail, snow);
  else if (id === court && u >= 2 && u <= 4 && (v === 2 || v === 3))
    housing(p, u === 3 ? 2.28 : 1.51, s.frame, s.face, detail, snow);
  else if (id === wave && v === 4 && u >= 2 && u <= 5) {
    p.box(0.022, 0.031, 0.021, 0.962, 0.956, 0.187, white);
    p.box(0.032, 0.081, 0.199, 0.936, 0.848, 0.03, snow ? white : 0x4ebcce);
    if (detail) p.box(0.088, 0.211, 0.225, 0.683, 0.053, 0.012, white);
  } else if (detail && v === 1 && u > 0 && u < t.w - 1) {
    p.box(0.001, 0.255, 0.031, 0.999, 0.45, 0.293, steel);
    p.box(0.42, 0.224, 0.037, 0.082, 0.508, 0.33, white);
  }
  return true;
}
