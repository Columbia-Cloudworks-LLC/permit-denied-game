import { Graphics, type Container } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import type { Building, Cell, FloorFinish } from "../../structure/types";
import { floorIndex } from "../../structure/floorIndex";
import type { Town } from "../../world/town";
import { DetailPen as Pen } from "../facadeDetails";
import { drawTopCap, drawGroundPoly } from "../drawIso";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  has,
  style,
  cold,
  freight,
  store,
  hub,
  recycle,
  works,
  ink,
  iron,
  silver,
  cream,
  yellow,
  louvre,
  cross,
  doubleLight,
} from "./style";

export function floor(
  g: Graphics,
  b: Building,
  gx: number,
  gy: number,
  f: number,
  z: number,
  a: number,
  _finish: FloorFinish,
) {
  const id = b.archetypeId,
    s = b.cellSize,
    office = id === hub && gx >= 24 && gy >= 16;
  const cap = (x: number, y: number, w: number, d: number, c: number, opacity = 1) =>
    drawTopCap(g, b.x + (gx + x) * s, b.y + (gy + y) * s, w * s, d * s, z, c, a * opacity);
  const seed = address(b, 19 * gy + gx + f * 41),
    wood = id === store || (id === works && f === 1);
  const slab = wood
    ? 0xc4915a
    : office
      ? 0x6f858d
      : id === cold
        ? 0xc0d4d9
        : id === recycle
          ? 0x8a8171
          : f
            ? 0x9d9484
            : 0xa5a59a;
  cap(0, 0, 1.002, 1.002, shade(slab, 0.7));
  cap(0.011, 0.011, 0.98, 0.98, shade(slab, 0.94 + 0.096 * seed));
  if (office && f) {
    // Inlaid circulation stripe and two carpet fields. All marks stay
    // within the floor tile carrying them, including the corner returns.
    const x = gx - (b.w - 8),
      y = gy - (b.d - 4);
    if (x === 0 || x === 7 || y === 0 || y === 3) {
      cap(0.012, 0.012, 0.977, 0.977, 0x97a49f);
      cap(0.016, 0.473, 0.97, 0.027, iron, 0.33);
    } else {
      cap(0.008, 0.008, 0.982, 0.982, x < 4 ? 0x395d68 : 0x4d7072);
      if (x === 1 || x === 4) cap(0.038, 0, 0.036, 1, cream, 0.76);
      if (x === 3 || x === 6) cap(0.921, 0, 0.036, 1, cream, 0.76);
      cap(0, y === 1 ? 0.04 : 0.924, 1, 0.036, cream, 0.76);
    }
  } else if (wood) {
    for (let j = 0; j < 4; j++) {
      cap(0.002, 0.248 * j, 0.996, 0.027, iron, 0.51);
      cap(((j + gy) % 3) * 0.29 + 0.11, 0.248 * j, 0.022, 0.243, ink, 0.41);
    }
  } else if (!office) {
    const lane = id === hub ? gy % 6 === 1 : id === freight ? gy === 2 : gy === b.d - 2;
    if (lane) {
      cap(0, 0.067, 1, 0.05, yellow);
      cap(0, 0.839, 1, 0.041, cream);
      if (gx % 3 === 1)
        for (let j = 0; j < 4; j++) {
          cap(0.26 + j * 0.104, 0.221 + j * 0.066, 0.124, 0.087, yellow);
          cap(0.26 + j * 0.104, 0.623 - j * 0.066, 0.124, 0.087, yellow);
        }
    } else if (seed > 0.5) cap(0.12, 0.061, 0.17, 0.581, ink, 0.085);
    if (id === cold && gx % 2 === 0) cap(0.038, 0, 0.079, 1, 0x347d8d);
    if (id === hub && gx % 5 === 0) cap(0.211, 0.11, 0.038, 0.771, yellow);
    if (id === recycle && seed > 0.51)
      for (let j = 0; j < 4; j++) cap(0.06 + seed * j * 0.23, 0.065 + 0.146 * j, 0.105, 0.041, iron, 0.51);
  }
  if (!gx) cap(0, 0, 0.226, 1, ink, 0.19);
  if (!gy) cap(0, 0, 1, 0.264, ink, 0.21);
}

