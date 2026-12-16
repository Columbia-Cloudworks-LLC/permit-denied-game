import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../../game/constants";
import { displacedRoofVerts, roofCoverage } from "../../structure/roof";
import type { Building, RoofSection, RooftopFixture } from "../../structure/types";
import { drawWorldPoly } from "../drawIso";
import { roofShowsFrame } from "../interiorDraw";
import { DetailPen } from "../facadeDetails";
import { address } from "../homeStyles";
import { illuminate, roofSlopeLight } from "../lighting";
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

export function frame(b: Building) {
  return [barn, shed, orchard, stable, dairy].includes(b.archetypeId);
}

// Section coordinates run across the rafters (u), then along the ridge (v).
// Use absolute stations so breaking a bay never recentres the remaining roof.
function profile(id: string, u: number, span: number, run: number, station: number) {
  const edge = Math.min(u, span - u);
  switch (id) {
    case barn:
      return 0.48 + Math.min(edge, 1.5) * 1.87 + Math.max(0, edge - 1.5) * 0.52;
    case shed:
      return 0.55 + edge * 0.61;
    case dairy:
      return run >= 8 ? 0.28 + 0.12 * u : 0.34 + edge * 0.61;
    case poultry:
      return 0.2 + edge * 0.52;
    case stable:
      return 0.4 + edge * 0.74;
    case glass:
      return 0.23 + edge * 0.72;
    case feed:
      return 0.31 + edge * 0.79;
    case garden:
      return 0.3 + Math.min(Math.abs(u - 3), edge) * 0.94;
    case orchard:
      return 0.35 + (station < 3 ? u : 7 - u) * 0.48 + (station < 3 ? 1.12 : 0);
    default:
      return 0;
  }
}

function runsNorth(b: Building) {
  return [barn, feed, glass, garden].includes(b.archetypeId);
}

// Use the same pitch and hinge in the ground shadow as in the visible skin.
export function shadow(b: Building, r: RoofSection) {
  if (!farm(b) || b.archetypeId === elevator) return;
  const north = runsNorth(b),
    width = north ? b.w : b.d;
  const uv = r.verts.map((p) => {
    const x = Math.max(0, Math.min(b.w, (p.x - b.x) / b.cellSize));
    const y = Math.max(0, Math.min(b.d, (p.y - b.y) / b.cellSize));
    return north ? [x, y] : [y, x];
  });
  const station = Math.min(...uv.map((p) => p[0])),
    run = Math.min(...uv.map((p) => p[1]));
  return displacedRoofVerts(
    r,
    r.verts.map((v, i) => ({
      ...v,
      z: (r.floor + 1) * FLOOR_Z + profile(b.archetypeId, uv[i][0], width, run, station),
    })),
  );
}

export function gearLift(b: Building, f: RooftopFixture) {
  // The dairy vents sit on the raised milk-room ridge.
  return b.archetypeId === dairy ? (f.state === "falling" ? 1 - f.fallT ** 2 : 1) * 0.49 : 0;
}

type Point = { x: number; y: number; z: number };
type MapPoint = (u: number, v: number, h: number) => Point;

function cupola(
  g: Graphics,
  at: MapPoint,
  u: number,
  v: number,
  z: number,
  alpha: number,
  cap: number,
  detail: boolean,
) {
  const p = new DetailPen(g, (x, h, d = 0) => at(u + x - 0.5, v + d - 0.5, z + h * 1.3), alpha, 1);
  p.box(-0.09, -0.09, -0.42, 1.18, 1.18, 0.58, iron);
  p.box(-0.05, -0.05, 0.13, 1.1, 1.1, 0.13, ivory);
  p.box(0.04, 0.04, 0.25, 0.92, 0.92, 0.91, ivory);
  for (const east of [false, true]) {
    const q = new DetailPen(
      g,
      (x, h) => (east ? at(u + 0.465, v + x - 0.5, z + h * 1.3) : at(u + x - 0.5, v + 0.465, z + h * 1.3)),
      alpha,
      1,
    );
    q.rect(0.14, 0.32, 0.72, 0.73, ink);
    if (detail) for (let j = 0; j < 5; j++) q.rect(0.13, 0.35 + j * 0.14, 0.74, 0.057, 0xa49c85);
  }
  p.box(-0.105, -0.105, 1.14, 1.21, 1.21, 0.11, ivory);
  const apex = at(u, v, z + 2.56);
  for (let i = 0; i < 4; i++) {
    const corner = (k: number) =>
      at(u + [-0.74, 0.74, 0.74, -0.74][k % 4]!, v + [-0.74, -0.74, 0.74, 0.74][k % 4]!, z + 1.61);
    drawWorldPoly(g, [corner(i), corner(i + 1), apex], shade(cap, [1.1, 0.95, 0.66, 0.78][i]!), alpha);
  }
  if (detail) {
    p.box(0.475, 0.475, 1.88, 0.05, 0.05, 0.58, iron);
    p.poly(
      [
        [-0.02, 2.3],
        [0.18, 2.42],
        [0.18, 2.33],
        [0.89, 2.33],
        [1, 2.46],
        [1, 2.16],
        [0.89, 2.26],
        [0.18, 2.26],
        [0.18, 2.17],
      ],
      0xc69548,
      0.5,
    );
  }
}

