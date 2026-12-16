import { Graphics, type Container } from "pixi.js";
import type { Town } from "../../world/town";
import { drawGroundPoly } from "../drawIso";
import { address } from "../homeStyles";
import { shade } from "../palette";
import { has, style, deco, plaza, pair } from "./style";

export function grounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    if (!has(b)) continue;
    g ??= root.addChild(new Graphics());
    const cs = b.cellSize,
      w = b.w * cs,
      d = b.d * cs,
      s = style(b),
      id = b.archetypeId;
    const mid = Math.floor(b.w / 2) * cs,
      depth = id === plaza ? 2.24 : 1.41;
    const paint = (x: number, y: number, w: number, h: number, tint: number) =>
      drawGroundPoly(g!, b.x + x, b.y + y, w, h, tint, snow ? 0.34 : 1);
    const stone = id === deco || id === pair ? 0xcfb591 : 0xbab9af;
    paint(-0.133, d, w + 0.321, depth, 0x757775);
    for (let i = 0; i < b.w; i++)
      for (let j = 0; j < 3; j++) {
        const y = d + (j * depth) / 3;
        paint(i * cs, y, cs - 0.043, depth / 3 - 0.035, shade(stone, 0.903 + address(b, 71 * i + j) * 0.129));
        if (id === plaza) paint(i * cs, y, 0.087, depth / 3, s.face);
      }
    paint(mid - cs - 0.12, d, cs * 2 + 0.24, depth, 0x525355);
    for (let j = 0; j < 4; j++)
      paint(mid - cs - 0.064, d + (depth * j) / 4, cs * 2 + 0.128, depth / 4 - 0.054, shade(stone, 1.096));
    paint(mid - 0.782, d, 1.564, depth, s.lobby);
    for (const u of [-0.701, 0.651]) paint(mid + u, d, 0.048, depth, s.trim);
    paint(w, 0.071, 0.881, cs * 2, 0x757775);
    for (let i = 0; i < 10; i++) paint(w + 0.068, 0.182 + 0.214 * i, 0.762, 0.058, 0x343735);
  }
}
