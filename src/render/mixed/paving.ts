import { Graphics, type Container } from "pixi.js";
import type { Town } from "../../world/town";
import { drawGroundPoly } from "../drawIso";
import { address } from "../homeStyles";
import { corner, shop, hotel, tap, iron, brass, has, style } from "./style";

// Only paint traffic surfaces. Steps, stock and seats need a wall owner.
export function grounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    if (!has(b)) continue;
    g ??= root.addChild(new Graphics());
    const paint = (x: number, y: number, w: number, d: number, c: number, a = 1) =>
      drawGroundPoly(g!, b.x + x, b.y + y, w, d, c, a * (snow ? 0.41 : 1));
    const id = b.archetypeId,
      s = b.cellSize,
      w = b.w * s,
      d = b.d * s,
      l = id === hotel ? 2.18 : 1.28;
    const neighbor = (k: string, x: number, y: number) =>
      t.buildings.some(
        (q) => q.archetypeId === k && Math.abs(q.x - b.x - x) < 0.05 && Math.abs(q.y - b.y - y) < 0.05,
      );
    if (id === corner && neighbor("roadside-diner", 9, 0)) {
      paint(-1, 3.35, 47, 5.54, 0x827f72);
      paint(-1, 8.03, 47, 0.16, 0xd6c8ab);
      for (let j = 0; j < 23; j++) paint(-1 + 2 * j, 3.47, 1.953, 4.43, 0xb9ad95, 0.87);
      for (let i = 0; i < 9; i++) paint(1, 8.37 + i * 0.62, 3, 0.31, 0xe1d4b2, 0.73);
    }
    if (id === shop && neighbor("service-station-canopy", 1.5, 13)) {
      paint(-0.5, 3.44, 14.23, 9.66, 0x777876);
      for (let i = 0; i < 5; i++) paint(1 + i * 2.52, 5.34, 0.089, 4.176, 0xe9d5a4);
      for (let i = 0; i < 6; i++) paint(1.5 + i * 1.69, 10.37, 0.75, 0.069, brass);
    }
    paint(-0.22, d - 0.036, w + 1.16, l + 0.08, 0x817b71);
    for (let x = 0; x < b.w; x++) {
      paint(x * s, d, s - 0.031, l - 0.049, address(b, x) > 0.56 ? 0xc8bda7 : 0xb8b09b);
      paint(x * s, d, s, 0.164, iron, 0.41);
      if (x % 2) paint(x * s + 0.17, d + 0.18, 0.35, 0.16, iron, 0.141);
    }
    paint(0, d + l, w + 0.88, 0.092, 0xdbceb7);
    paint(w, 0, 0.91, d + l - 0.05, 0x958f81);
    for (let j = 0; j < b.d; j++) paint(w + 0.025, j * s, 0.859, s - 0.04, 0xa8a08e);
    paint(w + 0.181, 0.26, 0.554, 1.75, iron, 0.27);
    for (let j = 0; j < 6; j++) paint(w + 0.292, 0.37 + j * 0.088, 0.331, 0.038, iron, 0.75);
    if (id === corner || id === tap) paint(w - 0.68, d - 0.08, 1.06, 0.736, style(b).paint, 0.61);
    if (id === hotel) {
      paint(5 * s, d, 2 * s, l, 0x952f20);
      for (let k = 0; k < 2; k++) paint((5 + 2 * k) * s - 0.06, d, 0.065, l, brass);
    }
  }
}
