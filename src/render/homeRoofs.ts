import { civic } from "./civicStyle";
import type { Graphics } from "pixi.js";
import type { Building, RoofSection } from "../structure/types";
import {
  displacedRoofVerts,
  heightOnPoly,
  roofCoverage,
} from "../structure/roof";
import { rooftopCells } from "../structure/rooftop";
import type { FlatDeck } from "./buildingSurfaces";
import { DetailPen } from "./facadeDetails";
import { drawIsoBox, drawTopCap, drawWorldPoly } from "./drawIso";
import { address, elevation } from "./homeStyles";
import { shade } from "./palette";

const trim = 0xede5d0,
  ink = 0x29383e,
  copper = 0x77938d;

// Find the original host panel first. A roof one story down must never
// inherit a chimney when the house loses the upper wing.
export function fluePanel(b: Building) {
  const style = elevation(b);
  if (!style || b.roof !== "gable") return;
  const gx = style[2].indexOf("C"),
    gy = b.d - 1;
  if (gx < 0) return;
  const host = b.roofs.find(
    (r) =>
      r.floor === b.floors - 1 &&
      roofCoverage(r).some((c) => c.gx === gx && c.gy === gy) &&
      heightOnPoly(
        r.verts,
        b.x + (gx + 0.5) * b.cellSize,
        b.y + (gy + 0.36) * b.cellSize,
      ) !== null,
  );
  return host?.state === "intact" && !host.sag ? host : undefined;
}

export function flueOrigin(b: Building) {
  const roof = fluePanel(b);
  if (!roof) return null;
  const gx = elevation(b)![2].indexOf("C"), gy = b.d - 1;
  const x = b.x + (gx + 0.5) * b.cellSize,
    y = b.y + (gy + 0.36) * b.cellSize;
  return {
    x: x - 0.16,
    y: y - 0.16,
    z: heightOnPoly(roof.verts, x, y)! - 0.14,
  };
}

export function brickFlue(
  g: Graphics,
  b: Building,
  origin: { x: number; y: number; z: number },
  alpha: number,
) {
  const { x, y, z } = origin;
  const col = b.archetypeId === "ranch" ? 0xb1a18d : 0xad5942;
  const box = (pad: number, base: number, h: number, color: number) =>
    drawIsoBox(
      g,
      x - pad,
      y - pad,
      0.32 + 2 * pad,
      0.32 + 2 * pad,
      z + base,
      h,
      color,
      shade(color, 0.63),
      shade(color, 0.88),
      alpha,
    );
  box(0.13, 0, 0.26, ink);
  box(0.07, 0.14, 1.24, col);
  for (let i = 0; i < 6; i++)
    drawWorldPoly(
      g,
      [
        { x: x - 0.07, y: y + 0.392, z: z + 0.34 + 0.168 * i },
        { x: x + 0.39, y: y + 0.392, z: z + 0.34 + 0.168 * i },
        { x: x + 0.39, y: y + 0.392, z: z + 0.367 + 0.168 * i },
        { x: x - 0.07, y: y + 0.392, z: z + 0.367 + 0.168 * i },
      ],
      0xd7bba4,
      alpha * 0.7,
    );
  box(0.115, 1.27, 0.11, shade(col, 0.84));
  box(0.145, 1.38, 0.095, trim);
  box(0.08, 1.475, 0.07, ink);
  for (const u of [0.025, 0.245])
    drawIsoBox(
      g,
      x + u - 0.05,
      y + 0.065,
      0.145,
      0.18,
      z + 1.54,
      0.14,
      ink,
      0xa16248,
      0xcd835b,
      alpha,
    );
}

