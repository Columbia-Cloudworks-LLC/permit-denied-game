import type { Graphics } from "pixi.js";
import type { Building } from "../structure/types";
import { rooftopCells } from "../structure/rooftop";
import { drawIsoBox, drawTopCap } from "./drawIso";
import type { FlatDeck } from "./buildingSurfaces";
import type { DetailPen } from "./facadeDetails";
import type { FacadeDetailDef } from "../structure/facadeDetails";
import { shade } from "./palette";

const cream = 0xffedc4,
  steel = 0xc6d6d4,
  ink = 0x192f39,
  cherry = 0xc33936,
  gold = 0xffbc48;
const colors: Record<string, number> = {
  bakery: 0xb44738,
  "roadside-diner": 0x148488,
  "small-grocery": 0x37744b,
  "neighborhood-theater": 0x902237,
  "bowling-alley": 0x245080,
  laundromat: 0x188caa,
  "hardware-store": 0xaf4922,
  "furniture-showroom": 0x8c5034,
  "department-store": 0x20453f,
};

export function shopColor(id: string, d: FacadeDetailDef) {
  if (id === "strip-retail-block")
    return d.gx < 5 ? 0x984131 : d.gx < 10 ? 0x275475 : 0x427450;
  return colors[id];
}

function disc(
  p: DetailPen,
  x: number,
  z: number,
  r: number,
  color: number,
  out: number,
) {
  p.poly(
    Array.from({ length: 12 }, (_, i) => [
      x + r * Math.cos((i * Math.PI) / 6),
      z + r * Math.sin((i * Math.PI) / 6),
    ]),
    color,
    out,
  );
}

// Window stock is part of the pane art. A knocked-out pane keeps only the dark recess.
export function shopWindow(
  p: DetailPen,
  id: string,
  x: number,
  w: number,
  color: number,
  i: number,
) {
  const mid = x + w / 2;
  p.rect(x, 0.22, w, 0.79, ink, 0.07);
  if (id === "laundromat") {
    p.rect(x + 0.08, 0.25, w - 0.16, 0.68, steel, 0.08);
    disc(p, mid, 0.54, 0.255, 0xf2f2df, 0.09);
    disc(p, mid, 0.54, 0.196, ink, 0.1);
    disc(p, mid + 0.04, 0.58, 0.11, 0x4a8196, 0.11);
    p.rect(x + 0.13, 0.82, 0.2, 0.065, cherry, 0.105);
  } else if (id === "roadside-diner" || id === "furniture-showroom") {
    p.rect(
      x + 0.07,
      0.3,
      w - 0.14,
      0.46,
      id === "roadside-diner" ? cherry : 0x999454,
      0.08,
    );
    p.rect(x + 0.11, 0.66, w - 0.22, 0.04, cream, 0.09);
    p.rect(mid - 0.025, 0.23, 0.05, 0.33, steel, 0.1);
    p.rect(x + 0.16, 0.53, w - 0.32, 0.07, cream, 0.11);
  } else if (id === "small-grocery" || id === "bakery") {
    for (const z of [0.35, 0.69]) {
      p.rect(x + 0.035, z, w - 0.07, 0.09, 0xc59562, 0.08);
      for (let j = 0; j < 3; j++)
        disc(
          p,
          x + (w * (j + 0.5)) / 3,
          z + 0.16,
          0.108,
          id === "bakery" ? gold : z > 0.5 ? 0x99ba43 : 0xea5639,
          0.09,
        );
    }
  } else if (
    id === "hardware-store" ||
    (id === "strip-retail-block" && color === 0x275475)
  ) {
    for (let j = 0; j < 5; j++)
      p.rect(
        x + 0.06 + j * w * 0.18,
        0.36,
        w * 0.145,
        0.32 + 0.12 * ((i + j) % 3),
        [gold, cherry, steel][(j + i) % 3]!,
        0.08,
      );
    p.rect(x, 0.3, w, 0.08, cream, 0.1);
  } else {
    const accent = i % 2 ? cherry : gold;
    p.rect(mid - 0.31, 0.27, 0.62, 0.7, cream, 0.08);
    p.rect(mid - 0.27, 0.31, 0.54, 0.62, accent, 0.09);
    p.poly(
      [
        [mid - 0.27, 0.31],
        [mid + 0.27, 0.31],
        [mid + 0.27, 0.87],
      ],
      color,
      0.1,
    );
    disc(p, mid - 0.1, 0.77, 0.09, cream, 0.11);
  }
}

