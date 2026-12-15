import { FLOOR_Z } from "../game/constants";
import { roomAt } from "../structure/construction";
import { DetailPen } from "./facadeDetails";
import type { Cell } from "../structure/types";
import type { Graphics } from "pixi.js";
import type {
  Building,
  InteriorFixture,
  FloorFinish,
} from "../structure/types";
import { drawOrientedIsoBox, drawTopCap } from "./drawIso";
import { address } from "./homeStyles";
import { shade } from "./palette";

const enamel = 0xefe8d3,
  walnut = 0x805336,
  iron = 0x28383c,
  brass = 0xe4af54;

export function roomSurface(
  g: Graphics,
  finish: FloorFinish,
  x: number,
  y: number,
  cs: number,
  z: number,
  alpha: number,
) {
  if (finish === "concrete") return;
  if (finish === "plank") {
    for (let j = 0; j < 4; j++) {
      drawTopCap(g, x, y + (cs * j) / 4, cs, 0.015, z, walnut, 0.43 * alpha);
      drawTopCap(
        g,
        x + (j % 2 ? 0.28 : 0.71) * cs,
        y + (cs * j) / 4,
        0.012,
        cs / 4,
        z,
        walnut,
        0.33 * alpha,
      );
    }
  } else {
    const tile = finish === "tile";
    for (const i of [0, 1])
      for (const j of [0, 1])
        drawTopCap(
          g,
          x + (i * cs) / 2,
          y + (j * cs) / 2,
          cs / 2 - 0.023,
          cs / 2 - 0.023,
          z,
          tile ? 0xafd2d8 : i === j ? 0xeddcbb : 0x754f3c,
          alpha * (tile ? 0.66 : 0.53),
        );
  }
}

export function fixturePen(g: Graphics, f: InteriorFixture, z: number, alpha: number) {
  const { heading } = f,
    cos = Math.cos(heading),
    sin = Math.sin(heading);
  const swapped = Math.abs(sin) > 0.5;
  const w = swapped ? f.d : f.w,
    d = swapped ? f.w : f.d;
  const h = f.h * (1 - f.pose.crush * 0.4);
  const box = (
    x: number,
    y: number,
    l: number,
    r: number,
    base: number,
    height: number,
    c: number,
  ) => {
    const u = (x + l / 2 - 0.5) * w,
      v = (y + r / 2 - 0.5) * d;
    drawOrientedIsoBox(
      g,
      f.x + f.w / 2 + cos * u - sin * v,
      f.y + f.d / 2 + sin * u + cos * v,
      heading,
      l * w,
      r * d,
      z + base * h,
      height * h,
      c,
      shade(c, 0.59),
      shade(c, 0.84),
      alpha,
    );
  };
  return { box, w, d };
}

