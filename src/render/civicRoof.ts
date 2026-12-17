import { civicArt } from "./civicArt";
import { stationRoof, stationPanel } from "./responseRoof";
import type { Graphics } from "pixi.js";
import type { Building, RoofSection, RooftopFixture } from "../structure/types";
import { displacedRoofVerts, roofCoverage } from "../structure/roof";
import {
  rooftopCells,
  rooftopPoint,
  type RooftopPose,
} from "../structure/rooftop";
import type { FlatDeck } from "./buildingSurfaces";
import { civic } from "./civicStyle";
import { DetailPen } from "./facadeDetails";
import { drawWorldPoly } from "./drawIso";
import { shade } from "./palette";

const bronze = 0xb3894c,
  trim = 0xf4e2be,
  lead = 0x354557;
type Point = (
  x: number,
  y: number,
  z: number,
) => { x: number; y: number; z: number };

// Tapered, faceted rings share the fixture's pose, including the hinge of
// a falling roof. Draw the far facets first, then the two facing quadrants.
function lantern(
  g: Graphics,
  at: Point,
  alpha: number,
  color: number,
  dome: boolean,
  snow: boolean,
) {
  const n = dome ? 12 : 4;
  const ring = (z: number, r: number) =>
    Array.from({ length: n }, (_, i) => {
      const t = (i * 2 * Math.PI) / n + Math.PI / 4;
      return at(Math.cos(t) * r, Math.sin(t) * r, z);
    });
  let prev = ring(0, 0.67);
  function band(z: number, r: number, tone: number) {
    const next = ring(z, r);
    for (let j = 0; j < n; j++) {
      const i = (j + n / 2) % n,
        k = (i + 1) % n;
      const light =
        0.79 + 0.19 * Math.cos(((i + 0.5) * Math.PI * 2) / n + Math.PI / 3);
      drawWorldPoly(
        g,
        [prev[i]!, prev[k]!, next[k]!, next[i]!],
        shade(tone, light),
        alpha,
      );
    }
    prev = next;
  }
  band(0.14, 0.67, trim);
  band(0.16, 0.59, bronze);
  band(0.65, 0.59, lead);
  band(0.71, 0.68, trim);
  band(0.81, 0.7, color);
  const skin = snow ? 0xe5edf4 : color;
  if (dome) {
    band(1.04, 0.68, skin);
    band(1.35, 0.53, skin);
    band(1.56, 0.3, skin);
    band(1.62, 0.14, skin);
    band(1.73, 0.14, bronze);
  } else {
    band(0.99, 0.42, skin);
    band(1.99, 0.085, skin);
  }
  band(2.05, 0.05, bronze);
  band(2.19, 0.085, trim);
  band(2.31, 0, bronze);
}

export function civicCrown(b: Building, f: RooftopFixture) {
  return f.kind === "bulkhead" && !!civic(b) && !civic(b)?.panel;
}

export function drawCrown(
  g: Graphics,
  b: Building,
  pose: RooftopPose,
  alpha: number,
  snow: boolean,
) {
  const box = pose.box,
    id = b.archetypeId;
  const at: Point = (x, y, z) =>
    rooftopPoint(
      pose,
      box.x + box.w * (0.5 + x * (box.w > box.d ? 0.92 : 1.35)),
      box.y + box.d * (0.5 + y * (box.d > box.w ? 0.92 : 1.35)),
      1.28 + z,
    );
  if (id === "civic-records-tower" || id === "police-headquarters") {
    const p = new DetailPen(
      g,
      (u, v, out = 0) => at(u - 0.5, out - 0.5, v),
      alpha,
      1,
    );
    for (let i = 0; i < 4; i++) {
      const k = i * 0.102;
      p.box(k, k, i * 0.27, 1 - 2 * k, 1 - 2 * k, 0.27, i % 2 ? trim : lead);
    }
  } else lantern(g, at, alpha, civic(b)!.trim, id === "city-hall", snow);
}

