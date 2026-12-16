import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellPresent, type Building, type RoofSection, type RooftopFixture } from "../../structure/types";
import { roofCoverage, applyBrokenRoofEdge, displacedRoofVerts, industrialRoofOpen } from "../../structure/roof";
import { roofCommandDepth } from "../interiorDraw";
import { rooftopCells, rooftopSupports } from "../../structure/rooftop";
import { DetailPen as Pen } from "../facadeDetails";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  cold,
  freight,
  store,
  hub,
  recycle,
  works,
  steel,
  ink,
  iron,
  silver,
  cream,
  yellow,
  glass,
  style,
  louvre,
} from "./style";

// A long freezer can move its covering sheet ahead of a chiller.
// Reuse the sheet's resolved paint order while the chiller is mounted.
export function mountDepth(b: Building, f: RooftopFixture) {
  if (f.fallen || f.state !== "mounted") return -Infinity;
  let n = -Infinity;
  for (const r of rooftopSupports(b, f))
    if (r.state !== "gone") n = Math.max(n, roofCommandDepth(b, r, displacedRoofVerts(r)) + 5);
  return n;
}

// Each sheet owns exactly its own length of joist. The pitch comes from
// the actual clipped vertices, including the small eave overhang.
function bay(g: Graphics, b: Building, r: RoofSection, a: number) {
  const xs = r.verts.map((v) => v.x),
    ys = r.verts.map((v) => v.y);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    d = Math.max(...ys) - y;
  const v = r.verts[0],
    tx = r.verts.find((q) => Math.abs(q.y - v.y) < 0.001 && Math.abs(q.x - v.x) > 0.001),
    ty = r.verts.find((q) => Math.abs(q.x - v.x) < 0.001 && Math.abs(q.y - v.y) > 0.001);
  const dx = tx ? (tx.z - v.z) / (tx.x - v.x) : 0,
    dy = ty ? (ty.z - v.z) / (ty.y - v.y) : 0;
  const moving = r.state !== "intact" || r.sag > 0 || r.fallT > 0;
  const p = new Pen(
    g,
    (i, h, j = 0) => {
      const pt = { x: x + i * w, y: y + j * d, z: v.z + (x + i * w - v.x) * dx + (y + j * d - v.y) * dy + h };
      return moving ? displacedRoofVerts(r, [pt])[0] : pt;
    },
    a,
    1,
  );
  const cells = roofCoverage(r),
    u = Math.min(...cells.map((c) => c.gx)),
    t = Math.min(...cells.map((c) => c.gy));
  return { p, b, r, x, y, w, d, dx, dy, u, t, cells, s: style(b), moving };
}
type Bay = ReturnType<typeof bay>;

function openWeb({ p, b, r, x, y, w, d, cells, s, u }: Bay, detail: boolean) {
  const long = b.archetypeId === hub,
    h = long ? 0.61 : b.archetypeId === works ? 0.369 : 0.497;
  const gauge = long ? 0.029 : 0.051;
  const i = r.bay ? (b.x + (r.bay.minX + 0.45) * b.cellSize - x) / w : 0.156;
  const tone = s.frame;
  const web = p.plane((v, z, k = 0) => p.point(i + k, z, v), 1);
  web.box(0, -gauge, -h, 1, gauge * 2, 0.074, tone);
  web.box(0, -gauge, -0.141, 1, gauge * 2, 0.068, tone);
  for (let j = 0; j < 2; j++) {
    const a = j ? -0.096 : -h + 0.05,
      c = j ? -h + 0.05 : -0.096;
    web.poly(
      [
        [j * 0.5, a],
        [j * 0.5 + gauge, a],
        [(j + 1) * 0.5, c],
        [(j + 1) * 0.5 - gauge, c],
      ],
      tone,
      0.01,
    );
  }
  p.box(0, 0.914, -0.203, 1, 0.064, 0.105, iron);
  if (detail) {
    p.box(0, 0.417, -0.125, 1, 0.048, 0.086, silver);
    web.box(0.485, -gauge, -h, 0.03, gauge * 2, h - 0.119, tone);
    web.rect(0.439, -0.204, 0.122, 0.141, silver, gauge + 0.005);
    if ((u % 4 === 0 || !r.bay) && cells.length > 1) {
      p.box(0.394, 0.425, -0.266, 0.294, 0.065, 0.159, iron);
      p.box(0.387, 0.416, -0.272, 0.311, 0.078, 0.06, cream);
    }
  }
  // Shoes are on the physical bearing cells, never on an arbitrary
  // replacement column. The web itself follows the sagging panel.
  if (r.state === "falling") return;
  for (const c of r.support) {
    const cell = b.grid[r.floor]?.[c.gx]?.[c.gy];
    if (!cell || !cellPresent(cell) || !cells.some((q) => q.gx === c.gx && q.gy === c.gy)) continue;
    const j = (b.y + (c.gy + 0.5) * b.cellSize - y) / d;
    web.box(j - 0.064, -0.073, -h - 0.067, 0.128, 0.146, 0.127, iron);
    if (detail) web.rect(j - 0.04, -h - 0.026, 0.081, 0.052, yellow, 0.079);
  }
}
export function frame(g: Graphics, b: Building, r: RoofSection, a: number, detail: boolean) {
  if (r.state !== "gone") openWeb(bay(g, b, r, a), detail);
}

