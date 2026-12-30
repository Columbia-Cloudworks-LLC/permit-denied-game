import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellWorldBox, cellPresent, type Building, type Cell } from "../../structure/types";
import type { CoreFloorRect } from "../coreCollapseDraw";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen as Pen } from "../facadeDetails";
import { drawIsoBox, drawTopCap, mixHex } from "../drawIso";
import { glazing } from "../glazing";
import { address } from "../homeStyles";
import { wallLight } from "../lighting";
import { shade } from "../palette";
import {
  bakery,
  brew,
  corner,
  hotel,
  lofts,
  market,
  river,
  shop,
  iron,
  shadow,
  brass,
  slate,
  copper,
  terra,
  leaf,
  has,
  openBay,
  style,
} from "./style";
import { retail, disc } from "./retail";

function stonework(p: Pen, b: Building, i: number, f: number, c: number, seed: number, detail: boolean) {
  p.rect(-0.002, 0, 1.004, H, c, 0);
  if (!detail) return;
  const ashlar = b.archetypeId === hotel,
    rows = ashlar ? 5 : 13;
  // Repointed courses, a few headers and localized sill runoff.
  const mortar = mixHex(c, 0xd5c8ae, 0.33),
    pitch = H / rows;
  for (let j = 0; j < rows; j++) {
    if (!ashlar && j % 2) continue;
    p.rect(0, j * pitch, 1, 0.016, mortar, 0.001);
    const x = 0.12 + ((i + Math.floor(j / 2) + f) % 3) * 0.25;
    p.rect(x, j * pitch, 0.015, pitch, mortar, 0.002);
    if (!ashlar && j % 4 === 0)
      p.rect(x + 0.015, j * pitch + 0.018, 0.257, 0.14, shade(c, seed < 0.37 ? 0.88 : 1.09), 0.002);
  }
  if (seed < 0.52) {
    p.rect(0.148, 0.08, 0.039, 0.39, shade(c, 0.8), 0.004);
    p.rect(0.21, 0.2, 0.066, 0.23, shade(c, 0.91), 0.004);
  }
}
function rail(p: Pen, d: number, h: number, detail: boolean) {
  p.box(0, 0.027, 0.024, 1, d, 0.102, iron);
  p.rect(0, h, 1, 0.061, iron, d + 0.03);
  if (detail) p.rect(0, h - 0.118, 1, 0.038, shade(slate, 1.5), d + 0.03);
  const n = detail ? 6 : 2;
  for (let j = 0; j < n; j++) p.rect(j / n, 0.11, j ? 0.024 : 0.051, h - 0.06, iron, d + 0.032);
}
// A landing belongs to the wall behind it. Each flight also needs both
// mounting points at the landing below, including after a corner cut.
export function flight(b: Building, c: Cell) {
  if (c.floor < 2 || c.state !== "intact") return false;
  for (const f of [c.floor, c.floor - 1])
    for (const y of [1, 2]) {
      const at = b.grid[f]?.[b.w - 1]?.[y];
      if (!at?.exterior.east || at.state !== "intact" || at.cladding?.hp === 0) return false;
    }
  return true;
}
function escape(p: Pen, b: Building, c: Cell, detail: boolean) {
  rail(p, 0.55, 0.73, detail);
  if (c.gy === 2) p.box(0.97, 0.04, 0.73, 0.033, 0.55, 0.04, iron);
  if (!flight(b, c) || c.gy !== 2) return;
  const start = c.floor % 2 ? -0.98 : 0.91,
    end = c.floor % 2 ? 0.91 : -0.98;
  const q = p.point;
  for (const h of [0.03, 0.71])
    p.poly(
      [
        [start, h],
        [start, h + 0.071],
        [end, h - H + 0.071],
        [end, h - H],
      ],
      iron,
      0.585,
    );
  if (detail)
    for (let j = 1; j <= 11; j++) {
      const t = j / 12,
        u = start + (end - start) * t,
        z = 0.05 - H * t;
      p.box(u - 0.075, 0.25, z, 0.16, 0.34, 0.05, slate);
      if (j % 3 === 1) p.rect(u, z, 0.037, 0.71, iron, 0.592);
    }
  p.world([q(0, 0.07, 0.6), q(0, 0.13, 0.6), q(0, -0.37, 0.04), q(0, -0.43, 0.04)], iron);
}
function arch(p: Pen, trim: number, detail: boolean) {
  const ring = (r: number) =>
    Array.from({ length: 13 }, (_, k) => [
      0.5 + Math.cos((k * Math.PI) / 12) * r,
      1.5 + Math.sin((k * Math.PI) / 12) * r * 1.27,
    ]);
  p.poly(ring(0.47), trim, 0.045);
  p.poly(ring(0.387), iron, 0.05);
  p.poly(ring(0.34), 0x759299, 0.056);
  if (detail) {
    p.rect(0.448, 1.96, 0.104, 0.176, trim, 0.071);
    for (const u of [-0.23, 0, 0.23])
      p.poly(
        [
          [0.48, 1.48],
          [0.52, 1.48],
          [0.52 + u, 1.94 - Math.abs(u) * 0.6],
          [0.48 + u, 1.94 - Math.abs(u) * 0.6],
        ],
        iron,
        0.078,
      );
  }
}
function sash(p: Pen, b: Building, c: Cell, i: number, front: boolean, detail: boolean, seed: number) {
  const id = b.archetypeId,
    f = c.floor,
    { trim } = style(b);
  const mill = id === lofts,
    archTop = id === brew || id === river || (id === bakery && f === b.floors - 1);
  const oriel =
    front &&
    ((id === bakery && [1, 4].includes(i)) ||
      (id === corner && i === 1) ||
      (id === shop && i === 2 && style(b).sign === "BOOKS"));
  const bay = front && id === market && (i === 1 || i === 6);
  const w = mill ? 0.86 : oriel || bay ? 0.78 : id === hotel ? 0.56 : 0.657,
    x = (1 - w) / 2;
  const z = id === river ? 0.21 : 0.42,
    top = archTop ? 1.51 : mill ? 1.99 : 1.851;
  const d = oriel ? 0.385 : bay ? 0.231 : 0;
  const face = front ? "south" : "east",
    glass = glazing(b, face, f, i);
  const lit = !b.powerOut && seed < 0.175,
    light = lit ? 0xffce7c : glass.base;
  if (archTop) arch(p, trim, detail);
  if (d) {
    p.box(0.026, 0.002, 0.055, 0.948, d, 2.21, oriel ? copper : trim);
    p.box(0, 0, 2.188, 1, d + 0.074, 0.134, oriel ? 0x587f79 : trim);
    if (detail)
      p.world(
        [
          p.point(0.982, z, 0.063),
          p.point(0.982, z, d - 0.037),
          p.point(0.982, top, d - 0.037),
          p.point(0.982, top, 0.063),
        ],
        glass.base,
      );
  }
  p.rect(x - 0.041, z - 0.054, w + 0.082, top - z + 0.11, iron, d + 0.035);
  p.rect(x + 0.026, z, w - 0.033, top - z - 0.036, light, d + 0.044);
  if (!detail) return;
  // Deep top and jamb shadows; tenant blinds stay fixed as spans split.
  p.poly(
    [
      [x + 0.025, top - 0.095],
      [x + w - 0.01, top - 0.095],
      [x + w - 0.01, top - 0.49],
      [x + 0.025, top - 0.79],
    ],
    lit ? 0xffe7ae : mixHex(light, glass.glint, 0.41),
    d + 0.05,
  );
  if (!mill && id !== brew) {
    if (seed > 0.72) {
      const drop = 0.27 + (seed - 0.72) * 1.91;
      p.rect(x, top - drop, w, drop - 0.046, seed > 0.9 ? 0xbcb79f : 0xd7c8ae, d + 0.057);
      p.rect(x, top - drop, w, 0.035, iron, d + 0.063);
    } else if (seed < 0.38) {
      for (const a of [x, x + w - 0.12])
        p.rect(a, z + 0.02, 0.112, top - z - 0.19, lit ? 0xd6894c : 0xb6a690, d + 0.056);
    }
  }
  const frame = mill || id === brew ? iron : id === hotel ? brass : trim;
  p.rect(x, z + 0.48 * (top - z), w, 0.048, frame, d + 0.07);
  if (mill) p.rect(x, z + 0.74 * (top - z), w, 0.036, frame, d + 0.07);
  const lights = mill ? 4 : oriel || bay || id === brew ? 3 : 2;
  for (let j = 1; j < lights; j++)
    p.rect(x + (w * j) / lights - 0.019, z, 0.036, top - z, frame, d + 0.072);
  p.box(x - 0.069, d + 0.015, z - 0.108, w + 0.138, 0.147, 0.093, trim);
  if (!archTop && !mill) p.box(x - 0.06, d + 0.023, top + 0.041, w + 0.12, 0.114, 0.137, trim);
  if (id === hotel || id === brew || mill || id === river) return;
  if (seed > 0.82 && seed < 0.935) {
    p.box(0.32, d + 0.086, z - 0.05, 0.4, 0.236, 0.29, 0xe2d9b9);
    for (let j = 0; j < 4; j++) p.rect(0.36, z + 0.008 + j * 0.05, 0.29, 0.022, slate, d + 0.325);
  } else if (front && seed > 0.4 && seed < 0.55) {
    p.box(0.18, d + 0.066, z - 0.135, 0.64, 0.214, 0.185, terra);
    for (let j = 0; j < 6; j++)
      disc(p, 0.23 + j * 0.104, z + 0.086 + (j % 2) * 0.069, 0.086, j % 3 ? leaf : 0xe48657, d + 0.241);
  }
}
function upper(p: Pen, b: Building, c: Cell, i: number, front: boolean, detail: boolean, seed: number) {
  const id = b.archetypeId,
    f = c.floor,
    { trim, paint } = style(b);
  const blank =
    !front &&
    id !== hotel &&
    id !== lofts &&
    id !== brew &&
    (i === 0 || i === 3 || i === b.d - 1 || (id === shop && i === 1));
  if (!blank) sash(p, b, c, i, front, detail, seed);
  else if (detail) {
    if ((i === 3 || (b.archetypeId === shop && i === 1)) && f === 1) {
      p.rect(0.14, 0.3, 0.72, 1.46, 0x8b5344, 0.02);
      p.rect(0.083, 1.77, 0.83, 0.134, trim, 0.031);
      for (let j = 0; j < 7; j++) p.rect(0.15, 0.46 + j * 0.184, 0.696, 0.011, 0xb88566, 0.033);
    }
    if (i === 0) {
      p.box(0.047, 0.009, 0, 0.068, 0.104, H, slate);
      p.rect(0.017, 0.34, 0.143, 0.078, iron, 0.123);
    }
  }
  if (id === hotel) {
    p.rect(0.118, 0.051, 0.764, 0.234, paint, 0.071);
    p.box(0.02, 0.012, 0, 0.101, 0.146, H, trim);
    if (detail) p.rect(0.048, 0, 0.041, H, brass, 0.169);
  } else if (id === lofts) {
    p.box(0, 0, 0, 0.086, 0.104, H, trim);
    p.rect(0, 2.04, 1, 0.166, iron, 0.114);
    if (detail) for (let j = 0; j < 3; j++) p.rect(0.1 + j * 0.32, 2.111, 0.046, 0.049, trim, 0.123);
  } else if (id === river) {
    if (front && detail) for (const u of [0.012, 0.861]) p.rect(u, 0.28, 0.121, 1.46, paint, 0.1);
    if (front) {
      const below = b.grid[0]?.[c.gx]?.[c.gy];
      const foot = below && cellPresent(below) ? -H : 0;
      p.box(0.02, 0.59, foot, 0.077, 0.087, H - foot, iron);
      rail(p, 0.69, 0.75, detail);
      if (detail)
        for (let j = 0; j < 4; j++)
          p.poly(
            [
              [j * 0.25, 2.24],
              [j * 0.25 + 0.118, 2.02],
              [j * 0.25 + 0.25, 2.24],
            ],
            iron,
            0.71,
          );
    }
  } else if (id === market && front && i >= 2 && i <= 5 && f % 2 === 0) {
    rail(p, 0.343, 0.69, detail);
  } else if (id === brew) {
    if (i % 2 === 1) p.box(0.91, 0, 0, 0.09, 0.15, H, trim);
  } else if (f === 1 || f === b.floors - 1) {
    p.box(0, 0.006, 0.025, 1, 0.121, 0.109, trim);
  }
  if (front && id === hotel && i === 9 && f < 6 && c.state === "intact") {
    for (const z of [0.38, 1.83]) p.box(0.54, 0, z, 0.181, 0.59, 0.113, iron);
    const sign = p.plane((u, z, k = 0) => p.point(0.61 + k, z, 0.48 + u * 1.11), 1.2);
    sign.box(0, 0, 0, 1.2, 0.124, H, brass);
    sign.rect(0.074, 0.01, 1.046, H - 0.02, paint, 0.14);
    if (detail) {
      sign.label("HOTEL"[5 - f], 0.546, 1.23, 0xffebae, 0.159, 0.968);
      for (let j = 0; j < 4; j++) sign.rect(1.061, 0.22 + j * 0.53, 0.062, 0.104, 0xffefbc, 0.164);
    }
  }
  if (!front && [bakery, market, lofts].includes(id) && (i === 1 || i === 2) && c.state === "intact")
    escape(p, b, c, detail);
}
export function wall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  if (!has(b) || s.visual === "broken-edge") return false;
  const front = s.dir === "south",
    f = s.floor,
    cs = b.cellSize;
  const start = front ? s.gx0 : s.gy0,
    end = front ? s.gx1 : s.gy1;
  const finish = style(b);
  for (let i = start; i <= end; i++) {
    const c = b.grid[f]?.[front ? i : s.gx0]?.[front ? s.gy0 : i];
    if (!c?.exterior[s.dir] || !cellPresent(c) || c.cladding?.hp === 0) continue;
    const p = new Pen(
      g,
      (u, z, d = 0) => ({
        x: b.x + (c.gx + (front ? u : 1)) * cs + (front ? 0 : d),
        y: b.y + (c.gy + (front ? 1 : u)) * cs + (front ? d : 0),
        z: f * H + z * (1 - (c.sag * 0.38) / H),
      }),
      alpha,
      1,
    );
    const damaged = c.state === "cracked",
      seed = address(b, 31 * f + i + (front ? 0 : 487));
    if (f) {
      const tone = wallLight(shade(finish.brick, 0.954 + seed * 0.086), s.dir, damaged);
      stonework(p, b, i, f, tone, seed, detail);
      upper(p, b, c, i, front, detail, seed);
      if (damaged)
        p.poly(
          [
            [0.17, 2.31],
            [0.5, 1.07],
            [0.36, 0.85],
            [0.8, 0.09],
            [0.47, 0.87],
            [0.59, 1.09],
          ],
          shadow,
          0.47,
        );
    } else retail(p, b, front, i, detail, openBay(c), damaged);
  }
  return true;
}
// The simulated core owns a single translating shell per storey during
// terminal failure. Keep the address and window pitch, omit loose mounts.
export function shell(g: Graphics, b: Building, r: CoreFloorRect, z: number, burial: number) {
  if (!has(b)) return false;
  const { brick, trim, paint } = style(b),
    cs = b.cellSize;
  const x = b.x + r.x * cs,
    y = b.y + r.y * cs,
    w = r.w * cs,
    d = r.d * cs;
  // The core animation owns one rigid shell per floor. Its lid is the
  // membrane, without the equipment that was released on failure.
  const cap = b.archetypeId === hotel ? 0x958778 : 0x5b5651;
  drawTopCap(g, x, y, w, d, z + H, cap, 1);
  if (r.floor === b.floors - 1) {
    for (let j = 1; j < r.w; j += 2) drawTopCap(g, x + cs * j, y, 0.038, d, z + H, shade(cap, 0.74), 1);
    drawTopCap(g, x, y + d - 0.29, w, 0.18, z + H, shade(cap, 0.69), 1);
    drawTopCap(g, x + 0.18, y, 0.08, d, z + H, trim, 1);
  }
  const low = Math.max(0, burial - z);
  for (const front of [true, false])
    for (let j = 0; j < (front ? r.w : r.d); j++) {
      const p = new Pen(
        g,
        (u, h) => ({ x: x + (front ? (j + u) * cs : w), y: y + (front ? d : (j + u) * cs), z: z + h }),
        1,
        1,
      );
      const a = Math.max(0.43, low);
      p.rect(0, low, 1, H - low, wallLight(r.floor ? brick : paint, front ? "south" : "east", true));
      if (a < 1.85) {
        p.rect(0.166, a, 0.668, 1.85 - a, iron);
        if (a < 1.18) p.rect(0.171, 1.16, 0.656, 0.052, trim);
        p.rect(0.46, a, 0.042, 1.85 - a, slate);
      }
      p.rect(0, Math.max(low, 2.17), 1, H - Math.max(low, 2.17), trim);
    }
  return true;
}

