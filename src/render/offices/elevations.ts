import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellPresent, type Building, type Cell } from "../../structure/types";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen as Pen } from "../facadeDetails";
import { mixHex } from "../drawIso";
import { glazing } from "../glazing";
import { address } from "../homeStyles";
import { shade } from "../palette";
import { wallLight } from "../lighting";
import {
  archive,
  bounds,
  court,
  exchange,
  finishOf,
  graphite,
  ink,
  slab,
  studio,
  twins,
  white,
} from "./style";
import { lobby } from "./lobby";

export function panePresent(c: Cell) {
  return c.state === "intact" && c.cladding?.hp !== 0;
}

// Reflections are evaluated on the original elevation. Splitting a wall at
// the edge of a breach or at the dozer's cutaway never moves the light band.
function glass(
  p: Pen,
  b: Building,
  front: boolean,
  i: number,
  f: number,
  u: number,
  w: number,
  v: number,
  h: number,
  detail: boolean,
) {
  const { base, glint, blind } = glazing(b, front ? "south" : "east", f, i);
  const name = b.archetypeId,
    steel = name === twins,
    aqua = name === slab;
  const tint = finishOf(b).glass;
  const seed = address(b, 63 * f + (front ? 0 : 367) + i);
  const run = (i + f * 0.47 + (front ? 0 : 2) + address(b, 583) * 6) % 8;
  const highlight = run < 1.5;
  const tone = b.powerOut ? base : mixHex(base, tint, (front ? 0.22 : 0.42) + (aqua ? 0.13 : 0));
  const blue = shade(tone, (steel ? 0.81 : 1) * (highlight ? 1.21 : seed < 0.14 ? 0.76 : 1));
  p.rect(u, v, w, h, blue, 0.011);
  if (!detail) return;
  const q = p.plane(p.point, 1, 0.72);
  q.rect(u, v, w, h * 0.2, shade(blue, 0.65), 0.012);
  q.rect(u, v + h * 0.9, w, h * 0.1, shade(blue, 0.78), 0.013);
  if (glint) {
    if (blind) {
      p.rect(u, v + h * (1 - blind), w, h * blind, mixHex(blue, 0xdad3b8, 0.65), 0.016);
      p.rect(u, v + h * (1 - blind), w, 0.035, graphite, 0.018);
    } else if (seed < 0.16) {
      // A floor of late workers. Leave the service bays dark.
      p.rect(u + 0.04, v + 0.15, w - 0.08, h * 0.64, mixHex(blue, 0xffcf81, steel ? 0.46 : 0.34), 0.017);
      p.rect(u + w * 0.18, v + h * 0.75, w * 0.56, 0.055, 0xffedb5, 0.019);
    } else if (seed < 0.43) {
      p.rect(u + w * 0.11, v + 0.12, w * 0.29, h * 0.184, shade(blue, 0.61), 0.017);
      p.rect(u + w * 0.03, v + 0.04, w * 0.73, 0.064, shade(blue, 0.52), 0.018);
    }
    if (highlight || (aqua && seed < 0.38)) {
      p.plane(p.point, 1, highlight ? 0.17 : 0.077).poly(
        [
          [u, v + h * 0.22],
          [u + w * 0.7, v + h],
          [u + w, v + h],
          [u + w, v + h * 0.8],
          [u + w * 0.29, v],
        ],
        glint,
        0.022,
      );
    }
  }
}

// The glass is the first layer lost. The anchored transom and slab edge
// last until the bearing cell goes. Impact gaps expose the rooms behind it.
function fracture(p: Pen, frame: number, heavy: boolean) {
  p.rect(0, 0, 1, 0.21, graphite);
  p.rect(0, 0.018, 1, 0.069, frame);
  p.rect(0.019, 0.18, heavy ? 0.146 : 0.068, H - 0.18, frame);
  p.rect(0, H - 0.193, 1, 0.193, ink);
  p.rect(0.012, H - 0.122, 0.627, 0.065, frame);
  p.poly(
    [
      [0.52, H - 0.16],
      [0.61, H - 0.16],
      [0.86, H - 0.71],
      [0.789, H - 0.68],
    ],
    frame,
    0.062,
  );
  p.poly(
    [
      [0.177, 0.18],
      [0.28, 0.51],
      [0.32, 0.18],
    ],
    0x83b5bd,
    0.065,
  );
  p.poly(
    [
      [0.59, 0.18],
      [0.8, 0.44],
      [0.94, 0.18],
    ],
    0x61909a,
    0.065,
  );
}