const layouts = new WeakMap<Building, Set<number>>();
function clear({ b, r, cells }: Bay) {
  let taken = layouts.get(b);
  if (!taken) {
    taken = new Set();
    for (const q of b.rooftop) for (const c of rooftopCells(q)) taken.add((q.floor * b.d + c.gy) * b.w + c.gx);
    layouts.set(b, taken);
  }
  return !cells.some((c) => taken.has((r.floor * b.d + c.gy) * b.w + c.gx));
}
function northlight(p: Pen, frame: number, h: number, detail: boolean, flat = false) {
  p.box(0.009, 0.136, 0.018, 0.982, 0.721, 0.139, iron);
  const a = 0.156,
    b = flat ? h : 0.196;
  p.world(
    [p.point(0.023, a, 0.158), p.point(0.023, b, 0.158), p.point(0.023, h, 0.814), p.point(0.023, a, 0.814)],
    frame,
  );
  p.world(
    [p.point(0.978, a, 0.158), p.point(0.978, b, 0.158), p.point(0.978, h, 0.814), p.point(0.978, a, 0.814)],
    frame,
  );
  p.rect(0.021, 0.137, 0.961, h - 0.137, ink, 0.811);
  p.rect(0.038, 0.172, 0.921, h - 0.227, glass, 0.821);
  p.rect(0.038, h - 0.114, 0.921, 0.071, 0xb4dcdc, 0.825);
  if (detail) for (let i = 1; i <= 3; i++) p.rect(i / 4 - 0.012, 0.158, 0.023, h - 0.158, silver, 0.83);
  const cap = (lo: number, hi: number, c: number) => {
    p.world([p.point(lo, b, 0.139), p.point(hi, b, 0.139), p.point(hi, h, 0.847), p.point(lo, h, 0.847)], c);
  };
  cap(0, 1, frame);
  if (detail) for (const i of [0.01, 0.49, 0.964]) cap(i, i + 0.024, shade(frame, 1.32));
  p.box(0, 0.802, h - 0.043, 1, 0.066, 0.069, silver);
}
function flue(p: Pen, c: number, h: number, detail: boolean) {
  p.box(0.138, 0.103, 0, 0.727, 0.768, 0.162, iron);
  p.box(0.224, 0.184, 0.122, 0.562, 0.569, h - 0.122, c);
  if (detail) for (let j = 0.31; j < h - 0.13; j += 0.271) p.rect(0.224, j, 0.562, 0.022, shade(c, 0.51), 0.758);
  p.box(0.17, 0.14, h - 0.112, 0.667, 0.661, 0.146, cream);
  p.box(0.211, 0.17, h, 0.582, 0.613, 0.132, c);
  p.box(0.29, 0.259, h + 0.135, 0.41, 0.423, 0.011, ink);
}
function extractor(p: Pen, color: number, h: number, detail: boolean) {
  p.box(0.173, 0.164, 0.026, 0.651, 0.664, 0.132, iron);
  p.box(0.304, 0.31, 0.151, 0.387, 0.367, h - 0.197, color);
  p.box(0.254, 0.248, h - 0.37, 0.49, 0.49, 0.339, iron);
  if (detail) louvre(p, 0.301, h - 0.342, 0.393, 0.252, 0.757);
  p.box(0.203, 0.196, h - 0.042, 0.594, 0.595, 0.089, color);
}