// Keep the shopfront, including its projecting sign, on its own bay as
// the base skids out. Rotate the two corner faces about separate sills.
function fallingShop(g: Graphics, b: Building, c: Cell, alpha: number) {
  const t = c.fallT, cs = b.cellSize;
  const glazed = c.paneAtRelease ?? !openBay(c);
  for (const front of [true, false]) {
    if (!c.exterior[front ? "south" : "east"]) continue;
    const i = front ? c.gx : c.gy;
    const seed = address(b, 87 + i + (front ? 0 : 487));
    const angle = (1.35 + .21 * seed) * t * (1 + (.5 - seed) * (1 - t));
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const p = new Pen(g, (u, z, d = 0) => {
      const h = z * (1 - c.sag * .38 / H);
      const out = h * sin + d * cos;
      return {
        x: b.x + (c.gx + (front ? u : 1)) * cs + c.fallDx * t + (front ? 0 : out),
        y: b.y + (c.gy + (front ? 1 : u)) * cs + c.fallDy * t + (front ? out : 0),
        z: Math.max(.035 * t, h * cos - d * sin + .12 * t),
      };
    }, alpha, 1);
    retail(p, b, front, i, true, !glazed, !glazed && !!c.damagedAtRelease);
  }
}

// Only fractured masonry, the sill and the cut end of the lintel survive.
export function fallingWall(g: Graphics, b: Building, c: Cell, a: number) {
  if (b.victoryReplay && !c.floor && (c.exterior.south || c.exterior.east))
    return fallingShop(g, b, c, a);
  const t = c.fallT,
    bounds = cellWorldBox(b, c);
  const x = bounds.x + c.fallDx * t,
    y = bounds.y + c.fallDy * t,
    w = bounds.w + t * 0.5,
    d = bounds.d + t * 0.35,
    z = Math.max(0.08, c.floor * H * (1 - t)),
    h = H * (c.role === "column" ? 1 : 0.8) * (1 - 0.85 * t);
  const { brick, trim } = style(b);
  const p = new Pen(g, (u, v, k = 0) => ({ x: x + w * u, y: y + d * k, z: z + h * v }), a, 1);
  const color = shade(brick, 0.89 - 0.13 * t);
  p.box(0.006, 0.006, 0, 0.988, 0.988, 0.68, color);
  const chip = address(b, c.gx + 31 * c.gy + 113 * c.floor);
  p.box(0.012, 0.011, 0.68, 0.27 + chip * 0.4, 0.945, 0.17, shade(brick, 1.06));
  p.box(0.02, 0.011, 0.85, 0.23 + chip * 0.32, 0.92, 0.085, c.floor ? trim : iron);
  for (const front of [true, false]) {
    const q = front ? p : p.plane((u, v, k = 0) => p.point(k, v, u), 1);
    for (let k = 0; k < 4; k++) {
      q.rect(0.016, 0.094 + k * 0.162, 0.956, 0.019, shade(brick, 1.21), 0.996);
      q.rect(0.11 + (k % 2) * 0.26, 0.094 + k * 0.162, 0.027, 0.158, shade(brick, 1.21), 0.996);
    }
    q.poly(
      [
        [0.7, 0.68],
        [0.512, 0.41],
        [0.604, 0.31],
        [0.469, 0.029],
        [0.67, 0.29],
        [0.581, 0.407],
        [0.799, 0.68],
      ],
      shadow,
      0.999,
    );
  }
}
export function fallingFloor(g: Graphics, b: Building, gx: number, gy: number, z: number, a: number) {
  const cs = b.cellSize,
    x = b.x + gx * cs,
    y = b.y + gy * cs;
  const wood = shade(0xb87b4a, 0.89 + 0.17 * address(b, gx + gy * 17));
  drawIsoBox(g, x, y, cs, cs, z, 0.115, wood, 0x583c30, 0x825137, a);
  for (const u of [0.09, 0.71])
    drawIsoBox(g, x + u * cs, y, 0.11, cs, z + 0.114, 0.094, 0xc39865, 0x714832, 0x895239, a);
  const offset = address(b, gx * 113 + gy) * 0.37;
  for (let k = 0; k < 4; k++) {
    if (k === 2 && offset > 0.244) continue;
    const cut = k === 1 ? offset : 0.035;
    drawIsoBox(
      g,
      x,
      y + cs * k * 0.25,
      cs * (1 - cut),
      cs * 0.24,
      z + 0.21,
      0.045,
      shade(wood, 1.08 - 0.064 * (k % 2)),
      slate,
      iron,
      a,
    );
  }
}
