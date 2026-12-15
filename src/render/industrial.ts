import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture, RoofSection } from "../structure/types";
import type { FlatDeck } from "./buildingSurfaces";
import type { DetailPen } from "./facadeDetails";
import { drawIsoBox, drawTopCap, drawWorldPoly } from "./drawIso";
import { shade } from "./palette";

const iron = 0x283841,
  aluminum = 0xb5c1be,
  safety = 0xffb728,
  ivory = 0xffedc6;

export function dockColor(b: Building) {
  return b.facadeDetails.find((d) => d.kind === "roll-up-door" && d.id === "dock-1")?.faceColor;
}

/** Compression seals, dock plate and canopy are attached to the three mounting cells. */
export function freightDoor(p: DetailPen, color: number, label: string, damaged: boolean) {
  const w = p.w,
    trim = damaged ? shade(color, 0.55) : color;
  const inset = Math.max(0.24, (w - 3.4) / 2);
  p.rect(0, 0, w, 2.3, trim);
  if (w > 5)
    for (const x of [0.2, w - 1.8]) {
      p.rect(x, 0.62, 1.6, 0.84, iron);
      for (let i = 0; i < 5; i++) p.rect(x + 0.1, 0.68 + i * 0.15, 1.4, 0.055, aluminum);
    }
  p.rect(inset - 0.11, 0.04, w - 2 * inset + 0.22, 1.95, iron);
  p.rect(inset, 0.25, w - 2 * inset, 1.47, damaged ? 0x726d65 : 0xabb4ad);
  for (let i = 0; i < 9; i++) p.rect(inset, 0.32 + i * 0.16, w - 2 * inset, 0.025, 0x647172);
  for (let i = 0; i < 3; i++) {
    const x = w / 2 + (i - 1) * 0.59 - 0.22;
    p.rect(x, 1.08, 0.44, 0.28, iron);
    if (!damaged) p.rect(x + 0.025, 1.15, 0.39, 0.18, 0x6491a2);
  }
  p.box(inset, 0.04, 0.02, w - 2 * inset, 0.38, 0.2, 0x697476);
  for (const x of [inset - 0.18, w - inset - 0.03]) {
    p.box(x, 0.04, 0.1, 0.21, 0.21, 1.73, iron);
    p.box(x - 0.04, 0.24, 0.02, 0.29, 0.15, 0.46, 0x19262c);
    for (const z of [0.07, 0.28]) p.rect(x - 0.02, z, 0.25, 0.08, safety, 0.4);
    p.rect(x + 0.035, 1.45, 0.14, 0.11, damaged ? 0x7d3c2e : 0xff8050, 0.26);
  }
  p.box(0, 0.04, 1.96, w, 0.57, 0.12, trim);
  for (const x of [0.06, w - 0.21]) p.box(x, 0.09, 1.86, 0.15, 0.48, 0.12, iron);
  p.rect(0, 1.97, w, 0.045, safety, 0.62);
  p.box(w / 2 - 0.43, 0.59, 1.74, 0.86, 0.045, 0.55, iron);
  p.label(label, 1.81, 0.4, ivory, 0.65, 1);
}

function painter(g: Graphics, x: number, y: number, z: number, alpha: number) {
  return (u: number, v: number, w: number, d: number, h: number, t: number, c: number) =>
    drawIsoBox(g, x + u, y + v, w, d, z + h, t, c, shade(c, 0.62), shade(c, 0.84), alpha);
}

/** Ground markings stop at the tile boundary, so missing floors cannot retain paint. */
export function dockFloor(g: Graphics, b: Building, gx: number, gy: number, z: number, alpha: number) {
  const s = b.cellSize;
  if (gy < b.d - 4 || !b.grid[0]?.[gx]?.[b.d - 1]?.loadingS) return;
  const x = b.x + gx * s,
    y = b.y + gy * s;
  if (gy === b.d - 1) {
    drawTopCap(g, x, y + s * 0.65, s, s * 0.29, z, iron, alpha);
    for (let i = 0; i < 4; i++) drawTopCap(g, x + (s * i) / 4, y + s * 0.67, s * 0.12, s * 0.25, z, safety, alpha);
  }
  for (const dir of [-1, 1])
    if (!b.grid[0]?.[gx + dir]?.[b.d - 1]?.loadingS)
      drawTopCap(g, x + (dir < 0 ? 0.08 : 0.85) * s, y, s * 0.06, s, z, safety, alpha);
}