function equipment(q: Bay, detail: boolean) {
  const { p, b, t, u, r, s } = q,
    id = b.archetypeId;
  if (id === works) {
    if (u === 0 && t === 1) flue(p, s.wall, 1.77, detail);
    else if (t === Math.floor(b.d / 2) && u >= 1 && u < b.w - 1) northlight(p, s.accent, 0.553, detail, true);
    else if (u === b.w - 1 && t === 0) extractor(p, silver, 0.68, detail);
  } else if (id === steel) {
    if (t === Math.floor(b.d / 4) * 2) northlight(p, s.accent, 0.715, detail, true);
    else if (t === 0 && u === 0) extractor(p, s.accent, 1.247, detail);
    else if (t === 0 && u === 2) extractor(p, iron, 0.772, detail);
  } else if (id === recycle) {
    if (u % 6 === 0 && t <= b.d - 3) northlight(p, s.accent, 0.823, detail);
    else if (u % 6 === 2 && t === 0) extractor(p, s.edge, 1.41, detail);
    else if (t === 2 || t === 4) {
      p.box(0.311, 0, 0.017, 0.325, 1, 0.215, iron);
      p.box(0.356, 0, 0.193, 0.235, 1, 0.133, silver);
      if (detail) p.box(0.327, 0.481, 0.289, 0.292, 0.042, 0.088, s.edge);
    }
  } else if (id === store) {
    if (t === 2 || t === 4) northlight(p, t === 4 ? s.accent : 0x724435, t === 4 ? 1.021 : 0.69, detail);
    else if (t === 0 && u === 2) extractor(p, iron, 0.647, detail);
  } else if (id === freight) {
    if (t === 2) northlight(p, s.frame, 0.773, detail);
    else if (t === 0 && u % 6 === 2) extractor(p, silver, 0.761, detail);
  } else if (id === cold) {
    if (u === 8 || u === 10) {
      if (t === 0) extractor(p, s.accent, 1.296, detail);
      else if (t < 8) {
        p.box(0.128, 0.028, 0.001, 0.694, 0.954, 0.101, iron);
        for (const i of [0.21, 0.545]) {
          p.box(i, 0, 0.062, 0.151, 1, 0.196, silver);
          if (detail) {
            p.box(i - 0.01, 0.219, 0.194, 0.173, 0.066, 0.083, s.accent);
            p.box(i - 0.013, 0.818, 0.194, 0.174, 0.041, 0.097, cream);
          }
        }
        if (t === 4) p.box(0.207, 0.308, 0.275, 0.523, 0.421, 0.321, s.accent);
      }
    }
  } else if (id === hub) {
    if (r.floor && u === 26) extractor(p, iron, 1.44, detail);
    else if (r.floor && t === 18) northlight(p, s.edge, 1.091, detail, true);
    else if (!r.floor && (u % 6 === 2 || t % 8 === 2)) {
      const hatch = u % 6 === 2;
      if (!hatch && u % 6 === 0) {
        p.box(0.35, 0, 0.019, 0.338, 1, 0.177, iron);
        extractor(p, s.edge, 0.916, detail);
        return;
      }
      p.box(0.148, 0.158, 0.018, 0.704, 0.677, 0.123, iron);
      p.box(0.181, 0.186, 0.117, 0.641, 0.621, hatch ? 0.11 : 0.27, hatch ? 0x9bced5 : s.edge);
      if (detail)
        for (let j = 1; j < 4; j++)
          p.box(0.157 + j * 0.161, 0.18, hatch ? 0.216 : 0.376, 0.018, 0.641, 0.036, silver);
    }
  }
}