function dormer(p: DetailPen, color: number, roof: number, peak: number) {
  const at = p.point;
  p.box(0.065, 0.025, -0.08, 0.87, 0.87, 0.84, color);
  p.poly(
    [
      [0.065, 0.75],
      [0.935, 0.75],
      [0.5, peak],
    ],
    trim,
    0.9,
  );
  p.rect(0.19, 0.025, 0.62, 0.715, trim, 0.91);
  p.rect(0.24, 0.075, 0.52, 0.61, ink, 0.92);
  p.rect(0.28, 0.11, 0.44, 0.545, 0x72939b, 0.93);
  p.rect(0.479, 0.085, 0.042, 0.59, trim, 0.94);
  p.rect(0.25, 0.35, 0.49, 0.04, trim, 0.95);
  p.box(0.14, 0.87, 0, 0.72, 0.14, 0.075, trim);
  for (const u of [-0.025, 1.025]) {
    const points = [
      at(u, 0.76, 0.015),
      at(0.5, peak, 0.015),
      at(0.5, peak, 1.01),
      at(u, 0.76, 1.01),
    ];
    p.world(points, u < 0 ? shade(roof, 0.71) : roof);
    p.world(
      [points[2]!, points[3]!, at(u, 0.68, 1.01), at(0.5, peak - 0.08, 1.01)],
      trim,
    );
  }
}

export function housePanel(
  g: Graphics,
  b: Building,
  r: RoofSection,
  alpha: number,
  snow: boolean,
  tone: number,
) {
  const style = elevation(b);
  if (
    (!style && !civic(b)) ||
    r.style !== "gable" ||
    r.hip ||
    r.verts.length !== 4 ||
    r.state === "gone"
  )
    return;
  const c = roofCoverage(r)[0]!,
    cs = b.cellSize;
  const { gx, gy } = c;
  const xs = r.verts.map((v) => v.x),
    ys = r.verts.map((v) => v.y);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const h = (x: number, y: number) => heightOnPoly(r.verts, x, y)!;
  const alongX = Math.abs(h(x1, y1) - h(x0, y1)) < 0.001;
  const front = alongX ? h(x0, y0) > h(x0, y1) : h(x0, y0) > h(x1, y0);
  const eave =
    front &&
    (alongX
      ? y1 > b.y + (gy + 1) * cs + 0.01
      : x1 > b.x + (gx + 1) * cs + 0.01);
  const live = r.state === "intact" && !r.sag;
  if (
    live &&
    !snow &&
    front &&
    alongX &&
    r.material !== "metal" &&
    (!b.roofForm || b.roofForm.covering === "shingle")
  ) {
    // Stagger courses and fade a few tabs across a weathered plane.
    for (let j = 0; j < 3; j++) {
      const roll = address(b, 701 + gx * 17 + gy * 31 + j),
        x = x0 + roll * (x1 - x0) * 0.69,
        y = y0 + (j * (y1 - y0)) / 3;
      const w = (x1 - x0) * 0.3,
        d = (y1 - y0) * 0.25;
      drawWorldPoly(
        g,
        [
          [x, y],
          [x + w, y],
          [x + w, y + d],
          [x, y + d],
        ].map(([a, b]) => ({ x: a!, y: b!, z: h(a!, b!) })),
        roll < 0.6 ? ink : trim,
        alpha * 0.094,
      );
    }
  }
  if (!eave) return;
  const z = h(x1, y1);
  const p = new DetailPen(
    g,
    (u, v, out = 0) => {
      const vertex = {
        x: alongX ? x0 + (x1 - x0) * u : x1 + out,
        y: alongX ? y1 + out : y0 + (y1 - y0) * u,
        z: z + v,
      };
      return live ? vertex : displacedRoofVerts(r, [vertex])[0]!;
    },
    alpha,
    1,
  );
  p.rect(0, -0.164, 1, 0.13, trim, 0.014);
  p.box(0, 0.02, -0.125, 1, 0.082, 0.089, copper);
  p.rect(0.12, -0.15, 0.032, 0.13, ink, 0.106);
  if (!style || !alongX || r.floor !== b.floors - 1) return;
  const bay = style[2][gx];
  const anchor = y1 - 0.21;
  const top = h(x0, anchor);
  const pen = new DetailPen(
    g,
    (u, v, out = 0) => {
      const pt = { x: b.x + (gx + u) * cs, y: anchor - 0.9 + out, z: top + v };
      return live ? pt : displacedRoofVerts(r, [pt])[0]!;
    },
    alpha,
    1,
  );
  if (bay === "D" && y1 - y0 >= 1.12) {
    if (live) {
      const rim = (u: number, v: number) => ({
        x: x0 + (x1 - x0) * u,
        y: y0 + (y1 - y0) * v,
        z: h(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v),
      });
      drawWorldPoly(
        g,
        [rim(0.03, 0.12), rim(0.84, 0.21), rim(0.93, 0.87), rim(0.03, 0.97)],
        ink,
        alpha * 0.39,
      );
    }
    dormer(pen, style[0], tone, b.archetypeId === "cottage" ? 1.45 : 1.13);
  } else if (
    bay === "." &&
    gx === 1 &&
    b.archetypeId !== "boarding-house" &&
    y1 - y0 >= 1
  ) {
    pen.box(0.32, 0.29, 0.05, 0.36, 0.35, 0.34, ink);
    pen.box(0.27, 0.24, 0.38, 0.46, 0.45, 0.083, snow ? trim : 0x98a5a2);
  }
}

