import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../game/constants";
import { drawIsoBox } from "./drawIso";
import { facadeTrimPlan, faceWindowed, trimItemsAt, usesWindowAc } from "../structure/facadeTrim";
import type { Building, Cell } from "../structure/types";
import type { WallSpan } from "./buildingSurfaces";
import { DetailPen } from "./facadeDetails";
import { address, elevation } from "./homeStyles";
import { windowPane } from "./glazing";
import { shade } from "./palette";

const ivory = 0xf5e6c8,
  iron = 0x26353c,
  gold = 0xffc26d,
  stone = 0xb4aa9b;
const paints = [0x276053, 0x973b2b, 0x325573, 0x82512a, 0x385461];

function rail(
  p: DetailPen,
  z: number,
  depth: number,
  metal: number,
  glass = false,
) {
  if (glass) p.rect(0.04, z, 0.92, 0.48, 0x62898e, depth);
  for (let i = 0; i <= 4; i += glass ? 4 : 1)
    p.rect(0.01 + i * 0.235, z, 0.038, 0.54, metal, depth + 0.01);
  p.box(0, depth - 0.03, z + 0.51, 1, 0.068, 0.048, metal);
  p.rect(0, z + 0.05, 1, 0.04, metal, depth);
}

function flowers(p: DetailPen, z: number, depth: number, roll: number) {
  p.box(0.19, depth, z, 0.62, 0.16, 0.15, 0xb56542);
  for (let j = 0; j < 4; j++) {
    const x = 0.18 + 0.16 * j,
      h = 0.09 + ((j + roll * 3) % 3) * 0.04;
    p.box(x, depth, z + 0.14, 0.16, 0.17, h, j % 2 ? 0x55743b : 0x86a148);
    p.rect(
      x + 0.03,
      z + 0.1 + h,
      0.08,
      0.07,
      j % 2 ? ivory : roll > 0.5 ? 0xf39a47 : 0xde6555,
      depth + 0.18,
    );
  }
}

// All coordinates in a single facade bay. Joists, handrails and shades end
// at cell boundaries even on a continuous gallery.
function balcony(
  p: DetailPen,
  color: number,
  roll: number,
  tower: boolean,
  gallery: boolean,
) {
  const d = gallery ? 0.63 : tower ? 0.49 : 0.55;
  p.box(0, 0, 0.06, 1, d, 0.115, ivory);
  p.rect(0, 0.06, 1, 0.056, iron, d + 0.01);
  if (roll > 0.76) flowers(p, 0.175, 0.16, roll);
  else if (!tower && roll < 0.27) {
    p.box(0.39, 0.13, 0.17, 0.25, 0.22, 0.23, 0xc39057);
    p.box(0.39, 0.13, 0.39, 0.25, 0.05, 0.28, 0x955531);
  }
  rail(p, 0.17, d - 0.025, tower ? color : iron, tower);
  if (!gallery) {
    p.box(0.956, 0.02, 0.17, 0.044, d - 0.04, 0.54, tower ? color : iron);
    p.poly(
      [
        [0.05, 0.05],
        [0.05, -0.23],
        [0.28, 0.05],
      ],
      iron,
      0.06,
    );
  }
}

function step(p: DetailPen, formal: boolean) {
  for (let i = 0; i < 3; i++)
    p.box(
      0.045,
      i * 0.19,
      0,
      0.91,
      0.21,
      0.35 - i * 0.105,
      formal ? stone : 0xb58558,
    );
  for (const x of [0.065, 0.9]) {
    p.rect(x, 0.34, 0.044, 0.52, iron, 0.09);
    p.rect(x, 0.12, 0.044, 0.52, iron, 0.55);
    p.world(
      [
        p.point(x, 0.87, 0.08),
        p.point(x + 0.05, 0.87, 0.08),
        p.point(x + 0.05, 0.65, 0.57),
        p.point(x, 0.65, 0.57),
      ],
      iron,
    );
  }
}

