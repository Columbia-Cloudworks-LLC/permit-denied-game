import { Graphics, type Container } from "pixi.js";
import type { ForestGarnish } from "../forestCanopy";
import type { Building, Lot } from "../../structure/types";
import type { Town } from "../../world/town";
import { drawGroundPoly, drawOrientedGround } from "../drawIso";
import { address } from "../homeStyles";
import { barn, elevator, farm, orchard, shed, stable } from "./style";

export function ensemble(buildings: Building[], b: Building) {
  if (b.archetypeId !== barn) return false;
  const at = (id: string, x: number, y: number) =>
    buildings.some(
      (c) => c.archetypeId === id && Math.abs(c.x - b.x - x) < 0.01 && Math.abs(c.y - b.y - y) < 0.01,
    );
  return at(shed, 13, 1) && at("colonial", -13, 0);
}

// Paint once below the roads and real equipment. Wear survives demolition.
// Never extend an isolated building's apron through its parcel boundary.
export function grounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    if (!farm(b)) continue;
    g ??= root.addChild(new Graphics());
    if (ensemble(t.buildings, b)) farmyard(g, b, snow);
    const lot = t.lots.find((l) => l.id === b.lotId);
    if (lot?.identity === "farm") parcel(g, b, lot, snow);
    const y = b.y + b.d * b.cellSize;
    const depth = lot ? Math.max(0, Math.min(4.6, lot.y + lot.d - y - 0.1)) : 2;
    const id = b.archetypeId;
    const bays =
      id === shed
        ? [0.25, 0.75]
        : id === stable
          ? [0.125, 0.375, 0.625, 0.875]
          : id === orchard
            ? [0.33, 0.67]
            : id === elevator
              ? [0.12]
              : [0.5];
    for (const k of bays) {
      const x = b.x + k * b.w * b.cellSize;
      const w = id === stable ? 0.89 : id === shed ? 2.36 : 1.67;
      const dust = snow ? 0xb3af9e : 0xb99e76;
      for (let strip = 0; strip < 9; strip++) {
        const weight = 1 - Math.abs(strip - 4) * 0.19;
        drawGroundPoly(
          g,
          x - w + (2 * w * strip) / 9,
          y,
          (2 * w) / 9 + 0.018,
          depth * (0.81 + 0.18 * address(b, strip)),
          dust,
          weight * 0.71,
        );
      }
      for (const i of [-1, 1]) {
        drawGroundPoly(g, x + i * w * 0.56 - 0.17, y, 0.34, depth, 0x53462e, 0.24);
        for (let j = 0; j < depth * 3 - 1; j++)
          drawOrientedGround(g, x + i * w * 0.56, y + 0.18 + j / 3, i * 0.39, 0.39, 0.1, 0x594531, 0.23);
      }
      for (let j = 0; j < 31; j++) {
        const u = address(b, j * 3 + 11),
          v = address(b, j + 71);
        drawGroundPoly(
          g,
          x - w + u * w * 2,
          y + v * depth,
          0.07 + u * 0.15,
          0.078,
          j % 3 ? 0x52412c : 0xe7d1a6,
          0.47,
        );
      }
    }
    drawGroundPoly(g, b.x, y, b.w * b.cellSize, 0.28, 0x332d23, 0.43);
    drawGroundPoly(g, b.x + b.w * b.cellSize, b.y, 0.21, b.d * b.cellSize, 0x332d23, 0.31);
  }
}

