import type { Graphics } from "pixi.js";
import type { Building } from "../structure/types";
import { DetailPen } from "./facadeDetails";

// Broken inlay follows the breached bays. Keep the drum footprint hidden
// until the entire shell is gone to avoid painting over surviving walls.
export function sanctuaryDetails(g: Graphics, b: Building) {
  const mosque = b.archetypeId === "mosque-brick";
  const glazes = mosque
    ? [0x20817a, 0xf5dea2, 0x164a5c, 0xc66c48]
    : [0x416e96, 0xe9b448, 0x943c42, 0xeee1bd];
  const p = new DetailPen(
    g,
    (u, z, v = 0) => ({ x: b.x + u * b.cellSize, y: b.y + v * b.cellSize, z }),
    1,
    1,
  );
  const entry = b.grid[0]![Math.floor(b.w / 2)]![b.d - 1];
  if (
    mosque &&
    entry?.doorS &&
    entry.state === "intact" &&
    entry.cladding?.hp !== 0
  ) {
    const tile = 0x135365,
      ivory = 0xfff0cf,
      gold = 0xe5b453,
      trim = 0x409583,
      ink = 0x263d45;
    const q = p.plane(
      (u, z, out = 0) => p.point(entry.gx + u, z, b.d + out / b.cellSize),
      1,
    );
    q.box(-0.46, 0, 0, 1.92, 0.87, 0.085, 0xd6b591);
    // A projecting tile portal with a recessed pointed opening.
    for (const x of [-0.31, 1.03]) {
      q.box(x, 0, 0, 0.28, 0.42, 2.88, tile);
      q.box(x + 0.07, 0.42, 0, 0.14, 0.07, 2.16, ivory);
      for (const z of [0.08, 1.82, 2.6])
        q.box(x - 0.03, 0, z, 0.34, 0.51, 0.13, gold);
    }
    q.box(-0.34, 0, 1.85, 1.68, 0.44, 1.08, tile);
    for (const [r, c] of [
      [0.69, gold],
      [0.61, ivory],
      [0.53, trim],
      [0.46, ink],
    ] as const)
      q.poly(
        [
          [0.5 - r, 1.58],
          [0.5 - r, 1.99],
          [0.5 - r * 0.81, 2.34],
          [0.5, 2.03 + r],
          [0.5 + r * 0.81, 2.34],
          [0.5 + r, 1.99],
          [0.5 + r, 1.58],
        ],
        c,
        0.46,
      );
    q.box(-0.41, 0, 2.92, 1.82, 0.52, 0.09, ivory);
    q.box(-0.34, 0, 3, 1.68, 0.49, 0.12, trim);
  }

  for (const cell of b.cells) {
    if (
      cell.floor ||
      cell.gy !== b.d - 1 ||
      cell.state === "intact" ||
      cell.state === "cracked"
    )
      continue;
    for (let j = 0; j < 10; j++) {
      const a = j * 53 + cell.gx * 19,
        x = cell.gx + 0.5 + 0.59 * Math.cos(a),
        y = b.d + 0.42 + 0.82 * Math.sin(a * 1.73);
      p.world(
        [
          p.point(x, 0.04, y),
          p.point(x + 0.07, 0.08, y + 0.14),
          p.point(x + 0.19 + 0.16 * Math.cos(a), 0.05, y - 0.08),
        ],
        glazes[a % 4]!,
      );
    }
  }
  if (!b.cells.every((c) => c.state === "gone")) return;
  const n = mosque ? 24 : 32;
  for (let j = 0; j < n; j++) {
    if (j % 7 === 1 || j % 9 === 3) continue;
    const pt = (t: number, r: number, z = 0.07) =>
      p.point(
        b.w / 2 + r * Math.cos((t * 2 * Math.PI) / n),
        z,
        b.d / 2 + r * Math.sin((t * 2 * Math.PI) / n),
      );
    const r = (mosque ? 2 : 3) + 0.19 * Math.sin(72 * j),
      h = 0.12 + 0.09 * (j % 4);
    p.world(
      [pt(j, r), pt(j + 0.92, r), pt(j + 0.92, r, h), pt(j, r, h)],
      0x866451,
    );
    p.world(
      [
        pt(j, r, h),
        pt(j + 0.92, r, h),
        pt(j + 0.92, r - 0.38, h),
        pt(j, r - 0.38, h),
      ],
      glazes[j % 4]!,
    );
    p.world(
      [pt(j, r - 0.48), pt(j + 0.86, r - 0.48), pt(j + 0.46, 0.57)],
      glazes[(j % 2) + 1]!,
    );
  }
}
