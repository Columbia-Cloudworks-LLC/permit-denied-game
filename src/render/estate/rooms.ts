import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture } from "../../structure/types";
import { fixturePen, homeFixture } from "../homeInterior";
import { drawTopCap } from "../drawIso";
import { shade } from "../palette";
import { house, wing, utility, coach, style, finishes } from "./style";

const brass = 0xd4a65a,
  walnut = 0x65422a,
  ebony = 0x2d3034,
  ivory = 0xf2dfb7;
export function floor(
  g: Graphics,
  b: Building,
  x: number,
  y: number,
  z: number,
  a: number,
  f: number,
) {
  const id = b.archetypeId,
    cs = b.cellSize,
    ink = finishes[style(b)!][4];
  const mark = (u: number, v: number, w: number, d: number, col: number) =>
    drawTopCap(
      g,
      b.x + (x + u) * cs,
      b.y + (y + v) * cs,
      w * cs,
      d * cs,
      z,
      col,
      a,
    );
  const garage = id === coach || id === utility;
  if (garage) {
    mark(0, 0, 0.977, 0.977, id === coach ? 0x86837d : 0x868f85);
    if (id === coach && y > 0 && (x === 1 || x === 3))
      mark(0.04, 0, 0.055, 1, ivory);
    if (y === b.d - 1)
      for (let j = 0; j < 6; j++) mark(0.16 * j, 0.74, 0.12, 0.15, ebony);
    return;
  }
  const carpet =
    id === house && (f ? x === 3 || x === 4 : x > 0 && x < 7 && y > 3);
  if (carpet) {
    mark(0, 0, 1, 1, ink);
    if (x === (f ? 3 : 1)) mark(0.1, 0, 0.07, 1, brass);
    if (x === (f ? 4 : 6)) mark(0.83, 0, 0.07, 1, brass);
    if (!f && (y === 4 || y === 6))
      mark(0, y === 4 ? 0.1 : 0.83, 1, 0.07, brass);
    mark(0.41, 0.41, 0.18, 0.18, shade(ink, 1.42));
  } else if (!f && (id === wing || id === house)) {
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++)
        mark(i / 2, j / 2, 0.49, 0.49, i === j ? 0xd1c3aa : 0x726b62);
  } else {
    for (let j = 0; j < 4; j++)
      mark(
        0,
        j * 0.25,
        1,
        0.242,
        shade(0xab8058, 0.92 + 0.048 * ((j * 7 + x + y) % 4)),
      );
  }
}
export function fixture(
  g: Graphics,
  b: Building,
  f: InteriorFixture,
  z: number,
  alpha: number,
) {
  const { box } = fixturePen(g, f, z, alpha),
    ink = finishes[style(b)!][4];
  switch (f.kind) {
    case "table":
    case "office-desk": {
      const desk = f.kind === "office-desk",
        shop = b.archetypeId === coach;
      for (const i of [0.05, 0.85]) box(i, 0.12, 0.1, 0.76, 0, 0.74, walnut);
      box(0.02, 0.16, 0.96, 0.68, 0.72, 0.17, shop ? ebony : walnut);
      box(
        0.048,
        0.195,
        0.904,
        0.61,
        0.89,
        0.05,
        desk ? 0x345c53 : shop ? 0x9b9d97 : ivory,
      );
      if (desk || shop) {
        box(0.12, 0.39, 0.31, 0.31, 0.94, 0.055, ivory);
        box(0.58, 0.24, 0.31, 0.24, 0.94, 0.21, ebony);
        box(0.58, 0.42, 0.31, 0.055, 1, 0.5, shop ? 0x9b3925 : 0x303835);
        box(0.61, 0.48, 0.25, 0.018, 1.08, 0.35, shop ? 0xd5743f : 0x76a1a4);
      } else {
        for (let j = 0; j < 5; j++)
          for (let i = 0; i < 2; i++) {
            const u = 0.05 + j * 0.19;
            box(u, i ? 0.86 : 0, 0.13, 0.14, 0, 0.58, walnut);
            box(u, i ? 0.955 : 0, 0.13, 0.045, 0.57, 0.63, ink);
            box(u, i ? 0.61 : 0.27, 0.13, 0.12, 0.94, 0.04, 0xffffff);
          }
        box(0.44, 0.41, 0.12, 0.18, 0.95, 0.32, brass);
        box(0.39, 0.39, 0.22, 0.22, 1.26, 0.12, ink);
      }
      return true;
    }
    case "machine":
      box(0.01, 0, 0.98, 0.95, 0, 0.82, 0x59706a);
      box(0, 0, 1, 1, 0.82, 0.18, 0xc7c2ad);
      for (let j = 0; j < 4; j++)
        box(0.08 + j * 0.21, 0.95, 0.165, 0.03, 0.14, 0.54, ebony);
      box(0.08, 0.19, 0.43, 0.58, 1, 0.025, 0x555e66);
      box(0.67, 0.16, 0.24, 0.29, 1, 0.33, 0xa25d38);
      return true;
    case "filing-cabinet":
      box(0, 0, 1, 1, 0, 1, walnut);
      for (let i = 0; i < 4; i++) {
        box(0.045, 0.97, 0.91, 0.03, 0.065 + i * 0.23, 0.19, 0x895f44);
        box(0.35, 1, 0.3, 0.018, 0.13 + i * 0.23, 0.04, brass);
      }
      return true;
    case "bed":
      homeFixture(g, b, f, z, alpha);
      box(0.03, 0.74, 0.94, 0.16, 0.974, 0.06, f.x < b.x + 4 ? ink : 0x45615f);
      for (const u of [0.02, 0.94])
        box(u, 0.03, 0.04, 0.04, 0.89, 1.18, walnut);
      box(0.015, 0.03, 0.97, 0.04, 1.98, 0.12, brass);
      return true;
    default:
      return homeFixture(g, b, f, z, alpha);
  }
}