function farmyard(g: Graphics, b: Building, snow: boolean) {
  const x = b.x - 16,
    y = b.y - 3,
    field = snow ? 0xcdd0c4 : 0x81804a,
    dirt = snow ? 0xbab5a5 : 0xb19870;
  const patch = (u: number, v: number, w: number, d: number, col: number, a = 1) =>
    drawGroundPoly(g, x + u, y + v, w, d, col, a);
  patch(0.6, 0.6, 46.7, 37.6, field);
  for (let i = 0; i < 270; i++) {
    const u = address(b, i + 91),
      v = address(b, i * 3 + 11);
    patch(
      1 + u * 44,
      1 + v * 36,
      0.33 + v * 1.62,
      0.11 + u * 0.76,
      i % 2 ? 0x484c23 : 0xe8dba6,
      snow ? 0.06 : 0.17,
    );
  }
  // Kitchen garden and planted strips outside the machinery turning circle.
  for (const [u, v, rows, len] of [
    [2, 10, 7, 4.9],
    [37, 22, 9, 14.6],
    [2, 31, 14, 5.5],
  ]) {
    patch(u, v, rows * 0.96, len, snow ? 0xb9b8a7 : 0x77502e);
    for (let j = 0; j < rows; j++) {
      const xx = u + j * 0.96;
      patch(xx + 0.09, v, 0.62, len, snow ? 0xf5f6ee : 0x5a6532);
      for (let i = 0; i < len - 1; i++) {
        patch(xx + 0.19, v + 0.1 + i, 0.34, 0.81, snow ? 0xd9dccc : j % 4 === 0 ? 0xa8ac4b : 0x799436);
        if (i % 2 === 1) patch(xx + 0.41, v + 0.25 + i, 0.21, 0.27, snow ? 0xd4d8cd : 0xd2ae4a);
      }
    }
  }
  function lane(x1: number, y1: number, x2: number, y2: number, w: number) {
    const t = Math.atan2(y2 - y1, x2 - x1),
      l = Math.hypot(x2 - x1, y2 - y1);
    const strip = (offset: number, width: number, col: number, a: number) =>
      drawOrientedGround(
        g,
        x + (x1 + x2) / 2 - Math.sin(t) * offset,
        y + (y1 + y2) / 2 + Math.cos(t) * offset,
        t,
        l + 0.5,
        width,
        col,
        a,
      );
    strip(0, w + 1.15, dirt, 0.45);
    strip(0, w, dirt, 0.92);
    for (const s of [-1, 1]) strip(s * w * 0.26, w * 0.113, 0x614c39, 0.32);
  }
  lane(7, 6, 7, 18, 0.96);
  lane(5, 18, 20, 18, 2.6);
  lane(20, 13, 20, 24, 4);
  lane(20, 24, 25, 29, 4);
  lane(25, 29, 25, 38, 4);
  lane(7, 25, 20, 24, 2.7);
  lane(20, 18, 31, 19, 4);
  lane(31, 19, 37, 14, 4);
  lane(32, 10, 32, 18, 4);
  lane(39, 10, 39, 14, 4);
  lane(25, 29, 31, 19, 3);
  for (let i = 0; i < 170; i++)
    patch(
      8 + address(b, i) * 29,
      13 + address(b, 2 * i) * 16,
      0.18,
      0.11,
      i % 3 ? 0x54412b : 0xdab36b,
      0.39,
    );
}