export function panel(
  g: Graphics,
  b: Building,
  r: RoofSection,
  alpha: number,
  snow: boolean,
  detail: boolean,
  open = false,
) {
  const id = b.archetypeId;
  if (!farm(b) || id === elevator) return false;
  if (r.state === "gone") return true;
  const alongY = runsNorth(b);
  const cs = b.cellSize,
    z = (r.floor + 1) * FLOOR_Z,
    span = alongY ? b.w : b.d,
    length = alongY ? b.d : b.w;
  const bound = (value: number, limit: number) => Math.max(0, Math.min(limit, Math.round(value * 2) / 2));
  const xs = r.verts.map((v) => bound((v.x - b.x) / cs, b.w)),
    ys = r.verts.map((v) => bound((v.y - b.y) / cs, b.d));
  const [us, vs] = alongY ? [xs, ys] : [ys, xs];
  const u0 = Math.min(...us),
    u1 = Math.max(...us),
    v0 = Math.min(...vs),
    v1 = Math.max(...vs);
  const moving = r.state !== "intact" || r.sag > 0;
  const at: MapPoint = (u, v, h) => {
    const p = { x: b.x + (alongY ? u : v) * cs, y: b.y + (alongY ? v : u) * cs, z: z + h };
    return moving ? displacedRoofVerts(r, [p])[0]! : p;
  };
  const { wall, roof, trim } = finish(b);
  const face = (c: number, ...points: Point[]) => drawWorldPoly(g, points, c, alpha);
  const beam = (a: Point, c: Point, h: number, color: number) =>
    face(color, a, c, { ...c, z: c.z - h }, { ...a, z: a.z - h });
  const over = id === stable ? 0.52 : id === shed ? 0.34 : 0.23;
  const end = v1 === length || (id === dairy && v1 === 8);
  const eaves = (u: number) => (u === 0 ? -over : u === span ? span + over : u);
  const start = v0 === 0 ? -0.19 : v0,
    stop = v1 === length ? length + 0.22 : v1;
  const breaks =
    id === barn ? [1.5, 4, 6.5] : id === garden ? [1.5, 3, 4.5] : id === orchard ? [3] : [span / 2];
  const across = [
    u0,
    ...breaks.filter((x, i, a) => x > u0 && x < u1 && a.indexOf(x) === i).sort((a, b) => a - b),
    u1,
  ];
  // A tiled gable can lose only part of the next bay. Match the actual
  // strip of roof in front of this rafter, independent of the bearing wall.
  const cut =
    !end &&
    !moving &&
    !open &&
    detail &&
    b.roofs.some(
      (other) =>
        other.floor === r.floor &&
        (other.state === "gone" || other.state === "falling") &&
        roofCoverage(other).some(({ gx, gy }) =>
          alongY ? gy === v1 && gx >= u0 && gx < u1 : gx === v1 && gy >= u0 && gy < u1,
        ),
    );
  const framing = open || moving || id === glass || cut || roofShowsFrame(b, r);
  for (let k = 1; k < across.length; k++) {
    const a = across[k - 1]!,
      c = across[k]!;
    const rise = (u: number) => profile(id, u, span, v0, a);
    const h = rise(a),
      j = rise(c);
    const left = eaves(a),
      right = eaves(c);
    const A = at(left, start, h),
      B = at(right, start, j),
      C = at(right, stop, j),
      D = at(left, stop, h);
    const salt = Math.floor(v0) * 37 + Math.round(2 * a);
    const mill = address(b, salt + 901);
    const raw = snow ? 0xe5ebee : id === dairy && v0 >= 8 ? 0xb4b9b2 : roof;
    const lit = illuminate(
      shade(raw, 0.955 + mill * 0.081),
      Math.max(-1, Math.min(1, 0.18 + roofSlopeLight([A, B, C, D]) * 2.6)),
      1.22,
    );
    const steel = id === shed || id === glass || id === dairy;
    const wood = steel ? iron : 0x895834;
    // Timbers stay with their own hinged sheet, including the open centre of the hay mow.
    if (framing) {
      if (id === barn && (c <= 3 || a >= 5)) {
        face(
          shade(oak, 0.93 + 0.1 * mill),
          at(a, v0, 0.04),
          at(c, v0, 0.04),
          at(c, v1, 0.04),
          at(a, v1, 0.04),
        );
        beam(at(a, v1, 0.04), at(c, v1, 0.04), 0.18, 0x643c21);
        for (let l = 0; l < 4; l++)
          beam(at(a, v0 + l * 0.25, 0.045), at(c, v0 + l * 0.25, 0.045), 0.023, 0x764425);
        if ((a >= 1 && c <= 3) || (a >= 5 && c <= 7)) {
          const p = new DetailPen(g, (x, t, out = 0) => at(a + (c - a) * x, v0 + out, t), alpha, 1);
          if (v0 % 3 !== 0) {
            p.box(0.045, 0.07, 0.05, 0.91, 0.86, 0.53, shade(straw, 0.85 + mill * 0.2));
            for (const x of [0.21, 0.71]) p.box(x, 0.055, 0.05, 0.04, 0.89, 0.54, 0x966330);
          }
        }
      }
      if (v0 % 2 === 0 || v1 === length || moving || cut) {
        const v = cut ? v1 - 0.04 : v0 + 0.09;
        beam(at(a, v, 0.045), at(c, v, 0.045), 0.12, wood);
        beam(at(a, v, h - 0.09), at(c, v, j - 0.09), 0.14, wood);
        if (detail && Math.max(h, j) > 0.65) {
          beam(at(a, v, 0.055), at(c, v, j - 0.16), 0.106, wood);
          beam(at(a, v, h - 0.16), at(a + 0.078, v, h - 0.16), h - 0.15, wood);
        }
      }
    }
    if (open) continue;
    if (end) {
      const Q = (u: number, z: number) => at(u, v1, z);
      const finish = shade(wall, alongY ? 0.83 : 1.02);
      drawWorldPoly(
        g,
        [Q(a, -0.035), Q(c, -0.035), Q(c, j - 0.06), Q(a, h - 0.06)],
        id === glass ? 0x73a9ad : finish,
        alpha * (id === glass ? 0.43 : 1),
      );
      if (detail) {
        for (let l = 0; l < 4; l++) {
          const x = a + ((c - a) * l) / 4;
          beam(
            Q(x, rise(x) - 0.073),
            Q(x + 0.022, rise(x) - 0.073),
            rise(x) - 0.06,
            id === glass ? ivory : shade(finish, 0.66),
          );
        }
      }
      if (id === barn && a >= 3 && c <= 5) {
        const p = new DetailPen(g, (x, t, out = 0) => at(a + x, v1 + out, t), alpha, 1);
        p.box(0, 0, 0.22, 1, 0.12, 2.14, ivory);
        p.rect(0.07, 0.35, 0.86, 1.87, a === 3 ? 0x33261c : 0x922b21, 0.13);
        if (a === 3) {
          for (let l = 0; l < 3; l++)
            p.box(0.11, 0.115, 0.35 + l * 0.36, 0.78, 0.13, 0.33, shade(straw, 1 - 0.07 * l));
        } else
          p.poly(
            [
              [0.07, 0.35],
              [0.18, 0.35],
              [0.93, 2.04],
              [0.93, 2.22],
            ],
            ivory,
            0.14,
          );
        p.box(0, 0, 2.39, 1, 0.28, 0.13, ivory);
        const hood = (x: number) => at(x, v1 + 0.95, rise(x) - 0.13);
        face(roof, D, C, hood(c), hood(a));
        beam(hood(a), hood(c), 0.13, ivory);
        if (a === 4) {
          p.box(-0.06, 0, 3.46, 0.12, 1.29, 0.16, iron);
          p.box(-0.025, 1.19, 2.46, 0.05, 0.06, 1, ink);
          p.box(-0.095, 1.13, 2.42, 0.19, 0.15, 0.21, oak);
        }
      } else if (id !== glass && Math.min(h, j) > 1.05 && a < span / 2 + 0.6 && c > span / 2 - 0.6) {
        const p = new DetailPen(g, (x, t, out = 0) => at(a + (c - a) * x, v1 + out, t), alpha, 1);
        p.rect(0.045, 0.21, 0.91, 0.7, ink);
        for (let l = 0; l < 4; l++) p.rect(0.04, 0.24 + l * 0.17, 0.92, 0.055, ivory);
      }
    }
    if (id === orchard && c === 3) {
      face(0x355661, at(c, start, 2.25), at(c, stop, 2.25), C, B);
      face(0x96b8b5, at(c, start, 2.37), at(c, stop, 2.37), at(c, stop, 2.79), at(c, start, 2.79));
      for (let v = v0; v < v1; v++) beam(at(c, v, j), at(c, v + 0.082, j), j - 2.25, ivory);
    }
    if (c === span) {
      face(shade(wall, 0.75), at(c, start, 0), at(c, stop, 0), at(c, stop, j), at(c, start, j));
      beam(B, C, 0.164, trim);
    }
    beam(D, C, 0.13, end ? ivory : wood);
    const glazed = id === glass || (id === garden && a < 3);
    const panes = (id === shed && v0 % 6 === 2) || (id === dairy && v0 % 4 === 1 && v0 < 8);
    drawWorldPoly(
      g,
      [A, B, C, D],
      glazed && !snow ? (mill < 0.46 ? 0x68b8c2 : 0xade1e4) : lit,
      alpha * (glazed && !snow ? 0.36 : 1),
    );
    const U = (t: number, v: number) => at(left + (right - left) * t, v, h + (j - h) * t);
    if (detail) {
      const seam = (v: number, w: number, col: number) =>
        face(col, U(0, v), U(1, v), U(1, v + w), U(0, v + w));
      const n = Math.max(1, Math.round((v1 - v0) * (glazed ? 2 : 3)));
      if (panes && !snow) {
        seam(start + 0.12, 0.59, iron);
        seam(start + 0.17, 0.48, 0x94b2b6);
        seam(start + 0.19, 0.11, 0xb8d8d5);
      }
      for (let i = 0; i < n; i++) {
        const v = start + ((stop - start) * i) / n;
        seam(v, 0.022, glazed ? iron : shade(lit, 0.61));
        seam(v + 0.022, glazed ? 0.038 : 0.014, glazed ? ivory : shade(lit, 1.25));
      }
      if (glazed || id === barn || id === orchard) {
        face(glazed ? ivory : shade(lit, 0.75), A, D, U(0.028, stop), U(0.028, start));
        if (glazed && !snow)
          drawWorldPoly(
            g,
            [U(0.09, start + 0.1), U(0.28, start + 0.1), U(0.68, stop - 0.1), U(0.53, stop - 0.1)],
            0xe1ffff,
            alpha * 0.27,
          );
      }
      if (!snow && !glazed && mill < 0.22) {
        const rust = id === shed || id === orchard ? 0x993b21 : 0x68372c;
        const edge = a < span / 2 ? 0 : 1,
          sign = edge ? -1 : 1;
        for (let i = 0; i < 3; i++) {
          const v = start + 0.08 + i * 0.071;
          drawWorldPoly(
            g,
            [U(edge, v), U(edge + sign * (0.18 + 0.24 * i), v), U(edge, v + 0.055)],
            rust,
            alpha * 0.48,
          );
        }
      }
    }
    if (a === span / 2 && id !== orchard && id !== garden && !(id === dairy && v0 >= 8)) {
      const vent =
        (id === stable || id === poultry || id === glass || id === shed) && v0 > 0 && v1 < length;
      const h0 = h + (vent ? 0.3 : 0.065),
        w = vent ? 0.26 : 0.105;
      if (vent) beam(at(a + 0.16, start, h0), at(a + 0.16, stop, h0), 0.41, ink);
      face(
        snow ? ivory : glazed ? zinc : shade(lit, 1.2),
        at(a - w, start, h0),
        at(a + w, start, h0),
        at(a + w, stop, h0),
        at(a - w, stop, h0),
      );
      beam(at(a + w, start, h0), at(a + w, stop, h0), 0.09, glazed ? ivory : iron);
    }
  }
  return true;
}