// Draw on the existing merged slab only. Do not bridge a hole or cover live gear.
export function sunDeck(g: Graphics, b: Building, d: FlatDeck, alpha: number) {
  const id = b.archetypeId;
  if (
    ![
      "stepped-house",
      "stepped-apartments",
      "garden-apartment-block",
      "fourplex",
      "rowhouse-unit",
      "terrace-apartments",
      "courtyard-apartment",
    ].includes(id)
  )
    return;
  if (id.startsWith("stepped") && d.floor === b.floors - 1) return;
  const cs = b.cellSize,
    z = d.z + 0.02;
  const start = id === "stepped-house" ? 4 : 0;
  for (let gx = d.gx0; gx <= d.gx1; gx++)
    for (let gy = d.gy0; gy <= d.gy1; gy++) {
      if (
        gx < start ||
        gy < b.d - 3 ||
        b.rooftop.some(
          (f) =>
            f.floor === d.floor &&
            rooftopCells(f).some((c) => c.gx === gx && c.gy === gy),
        )
      )
        continue;
      const x = b.x + gx * cs,
        y = b.y + gy * cs;
      const box = (
        u: number,
        v: number,
        w: number,
        l: number,
        base: number,
        h: number,
        c: number,
      ) =>
        drawIsoBox(
          g,
          x + u,
          y + v,
          w,
          l,
          z + base,
          h,
          c,
          shade(c, 0.64),
          shade(c, 0.89),
          alpha,
        );
      if (id === "stepped-house") {
        for (let j = 0; j < 5; j++)
          drawTopCap(
            g,
            x + (j * cs) / 5,
            y,
            cs / 5 - 0.015,
            cs,
            z,
            j % 2 ? 0x9d7754 : 0xb58c62,
            alpha,
          );
      }
      if (gy === b.d - 1 && gx % 2 === 0) {
        box(0.12, 0.39, 0.91, 0.39, 0, 0.33, 0xb07151);
        for (let j = 0; j < 3; j++)
          box(
            0.13 + 0.29 * j,
            0.4,
            0.28,
            0.36,
            0.33,
            0.26 + 0.14 * (j % 2),
            j % 2 ? 0x7c934e : 0x49653c,
          );
      } else if (gy === b.d - 2 && (gx - start) % 3 === 1) {
        box(0.37, 0.37, 0.28, 0.28, 0, 0.39, ink);
        box(0.21, 0.21, 0.65, 0.65, 0.38, 0.08, trim);
        box(0.49, 0.48, 0.05, 0.05, 0.46, 0.68, ink);
        const top = { x: x + 0.52, y: y + 0.52, z: z + 1.39 };
        for (let i = 0; i < 8; i++) {
          const rim = (k: number) => ({
            x: x + 0.52 + 0.52 * Math.cos((k * Math.PI) / 4),
            y: y + 0.52 + 0.52 * Math.sin((k * Math.PI) / 4),
            z: z + 1.11,
          });
          drawWorldPoly(
            g,
            [top, rim(i), rim(i + 1)],
            i % 2 ? trim : 0xad4837,
            alpha,
          );
        }
      } else if (gy === b.d - 2 && id === "stepped-house") {
        box(0.19, 0.18, 0.55, 0.76, 0, 0.21, ink);
        box(0.18, 0.16, 0.57, 0.74, 0.21, 0.09, 0x69adaa);
        box(0.18, 0.16, 0.57, 0.15, 0.3, 0.24, trim);
      }
    }
}
