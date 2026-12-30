import { drawWorldPoly } from "../drawIso";
import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../../game/constants";
import type { Building, RoofSection } from "../../structure/types";
import { displacedRoofVerts } from "../../structure/roof";
import type { FlatDeck } from "../buildingSurfaces";
import { DetailPen } from "../facadeDetails";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  house,
  gate,
  utility,
  wing,
  coach,
  style,
  materials,
  houseBlock,
  houseLayout,
  type Style,
} from "./style";

// Use the actual section extents (including half-panels along a ridge).
// Heights stay in the original building frame even on an isolated corner.
function rise(key: Style, id: string, w: number, d: number, x: number, y: number) {
  if (id === utility) return 0.18 + (0.81 * y) / d;
  if (id === wing) return 0.29 + Math.min(x - 1, 7 - x, y, 3 - y) * 0.85;
  const side = Math.min(x, w - x),
    end = Math.min(y, d - y),
    hip = Math.min(side, end);
  if (id === gate)
    return (
      0.26 + hip * (key === "alpine" ? 1.22 : key === "villa" ? 0.52 : 0.93)
    );
  const main = id === house;
  if (!main)
    return (
      0.17 + end * (key === "alpine" ? 0.93 : key === "prairie" ? 0.32 : 0.64)
    );
  switch (key) {
    case "atlantic":
      return (
        0.31 +
        Math.min(1.61, hip * 1.48) +
        0.14 * hip +
        Math.max(0, Math.min(side - 2, end - 2)) * 0.63
      );
    case "south":
      return 0.2 + hip * 0.57;
    case "prairie":
      return 0.16 + hip * 0.31;
    case "villa":
      return (
        0.27 +
        Math.max(end * 0.41, Math.min(side, Math.max(0, 3 - side)) * 0.96)
      );
    case "alpine":
      return (
        0.23 + Math.max(end * 0.87, Math.max(0, 2 - Math.abs(x - 4)) * 1.39)
      );
  }
}
type Bounds = { x0: number; y0: number; x1: number; y1: number };
function section(
  g: Graphics,
  b: Building,
  r: RoofSection | undefined,
  box: Bounds,
  key: Style,
  alpha: number,
  snow: boolean,
  detail: boolean,
) {
  // Resolve each loose bay against its own ridge, even when its neighbour
  // has already fallen or the main hall sits well back from the front wall.
  const block = houseBlock(b, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
  const ox = block?.x ?? 0, oy = block?.y ?? 0;
  const w = block?.w ?? b.w, depth = block?.d ?? b.d;
  const x0 = box.x0 - ox, x1 = box.x1 - ox, y0 = box.y0 - oy, y1 = box.y1 - oy;
  const cs = b.cellSize, id = b.archetypeId;
  const addition = block && block !== houseLayout(b)?.base;
  const main = id === house && !addition;
  const height = (x: number, y: number) => {
    if (!addition) return rise(key, id, w, depth, x, y);
    const slope = w < depth ? Math.min(x, w-x) : Math.min(y, depth-y);
    return .19 + Math.min(1.72, slope * (key === "alpine" ? .91 : .61));
  };
  const [base, trim, cover, wood] = materials(b, key),
    floor = r?.floor ?? 1;
  const z = (floor + 1) * FLOOR_Z;
  const move = (x: number, y: number, h: number) => {
    const pt = { x: b.x + (x + ox) * cs, y: b.y + (y + oy) * cs, z: z + h };
    return r && (r.state !== "intact" || r.sag)
      ? displacedRoofVerts(r, [pt])[0]!
      : pt;
  };
  const [left, right, near] = id === wing ? [1, 7, 3] : [0, w, depth];
  const over = key === "prairie" ? 0.44 : key === "alpine" ? 0.32 : 0.17;
  const point = (x: number, y: number, h = height(x, y)) =>
    move(
      x <= left ? left - over : x >= right ? right + over : x,
      y <= 0 ? -over : y >= near ? near + over : y,
      h,
    );
  const a = height(x0, y0),
    q = height(x1, y0),
    c = height(x1, y1),
    d = height(x0, y1);
  const A = point(x0, y0),
    B = point(x1, y0),
    C = point(x1, y1),
    D = point(x0, y1);
  type V = typeof A;
  const face = (color: number, ...pts: V[]) =>
    drawWorldPoly(g, pts, color, alpha);
  const X = Math.floor((x0 + x1) / 2),
    Y = Math.floor((y0 + y1) / 2);
  const tone = snow ? 0xe5edf2 : id === utility ? 0x66878c : cover;
  const broken = !!r && r.state !== "intact";
  // Fascias, gable infill and the cut timber lip belong to this panel.
  function edge(
    x: number,
    y: number,
    u: number,
    v: number,
    h: number,
    k: number,
    outer: boolean,
  ) {
    const lo = point(x, y, h - 0.16),
      hi = point(u, v, k - 0.16);
    if (outer) face(shade(base, 0.82), point(x, y, 0), point(u, v, 0), hi, lo);
    else if (broken) face(wood, point(x, y, 0.02), point(u, v, 0.02), hi, lo);
    face(
      outer ? trim : shade(cover, 0.68),
      lo,
      hi,
      point(u, v, k),
      point(x, y, h),
    );
    if (outer && detail)
      face(
        wood,
        point(x, y, h - 0.053),
        point(u, v, k - 0.053),
        point(u, v, k),
        point(x, y, h),
      );
  }
  edge(x1, y0, x1, y1, q, c, x1 === right);
  edge(x0, y1, x1, y1, d, c, y1 === near);
  const tint = 0.95 + 0.075 * address(b, 174 + X + 17 * Y);
  const plane = (dx: number, dy: number) =>
    shade(tone, tint + dx * 0.17 - dy * 0.16);
  if (a + c > q + d) {
    face(plane(q - a, c - q), A, B, C);
    face(plane(c - d, d - a), A, C, D);
  } else {
    face(plane(q - a, d - a), A, B, D);
    face(plane(c - d, c - q), B, C, D);
  }
  if (detail && !snow) {
    const lerp = (u: V, v: V, t: number) => ({
      x: u.x + (v.x - u.x) * t,
      y: u.y + (v.y - u.y) * t,
      z: u.z + (v.z - u.z) * t,
    });
    const seam = (s: V, t: V, u: V, v: V, k: number, w: number, col: number) =>
      face(
        col,
        lerp(s, t, k),
        lerp(u, v, k),
        lerp(u, v, k + w),
        lerp(s, t, k + w),
      );
    const clear = id === utility;
    for (let i = 0; i < (key === "villa" ? 5 : clear ? 2 : 1); i++)
      seam(
        A,
        B,
        D,
        C,
        i / (key === "villa" ? 5 : clear ? 2 : 1),
        clear ? 0.044 : 0.031,
        clear ? trim : shade(tone, 1.27),
      );
    if (clear || key === "atlantic" || key === "alpine")
      seam(A, D, B, C, 0.02, 0.043, clear ? wood : shade(tone, 0.8));
  }
  const center = (x0 + x1) / 2;
  const p = new DetailPen(
    g,
    (u, h, out = 0) => move(center - 0.5 + u, y0 + out, h),
    alpha,
    1,
  );
  const peak = Math.max(a, q, c, d);
  if (detail && key === "alpine") {
    // King posts and slats, one per edge tile below the cross gables.
    for (const front of [true, false]) {
      if (front ? y1 !== near : x1 !== right) continue;
      const low = Math.min(front ? d : q, c) - 0.16;
      if (low < 0.41) continue;
      const t = new DetailPen(
        g,
        (u, h, out = 0) =>
          front
            ? move(x0 + u * (x1 - x0), near + over + out, h)
            : move(right + over + out, y0 + u * (y1 - y0), h),
        alpha,
        1,
      );
      t.box(0.43, 0.01, 0, 0.14, 0.09, low, wood);
      for (let j = 0.19; j < low; j += 0.26)
        t.rect(0, j, 1, 0.034, wood, 0.028);
      t.box(0, 0, 0, 1, 0.12, 0.13, trim);
    }
  }
  // The villa lookout and carriage lantern split at the same panel
  // boundaries as the tiles beneath them. No detached roof ornaments.
  const lookout = main && key === "villa" && X >= 6 && Y >= 4 && Y <= 5;
  const lantern = id === coach && X >= 2 && X <= 3 && Y === 2;
  if (lookout || lantern) {
    const top = lookout ? 2.55 : peak + 0.65;
    const back = y1 - y0;
    p.box(
      0,
      0,
      Math.min(a, q, c, d),
      1,
      back,
      top - Math.min(a, q, c, d),
      base,
    );
    p.rect(0.17, top - 0.75, 0.66, 0.55, 0x352f2a, back + 0.013);
    p.rect(0.45, top - 0.76, 0.06, 0.58, trim, back + 0.02);
    p.box(0, 0, top - 0.11, 1, back, 0.14, trim);
    const cx = lookout ? 7 : 3,
      cy = lookout ? 5 : 2.5;
    const pt = (u: number, v: number) =>
      move(
        u,
        v,
        top +
          0.12 +
          0.73 *
            (1 -
              Math.max(Math.abs(cx - u), Math.abs(cy - v) * (lookout ? 1 : 2))),
      );
    face(
      shade(tone, X === cx ? 0.95 : 0.82),
      pt(x0, y0),
      pt(x1, y0),
      pt(x1, y1),
      pt(x0, y1),
    );
  }
  // One chimney stack per owned tile, with separate pots and flashing.
  if (
    main &&
    Y === 2 &&
    ((X === 1 && key !== "villa") || (X === 6 && key !== "south"))
  ) {
    const brick =
      key === "alpine" ? 0x8c8172 : key === "villa" ? base : 0x97523e;
    p.box(
      0.08,
      0.12,
      Math.min(a, q, c, d),
      0.84,
      0.77,
      peak - Math.min(a, q, c, d) + 0.13,
      wood,
    );
    p.box(0.16, 0.19, peak, 0.67, 0.6, 1.55, brick);
    p.box(0.09, 0.13, peak + 1.37, 0.81, 0.73, 0.19, trim);
    for (const i of [0.22, 0.57])
      p.box(i, 0.28, peak + 1.56, 0.19, 0.29, 0.29, 0x694239);
  }
  if (main && Y === depth - 1 && key === "atlantic" && [1, 3, 4, 6].includes(X)) {
    p.box(0.08, 0.13, 0.4, 0.84, 0.68, 1.13, trim);
    p.rect(0.21, 0.64, 0.58, 0.78, 0x283d4c, 0.82);
    p.rect(0.478, 0.64, 0.04, 0.78, trim, 0.83);
    p.poly(
      [
        [0, 1.53],
        [0.5, 1.94],
        [1, 1.53],
      ],
      wood,
      0.86,
    );
    for (const u of [0, 1])
      face(
        tone,
        p.point(u, 1.52, 0),
        p.point(0.5, 1.96, 0),
        p.point(0.5, 1.96, 0.87),
        p.point(u, 1.52, 0.87),
      );
  }
  if (main && key === "prairie" && X >= 2 && X < 6 && Y >= 2 && Y <= 4) {
    p.box(0, 0, 0.72, 1, y1 - y0, 0.94, 0x364957);
    p.rect(0.04, 1.02, 0.09, 0.6, trim, y1 - y0 + 0.01);
    p.rect(0.36, 1.02, 0.04, 0.6, trim, y1 - y0 + 0.01);
    p.rect(0.69, 1.02, 0.04, 0.6, trim, y1 - y0 + 0.01);
    p.box(-0.04, -0.05, 1.62, 1.08, y1 - y0 + 0.1, 0.18, wood);
    p.box(-0.04, -0.05, 1.8, 1.08, y1 - y0 + 0.1, 0.077, tone);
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
  const key = style(b);
  if (!key || (b.archetypeId === wing && r.floor === 0)) return false;
  if (r.state === "gone") return true;
  const xs = r.verts.map((p) => (p.x - b.x) / b.cellSize),
    ys = r.verts.map((p) => (p.y - b.y) / b.cellSize);
  const snap = (v: number, limit: number) =>
    Math.min(limit, Math.max(0, Math.round(v * 2) / 2));
  const clip = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(v * 2) / 2));
  const admin = b.archetypeId === wing;
  section(
    g,
    b,
    r,
    {
      x0: admin ? clip(Math.min(...xs), 1, 7) : snap(Math.min(...xs), b.w),
      x1: admin ? clip(Math.max(...xs), 1, 7) : snap(Math.max(...xs), b.w),
      y0: snap(Math.min(...ys), b.d),
      y1: snap(Math.max(...ys), admin ? 3 : b.d),
    },
    key,
    alpha,
    snow,
    detail,
  );
  return true;
}
export function deck(
  g: Graphics,
  b: Building,
  d: FlatDeck,
  alpha: number,
  snow: boolean,
  detail: boolean,
) {
  if (b.archetypeId !== wing || !d.floor) return;
  for (let x = d.gx0; x <= d.gx1; x++)
    for (let y = d.gy0; y <= d.gy1; y++)
      section(
        g,
        b,
        undefined,
        { x0: x, x1: x + 1, y0: y, y1: y + 1 },
        style(b)!,
        alpha,
        snow,
        detail,
      );
}
