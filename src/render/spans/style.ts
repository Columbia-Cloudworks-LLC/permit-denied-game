import type { Building } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { shade } from "../palette";

export const cold = "cold-storage-depot",
  freight = "freight-transfer-depot",
  store = "furniture-showroom",
  hub = "logistics-hub",
  recycle = "recycling-shed",
  steel = "steel-warehouse",
  works = "warehouse";
export const ink = 0x192733,
  iron = 0x43515a,
  silver = 0xb9c6c5,
  cream = 0xffedcc,
  yellow = 0xffbb3e,
  glass = 0x65969e,
  oxide = 0xb74829,
  blue = 0x2d6486;

function finishes(wall: number, edge: number, accent: number, roof: number, frame: number) {
  return { wall, edge, accent, roof, frame };
}
const palette = new Map([
  [cold, finishes(0xe0ebe6, 0x86afbb, 0x187990, 0xbbcdd1, 0x466e80)],
  [freight, finishes(0xb54e35, 0xeac384, 0x942d21, 0x536574, 0x762e25)],
  [store, finishes(0xebc58d, 0xffe8ad, 0xca5628, 0xd5c9ad, 0x563526)],
  [hub, finishes(0xc5c9c8, 0x234e69, 0x008b97, 0xa1adac, 0x27517a)],
  [recycle, finishes(0x528c7b, 0xe8a839, 0x225649, 0x547571, 0xc78329)],
  [steel, finishes(0x517f99, 0xeeb94a, 0xb93a20, 0x83959b, 0x9d3826)],
  [works, finishes(0x974631, 0xe6c294, 0x2b6359, 0x596268, 0x556167)],
]);
export const has = (b: Building) => !b.ownShell && palette.has(b.archetypeId);
export const style = (b: Building) => palette.get(b.archetypeId)!;
export function cross(p: Pen, x: number, y: number, w: number, h: number, t: number, c: number, d: number) {
  for (const dy of [h, -h]) {
    const z = dy > 0 ? y : y + h;
    p.poly(
      [
        [x, z],
        [x + t, z],
        [x + w, z + dy],
        [x + w - t, z + dy],
      ],
      c,
      d,
    );
  }
}
export function louvre(p: Pen, x: number, z: number, w: number, h: number, out: number, c = iron) {
  p.rect(x, z, w, h, ink, out);
  for (let i = 0; i < 5; i++)
    p.rect(x + 0.025, z + 0.025 + (i * h) / 5, w - 0.05, h * 0.09, shade(c, 1.47), out + 0.013);
  p.box(x - 0.02, out, z + h, w + 0.04, 0.087, 0.044, silver);
}
export function doubleLight(
  p: Pen,
  x: number,
  z: number,
  w: number,
  h: number,
  c: number,
  detail: boolean,
  cols = 3,
) {
  p.rect(x, z, w, h, ink, 0.033);
  p.rect(x + 0.037, z + 0.049, w - 0.074, h - 0.099, c, 0.039);
  if (!detail) return;
  p.poly(
    [
      [x + 0.04, z + h - 0.06],
      [x + w - 0.05, z + h - 0.06],
      [x + w - 0.05, z + h * 0.718],
      [x + 0.04, z + h * 0.48],
    ],
    shade(c, 1.41),
    0.045,
  );
  for (let n = 1; n < cols; n++) p.rect(x + (w * n) / cols - 0.015, z, 0.029, h, iron, 0.052);
  p.rect(x, z + h * 0.55, w, 0.032, iron, 0.055);
  p.box(x - 0.016, 0.038, z - 0.022, w + 0.032, 0.107, 0.067, silver);
}

export const garage = (b: Building) => b.lotId === "vp.torque";