/** Use fixed plant coordinates, clipped to a single surviving slab after a breach. */
export function industrialRoof(g: Graphics, b: Building, deck: FlatDeck, alpha: number) {
  const id = b.archetypeId,
    cs = b.cellSize;
  const box = painter(g, b.x, b.y, deck.z, alpha);
  const fits = (x: number, y: number, w: number, d: number) =>
    x >= deck.gx0 * cs && y >= deck.gy0 * cs && x + w <= (deck.gx1 + 1) * cs && y + d <= (deck.gy1 + 1) * cs;
  if (id === "cold-storage-depot") {
    for (let i = 1; i < 8; i++)
      if (fits(i * cs, 8.6, cs, 0.52)) {
        for (const v of [8.62, 8.9]) box(i * cs, v, cs, 0.15, 0.17, 0.17, aluminum);
        box(i * cs, 8.6, 0.12, 0.52, 0, 0.38, iron);
      }
    return;
  }
  const hub = id === "logistics-hub",
    freight = id === "freight-transfer-depot";
  if ((deck.floor && hub) || (!hub && !freight && id !== "textile-mill")) return;
  if (freight) {
    // Service walkway and a narrow ridge vent behind the skylights.
    for (let i = 1; i < 17; i++) {
      const x = i * cs;
      if (!fits(x, 1.12, cs, 0.54)) continue;
      box(x, 1.12, cs, 0.54, 0, 0.025, 0x99998c);
      box(x, 1.15, 0.045, 0.47, 0.025, 0.01, iron);
      if (i % 4 === 2) {
        box(x + 0.12, 1.13, 0.84, 0.5, 0.025, 0.32, iron);
        box(x + 0.06, 1.08, 0.96, 0.61, 0.345, 0.07, aluminum);
      }
    }
  }
  if (hub) {
    // Connect the exhaust banks with paired galvanized ducts.
    for (let x = 5; x < 68; x += cs)
      if (fits(x, 9, cs, 1.5)) {
        for (const y of [9, 9.8]) box(x, y, cs, 0.52, 0.12, 0.4, aluminum);
        box(x, 9, 0.12, 1.32, 0, 0.57, iron);
      }
  }
  const w = hub ? 2.8 : 1.28,
    d = hub ? 4.4 : 1.65;
  for (let y = hub ? 4 : 2; y + d < b.d * cs - 1; y += 9)
    for (let x = hub ? 4 : id === "textile-mill" ? 6 : 1.5; x + w < b.w * cs - 1; x += hub ? 9 : 3.15) {
      if (!fits(x, y, w, d)) continue;
      const shadow = hub && y === 4 ? 0.65 : 0.19;
      if (fits(x - shadow, y, w + shadow, d + shadow))
        drawTopCap(g, b.x + x - shadow, b.y + y + shadow, w, d, deck.z + 0.01, iron, alpha * 0.31);
      box(x, y, w, d, 0, 0.22, iron);
      if (hub && y === 4) {
        box(x + 0.1, y + 0.1, w - 0.2, d - 0.2, 0.22, 0.63, aluminum);
        for (let i = 0; i < 2; i++) {
          box(x + 0.32, y + 0.32 + i * 2, w - 0.64, 1.8, 0.85, 0.05, iron);
          for (let j = 0; j < 6; j++) box(x + 0.4 + j * 0.34, y + 0.39 + i * 2, 0.12, 1.65, 0.9, 0.06, 0x7a8988);
        }
      } else {
        for (let j = 0; j < 4; j++) {
          box(x + 0.06, y + 0.04 + (j * d) / 4, w - 0.12, d / 4 - 0.08, 0.22, 0.06, 0x658fa0);
          box(x + 0.08, y + 0.05 + (j * d) / 4, w - 0.16, 0.055, 0.28, 0.01, 0xb2cfd0);
        }
      }
    }
}

