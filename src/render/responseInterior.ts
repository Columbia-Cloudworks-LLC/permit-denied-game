import type { Station } from "./civicStyle";
import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture } from "../structure/types";
import type { fixturePen } from "./homeInterior";
import { drawTopCap } from "./drawIso";
import { address } from "./homeStyles";
import { shade } from "./palette";

const black = 0x202a34,
  glass = 0x354f5d,
  cream = 0xeee5cb,
  amber = 0xeaa53b,
  blue = 0x6396b3;

// Follow the original shutter axes even if a shutter and its wall are gone.
// Keep every marking on one floor tile so a collapse cuts through the lane.
export function motorFloor(
  g: Graphics,
  b: Building,
  x: number,
  y: number,
  z: number,
  alpha: number,
) {
  const cs = b.cellSize,
    seed = address(b, 413 + x + 17 * y);
  const mark = (i: number, j: number, w: number, d: number, c: number, a = 1) =>
    drawTopCap(
      g,
      b.x + cs * (x + i),
      b.y + cs * (y + j),
      w * cs,
      d * cs,
      z,
      c,
      a * alpha,
    );
  mark(0, 0, 1, 1, 0x474f55);
  mark(0.014, 0.014, 0.986, 0.986, shade(0x878680, 0.89 + seed * 0.16));
  if (y < 1) return;
  const door = b.facadeDetails.find(
    (d) => d.kind === "roll-up-door" && x >= d.gx && x < d.gx + d.width,
  );
  if (!door) {
    if (y === 2) mark(0, 0.04, 1, 0.06, cream);
    if (y === b.d - 1) mark(0, 0.71, 1, 0.08, amber);
    return;
  }
  const dx = x - door.gx;
  const half = dx === 1;
  if (y === 1) {
    mark(0, 0.67, 1, 0.067, cream);
    if (half)
      for (let j = 0; j < 3; j++)
        mark(0.085 + j * 0.28, 0.28, 0.18, 0.24, amber);
    return;
  }
  if (!half) {
    mark(dx ? 0.79 : 0.16, 0, 0.058, 1, cream);
    if (y >= 3)
      for (const k of [0, 0.13])
        mark((dx ? 0.06 : 0.66) + k, 0, 0.091, 1, black, 0.09 + seed * 0.2);
    if (y === 2) mark(dx ? 0.05 : 0.6, 0.15, 0.35, 0.17, amber);
  } else if (y === 3) {
    for (let j = 0; j < 5; j++)
      mark(0.19 + j * 0.055, 0.42 - 0.07 * j, 0.62 - j * 0.11, 0.07, cream);
    mark(0.421, 0.49, 0.158, 0.47, cream);
  }
  if (y === b.d - 1) {
    mark(0, 0.57, 1, 0.2, black);
    for (let j = 0; j < 6; j++) mark(0.018 + j / 6, 0.6, 0.11, 0.14, 0x60656a);
  }
}

// The workshop is authored with two breakable fixtures. Split the long
// rack into lockers, tool carts and a bench, retaining its one local pose.
export function motorFixture(
  box: ReturnType<typeof fixturePen>["box"],
  f: InteriorFixture,
  trim: number,
  station: Station,
) {
  const supply = station === "vault",
    mobile = station === "butterfly";
  if (f.kind === "machine") {
    // Compact service wagon, aligned with the long axis of the host prop.
    box(0.03, 0.11, 0.91, 0.76, 0.075, 0.23, black);
    box(0, 0.075, 1, 0.84, 0.24, 0.35, trim);
    box(0.02, 0.082, 0.96, 0.84, 0.37, 0.105, cream);
    box(0.13, 0.117, 0.62, 0.75, 0.58, 0.29, glass);
    box(0.19, 0.14, 0.46, 0.71, 0.85, 0.084, supply ? trim : cream);
    if (supply || mobile) {
      box(0, 0.08, 0.365, 0.83, 0.5, 0.54, supply ? 0x9b9a7a : trim);
      for (const x of [0.04, 0.18, 0.31])
        box(x, 0.08, 0.025, 0.83, 1.04, 0.04, black);
    }
    box(0.65, 0.13, 0.095, 0.73, 0.77, 0.082, blue);
    box(0.38, 0.855, 0.04, 0.026, 0.58, 0.31, trim);
    for (const u of [0.115, 0.715]) {
      box(u, 0.84, 0.183, 0.11, 0.01, 0.36, black);
      box(u + 0.037, 0.94, 0.109, 0.03, 0.083, 0.213, 0xadb6af);
    }
    box(0.47, 0.28, 0.102, 0.4, 0.94, 0.09, black);
    for (let j = 0; j < 2; j++) {
      box(0.47, 0.28 + 0.23 * j, 0.102, 0.17, 1.03, 0.07, j ? amber : blue);
      box(0.985, 0.13 + 0.54 * j, 0.015, 0.16, 0.38, 0.13, cream);
    }
    box(0.99, 0.32, 0.01, 0.33, 0.31, 0.247, black);
    box(0.98, 0.09, 0.02, 0.81, 0.18, 0.099, 0xadb1aa);
    return true;
  }
  if (f.kind !== "rack") return false;
  const n = Math.round(f.w / 0.78),
    s = 1 / n;
  for (let j = 0; j < n; j++) {
    const x = j * s;
    const tall =
      j === n - 1 || (supply ? j % 4 === 0 : mobile ? j < 2 : j < n * 0.35);
    if (supply && !tall) {
      for (const k of [0, 0.45]) {
        box(x, 0.1, s, 0.78, k, 0.43, 0xa38a59);
        box(x, 0.1, s, 0.79, k + 0.38, 0.056, 0x565d45);
        box(x + 0.25 * s, 0.88, 0.54 * s, 0.02, k + 0.13, 0.13, cream);
      }
      continue;
    }
    if (tall) {
      box(x, 0.055, s, 0.77, 0, 1, trim);
      box(x + 0.04 * s, 0.82, s * 0.92, 0.033, 0.07, 0.89, shade(trim, 1.46));
      for (let i = 0; i < 3; i++)
        box(x + 0.2 * s, 0.845, 0.6 * s, 0.025, 0.7 + i * 0.056, 0.025, black);
      box(x + 0.15 * s, 0.866, 0.13 * s, 0.05, 0.4, 0.16, cream);
    } else {
      box(x, 0.045, s, 0.89, 0, 0.5, j % 3 === 1 ? 0xb04a35 : glass);
      for (let i = 0; i < 3; i++)
        box(x + 0.1 * s, 0.91, s * 0.8, 0.054, 0.14 + i * 0.121, 0.033, cream);
      box(x, 0.04, s, 0.93, 0.5, 0.075, 0xc7915e);
      if (mobile || j % 3 === 1) {
        box(x + 0.08 * s, 0.1, s * 0.82, 0.62, 0.575, 0.28, black);
        box(x + 0.1 * s, 0.725, s * 0.76, 0.03, 0.59, 0.24, blue);
      } else {
        box(
          x + 0.18 * s,
          0.19,
          s * 0.46,
          0.51,
          0.575,
          0.078,
          j % 3 ? amber : cream,
        );
      }
    }
  }
  return true;
}
