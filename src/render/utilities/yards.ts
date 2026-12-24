import { Graphics, type Container } from "pixi.js";
import type { Town } from "../../world/town";
import { drawGroundPoly } from "../drawIso";
import { has, office, storage, hall, pump, tower } from "./style";
import { address } from "../homeStyles";

const asphalt = 0x535957,
  concrete = 0x9d9b8d,
  yellow = 0xe0ad46,
  chalk = 0xdcd6bd,
  oil = 0x292e2c;
// Flat paint only. Actual barriers and vehicles remain the site's equipment.
// Work from placed members so an isolated kiosk never paints across its lot.
export function grounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    const id = b.archetypeId;
    if (!has(b) && id !== tower && id !== "ccgt-hall") continue;
    g ??= root.addChild(new Graphics());
    const w = b.w * b.cellSize,
      d = b.d * b.cellSize;
    const paint = (u: number, v: number, l: number, r: number, c: number, a = 1) => {
      if (l > 0 && r > 0) drawGroundPoly(g!, b.x + u, b.y + v, l, r, c, a * (snow ? 0.48 : 1));
    };
    const at = (key: string, u: number, v: number) =>
      t.buildings.some(
        (k) => k.archetypeId === key && Math.abs(k.x - b.x - u) < 0.03 && Math.abs(k.y - b.y - v) < 0.03,
      );
    const parking = (x: number, y: number, n: number) => {
      for (let i = 0; i <= n; i++) {
        const u = x + i * 2.41;
        paint(u, y, 0.078, 4.54, chalk, 0.91);
        if (i < n) {
          paint(u + 0.18, y + 0.19, 2.18, 0.075, chalk);
          paint(u + 0.46, y + 0.44, 1.48, 0.217, concrete);
          paint(u + 0.46, y + 0.66, 1.48, 0.068, oil);
          paint(u + 0.49, y + 1.32, 1.21, 0.69, oil, address(b, i + 8) * 0.34);
        }
      }
    };
    const hatch = (x: number, y: number, l: number, d: number) => {
      for (let j = 0; j < l * 1.4 - 1; j++)
        for (let k = 0; k < 7; k++)
          paint(x + j * 0.71 + k * 0.074, y + (k * d) / 7, 0.163, d / 7, yellow, 0.9);
    };
    const lane = (x: number, y: number, w: number, d: number) => {
      paint(x, y, w, d, asphalt);
      for (let i = 0; i < w / 3; i++) {
        const t = x + address(b, i) * w;
        paint(t, y, 0.034, d, oil, 0.53);
        paint(t, y + address(b, i + 101) * d, 0.563, 0.151, oil, 0.3);
      }
      for (const side of [-0.77, 0.77]) paint(x, y + d * 0.5 + side, w, 0.236, oil, 0.179);
      for (let i = 0; i < w - 2; i += 3.57) paint(x + i, y + d * 0.5, 1.29, 0.075, yellow);
    };
    if (id === "ccgt-hall") {
      if (at("ccgt-condenser", 19, 0)) {
        paint(-1,-1,34,21,concrete);
        lane(-1,11,34,4);
        parking(0,15.2,13);
        for (const x of [0,8]) hatch(x,10,6,1);
        paint(18,6,15,4.8,asphalt);
        for (let i=0;i<4;i++) {
          paint(19+i*3,8,2.5,2,concrete);
          paint(16,7+i*.22,4+i*3,.09,oil);
          paint(20+i*3,7+i*.22,.09,2-i*.22,oil);
        }
      }
      continue;
    }
    if (id === tower) {
      paint(-0.45, -0.45, w + 0.9, d + 0.9, 0x737365, 0.57);
      for (const x of [0, b.w - 1])
        for (const y of [0, b.d - 1])
          paint(x * b.cellSize - 0.1, y * b.cellSize - 0.1, 1.35, 1.35, concrete);
      continue;
    }
    const parcel = t.lots.find((l) => l.id === b.lotId);
    const front = parcel
      ? Math.max(0, Math.min(3.4, parcel.y + parcel.d - b.y - d - 0.1))
      : t.yard
        ? 2.4
        : 0;
    if (front > 0.1) {
      paint(0, d, w, front, concrete);
      for (let x = 0; x < b.w; x++) paint(x * b.cellSize, d, 0.024, front, asphalt, 0.67);
      paint(0, d, w, Math.min(0.34, front), oil, 0.38);
      if (id === pump) {
        for (let i = 0; i < 13; i++) paint(w - 0.92, d + (i * front) / 13, 0.6, front * 0.047, oil, 0.78);
      }
    }
    if (id === storage) {
      for (let i = 0; i < 4; i++) {
        const x = i * 3 * b.cellSize;
        paint(x, d, 0.122, front, yellow);
        paint(x + 0.36, d + 0.06, 2.8, 0.084, oil);
        for (const side of [0.76, 2.39]) paint(x + side, d, 0.22, front * 0.78, oil, 0.2);
      }
    }
    if (id !== office) continue;
    if (at(hall, -2, -26)) {
      lane(-3, -9.9, 61.5, 6.7);
      lane(22.6, -25.8, 6.78, 16.06);
      for (const i of [-2, 30]) {
        paint(i, -10.01, 24, 0.85, concrete);
        paint(i + 2.19, -9.5, 3.81, 4.2, 0x838783);
        for (const side of [2.2, 5.91]) paint(i + side, -9.58, 0.095, 4.04, yellow);
        hatch(i + 8, -9.13, 7, 1.28);
        for (let k = 0; k < 8; k++) paint(i + 17 + 0.37 * k, -9.17, 0.159, 5.79, chalk, 0.75);
      }
      paint(10, -3.36, 42, 11.88, asphalt);
      parking(11, -2, 6);
      parking(32, -2, 7);
      paint(32.3, -3.21, 11.41, 2.45, concrete);
      hatch(28.49, -2.46, 2.77, 4.77);
    } else if (at(storage, 22, 0)) {
      lane(14.34, -20, 6.5, 26.5);
      for (const y of [-16.53, -6.53]) {
        lane(-0.51, y, 37.1, 6.37);
        for (let j = 0; j < 5; j++) paint(14.67 + j * 1.19, y + 0.3, 0.45, 1.32, chalk);
      }
      paint(9.27, 0.05, 5.32, 6.36, asphalt);
      parking(9.47, 0.27, 2);
    } else if (at("motel-room-block", 0, -15)) {
      lane(-0.41, -7.26, 36.49, 6.93);
      paint(9.13, -1.04, 27.86, 8.92, asphalt);
      parking(10.29, 0.21, 10);
      hatch(7.52, -7.12, 1.89, 6.8);
    } else if (at("textile-mill", 0, -20)) {
      lane(9.25, -2.26, 39, 8.23);
      paint(18.36, -19, 5.76, 18.93, asphalt);
      hatch(19, -16.64, 4.24, 1.52);
      parking(10.12, -1.82, 3);
    }
  }
}