/** Steel uprights on the exposed side wall follow the remaining span. */
export function dockPiers(g: Graphics, b: Building, from: number, to: number, alpha: number) {
  const cs = b.cellSize;
  const box = painter(g, b.x + b.w * cs, b.y, 0, alpha);
  for (let i = from; i <= to; i++) {
    if (i % 3 !== 0 && i !== b.d - 1) continue;
    const y = i * cs + (i === b.d - 1 ? cs - 0.16 : 0);
    box(0, y, 0.12, 0.16, 0, 2.25, iron);
    box(0.12, y, 0.04, 0.16, 0.2, 1.86, aluminum);
    box(0, y - 0.04, 0.21, 0.24, 0, 0.34, 0x777d76);
    box(0.16, y, 0.035, 0.16, 0.44, 0.16, safety);
  }
}

/** Glazing follows each corrugated panel's actual slope, including rotated sawteeth. */
export function roofLights(g: Graphics, b: Building, r: RoofSection, alpha: number) {
  if (r.verts.length !== 4 || r.sag || r.state !== "intact" || !dockColor(b)) return;
  // Leave uninterrupted rows of opaque metal between the light strips.
  const first = r.coverage?.[0];
  if (first && b.w > 8 && Math.floor(first.gx / 3) % 2) return;
  const [a, c, e, d] = r.verts;
  if (!a || !c || !e || !d) return;
  const at = (u: number, v: number) => ({
    x: a.x + u * (c.x - a.x) + v * (d.x - a.x),
    y: a.y + u * (c.y - a.y) + v * (d.y - a.y),
    z: a.z + u * (c.z - a.z) + v * (d.z - a.z),
  });
  const pane = (l: number, t: number, w: number, h: number, color: number) =>
    drawWorldPoly(g, [at(l, t), at(l + w, t), at(l + w, t + h), at(l, t + h)], color, alpha);
  pane(0.09, 0.32, 0.82, 0.36, iron);
  for (let i = 0; i < 4; i++) pane(0.11 + i * 0.2, 0.35, 0.18, 0.29, 0x78a2b1);
}

export function industrialMachine(g: Graphics, b: Building, f: InteriorFixture, z: number, alpha: number) {
  const box = painter(g, f.x, f.y, z, alpha),
    { w, d, h } = f;
  const sorter = b.archetypeId === "freight-transfer-depot" || b.archetypeId === "recycling-shed";
  box(0.04, 0.04, w - 0.08, d - 0.08, 0, h * 0.65, iron);
  if (sorter) {
    for (const v of [0, d - 0.09]) box(0, v, w, 0.09, h * 0.6, 0.18, safety);
    for (let x = 0.06; x < w - 0.12; x += 0.26) box(x, 0.1, 0.14, d - 0.2, h * 0.65, 0.08, aluminum);
    for (let i = 0; i < 3; i++) {
      const x = w * (0.1 + i * 0.3);
      box(x, d * 0.22, w * 0.14, d * 0.56, h * 0.65 + 0.08, 0.24, i % 2 ? 0xab6139 : 0xcaa15d);
      box(x + w * 0.06, d * 0.22, w * 0.02, d * 0.56, h * 0.65 + 0.32, 0.01, ivory);
    }
  } else {
    const cloth = b.archetypeId === "textile-mill";
    box(0, 0, w, d, h * 0.52, h * 0.23, cloth ? 0x427b72 : 0x99602f);
    if (cloth) {
      for (const x of [0.04, w - 0.14]) box(x, d * 0.24, 0.1, 0.17, h * 0.7, h * 0.53, iron);
      box(0.04, d * 0.24, w - 0.08, 0.15, h * 1.18, 0.09, aluminum);
    }
    for (let i = 0; i < 5; i++)
      box(
        w * (0.04 + i * 0.19),
        0.1,
        w * 0.13,
        d - 0.2,
        h * 0.75,
        h * 0.18,
        cloth ? [ivory, 0xbf6047, 0x638598][i % 3]! : aluminum,
      );
    if (cloth) for (let i = 0; i < 15; i++) box(w * (0.04 + i * 0.063), 0.1, 0.025, d - 0.2, h * 0.94, 0.016, ivory);
    box(w * 0.76, d - 0.04, w * 0.22, 0.06, h * 0.33, h * 0.29, iron);
    box(w * 0.79, d + 0.02, w * 0.05, 0.025, h * 0.49, 0.07, safety);
  }
}