// Sort a tall ventilator separately from its host so both roof slopes pass
// behind the louvres. The owner supplies the fade and the hinge transform.
export function vent(b: Building, r: RoofSection, alpha: number, detail: boolean, snow: boolean) {
  const id = b.archetypeId;
  if ((id !== barn && id !== stable && id !== feed) || r.state === "gone") return;
  const cs = b.cellSize,
    across = id === stable;
  const u = (across ? b.d : b.w) / 2;
  const gx = Math.round((Math.min(...r.verts.map((p) => p.x)) - b.x) / cs);
  const gy = Math.round((Math.min(...r.verts.map((p) => p.y)) - b.y) / cs);
  const v = across ? gx : gy;
  if ((across ? gy : gx) !== u || !(id === barn ? v === 2 || v === 7 : id === stable ? v === 5 : v === 2))
    return;
  return (g: Graphics) => {
    const at: MapPoint = (x, y, h) => {
      const p = {
        x: b.x + (across ? y : x) * cs,
        y: b.y + (across ? x : y) * cs,
        z: (r.floor + 1) * FLOOR_Z + h,
      };
      return r.sag || r.state !== "intact" ? displacedRoofVerts(r, [p])[0]! : p;
    };
    cupola(
      g,
      at,
      u,
      v + 0.5,
      profile(id, u, u * 2, v, u),
      alpha,
      snow ? ivory : id === barn ? 0x517d70 : finish(b).roof,
      detail,
    );
  };
}