// Build inside the authored footprint and use the fixture's pose. These
// fittings leave with the destructible item, including on a floor collapse.
export function homeFixture(
  g: Graphics,
  b: Building,
  f: InteriorFixture,
  z: number,
  alpha: number,
) {
  const { kind } = f;
  const { box: paint, w, d } = fixturePen(g, f, z, alpha);
  // Several plans allocate a whole furniture group as one support footprint.
  // Divide that space locally so every part still moves or breaks with its host.
  let offset = 0, fraction = 1, turn = false;
  const box = (
    x: number,
    y: number,
    l: number,
    r: number,
    base: number,
    height: number,
    c: number,
  ) => {
    if (turn) [x, y, l, r] = [y, 1 - x - l, r, l];
    x = offset + x * fraction;
    l *= fraction;
    paint(x, y, l, r, base, height, c);
  };
  const textile = [0xb66741, 0x48777d, 0x695f7d, 0x829258][
    Math.floor(address(b, f.id + 82) * 4)
  ]!;
  const endTable = (x: number, width: number, depth: number, lamp: boolean) => {
    box(x, 0.03, width, depth, 0, 0.78, walnut);
    box(x, 0.03, width, depth, 0.78, 0.09, 0xbd8650);
    box(x + width * 0.14, depth + 0.03, width * 0.72, 0.02, 0.47, 0.22, 0xb17e52);
    if (lamp) {
      box(x + width * 0.44, depth * 0.45, width * 0.12, depth * 0.13, 0.87, 0.58, brass);
      box(x + width * 0.21, depth * 0.25, width * 0.58, depth * 0.56, 1.41, 0.37, 0xffe6aa);
    } else {
      box(x + width * 0.22, depth * 0.22, width * 0.52, depth * 0.67, 0.87, 0.14, 0x416365);
    }
  };
  if (kind === "bed") {
    const bed = () => {
      box(0, 0, 1, 1, 0, 0.42, walnut);
      box(0.02, 0.02, 0.96, 0.96, 0.42, 0.37, enamel);
      box(0.03, 0.34, 0.94, 0.64, 0.79, 0.18, textile);
      box(0.03, 0.34, 0.94, 0.12, 0.97, 0.056, shade(textile, 1.42));
      box(0, 0, 1, 0.06, 0.39, 1.05, walnut);
      for (const x of [0.08, 0.54])
        box(x, 0.103, 0.37, 0.18, 0.79, 0.23, 0xfff5df);
    };
    if (w > 2.5 * d) {
      // Twin beds run across the narrow bedroom with a shared nightstand.
      endTable(0.44, 0.12, 0.45, true);
      turn = true;
      fraction = 0.425;
      bed();
      offset = 0.575;
      bed();
    } else {
      if (w > 2.5) {
        const side = (1 - 1.95 / w) / 2;
        endTable(0.02, side - 0.04, 0.31, true);
        endTable(1.02 - side, side - 0.04, 0.31, false);
        offset = side;
        fraction = 1 - 2 * side;
      }
      bed();
    }
  } else if (kind === "sofa") {
    if (w > 3) {
      const side = Math.min(0.23, (1 - 2.45 / w) / 2);
      endTable(0.01, side - 0.02, 0.91, false);
      endTable(1.01 - side, side - 0.02, 0.91, true);
      offset = side;
      fraction = 1 - 2 * side;
    }
    box(0, 0, 1, 1, 0, 0.39, shade(textile, 0.69));
    box(0, 0, 1, 0.23, 0.39, 0.98, textile);
    for (let i = 0; i < 3; i++) {
      box(0.1 + 0.27 * i, 0.24, 0.259, 0.73, 0.39, 0.3, shade(textile, 1.24));
      box(0.1 + 0.27 * i, 0.22, 0.259, 0.19, 0.72, 0.58, shade(textile, 1.09));
    }
    for (const x of [0, 0.9]) box(x, 0.15, 0.1, 0.85, 0.39, 0.63, textile);
    box(0.13, 0.37, 0.13, 0.29, 0.7, 0.42, brass);
  } else if (kind === "counter") {
    box(0, 0, 1, 1, 0, 0.89, walnut);
    for (let i = 0; i < 4; i++) {
      box(0.01 + 0.25 * i, 0.97, 0.23, 0.03, 0.08, 0.76, 0xb17e52);
      box(0.148 + 0.25 * i, 0.985, 0.068, 0.015, 0.66, 0.07, brass);
    }
    box(0, 0, 1, 1, 0.89, 0.12, enamel);
    box(0.12, 0.17, 0.29, 0.67, 1, 0.04, iron);
    box(0.15, 0.21, 0.23, 0.57, 1.04, 0.02, 0x77979c);
    box(0.24, 0.08, 0.027, 0.09, 1, 0.38, iron);
    box(0.24, 0.08, 0.027, 0.27, 1.37, 0.065, iron);
    box(0.69, 0.06, 0.28, 0.87, 1, 0.085, iron);
    for (const x of [0.72, 0.85])
      for (const y of [0.18, 0.55])
        box(x, y, 0.086, 0.25, 1.08, 0.026, 0x878986);
  } else if (kind === "toilet") {
    if (w > 1.05) {
      box(0.01, 0, 0.46, 0.48, 0, 1.02, walnut);
      box(0, 0, 0.48, 0.5, 1.02, 0.14, enamel);
      box(0.07, 0.11, 0.34, 0.31, 1.16, 0.02, 0x75959b);
      box(0.22, 0.03, 0.04, 0.08, 1.16, 0.22, iron);
      offset = 0.53;
      fraction = 0.46;
    }
    box(0.19, 0.16, 0.62, 0.56, 0, 0.58, enamel);
    box(0.05, 0.01, 0.9, 0.29, 0.45, 0.76, enamel);
    box(0.08, 0.32, 0.84, 0.66, 0.54, 0.22, enamel);
    box(0.23, 0.44, 0.54, 0.41, 0.76, 0.02, 0x71949d);
  } else if (kind === "table") {
    if (w > 3 && d > 1.5) {
      // Boarding house communal table, with a bench on each side.
      for (const y of [0.01, 0.8]) {
        for (const x of [0.13, 0.81]) box(x, y, 0.06, 0.18, 0, 0.51, walnut);
        box(0.05, y, 0.9, 0.19, 0.51, 0.11, 0xb47a46);
      }
      for (const x of [0.16, 0.77]) box(x, 0.28, 0.07, 0.44, 0, 0.9, walnut);
      box(0, 0.23, 1, 0.54, 0.9, 0.13, 0xb47a46);
      box(0, 0.45, 1, 0.1, 1.03, 0.03, textile);
      for (const x of [0.1, 0.34, 0.58, 0.82])
        for (const y of [0.27, 0.58]) box(x, y, 0.075, 0.15, 1.03, 0.04, enamel);
      return true;
    }
    for (const x of [0.06, 0.85])
      for (const y of [0.06, 0.84]) box(x, y, 0.09, 0.1, 0, 0.87, walnut);
    box(0, 0, 1, 1, 0.855, 0.145, 0xbd8650);
    if (b.archetypeId === "detached-garage") {
      box(0.12, 0.12, 0.32, 0.73, 1, 0.41, 0xb34031);
      box(0.12, 0.12, 0.32, 0.73, 1.39, 0.08, iron);
      for (let j = 0; j < 4; j++)
        box(0.58 + 0.09 * j, 0.21, 0.035, 0.53, 1, 0.07, 0x9aafa9);
    } else {
      box(0.14, 0.2, 0.44, 0.52, 1, 0.07, enamel);
      box(0.17, 0.24, 0.39, 0.46, 1.07, 0.05, 0x526e8c);
      box(0.72, 0.41, 0.18, 0.23, 1, 0.34, 0xbc4f32);
    }
  } else if (kind === "cabinet" || kind === "fridge" || kind === "shelf") {
    const color =
      kind === "fridge" ? enamel : kind === "shelf" ? iron : 0xa67a51;
    box(0, 0, 1, 1, 0, 0.94, color);
    for (let i = 0; i < 3; i++) {
      box(0.05, 0.93, 0.9, 0.07, 0.06 + i * 0.3, 0.27, shade(color, 0.78));
      box(0.34, 0.96, 0.31, 0.04, 0.23 + i * 0.3, 0.035, brass);
    }
    box(0, 0, 1, 1, 0.94, 0.06, shade(color, 1.13));
    if (kind === "shelf")
      for (let i = 0; i < 4; i++)
        box(
          0.1,
          0.045 + i * 0.24,
          0.8,
          0.17,
          1,
          0.22,
          i % 2 ? 0xc05336 : 0xdba648,
        );
  } else if (kind === "partition") {
    box(0, 0, 1, 1, 0, 0.94, f.room === "bathroom" ? 0xb4d0cd : 0xddd0b4);
    box(0, 0, 1, 1, 0.94, 0.06, walnut);
  } else return false;
  return true;
}