function upper(p: Pen, b: Building, front: boolean, i: number, f: number, detail: boolean) {
  const id = b.archetypeId,
    s = finishOf(b),
    r = bounds(b, f);
  const face = front ? "south" : "east",
    col = wallLight(s.frame, face),
    body = wallLight(s.face, face),
    seed = address(b, 31 * f + i + (front ? 0 : 339));
  const left = i - (front ? r.x : r.y),
    count = front ? r.w : r.d;
  const end = left === count - 1;
  const historic = id === archive || id === exchange;
  const last = f === b.floors - 1,
    ledge = !last && bounds(b, f + 1).w < r.w;
  p.rect(-0.003, 0, 1.006, H, body, 0);
  if (historic) {
    const terracotta = id === archive,
      rise = terracotta ? 0.454 : 0.266;
    const width = terracotta ? 0.743 : 0.634,
      l = (1 - width) / 2;
    p.rect(l - 0.055, rise - 0.087, width + 0.11, H - rise, ink, 0.005);
    glass(p, b, front, i, f, l, width, rise, H - rise - 0.16, detail);
    p.rect(0.47, rise, 0.059, H - rise - 0.1, terracotta ? 0x63312a : graphite, 0.033);
    p.rect(l, 1.56, width, 0.067, terracotta ? 0x653328 : graphite, 0.039);
    // Deep piers run past the window heads. Stone changes to green metal
    // in the spandrel, terracotta to a floral relief below the sash.
    p.rect(l - 0.055, 0.014, width + 0.11, rise - 0.077, terracotta ? body : 0x284c4b, 0.042);
    p.box(0.008, 0.021, 0, l - 0.02, 0.16, H, col);
    p.rect(0.008, 0.006, l - 0.018, H - 0.012, col, 0.182);
    p.rect(1 - l, 0, l, H, shade(col, 0.91), 0.098);
    if (detail) {
      p.rect(0.013, 0, 0.027, H, shade(col, 1.29), 0.19);
      p.rect(0.075, 0, 0.024, H, shade(col, 0.76), 0.19);
      p.box(l - 0.027, 0.021, rise - 0.063, width + 0.055, 0.123, 0.077, terracotta ? s.trim : col);
      if (terracotta) {
        for (const x of [0.23, 0.495, 0.76])
          p.poly(
            [
              [x - 0.078, 0.207],
              [x, 0.33],
              [x + 0.078, 0.207],
              [x, 0.092],
            ],
            col,
            0.066,
          );
        if (last || f === 1) {
          p.poly(
            [
              [l - 0.03, 1.77],
              [0.325, 2.097],
              [0.5, 2.17],
              [0.675, 2.097],
              [1 - l + 0.03, 1.77],
              [1 - l + 0.03, H],
              [l - 0.03, H],
            ],
            col,
            0.136,
          );
          p.rect(0.443, 2.137, 0.114, 0.202, s.trim, 0.164);
        }
      } else {
        p.rect(0.809, 0, 0.028, H, s.trim, 0.11);
        for (let k = 0; k < 4; k++) p.rect(0.251 + 0.15 * k, 0.027, 0.069, 0.115, s.trim, 0.078);
      }
    }
    if (last || ledge) p.box(-0.01, 0.018, 2.135, 1.02, 0.267, 0.21, terracotta ? s.trim : col);
    return;
  }
  const twin = id === twins,
    green = id === court,
    concrete = id === studio;
  const ribbon = green || concrete;
  const sill = concrete ? 0.46 : green ? 0.334 : twin ? 0.19 : 0.534;
  const head = concrete ? 0.37 : green ? 0.282 : 0.16;
  const edge = ribbon ? 0.076 : 0.036;
  if (concrete && !front && left === 0) {
    // A painted stair tower behind a full-height slot.
    p.rect(0, 0, 1, H, wallLight(s.trim, face));
    p.rect(0.39, 0, 0.22, H, ink, 0.062);
    p.rect(0.41, 0.19, 0.169, 1.82, 0x7199a7, 0.068);
    p.rect(0.025, 0.07, 0.069, 2.21, shade(s.trim, 0.76), 0.069);
    return;
  }
  p.rect(0, sill - 0.063, 1, H - sill + 0.063, ink, 0.006);
  glass(p, b, front, i, f, edge, 1 - 2 * edge, sill, H - head - sill, detail);
  if (ribbon) {
    p.rect(0, 0.045, 1, sill - 0.059, green ? body : col, 0.077);
    p.rect(0.455, sill, 0.064, H - sill, green ? ink : graphite, 0.051);
    if (concrete && seed < 0.39) {
      p.rect(0.107, 1.352, 0.35, 0.535, s.trim, 0.053);
      p.rect(0.107, 1.327, 0.35, 0.06, ink, 0.053);
    }
    if (detail) {
      p.box(0.005, 0.007, 0.092, 0.114, 0.201, H - 0.092, green ? 0x704238 : col);
      p.rect(0.022, 0.132, 0.034, H - 0.21, shade(col, 1.17), 0.211);
      if (seed < 0.22) p.rect(0.742, 0.075, 0.074, 0.176, shade(body, 0.83), 0.087);
    }
    p.box(-0.002, 0.035, H - head, 1.004, green ? 0.363 : 0.214, head, col);
    p.rect(0, H - head + 0.057, 1, head - 0.1, green ? 0xcf9064 : col, green ? 0.402 : 0.255);
  } else {
    // Clear glass above an opaque insulated spandrel. Both are held by
    // raised vertical mullions, with a deeper outside return at the corner.
    p.rect(0, 0.037, 1, sill - 0.073, twin ? body : shade(body, seed > 0.58 ? 1.07 : 0.975), 0.047);
    p.rect(0, 0, 1, 0.043, twin ? ink : col, 0.059);
    const fin = twin && left % 3 === 0;
    p.rect(0.004, 0, fin ? 0.128 : 0.054, H, col, 0.071);
    if (detail) {
      p.rect(0.469, sill, 0.041, H - head - sill, col, 0.078);
      p.rect(0.054, sill, 0.942, 0.04, shade(col, 1.12), 0.079);
      p.rect(0.067, H - head, 0.92, 0.032, shade(col, 0.91), 0.052);
      if (twin || left % 2 === 0) {
        p.box(0.003, 0.064, 0, fin ? 0.128 : 0.056, fin ? 0.156 : 0.064, H, s.frame);
        p.rect(0.014, 0, 0.027, H, fin ? shade(col, 1.74) : white, fin ? 0.224 : 0.133);
      }
    }
    if (end) p.rect(0.89, 0, 0.11, H, col, 0.106);
    if (f === 1 || last) {
      p.rect(0, last ? 2.01 : 0, 1, 0.342, twin ? graphite : col, 0.124);
      if (detail) p.rect(0, last ? 2.11 : 0.05, 1, 0.045, twin ? s.trim : ink, 0.13);
    }
  }
}

export function wall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  if (s.visual === "broken-edge") return false;
  const front = s.dir === "south",
    f = s.floor,
    cs = b.cellSize;
  for (let i = front ? s.gx0 : s.gy0; i <= (front ? s.gx1 : s.gy1); i++) {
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
    if (!panePresent(c)) fracture(p, finishOf(b).frame, b.archetypeId !== slab);
    else if (f) upper(p, b, front, i, f, detail);
    else lobby(p, b, front, i, detail);
  }
  return true;
}
export { shell, fallingWall, fallingFloor } from "./wreck";