// The curb can be on any of four sides. Round the outside corner to the
// driveway arrival without painting a path through the shed or into a field.
function parcel(g: Graphics, b: Building, lot: Lot, snow: boolean) {
  const right = lot.x + lot.w,
    bottom = lot.y + lot.d;
  const w = b.w * b.cellSize,
    d = b.d * b.cellSize;
  const side = lot.arrivalX < b.x + w / 2 ? -1 : 1;
  const x = side === 1 ? Math.min(right - 1, b.x + w + 1.35) : Math.max(lot.x + 1, b.x - 1.35);
  const y = Math.min(bottom - 0.91, b.y + d + 1.87);
  const tone = snow ? 0xd4d7cc : 0x73713b;
  for (let i = 0; i < 96; i++) {
    const u = address(b, i + 106),
      v = address(b, i + 784),
      along = i % 2 === 0;
    const px = lot.x + 0.28 + (along ? u * (lot.w - 1.6) : i % 4 === 1 ? v * 1.4 : lot.w - 2.6 + v);
    const py = lot.y + 0.27 + (!along ? u * (lot.d - 1.3) : i % 4 === 0 ? v * 1.3 : lot.d - 2 + v);
    if (Math.abs(px - lot.arrivalX) < 2.3 && Math.abs(py - lot.arrivalY) < 2.3) continue;
    drawGroundPoly(g, px, py, 0.36 + v, 0.21 + u * 0.53, tone, 0.21 + v * 0.32);
    drawGroundPoly(g, px, py, 0.13 + u * 0.17, 0.12, i % 3 ? tone : 0xe1bd78, 0.59);
  }
  const line = (a: number, c: number, e: number, f: number) => {
    const l = Math.hypot(e - a, f - c);
    if (l < 0.2) return;
    const t = Math.atan2(f - c, e - a);
    for (const i of [0, -1, 1]) {
      const k = i * 0.47;
      drawOrientedGround(
        g,
        (a + e) * 0.5 - Math.sin(t) * k,
        (c + f) * 0.5 + Math.cos(t) * k,
        t,
        l + 0.43,
        i ? 0.19 : 1.96,
        i ? 0x614833 : 0xb9a17b,
        i ? 0.25 : 0.47,
      );
    }
  };
  const centre = b.x + (b.archetypeId === elevator ? 0.12 : 0.5) * w;
  const { arrivalX: ax, arrivalY: ay } = lot;
  if (ay > b.y + d) line(centre, y, ax, ay);
  else {
    line(centre, y, x, y);
    line(x, y, x, ay);
    line(x, ay, ax, ay);
  }
}

// Reuse the estate's crushable canopy pass. Seeds sit outside its range
// and use the lot address, never a draw from the town's simulation RNG.
export function windbreak(t: Town) {
  const trees: ForestGarnish[] = [];
  for (const b of t.buildings) {
    if (!farm(b)) continue;
    function put(x: number, y: number, scale: number, small = false) {
      const i = trees.length;
      trees.push({
        x,
        y,
        seed: 0x200000000 + i,
        scale,
        heading: address(b, 301 + i) - 0.5,
        species: small ? "oak-shrub" : i % 4 ? "oak" : "pine",
        form: small ? "understory" : "edge",
        tint: i % 3,
        phenology: t.look,
      });
    }
    if (ensemble(t.buildings, b)) {
      for (let i = 0; i < 14; i++)
        put(b.x - 14 + i * 3.3, b.y - 1.48 + address(b, 19 + i), 0.79 + 0.52 * address(b, i));
      for (const [x, y] of [
        [2, 9],
        [12, 7],
        [11, 11],
        [14, 15],
        [3, 21],
        [2, 28],
        [19, 35],
        [32, 32],
        [45, 13],
        [44, 17],
      ])
        put(b.x - 16 + x, b.y - 3 + y, 1.09);
      for (let i = 0; i < 15; i++)
        put(b.x + 20 + 3.45 * (i % 3), b.y + 20 + 3.1 * Math.floor(i / 3), 0.64 + 0.23 * address(b, i));
      continue;
    }
    const lot = t.lots.find((l) => l.id === b.lotId);
    if (!lot || lot.identity !== "farm" || t.network.grade?.stone) continue;
    const east = b.x + b.w * b.cellSize,
      south = b.y + b.d * b.cellSize;
    for (let i = 0; i < 8; i++) {
      const x =
        lot.x +
        1.23 +
        (i < 5 ? i * 0.219 * (lot.w - 1) : i === 5 ? 0 : lot.w - 2.65) +
        address(b, i) * 0.45;
      const y = lot.y + 1.08 + (i < 5 ? address(b, i + 71) : i === 7 ? lot.d - 2.45 : lot.d * 0.51);
      if (
        (x > b.x - 0.88 && x < east + 0.94 && y > b.y - 0.95 && y < south + 1.26) ||
        Math.hypot(x - lot.arrivalX, y - lot.arrivalY) < 3 ||
        t.props.some((p) => x > p.x - 1 && x < p.x + p.w + 1 && y > p.y - 1 && y < p.y + p.d + 1)
      )
        continue;
      put(x, y, 0.65 + address(b, i + 531) * 0.48, i > 4 || i % 3 === 0);
    }
  }
  return trees;
}