// Finish the inside of the existing back wall, including the reveals of
// authored openings. The caller owns the wall's visibility and fade.
export function lining(g: Graphics, b: Building, c: Cell, alpha: number) {
  const room = roomAt(b, c.gx, c.gy, c.floor)?.kind;
  if (!room || c.state !== "intact") return;
  const wet = room === "bathroom" || room === "kitchen",
    n = c.exterior.north;
  const cs = b.cellSize;
  const p = new DetailPen(
    g,
    (u, v, out = 0) => ({
      x: b.x + c.gx * cs + (n ? u * cs : 0.16 + out),
      y: b.y + c.gy * cs + (n ? 0.16 + out : u * cs),
      z: c.floor * FLOOR_Z + v,
    }),
    alpha,
    1,
  );
  p.rect(
    0,
    0.22,
    1,
    2.1,
    wet ? 0xdde3d9 : room === "bedroom" ? 0xc6ccbf : 0xe0caa8,
  );
  p.rect(0, 0.23, 1, 0.79, wet ? 0x7f9d9d : 0xac8763);
  p.rect(0, 0.96, 1, 0.06, enamel);
  p.rect(0, 0.23, 1, 0.13, walnut);
  if (n ? c.windowN : c.windowW) {
    p.rect(0.18, 1.04, 0.64, 1, walnut);
    p.rect(0.22, 1.09, 0.56, 0.9, 0x88abb2);
    p.rect(0.48, 1.06, 0.04, 0.94, enamel);
    p.rect(0.19, 1.52, 0.62, 0.05, enamel);
    p.box(0.135, 0, 1.01, 0.73, 0.11, 0.07, enamel);
  } else if (room === "living" && c.gx % 2 === 0) {
    p.rect(0.16, 1.21, 0.66, 0.64, walnut);
    p.rect(0.2, 1.27, 0.58, 0.52, enamel);
    p.rect(0.25, 1.34, 0.48, 0.38, 0x729cab);
    p.poly(
      [
        [0.25, 1.34],
        [0.38, 1.62],
        [0.53, 1.4],
        [0.6, 1.5],
        [0.73, 1.34],
      ],
      0x3f684d,
    );
  } else if (room === "kitchen") {
    for (const x of [0.03, 0.51]) {
      p.box(x, 0, 1.48, 0.45, 0.23, 0.66, 0xb5855a);
      p.rect(x + 0.04, 1.54, 0.37, 0.54, 0x9a6d4b, 0.24);
      p.rect(x + 0.32, 1.61, 0.052, 0.14, brass, 0.25);
    }
  }
}