// Close shed ends a cell at a time. Fascia remains part of the sheet;
// the infill below disappears when either that sheet or its wall leaves.
function ends(q: Bay, detail: boolean) {
  const { p, b, r, s, x, y, w, d, cells, moving } = q;
  const base = (r.floor + 1) * H;
  for (const c of cells) {
    const cell = b.grid[r.floor]?.[c.gx]?.[c.gy];
    for (const front of [true, false]) {
      if (front ? c.gy !== b.d - 1 : c.gx !== b.w - 1) continue;
      const size = front ? w : d,
        cs = b.cellSize;
      const lo = Math.max(0, (front ? b.x - x + c.gx * cs : b.y - y + c.gy * cs) / size);
      const end = front ? c.gx === b.w - 1 : c.gy === b.d - 1;
      const hi = end ? 1 : Math.min(1, lo + cs / size);
      const e = front ? p : p.plane((i, h, j = 0) => p.point(j, h, i), 1);
      const a = e.point(lo, 0, 1),
        z = e.point(hi, 0, 1);
      if (!moving && cell && cellPresent(cell) && Math.max(z.z, a.z) > base + 0.044) {
        const h1 = base - a.z,
          h2 = base - z.z;
        e.poly(
          [
            [lo, h1],
            [hi, h2],
            [hi, 0],
            [lo, 0],
          ],
          shade(front ? s.wall : s.frame, 0.87),
          0.968,
        );
        if (detail) {
          const l = (lo + hi) * 0.5;
          e.poly(
            [
              [l - 0.017, (h1 + h2) * 0.5],
              [l + 0.017, (h1 + h2) * 0.5],
              [l + 0.017, 0],
              [l - 0.017, 0],
            ],
            s.frame,
            0.983,
          );
        }
      }
      e.rect(lo, -0.117, hi - lo, 0.154, s.frame, 1.001);
    }
  }
}

export function panel(g: Graphics, b: Building, r: RoofSection, a: number, snow: boolean, detail: boolean) {
  if (r.state === "gone") return true;
  if (b.placeRoof) return false;
  const q = bay(g, b, r, a),
    { p, u, t, s, cells, moving } = q;
  const broken = moving || industrialRoofOpen(b, r);
  if (broken) openWeb(q, detail);
  ends(q, detail);
  const skin = snow ? 0xdfe9eb : shade(s.roof, 0.965 + address(b, u * 3 + t * 57) * 0.074);
  const face = applyBrokenRoofEdge(b, r, displacedRoofVerts(r));
  if (broken) {
    for (let j = 0; j < face.length; j++) {
      const one = face[j],
        two = face[(j + 1) % face.length];
      p.world(
        [one, two, { ...two, z: Math.max(0.016, two.z - 0.141) }, { ...one, z: Math.max(0.016, one.z - 0.141) }],
        j % 2 ? iron : s.frame,
      );
    }
  }
  p.world(face, moving ? shade(skin, 0.792) : skin);
  if (moving) {
    // Creased steel and a torn strip of insulation on the falling sheet.
    p.world(
      [
        p.point(0.007, 0.025, 0.558),
        p.point(0.679, 0.083, 0.316),
        p.point(0.316, 0.043, 0.569),
        p.point(0.021, 0.056, 0.667),
      ],
      iron,
    );
    p.world([p.point(0.295, 0.052, 0.491), p.point(0.755, 0.071, 0.217), p.point(0.349, 0.066, 0.498)], cream);
  }
  if (detail) {
    const count = b.archetypeId === works ? 3 : b.archetypeId === hub ? 4 : 6;
    for (let j = 1; j < count; j++) {
      const k = j / count;
      p.box(k, 0.018, 0.007, 0.013, 0.965, 0.018, shade(skin, 1.13));
    }
    p.box(0.006, 0.013, 0.001, 0.982, 0.013, 0.017, shade(skin, 0.79));
    if (!snow && address(b, 16 * u + t) > 0.63) {
      const wash = p.plane(p.point, 1, 0.138);
      for (let i = 0; i < 3; i++) wash.box(0.038 + i * 0.058, 0.039, 0.004, 0.04, 0.38 - i * 0.064, 0.013, iron);
    }
  }
  const atFront = cells.some((c) => c.gy === b.d - 1),
    atEnd = cells.some((c) => c.gx === b.w - 1);
  const trim = snow ? cream : s.edge;
  if (atFront) p.box(0, 0.931, 0.002, 1, 0.079, 0.097, trim);
  if (atEnd) p.box(0.942, 0, 0.002, 0.07, 1, 0.099, trim);
  if (!u) p.box(0, 0, 0.002, 0.055, 1, 0.114, trim);
  if (!t) p.box(0, 0, 0.002, 1, 0.055, 0.112, trim);
  if (clear(q)) equipment(q, detail);
  return true;
}