export function civicRidge(
  g: Graphics,
  b: Building,
  r: RoofSection,
  alpha: number,
  snow: boolean,
) {
  if (
    !r.ridge ||
    r.floor !== b.floors - 1 ||
    r.state === "gone" ||
    r.style !== "gable"
  )
    return;
  const c = roofCoverage(r)[0]!;
  if (c.gy !== 4) return;
  const x = b.x + (c.gx + 0.5) * b.cellSize,
    y = b.y + c.gy * b.cellSize;
  const z = r.ridge.az;
  const at: Point = (u, v, h) => {
    const pt = { x: x + u, y: y + v, z: z + h };
    return r.state === "intact" && !r.sag
      ? pt
      : displacedRoofVerts(r, [pt])[0]!;
  };
  const p = new DetailPen(
    g,
    (u, v, out = 0) => at(u - 0.5, out - 0.5, v),
    alpha,
    1,
  );
  if (b.archetypeId === "village-hall" && c.gx === 4) {
    p.box(0, 0, -0.28, 1, 1, 0.84, trim);
    p.rect(0.14, 0.04, 0.72, 0.41, lead, 1.01);
    for (let j = 0; j < 3; j++)
      p.rect(0.16, 0.1 + j * 0.12, 0.68, 0.034, bronze, 1.025);
    lantern(g, (u, v, h) => at(u, v, h + 0.51), alpha, lead, false, snow);
  }
  if (b.archetypeId === "community-hall" && c.gx >= 2 && c.gx <= 6) {
    p.box(-0.075, 0, -0.22, 1.15, 1, 0.81, trim);
    p.rect(0, 0.05, 1, 0.46, lead, 1.01);
    for (const u of [0.025, 0.52]) p.rect(u, 0.1, 0.45, 0.36, 0x7699a3, 1.025);
    for (const k of [-0.59, 0.59])
      p.world(
        [
          at(-0.575, 0, 0.95),
          at(0.575, 0, 0.95),
          at(0.575, k, 0.58),
          at(-0.575, k, 0.58),
        ],
        snow ? 0xdce7f0 : k > 0 ? 0x396561 : 0x54817b,
      );
    if (c.gx === 6)
      p.world(
        [at(0.575, 0, 0.95), at(0.575, -0.59, 0.58), at(0.575, 0.59, 0.58)],
        trim,
      );
  }
}

function roofBay(b: Building, x: number, y: number, f: number) {
  const id = b.archetypeId;
  if (id === "city-hall" || id === "clock-hall") {
    if (f === 1 && (x === 1 || x === b.w - 3) && y >= 2 && y < b.d - 2)
      return "glass";
    if (f === 4 && y === (id === "city-hall" ? 6 : 5)) return "coping";
  }
  if (id === "post-office" && y === 2 && x >= 1 && x <= 5) return "saw";
  if (id === "police-headquarters" && f === 4 && y === 7 && x >= 3 && x <= 5)
    return "coping";
  if (
    !f &&
    y === 2 &&
    civic(b)?.station &&
    b.facadeDetails.some(
      (d) => d.kind === "roll-up-door" && d.gx <= x && x < d.gx + d.width,
    )
  )
    return "glass";
  if (id === "district-police-station" && y === 5 && (x === 2 || x === 6))
    return "saw";
  if (id === "civic" && y === 3 && (x === 1 || x === 2)) return "coping";
  if (id === "neighborhood-clinic" && y === 1 && x >= 1 && x <= 3)
    return "screen";
  if (id === "township-hall" && f === 1 && y === 2 && x > 0 && x <= 4)
    return "glass";
  if (id === "branch-library" && f === 1 && y === 1 && x >= 2 && x <= 6)
    return "glass";
  if (
    id === "school-classroom-wing" &&
    y === 2 &&
    x > 0 &&
    x < 14 &&
    x % 5 !== 0
  )
    return "saw";
  if (id === "township-hall" && f === 0 && x === 8 && y > 0 && y < 7)
    return "glass";
  if (id === "permit-office" && f === 0 && y === 3 && x >= 2 && x <= 5)
    return "glass";
  if (id === "civic-records-tower" && (x === 0 || x === 5) && y >= 1 && y < 7)
    return "coping";
  if (id === "neighborhood-clinic" && x === 7 && y >= 1 && y <= 3) return "saw";
}

