import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import type { Building, Cell, FloorFinish } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { drawTopCap } from "../drawIso";
import { shade } from "../palette";
import { address } from "../homeStyles";
import { archive, exchange, finishOf, graphite, ink, steel, white, gold, mid, twins } from "./style";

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
  const s = b.cellSize,
    style = finishOf(b);
  const cap = (x: number, y: number, w: number, d: number, c: number, al = 1) =>
    drawTopCap(g, b.x + (gx + x) * s, b.y + (gy + y) * s, w * s, d * s, z, c, a * al);
  const stripe = gy === Math.floor(b.d / 2),
    entry = (gx === mid(b) || gx === mid(b) - 1) && gy >= Math.floor(b.d / 2);
  const terrazzo = b.archetypeId === archive || b.archetypeId === exchange;
  const lobby = terrazzo ? 0xe7d3ae : b.archetypeId === twins ? 0xbebbb2 : 0xe4dfcf;
  const tone = f ? (gx >= b.w * 0.74 ? 0x898c87 : stripe ? shade(style.carpet, 1.29) : style.carpet) : lobby;
  cap(0, 0, 1.003, 1.003, shade(tone, 0.79));
  cap(0.012, 0.012, 0.978, 0.978, shade(tone, 0.968 + 0.063 * address(b, 11 * gy + gx + f)));
  if (!f) {
    if (entry) {
      cap(0, 0, 1, 1, style.lobby);
      cap(gx === mid(b) ? 0.871 : 0.088, 0, 0.045, 1, terrazzo ? gold : white);
    } else if (terrazzo) cap(0.01, 0.01, 0.144, 0.144, ink);
  } else if (stripe) cap(0, 0.856, 1, 0.061, style.lobby);
  if (!f && b.archetypeId === twins) {
    if (gx % 2 === 0) cap(0.001, 0, 0.047, 1, graphite, 0.74);
    if (gy % 2 === 0) cap(0, 0.001, 1, 0.047, graphite, 0.74);
  }
  if (!gx) cap(0, 0, 0.283, 1, ink, 0.23);
  if (!gy) cap(0, 0, 1, 0.226, ink, 0.23);
}
export function lining(g: Graphics, b: Building, c: Cell, a: number) {
  if (c.state !== "intact") return;
  const style = finishOf(b),
    s = b.cellSize;
  for (const north of [true, false]) {
    if (!(north ? c.exterior.north : c.exterior.west)) continue;
    const p = new Pen(
      g,
      (u, h, d = 0) => ({
        x: b.x + s * c.gx + (north ? u * s : 0.165 + d),
        y: b.y + s * c.gy + (north ? 0.165 + d : u * s),
        z: c.floor * H + h,
      }),
      a,
      1,
    );
    const i = north ? c.gx : c.gy;
    p.rect(0, 0.23, 1, 2.12, 0xe0d7c2);
    p.rect(0, 0.23, 1, 0.228, style.face, 0.056);
    if (!c.floor && north && (i === mid(b) || i === mid(b) - 1)) {
      p.rect(0, 0.25, 1, 1.98, style.lobby, 0.061);
      for (let j = 0; j < 5; j++) p.rect(0.08 + 0.2 * j, 0.25, 0.029, 1.96, style.frame, 0.066);
      p.rect(0.169, 1.264, 0.646, 0.554, ink, 0.068);
      p.rect(0.209, 1.316, 0.559, 0.456, b.powerOut ? graphite : gold, 0.074);
    } else {
      p.rect(0.037, 0.697, 0.914, 1.439, ink, 0.062);
      p.rect(0.097, 0.781, 0.79, 1.253, b.powerOut ? graphite : 0x86adb5, 0.072);
      p.rect(0.464, 0.732, 0.059, 1.371, style.frame, 0.079);
      p.rect(0.075, 1.643, 0.845, 0.066, style.frame, 0.086);
      p.box(0.045, 0.046, 0.658, 0.904, 0.157, 0.074, steel);
    }
    p.box(0, 0.054, 0.22, 0.081, 0.126, 2.107, style.frame);
    if (!c.floor && i === 1 && north) {
      // A potted palm is attached to the lining on the lobby side.
      p.box(0.264, 0.227, 0.246, 0.433, 0.426, 0.434, 0x915735);
      p.box(0.233, 0.21, 0.669, 0.497, 0.47, 0.074, 0xb77148);
      p.box(0.453, 0.389, 0.738, 0.062, 0.069, 0.829, 0x70553c);
      for (let j = 0; j < 5; j++) {
        const side = j % 2 ? -1 : 1,
          h = 1.019 + j * 0.106;
        p.poly(
          [
            [0.485, h],
            [0.5 + 0.192 * side, h + 0.23],
            [0.5 + 0.42 * side, h + 0.28],
            [0.49 + 0.401 * side, h + 0.092],
            [0.5 + 0.194 * side, h + 0.11],
          ],
          j % 2 ? 0x4c7544 : 0x739657,
          0.446,
        );
      }
    }
    p.rect(0.009, 2.197, 0.99, 0.124, ink, 0.205);
  }
}