function entry(p: DetailPen, color: number, formal: boolean, tall: boolean) {
  p.rect(0.09, 0.03, 0.82, 1.96, iron);
  p.rect(0.18, 0.09, 0.66, 1.57, color, 0.055);
  for (const x of [0.075, 0.84]) {
    p.box(x, 0, 0.07, 0.088, 0.145, 1.88, ivory);
    p.rect(x + 0.018, 0.08, 0.024, 1.83, 0xbcae94, 0.15);
  }
  p.rect(0.2, 1.7, 0.6, 0.18, 0x92b5b8, 0.08);
  for (const x of [0.37, 0.59]) p.rect(x, 1.69, 0.03, 0.2, ivory, 0.09);
  p.rect(0.25, 0.83, 0.5, 0.74, iron, 0.07);
  p.rect(0.29, 0.88, 0.42, 0.64, tall ? 0x89adb2 : 0x507681, 0.08);
  p.rect(0.28, 1.2, 0.44, 0.03, ivory, 0.09);
  p.rect(0.48, 0.85, 0.032, 0.69, ivory, 0.09);
  p.rect(0.26, 0.37, 0.48, 0.34, shade(color, 0.72), 0.075);
  p.rect(0.31, 0.415, 0.38, 0.25, color, 0.085);
  p.box(0.71, 0.07, 0.72, 0.057, 0.06, 0.072, gold);
  p.box(0.02, 0, 1.93, 0.96, 0.19, 0.1, formal ? stone : ivory);
  p.box(0.87, 0.105, 1.24, 0.095, 0.12, 0.23, gold);
  p.box(0.85, 0.1, 1.47, 0.135, 0.15, 0.055, iron);
}

function hood(p: DetailPen, color: number, gable: boolean, wide = false) {
  const d = wide ? 0.87 : 0.6;
  p.box(0, 0, 1.95, 1, d, 0.11, ivory);
  if (gable) {
    p.poly(
      [
        [0, 2.05],
        [1, 2.05],
        [0.5, 2.45],
      ],
      ivory,
      d,
    );
    p.poly(
      [
        [0.2, 2.09],
        [0.8, 2.09],
        [0.5, 2.32],
      ],
      color,
      d + 0.01,
    );
    for (const x of [-0.055, 1.055])
      p.world(
        [
          p.point(x, 2.04, 0),
          p.point(0.5, 2.5, 0),
          p.point(0.5, 2.5, d + 0.08),
          p.point(x, 2.04, d + 0.08),
        ],
        x < 0 ? color : shade(color, 1.35),
      );
  } else {
    p.world(
      [
        p.point(0, 2.29, 0),
        p.point(1, 2.29, 0),
        p.point(1, 2.06, d),
        p.point(0, 2.06, d),
      ],
      color,
    );
    p.world(
      [p.point(1, 2.29, 0), p.point(1, 2.06, d), p.point(1, 2.06, 0)],
      shade(color, 0.74),
    );
  }
}

function porch(p: DetailPen, color: number, door: boolean, end: boolean) {
  p.box(0, 0, 0, 1, 0.82, 0.21, 0xbb8a5f);
  for (let i = 1; i < 5; i++) p.rect(i * 0.19, 0, 0.012, 0.2, 0x734f36, 0.825);
  if (door) p.box(0.09, 0.82, 0, 0.82, 0.22, 0.105, stone);
  else rail(p, 0.21, 0.755, ivory);
  for (const x of end ? [0.02, 0.88] : [0.02]) {
    p.box(x, 0.65, 0.21, 0.108, 0.13, 1.74, ivory);
    p.box(x - 0.018, 0.635, 0.21, 0.145, 0.16, 0.47, stone);
    p.box(x - 0.018, 0.635, 1.78, 0.145, 0.16, 0.16, ivory);
  }
  hood(p, color, false, true);
}

function garage(p: DetailPen, paint: number) {
  p.rect(0, 0, 1, 2.04, iron);
  for (let i = 0; i < 5; i++) {
    const y = 0.055 + i * 0.377;
    p.rect(0.042, y, 0.916, 0.356, paint, 0.065);
    for (const x of [0.1, 0.54]) {
      p.rect(x, y + 0.03, 0.36, 0.29, shade(paint, 0.68), 0.07);
      p.rect(
        x + 0.025,
        y + 0.06,
        0.31,
        0.23,
        i === 3 ? 0x344b56 : shade(paint, 0.94),
        0.08,
      );
      if (i === 3) p.rect(x + 0.04, y + 0.22, 0.27, 0.047, 0x89abb5, 0.09);
    }
  }
  p.box(0, 0, 1.96, 1, 0.18, 0.115, ivory);
  p.box(0.44, 0.07, 0.48, 0.13, 0.07, 0.055, iron);
}