// Fixed equipment belongs to the inside face of one wall. Leave the
// aisle and the original movable desk clear for the blade.
function dispatch(p: Pen, north: boolean, bay: number) {
  const teal = 0x127986,
    paper = 0xede5cb;
  if (!north) {
    if (!bay) return;
    if (bay === 3) {
      p.box(0.099, 0.069, 0.176, 0.786, 0.563, 1.708, iron);
      for (let i = 0; i < 3; i++) {
        const x = 0.111 + i * 0.257;
        p.rect(x, 0.24, 0.232, 1.578, i === 1 ? teal : silver, 0.641);
        p.rect(x + 0.157, 0.967, 0.037, 0.143, ink, 0.65);
        for (let k = 0; k < 3; k++) p.rect(x + 0.038, 1.561 + k * 0.066, 0.133, 0.028, iron, 0.649);
      }
    } else {
      p.box(0.039, 0.076, 0.131, 0.917, 0.78, 0.331, iron);
      p.box(0.045, 0.091, 0.322, 0.903, 0.261, 0.653, teal);
      for (let j = 0; j < 3; j++) p.box(0.068 + j * 0.291, 0.279, 0.429, 0.275, 0.658, 0.159, 0xe09b46);
    }
    return;
  }
  if (!bay || bay === 7) {
    for (let j = 0; j < 2; j++) {
      const x = 0.081 + j * 0.423;
      p.box(x, 0.074, 0.192, 0.419, 0.674, 0.846, silver);
      for (let k = 0; k < 3; k++) {
        p.rect(x + 0.018, 0.223 + k * 0.267, 0.38, 0.231, 0x9eafb3, 0.754);
        p.rect(x + 0.147, 0.361 + k * 0.267, 0.12, 0.038, ink, 0.761);
      }
    }
    p.box(0.054, 0.062, 1.037, 0.891, 0.72, 0.061, teal);
    for (let j = 0; j < 7; j++)
      p.box(0.137 + j * 0.093, 0.106, 1.099, 0.077, 0.448, 0.429 + 0.087 * (j % 2), [yellow, paper, iron][j % 3]);
    return;
  }
  if (bay === 3 || bay === 4) {
    p.box(0.012, 0.052, 0.689, 0.976, 0.134, 1.412, iron);
    p.rect(0.041, 0.752, 0.926, 1.292, paper, 0.192);
    p.rect(0.048, 1.828, 0.91, 0.204, teal, 0.194);
    for (let j = 0; j < 6; j++) {
      const x = 0.074 + j * 0.147;
      p.rect(x, 0.784, 0.011, 1.027, iron, 0.197);
      for (let k = 0; k < 3; k++) {
        const z = 0.839 + 0.331 * k;
        p.rect(x, z, 0.148, 0.016, 0x53666d, 0.197);
        if ((j + bay + k) % 4 !== 0)
          p.rect(
            x + 0.012,
            z + 0.067,
            0.113,
            0.169,
            [0x467899, yellow, 0xcc5544, teal][(j + bay + k) % 4],
            0.202,
          );
      }
    }
    p.box(0, 0.062, 0.626, 1, 0.246, 0.081, silver);
    return;
  }
  // Cantilevered worktop, paired screens, key tray and a clipped manifest.
  for (const x of [0.093, 0.844]) p.box(x, 0.056, 0.251, 0.051, 0.568, 0.599, iron);
  p.box(0.021, 0.051, 0.843, 0.958, 0.942, 0.113, 0xd8ab73);
  for (const x of [0.108, 0.459]) {
    p.box(x + 0.139, 0.166, 0.963, 0.039, 0.194, 0.289, iron);
    p.box(x, 0.211, 1.164, 0.338, 0.079, 0.516, ink);
    p.rect(x + 0.021, 1.202, 0.298, 0.432, 0x3d7581, 0.297);
    p.rect(x + 0.024, 1.562, 0.289, 0.047, 0xb3dedc, 0.305);
    for (let k = 0; k < 3; k++) p.rect(x + 0.05, 1.259 + k * 0.089, 0.078 + k * 0.045, 0.024, paper, 0.309);
  }
  p.box(0.308, 0.596, 0.964, 0.291, 0.204, 0.057, ink);
  p.box(0.72, 0.473, 0.971, 0.184, 0.358, 0.036, paper);
  p.box(0.735, 0.497, 1.01, 0.103, 0.066, 0.031, bay % 2 ? teal : yellow);
}

