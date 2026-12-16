import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellWorldBox, type Building, type Cell } from "../../structure/types";
import type { CoreFloorRect } from "../coreCollapseDraw";
import { DetailPen as Pen } from "../facadeDetails";
import { drawIsoBox, drawTopCap } from "../drawIso";
import { address } from "../homeStyles";
import { wallLight } from "../lighting";
import { shade } from "../palette";
import { archive, exchange, finishOf, graphite, ink, steel, studio, twins } from "./style";

// The core owns a translating mass, one rectangle per floor. Clip the
// remaining frame, snapped mullions and opaque spandrels against the pile.
export function shell(g: Graphics, b: Building, r: CoreFloorRect, z: number, burial: number) {
  const low = Math.max(0, burial - z);
  if (low >= H) return true;
  const cs = b.cellSize,
    x = b.x + r.x * cs,
    y = b.y + r.y * cs,
    w = r.w * cs,
    d = r.d * cs;
  const s = finishOf(b),
    id = b.archetypeId,
    masonry = id === archive || id === exchange;
  const top = r.floor === b.floors - 1;
  const cap = top ? (id === exchange ? 0x576f67 : 0x656970) : 0x96887c;
  drawTopCap(g, x, y, w, d, z + H, cap, 1);
  if (top) {
    for (let j = 1; j < r.w; j += 2) drawTopCap(g, x + cs * j, y, 0.026, d, z + H, shade(cap, 0.72), 1);
    drawTopCap(g, x, y + d - 0.14, w, 0.128, z + H, s.frame, 1);
    drawTopCap(g, x + w - 0.14, y, 0.128, d, z + H, s.frame, 1);
  }
  for (const front of [true, false]) {
    const frame = wallLight(s.frame, front ? "south" : "east", true);
    for (let i = 0; i < (front ? r.w : r.d); i++) {
      const p = new Pen(
        g,
        (u, h) => ({ x: x + (front ? (i + u) * cs : w), y: y + (front ? d : (i + u) * cs), z: z + h }),
        1,
        1,
      );
      const plate = (u: number, h: number, width: number, v: number, c: number) => {
        if (v > low) p.rect(u, Math.max(h, low), width, v - Math.max(low, h), c);
      };
      const seed = address(b, i + (front ? 91 : 18) + 57 * r.floor);
      plate(-0.002, 0, 1.004, H, ink);
      // The drop begins after the perimeter cells have detached. Leave
      // open bays instead of restoring a continuous sheet of intact glass.
      if (seed > 0.4 && r.floor > 1) plate(0.13, 0.44, 0.795, 1.975, shade(s.glass, 0.49 + seed * 0.43));
      plate(0, 0.04, 1, id === twins ? 0.21 : 0.408, s.face);
      plate(0.015, 0, masonry ? 0.217 : 0.102, H, frame);
      plate(0.47, seed > 0.56 ? 0.317 : 1.49, 0.049, 2.19, frame);
      plate(0, id === studio ? 1.993 : 2.155, 1, H, frame);
      if (masonry) plate(0.895, 0, 0.105, H, frame);
      plate(0.044, 0.058, 0.051, 2.21, shade(s.frame, 1.04));
      plate(0, 2.221, 1, 2.282, steel);
      if (seed > 0.46) plate(0.141, 1.563, 0.736, 1.627, frame);
      if (seed < 0.24) plate(0.174, 0.451, 0.66, 0.47 + seed * 2, graphite);
    }
  }
  return true;
}

export function fallingWall(g: Graphics, b: Building, c: Cell, a: number) {
  const t = c.fallT,
    bounds = cellWorldBox(b, c),
    cs = b.cellSize;
  const x = bounds.x + c.fallDx * t,
    y = bounds.y + c.fallDy * t,
    z = Math.max(0.061, c.floor * H * (1 - t));
  const s = finishOf(b);
  const front = c.exterior.south || c.exterior.north;
  const p = new Pen(
    g,
    (u, v, k = 0) => {
      const depth = k + (front ? Number(c.exterior.south) : Number(c.exterior.east)) * 0.72 + v * t * 0.36;
      return {
        x: x + (front ? u : depth) * cs,
        y: y + (front ? depth : u) * cs,
        z: z + v * H * (1 - 0.84 * t),
      };
    },
    a,
    1,
  );
  p.box(0.019, 0, 0, 0.94, 0.251, 0.17, s.face);
  p.box(0.031, 0.005, 0.163, 0.136, 0.17, 0.72, s.frame);
  p.box(0.524, 0.009, 0.166, 0.066, 0.082, 0.377, steel);
  p.poly(
    [
      [0.17, 0.197],
      [0.173, 0.64],
      [0.32, 0.282],
      [0.421, 0.382],
      [0.494, 0.151],
    ],
    s.glass,
    0.059,
  );
  p.box(0.009, 0.028, 0.877, 0.677, 0.164, 0.104, s.frame);
}

export function fallingFloor(g: Graphics, b: Building, gx: number, gy: number, z: number, a: number) {
  const s = b.cellSize,
    x = b.x + gx * s,
    y = b.y + gy * s;
  drawIsoBox(g, x, y, s, s, z, 0.154, 0xaaa69a, 0x625c57, 0x7e776e, a);
  for (const u of [0.15, 0.48, 0.84])
    drawIsoBox(g, x + u * s, y, 0.032, s, z + 0.155, 0.021, graphite, ink, ink, a);
  for (let j = 0; j < 3; j++) {
    const cut = 0.1 + 0.24 * address(b, 31 * gx + gy + j);
    drawIsoBox(g, x + (j * s) / 3, y, s / 3, s * (1 - cut), z + 0.172, 0.078, 0xc6bfae, 0x665e56, steel, a);
  }
}