export function canopy(p: DetailPen, id: string, color: number, width: number) {
  const stripes =
    id === "bakery" || id === "small-grocery" || id === "strip-retail-block";
  const out = stripes ? 0.55 : 0.34;
  const step = p.w / (stripes ? width * 4 : 1);
  const pt = p.point;
  for (let i = 0; i < (stripes ? width * 4 : 1); i++) {
    const x = i * step,
      c = i % 2 ? cream : color;
    p.world(
      [
        pt(x, 1.68, 0),
        pt(x + step, 1.68, 0),
        pt(x + step, 1.46, out),
        pt(x, 1.46, out),
      ],
      c,
    );
    p.rect(x, 1.32, step, 0.14, shade(c, 0.78), out);
  }
  if (!stripes) {
    p.rect(
      0,
      1.38,
      p.w,
      0.045,
      id === "roadside-diner" ? steel : gold,
      out + 0.01,
    );
    p.box(0, 0, 0.04, p.w, 0.16, 0.18, color);
    if (id === "roadside-diner")
      for (let j = 0; j < width * 5; j++)
        p.rect(
          (j * p.w) / (width * 5),
          0.06 + (j % 2) * 0.08,
          p.w / (width * 5),
          0.08,
          cream,
          0.17,
        );
  }
}

// Both the frame and its emblem travel with the roof section.
export function shopCrest(
  p: DetailPen,
  id: string,
  d: FacadeDetailDef,
  edge: number,
  color: number,
) {
  const mid = p.w / 2,
    out = edge + 0.24;
  for (const x of [0.18, p.w - 0.28]) p.box(x, edge, 0, 0.1, 0.12, 0.6, ink);
  p.box(0, edge, 0.38, p.w, 0.22, 0.92, d.trimColor ?? ink);
  p.rect(0.06, 0.44, p.w - 0.12, 0.8, d.faceColor ?? color, out);
  for (const z of [0.49, 1.15])
    p.rect(0.09, z, p.w - 0.18, 0.045, gold, out + 0.01);
  p.label(d.text ?? "OPEN", 0.61, 0.46, d.textColor ?? cream, out + 0.02, 1);
  if (id === "bowling-alley") {
    for (const dx of [-0.24, 0.24, 0]) {
      const x = mid + dx,
        z = 1.25 + (dx ? 0 : 0.19);
      p.poly(
        [
          [-0.11, 0],
          [-0.16, 0.24],
          [-0.06, 0.53],
          [-0.09, 0.72],
          [0, 0.81],
          [0.09, 0.72],
          [0.06, 0.53],
          [0.16, 0.24],
          [0.11, 0],
        ].map(([u, v]) => [x + u!, z + v!]),
        dx ? steel : cream,
        out,
      );
      p.rect(x - 0.075, z + 0.49, 0.15, 0.085, cherry, out + 0.01);
    }
    disc(p, mid + 0.47, 1.52, 0.29, cherry, out + 0.02);
    for (const dx of [0.42, 0.53])
      disc(p, mid + dx, 1.62, 0.036, ink, out + 0.03);
  } else if (id === "neighborhood-theater") {
    for (let j = -2; j <= 2; j++)
      p.rect(
        mid + j * 0.33 - 0.15,
        1.3,
        0.3,
        0.9 - Math.abs(j) * 0.24,
        color,
        out,
      );
    p.poly(
      Array.from({ length: 10 }, (_, j) => [
        mid + Math.sin((j * Math.PI) / 5) * (j % 2 ? 0.2 : 0.48),
        1.8 + Math.cos((j * Math.PI) / 5) * (j % 2 ? 0.2 : 0.48),
      ]),
      gold,
      out + 0.01,
    );
  } else if (id === "laundromat") {
    for (const dx of [-0.35, 0.35, 0]) {
      disc(p, mid + dx, 1.49, 0.26, cream, out);
      disc(p, mid + dx, 1.49, 0.2, color, out + 0.01);
      disc(p, mid + dx - 0.065, 1.56, 0.05, cream, out + 0.02);
    }
  } else
    for (const j of [0, 1, 2])
      p.box(
        0.27 + j * 0.31,
        edge,
        1.3 + j * 0.11,
        p.w - 0.54 - j * 0.62,
        0.18,
        0.11,
        j === 1 ? gold : color,
      );
}

