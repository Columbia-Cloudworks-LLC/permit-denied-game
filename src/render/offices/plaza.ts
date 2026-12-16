import { Graphics, type Container } from "pixi.js";
import type { Town } from "../../world/town";
import { drawGroundPoly } from "../drawIso";
import { shade } from "../palette";
import { address } from "../homeStyles";
import { archive, court, exchange, twins, finishOf, has, ink } from "./style";

// The plaza belongs to the three-building assembly. Standalone towers get
// just the threshold, a service grate and a narrow return along the side.
export function grounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    if (!has(b)) continue;
    g ??= root.addChild(new Graphics());
    const paint = (x: number, y: number, w: number, d: number, c: number, k = 1) =>
      drawGroundPoly(g!, b.x + x, b.y + y, w, d, c, k * (snow ? 0.38 : 1));
    const id = b.archetypeId,
      s = b.cellSize,
      w = s * b.w,
      d = s * b.d;
    const stone = id === twins ? 0x97999a : id === archive || id === exchange ? 0xc9ae8c : 0xbdbbb0;
    if (
      id === twins &&
      t.buildings.some(
        (q) => q.archetypeId === twins && Math.abs(q.x - b.x - 22) < 0.05 && Math.abs(q.y - b.y) < 0.05,
      )
    ) {
      paint(-1, -1, 34, 18, 0x767d7d);
      for (let i = 0; i < 17; i++)
        for (let j = 0; j < 9; j++) {
          const x = i * 2 - 1,
            y = j * 2 - 1;
          paint(x, y, 1.952, 1.953, shade(0xb2b1aa, 0.931 + address(b, 71 * i + j) * 0.087));
          if (i % 4 === 0) paint(x, y, 0.108, 2, 0xe0d5bc);
          if (j % 4 === 0) paint(x, y, 2, 0.128, 0xe0d5bc);
        }
      for (const x of [3.45, 25.45]) {
        paint(x, 8, 2.32, 9, 0x818284);
        for (let j = 0; j < 9; j++) paint(x + 0.151, 8 + j, 2, 0.945, 0xccc3ad);
      }
      for (let j = 0; j < 2; j++) {
        paint(12.23, 1.04 + j * 4, 1.61, 2.45, 0x55565b);
        paint(12.336, 1.12 + j * 4, 1.398, 2.249, 0x67613e);
      }
      paint(-0.32, 17, w + 0.84, 1.19, 0x858784);
      for (let j = 0; j < 7; j++) paint(0.01 + j * 1.38, 18.22, 0.641, 1.46, 0xede2c7);
      paint(10.22, 12.96, 12, 0.21, 0x676c71);
      paint(10.22, 13.17, 12, 0.11, 0xe1d7bb);
    }
    paint(-0.23, d - 0.04, w + 1.03, 1.48, 0x76716b);
    for (let i = 0; i < b.w; i++) {
      paint(i * s, d, s - 0.027, 1.331, shade(stone, 0.968 + address(b, i) * 0.064));
      paint(i * s, d, s, 0.26, ink, 0.25);
    }
    paint(w, 0, 0.798, d + 1.33, shade(stone, 0.84));
    paint(w + 0.132, 0.104, 0.434, 0.815, ink, 0.63);
    for (let k = 0; k < 6; k++) paint(w + 0.147, 0.15 + k * 0.126, 0.409, 0.059, stone);
    paint(w * 0.5 - s, d, s * 2, 1.34, finishOf(b).lobby, 0.67);
    if (id === court) for (const x of [0, w - 2.12]) paint(x, d + 0.67, 2.12, 0.555, 0x5c723d);
  }
}