function sash(
  p: DetailPen,
  b: Building,
  c: Cell,
  dir: WallSpan["dir"],
  color: number,
  sliding: boolean,
  roll: number,
) {
  const picture = b.archetypeId === "ranch" && dir === "south",
    tower = b.floors > 5;
  const x = sliding || picture ? 0.066 : tower ? 0.195 : 0.16;
  const z = sliding ? 0.22 : picture ? 0.51 : 0.625;
  const w = 1 - 2 * x,
    h = 1.84 - z;
  const pane = windowPane(b, c, dir);
  p.rect(x - 0.025, z - 0.04, w + 0.05, h + 0.08, iron);
  p.rect(x, z, w, h, ivory, 0.063);
  p.rect(x + 0.046, z + 0.071, w - 0.092, h - 0.14, pane.base, 0.072);
  if (pane.blind)
    p.rect(
      x + 0.048,
      z + h - 0.07 - pane.blind,
      w - 0.096,
      pane.blind,
      0xd7c6a6,
      0.08,
    );
  else if (pane.glint)
    p.rect(
      x + 0.052,
      z + h - 0.2,
      w - 0.104,
      0.08,
      shade(pane.glint, 0.76),
      0.08,
    );
  if (!tower || sliding) {
    p.rect(0.482, z + 0.04, 0.036, h - 0.08, ivory, 0.09);
    if (!sliding) p.rect(x, z + h * 0.52, w, 0.04, ivory, 0.095);
  }
  if (!sliding) {
    if (!tower)
      p.box(x - 0.035, 0, z + h + 0.025, w + 0.07, 0.092, 0.075, ivory);
    if (!tower) p.box(x - 0.043, 0, z - 0.07, w + 0.086, 0.17, 0.078, ivory);
    if (
      !tower &&
      !picture &&
      (b.theme === "colonial" ||
        b.archetypeId === "cottage" ||
        b.archetypeId === "farmhouse-rear-wing" ||
        b.archetypeId === "side-by-side-duplex")
    ) {
      for (const u of [0.008, 0.868]) {
        p.rect(u, z, 0.124, h, color, 0.083);
        for (let k = 1; k < 6; k++)
          p.rect(u, z + (k * h) / 6, 0.124, 0.03, shade(color, 1.44), 0.091);
      }
    }
    const garden = b.gardenTrim;
    if (
      !tower &&
      (garden
        ? garden.flowers &&
          !garden.winter &&
          !c.floor &&
          (c.gx + c.gy + garden.number) % 3 !== 0
        : roll < 0.23)
    )
      flowers(p, z - 0.21, 0.08, roll);
  }
}