// Each raised monitor fits on a surviving strip of roof. Keep clear of mechanical plant.
export function shopRoof(
  g: Graphics,
  b: Building,
  deck: FlatDeck,
  alpha: number,
) {
  const id = b.archetypeId;
  const lanes = id === "bowling-alley",
    theater = id === "neighborhood-theater";
  if (!lanes && !theater && id !== "furniture-showroom") return;
  const s = b.cellSize;
  const box = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    t: number,
    c: number,
  ) =>
    drawIsoBox(
      g,
      x,
      y,
      w,
      d,
      deck.z + h,
      t,
      c,
      shade(c, 0.61),
      shade(c, 0.82),
      alpha,
    );
  const color = colors[id]!;
  const end = theater && deck.floor ? 8 : b.d - 1;
  if (deck.gy1 === end) {
    for (let gx = deck.gx0; gx <= deck.gx1; gx++) {
      const x = b.x + gx * s,
        y = b.y + end * s;
      if (
        b.facadeDetails.some(
          (d) =>
            d.kind === "rooftop-sign" &&
            d.floor === deck.floor &&
            gx >= d.gx &&
            gx < d.gx + d.width,
        )
      )
        continue;
      const h = theater ? 0.54 : 0.32;
      box(x, y + 0.75 * s, s, 0.19, 0, h, color);
      box(x, y + 0.74 * s, s, 0.21, h, 0.065, gold);
      if (theater)
        for (const u of [0.16, 0.35, 0.54])
          box(x + u * s, y + 0.89 * s, 0.08, 0.08, 0, h + 0.13, cream);
    }
  }
  if (theater) return;
  const occupied = b.rooftop.flatMap(rooftopCells);
  for (const gy of lanes ? [3, 7, 11] : [2, 4])
    for (const gx of lanes ? [2, 6] : [1, 4, 7]) {
      if (
        gx < deck.gx0 ||
        gx + 1 > deck.gx1 ||
        gy < deck.gy0 ||
        gy > deck.gy1 ||
        occupied.some((c) => c.gy === gy && c.gx >= gx && c.gx <= gx + 1)
      )
        continue;
      const x = b.x + gx * s,
        y = b.y + gy * s,
        w = s * 1.93,
        d = 0.76 * s;
      drawTopCap(
        g,
        x - 0.24,
        y + 0.22,
        w + 0.16,
        d,
        deck.z + 0.01,
        ink,
        alpha * 0.38,
      );
      box(x, y, w, d, 0, 0.22, steel);
      box(x + 0.04, y + 0.04, w - 0.08, d - 0.08, 0.22, 0.06, ink);
      for (let j = 0; j < 5; j++) {
        const u = x + 0.08 + (j * (w - 0.12)) / 5;
        box(
          u,
          y + 0.08,
          (w - 0.12) / 5 - 0.04,
          d - 0.16,
          0.28,
          0.04,
          j % 2 ? 0x90b5bf : 0x729aa9,
        );
      }
    }
}