// The renderer splits a merged deck back into individual panels around
// a breach. Use the same original grid and pose on either side of the split.
export function civicDeck(
  g: Graphics,
  b: Building,
  deck: FlatDeck | RoofSection,
  alpha: number,
  snow: boolean,
) {
  if (b.archetypeId.startsWith("synagogue-")) {
    if (!("verts" in deck)) civicArt?.synagogueRoof(g, b, deck, alpha, snow);
    return;
  }
  const style = civic(b);
  if (!style || b.roofForm?.id === "adobe-flat") return;
  const panel = "verts" in deck ? deck : undefined;
  if (
    panel &&
    (panel.style !== "flat" ||
      panel.state === "gone" ||
      panel.material === "glass")
  )
    return;
  const cs = b.cellSize;
  const station = stationRoof(b, deck.floor);
  const kit = b.rooftop
    .filter(
      (k) => k.floor === deck.floor && (!station || k.state === "mounted"),
    )
    .flatMap(rooftopCells);
  // Domes, cupolas and turrets project over adjacent cells. Paint them after the
  // deck, retaining the supporting cell's transform on detached panels.
  let crown: (() => void) | undefined;
  function module(gx: number, gy: number, z: number) {
    const kind = roofBay(b, gx, gy, deck.floor);
    const occupied = kit.some((c) => c.gx === gx && c.gy === gy);
    if (!style?.panel && !station && (!kind || occupied)) return;
    const x = b.x + gx * cs,
      y = b.y + gy * cs;
    const p = new DetailPen(
      g,
      (u, v, out = 0) => {
        const pt = { x: x + u * cs, y: y + out * cs, z: z + v };
        return panel && (panel.state !== "intact" || panel.sag)
          ? displacedRoofVerts(panel, [pt])[0]!
          : pt;
      },
      alpha,
      1,
    );
    if (style?.panel) {
      const finish = style.panel(p, b, gx, gy, deck.floor, snow);
      if (finish) crown = finish;
      return;
    }
    if (station) return stationPanel(p, b, station, gx, gy, snow, occupied);
    const high = kind === "saw" ? 0.76 : 0.46;
    const color = style!.trim;
    p.world(
      [
        p.point(0, 0.01, 0),
        p.point(1, 0.01, 0),
        p.point(1, 0.01, 1),
        p.point(0, 0.01, 1),
      ],
      shade(color, 0.59),
    );
    if (kind === "screen") {
      p.box(0.035, 0.05, 0.02, 0.93, 0.88, 0.68, 0x536567);
      for (let j = 0; j < 5; j++)
        p.box(0.04, 0.89, 0.13 + 0.099 * j, 0.92, 0.095, 0.037, 0x9eb2af);
      p.box(0.01, 0.025, 0.7, 0.98, 0.94, 0.08, snow ? 0xe7eef4 : 0xaec2bf);
      return;
    }
    p.box(0.02, 0.045, 0.02, 0.96, 0.91, 0.19, color);
    if (kind === "coping") {
      p.box(0.08, 0.1, 0.21, 0.84, 0.78, 0.49, style!.masonry);
      p.box(0.04, 0.08, 0.7, 0.92, 0.83, 0.092, snow ? 0xe7eef4 : color);
      return;
    }
    const ridge = kind === "saw" ? 0.18 : 0.5;
    const at = p.point;
    p.world(
      [
        at(0.02, 0.2, 0.05),
        at(0.98, 0.2, 0.05),
        at(0.98, high, ridge),
        at(0.02, high, ridge),
      ],
      shade(color, 1.35),
    );
    p.world(
      [at(0.98, 0.2, 0.05), at(0.98, 0.2, 0.95), at(0.98, high, ridge)],
      trim,
    );
    for (let j = 0; j < 3; j++) {
      const left = 0.02 + j * 0.32;
      p.world(
        [
          at(left, 0.2, 0.95),
          at(left + 0.32, 0.2, 0.95),
          at(left + 0.32, high, ridge),
          at(left, high, ridge),
        ],
        color,
      );
      p.world(
        [
          at(left + 0.027, 0.225, 0.92),
          at(left + 0.293, 0.225, 0.92),
          at(left + 0.293, high - 0.02, ridge + 0.04),
          at(left + 0.027, high - 0.02, ridge + 0.04),
        ],
        snow ? 0xd6e5e7 : 0x789da8,
      );
    }
  }
  if ("verts" in deck) {
    for (const { gx, gy } of roofCoverage(deck))
      module(gx, gy, deck.verts[0]!.z);
  } else
    for (let gx = deck.gx0; gx <= deck.gx1; gx++)
      for (let gy = deck.gy0; gy <= deck.gy1; gy++) module(gx, gy, deck.z);
  crown?.();
}