export function drawHomeWall(
  g: Graphics,
  b: Building,
  s: WallSpan,
  alpha: number,
) {
  const style = elevation(b);
  if (!style || s.visual !== "intact") return false;
  const south = s.dir === "south",
    f = s.floor,
    id = b.archetypeId,
    cs = b.cellSize;
  const row = (south ? style[2] : style[3]) ?? "",
    tower = b.floors > 5;
  const appliances = usesWindowAc(b) ? facadeTrimPlan(b) : undefined;
  const start = south ? s.gx0 : s.gy0,
    end = south ? s.gx1 : s.gy1;
  for (let i = start; i <= end; i++) {
    const gx = south ? i : s.gx0,
      gy = south ? s.gy0 : i;
    const c = b.grid[f]![gx]![gy]!;
    if (c.state !== "intact" || c.cladding?.hp === 0 || !c.exterior[s.dir])
      continue;
    const x = b.x + (gx + +!south) * cs,
      y = b.y + (gy + +south) * cs;
    const p = new DetailPen(
      g,
      (u, v, out = 0) => ({
        x: x + (south ? u * cs : out),
        y: y + (south ? out : u * cs),
        z: f * FLOOR_Z + v,
      }),
      alpha,
      1,
    );
    const roll = address(b, 11 + f * 317 + gx * 19 + gy);
    const unit = id === "side-by-side-duplex" && gx >= 4;
    const color = paints[(Math.floor(address(b) * 5) + +unit) % 5]!;
    const bay = row[i],
      entryBay = south && c.doorS;
    const attached = id === "porch-house" && !f && south && gx === 3;
    const motel = id === "motel-room-block" && south;
    const gallery =
      bay === "L" && (motel || (south ? gy < b.d - 1 : gx < b.w - 1));
    const projection = (level: number) =>
      bay === "B" &&
      !(id === "avenue-apartments" && (level + Math.floor(i / 3)) % 3 === 0) &&
      !(id === "crown-apartments" && level === b.floors - 1);
    const paired = projection(f);
    const deck = f > 0 && (gallery || paired);
    const veranda =
      south && !f && (bay === "P" || (entryBay && id === "porch-house"));
    if (!f) {
      p.rect(0, 0, 1, 0.24, 0x756959);
      p.rect(0, 0.225, 1, 0.06, stone);
      if (id === "manufactured-home")
        for (let k = 0; k < 6; k++) p.rect(k / 6, 0.02, 0.13, 0.27, 0xd4d2c5);
    }
    if (bay === "V") {
      p.rect(0.03, 0, 0.94, FLOOR_Z, shade(style[1], 0.78));
      for (const u of [0.01, 0.87]) p.box(u, 0, 0, 0.11, 0.18, FLOOR_Z, stone);
    }
    if ((south && c.loadingS) || attached)
      garage(p, attached ? ivory : 0xc4c7bd);
    else if (entryBay || (motel && i % 3 === 0)) {
      entry(p, motel ? style[1] : color, id === "rowhouse-unit", tower);
      if (!f && !veranda && !b.features.porch) {
        step(p, tower || id === "rowhouse-unit");
        if (!motel)
          hood(
            p,
            id === "manufactured-home" ? 0x227c87 : style[1],
            id === "colonial" ||
              id === "cottage" ||
              id === "side-by-side-duplex",
          );
      }
    } else if (
      south &&
      !f &&
      ((id === "ranch" && i === 0) ||
        (id === "cottage" && i === 2) ||
        (id === "rowhouse-unit" && i === 2))
    ) {
      // Projecting box bay with a glazed return and a sloping metal cap.
      p.box(0.052, 0, 0.33, 0.896, 0.32, 1.54, style[0]);
      const front = new DetailPen(
        g,
        (u, v, out = 0) => p.point(0.05 + u * 0.89, v, out + 0.31),
        alpha,
        1,
      );
      sash(front, b, c, s.dir, color, false, roll);
      p.world(
        [
          p.point(0.951, 0.63, 0),
          p.point(0.951, 0.63, 0.25),
          p.point(0.951, 1.81, 0.25),
          p.point(0.951, 1.81, 0),
        ],
        iron,
      );
      p.box(0.03, 0, 0.28, 0.94, 0.43, 0.13, stone);
      p.box(0.018, 0, 1.905, 0.965, 0.44, 0.082, ivory);
      p.world(
        [
          p.point(0, 2.16, 0),
          p.point(1, 2.16, 0),
          p.point(1, 1.98, 0.45),
          p.point(0, 1.98, 0.45),
        ],
        style[1],
      );
    } else if (
      deck ||
      faceWindowed(b, c, s.dir) ||
      (south && b.features.porch && !f) ||
      (south && id === "cottage") ||
      motel
    )
      sash(p, b, c, s.dir, color, deck, roll);
    if (f && b.roof === "flat" && bay !== "V")
      p.rect(0, 0.01, 1, 0.112, shade(style[1], 0.86));
    if (!f && tower && !entryBay && south && bay !== "V")
      p.box(0, 0, 1.97, 1, 0.35, 0.125, style[1]);
    if (!f && !south && !c.windowE && gy === 1 && id !== "walkup") {
      p.box(0.58, 0, 0.43, 0.24, 0.11, 0.32, 0x90958e);
      p.rect(0.62, 0.52, 0.16, 0.15, iron, 0.12);
      p.rect(0.65, 0.56, 0.1, 0.075, 0xa6c6be, 0.13);
      p.rect(0.69, 0, 0.04, 0.44, iron, 0.08);
    }
    if (entryBay && b.gardenTrim) {
      const plate = new DetailPen(
        g,
        (u, v, out) => p.point(0.015 + u * 0.143, 1.49 + v * 0.143, out),
        alpha,
        1.74,
      );
      plate.rect(0, 0, 1.74, 0.84, iron, 0.17);
      plate.label(String(b.gardenTrim.number), 0.08, 0.62, ivory, 0.18, 1);
    }
    const above = b.grid[f + 1]?.[gx]?.[gy];
    if (
      veranda ||
      (above?.state === "intact" &&
        above.exterior[s.dir] &&
        (projection(f + 1) || gallery) &&
        above.cladding?.hp !== 0)
    ) {
      const shadow = new DetailPen(g, p.point, alpha * 0.34, 1);
      shadow.rect(
        0,
        veranda ? 1.18 : 1.85,
        1,
        veranda ? 0.77 : 0.5,
        iron,
        0.11,
      );
    }
    if (veranda)
      porch(
        p,
        style[1],
        entryBay,
        id === "porch-house" ? i === 2 : row[i + 1] !== "P",
      );
    // Retain the seeded AC placements, below the new sash and behind the rail.
    if (appliances && !entryBay && !(motel && i % 3 === 0) &&
        trimItemsAt(appliances, c, s.dir).includes("window-ac")) {
      const at = p.point(0.34, 0.43, 0);
      drawIsoBox(g, at.x, at.y, south ? cs * 0.32 : 0.23,
        south ? 0.23 : cs * 0.32, at.z, 0.29, 0xb8b4a4, 0x877f78, 0xa39f94, alpha);
      for (let j = 0; j < 3; j++) p.rect(0.375, 0.48 + j * 0.06, 0.25, 0.035, iron, 0.235);
    }
    if (deck) balcony(p, style[1], roll, tower, gallery);
    if (motel && !f) {
      p.box(0.02, 0.47, 0, 0.085, 0.095, FLOOR_Z, ivory);
      p.box(0, 0, 2.14, 1, 0.65, 0.17, style[1]);
    }
    if (!veranda && !tower && (south ? c.exterior.west : c.exterior.north))
      p.box(0.005, 0, 0, 0.052, 0.063, FLOOR_Z, ivory);
    if (id === "walkup" && !south && f === 1 && gy === 2 && stairMounted(b)) {
      entry(p, color, false, false);
      for (let j = 0; j < 12; j++) {
        const u = -2 + j * 0.2;
        p.box(u, 0, j * 0.195 - 2.34, 0.206, 0.57, 0.195, 0xab815b);
        if (j % 2 === 0) p.rect(u, j * 0.195 - 2.15, 0.039, 0.65, iron, 0.55);
      }
      p.world(
        [
          p.point(-2, -1.5, 0.55),
          p.point(-2, -1.57, 0.55),
          p.point(0.44, 0.76, 0.55),
          p.point(0.44, 0.83, 0.55),
        ],
        iron,
      );
      p.box(0.39, 0, 0, 0.61, 0.58, 0.092, stone);
      p.rect(0.39, 0.78, 0.61, 0.055, iron, 0.55);
      p.rect(0.96, 0, 0.04, 0.81, iron, 0.55);
    }
    if (!south && c.exterior.south && b.roof === "gable") {
      p.box(0.908, 0, 0.02, 0.054, 0.077, FLOOR_Z - 0.02, 0xa4a9a3);
      if (!f) p.box(0.91, 0, 0, 0.06, 0.17, 0.095, iron);
    }
  }
  return true;
}

export function stairMounted(b: Building) {
  return [0, 1, 2].every((gy) =>
    [0, 1].every((f) => b.grid[f]?.[b.w - 1]?.[gy]?.state === "intact"),
  );
}