export function lining(g: Graphics, b: Building, c: Cell, a: number) {
  if (c.state !== "intact") return;
  const id = b.archetypeId,
    s = b.cellSize,
    t = style(b);
  for (const north of [true, false]) {
    if (!(north ? c.exterior.north : c.exterior.west)) continue;
    const p = new Pen(
      g,
      (u, z, d = 0) => ({
        x: b.x + s * c.gx + (north ? u * s : 0.165 + d),
        y: b.y + s * c.gy + (north ? 0.165 + d : u * s),
        z: c.floor * H + z,
      }),
      a,
      1,
    );
    const i = north ? c.gx : c.gy;
    p.rect(0, 0, 1, H, id === cold ? 0xe0ebe9 : id === works ? 0xbe8261 : 0xc6ba9f, 0.021);
    if (id === store) {
      const art = i % 3 !== 0;
      p.rect(0.015, 0.31, 0.977, 1.669, art ? 0xf1d6a3 : t.accent, 0.044);
      if (art) {
        p.box(0.181, 0.049, 0.893, 0.604, 0.062, 0.842, iron);
        p.rect(0.221, 0.942, 0.521, 0.733, cream, 0.113);
        p.poly(
          [
            [0.247, 1.041],
            [0.717, 1.041],
            [0.63, 1.52],
            [0.492, 1.248],
            [0.416, 1.398],
          ],
          i % 2 ? t.accent : 0x477573,
          0.123,
        );
      } else for (let n = 0; n < 5; n++) p.box(0.043 + n * 0.197, 0.038, 0.356, 0.054, 0.105, 1.739, cream);
    } else if (id === cold) {
      if (i % 3 === 1) {
        p.box(0.108, 0.032, 1.367, 0.783, 0.357, 0.668, silver);
        louvre(p, 0.182, 1.441, 0.631, 0.393, 0.391);
      }
      p.box(0, 0.038, 0.354, 1, 0.086, 0.139, t.accent);
      p.rect(0.014, 0.03, 0.02, 2.233, iron, 0.055);
    } else if (id === recycle && i % 4 < 2) cross(p, 0.028, 0.466, 0.944, 1.532, 0.081, t.frame, 0.085);
    else if (id === freight && north && i % 4 < 3) {
      p.rect(0.009, 0.049, 0.982, 1.86, iron, 0.061);
      for (let j = 0; j < 8; j++) p.rect(0.023, 0.279 + j * 0.191, 0.948, 0.169, 0x999b95, 0.084);
      p.rect(0.094, 1.067, 0.812, 0.258, ink, 0.102);
    } else
      doubleLight(p, 0.104, id === works ? 0.77 : 1.086, 0.847, id === works ? 1.246 : 0.835, 0x739daa, true);
    p.box(0, 0.018, 2.111, 1, 0.166, 0.164, t.frame);
    p.box(0.004, 0.029, 0.022, 0.085, 0.137, 2.211, t.frame);
    p.box(0, 0.042, 0.042, 1, 0.168, 0.158, iron);
    if (id !== store && i % 2 === 0) p.box(0.003, 0.114, 0.124, 0.089, 0.124, 0.366, yellow);
    if (id === hub && c.floor === 1 && floorIndex(b).at(c.floor, c.gx, c.gy)?.state === "intact")
      dispatch(p, north, north ? i - (b.w - 8) : i - (b.d - 4));
  }
}

export function grounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    if (!has(b)) continue;
    g ??= root.addChild(new Graphics());
    const s = b.cellSize,
      y = b.y + b.d * s,
      shop = b.archetypeId === store;
    const paint = (x: number, v: number, w: number, h: number, c: number, opacity = 1) =>
      drawGroundPoly(g!, b.x + x, y + v, w, h, c, (snow ? 0.34 : 1) * opacity);
    const d = shop ? 1.152 : b.archetypeId === hub ? 1.814 : 1.431;
    for (let i = 0; i < b.w; i++) {
      const x = i * s,
        seed = address(b, i + 327);
      paint(x, 0, s - 0.023, d, shade(shop ? 0xd9c6a7 : 0x9e9d96, 0.924 + seed * 0.096));
      paint(x, 0, s, 0.276, ink, 0.294);
      if (shop) {
        paint(x, d - 0.216, s, 0.087, 0x804633);
        if (b.grid[0]?.[i]?.[b.d - 1]?.doorS) paint(x + 0.071, 0.262, s - 0.142, 0.487, 0x4c6a69);
        continue;
      }
      if (!b.grid[0]?.[i]?.[b.d - 1]?.loadingS) continue;
      const door = b.facadeDetails.find((q) => q.kind === "roll-up-door" && q.gx <= i && q.gx + q.width > i);
      if (!door) continue;
      const j = i - door.gx;
      if (j === 1) {
        paint(x, 0.551, s, 0.382, ink, 0.124);
        for (let k = 0; k < 6; k++) paint(x + 0.073 + k * s * 0.153, 0.582, s * 0.051, 0.299, iron, 0.5);
      } else {
        const left = x + (j === 0 ? 0.26 : 0.68) * s;
        paint(left, 0.051, 0.076, d - 0.134, yellow);
        paint(left + (j === 0 ? 1 : -1) * 0.222, 0.157, 0.17, d - 0.277, ink, 0.18);
        paint(left + (j === 0 ? 1 : -1) * 0.314, 0.486, 0.13, 0.837, ink, 0.14);
      }
    }
  }
}
