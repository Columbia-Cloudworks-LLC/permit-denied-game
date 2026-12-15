import type { DetailPen } from "./facadeDetails";
import type { Building } from "../structure/types";
import { civic } from "./civicStyle";
import { shade } from "./palette";

const steel = 0x25363e,
  zinc = 0xafbeb9,
  pale = 0xf1e7ce,
  gold = 0xf7ba4d;

// Preserve the width and supports of every shutter. Where a whole door
// is lost the remaining jambs still belong to individual wall cells.
export function responseBay(
  p: DetailPen,
  b: Building,
  i: number,
  f: number,
  front: boolean,
  glass: number,
): boolean {
  const { station: s, trim, masonry } = civic(b)!;
  if (
    front &&
    !f &&
    b.facadeDetails.some(
      (d) => d.kind === "roll-up-door" && d.gx <= i && i < d.gx + d.width,
    )
  ) {
    p.rect(0, 0, 1, 2.31, steel);
    p.rect(0.05, 0.13, 0.9, 1.88, shade(trim, 0.92));
    for (let j = 0; j < 5; j++)
      p.rect(0.05, 0.25 + j * 0.35, 0.9, 0.044, steel);
    return true;
  }
  if (s === "tower") {
    // The central glass stack and flanking stair towers have independent
    // piers. Each projection is confined to one surviving wall panel.
    const stack = front ? i >= 3 && i <= 5 : i === 1 || i === 2;
    if (stack) {
      p.box(0, 0, 0, 1, 0.31, 2.35, trim);
      p.rect(0.044, 0.07, 0.912, 2.09, glass, 0.324);
      p.rect(0.044, 1.68, 0.912, 0.39, 0x7d9baa, 0.332);
      p.box(0.42, 0.301, 0, 0.087, 0.114, 2.35, zinc);
      p.box(0, 0.3, 2.18, 1, 0.17, 0.115, gold);
    } else {
      p.box(0.025, 0, 0, 0.22, 0.32, 2.35, 0xd3c6a6);
      p.rect(0.27, 0.3, 0.71, 1.75, steel);
      p.rect(0.33, 0.46, 0.58, 1.46, glass);
      p.rect(0.28, 1.49, 0.69, 0.062, zinc);
      p.box(0.25, 0, 0.28, 0.75, 0.16, 0.11, pale);
    }
    if (f === 4) {
      p.box(0, 0, 2.08, 1, 0.43, 0.21, trim);
      p.box(0, 0, 2.29, 1, 0.47, 0.06, gold);
    }
    return true;
  }
  if (s === "vault" || s === "butterfly") {
    // Clipped corners on the framed panels read through the open truss.
    const panel = s === "vault" ? 0x888568 : 0x66788a;
    p.rect(0, 0.12, 1, 2.11, panel);
    for (let k = 0; k < 5; k++)
      p.rect(0.06 + 0.2 * k, 0.14, 0.026, 2.05, shade(panel, 0.73));
    if (f || i % 3 !== 1) {
      p.box(0.04, 0, 0.71, 0.92, 0.1, 1.16, steel);
      p.rect(0.09, 0.8, 0.82, 0.98, glass, 0.11);
      p.rect(0.09, 1.56, 0.82, 0.22, zinc, 0.12);
      p.rect(0.472, 0.79, 0.048, 1, pale, 0.126);
      p.box(0.02, 0.11, 1.85, 0.96, 0.21, 0.095, trim);
    } else
      for (let j = 0; j < 2; j++)
        p.poly(
          [
            [0.02 + j * 0.87, 0.22],
            [0.11 + j * 0.87, 0.22],
            [0.99 - j * 0.88, 2.1],
            [0.9 - j * 0.88, 2.1],
          ],
          zinc,
          0.085,
        );
    p.box(0.012, 0, 0.12, 0.078, 0.18, 2.11, trim);
    p.box(0, 0, 0.31, 1, 0.16, 0.17, trim);
  } else if (s === "mansard") {
    p.rect(0.026, 0.29, 0.948, 1.9, trim);
    p.rect(0.16, 0.55, 0.75, 1.33, steel);
    for (const u of [0.2, 0.552]) p.rect(u, 0.66, 0.307, 1.15, glass);
    p.rect(0.155, 1.44, 0.77, 0.06, zinc);
    p.box(0, 0, 0, 0.14, 0.26, 2.33, masonry);
    p.box(0.12, 0, 0.45, 0.86, 0.22, 0.13, pale);
    p.rect(0.13, 2.03, 0.87, 0.072, gold);
  } else return false;
  return true;
}

export function postBadge(p: DetailPen, trim: number, z: number) {
  const m = p.w / 2;
  p.box(m - 0.34, 0.07, z, 0.68, 0.14, 0.83, trim);
  for (const k of [1, 0.7])
    p.poly(
      [
        [0, -0.34],
        [0.26, -0.105],
        [0.28, 0.24],
        [0, 0.34],
        [-0.28, 0.24],
        [-0.26, -0.105],
      ].map(([x, h]) => [m + x! * k, z + 0.4 + h! * k]),
      k === 1 ? gold : trim,
      0.25,
    );
  p.rect(m - 0.052, z + 0.29, 0.104, 0.24, pale, 0.27);
}
