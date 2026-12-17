import { roomAt } from "../structure/construction";
import { motorFixture, motorFloor } from "./responseInterior";
import type { Graphics } from "pixi.js";
import type { Building, Cell, InteriorFixture } from "../structure/types";
import { FLOOR_Z } from "../game/constants";
import { civic } from "./civicStyle";
import { DetailPen } from "./facadeDetails";
import { drawTopCap } from "./drawIso";
import { fixturePen, homeFixture } from "./homeInterior";
import { address } from "./homeStyles";
import { shade } from "./palette";

const marble = 0xf2ebd8,
  brass = 0xd9a455,
  oak = 0x965936,
  ash = 0xc78a54,
  iron = 0x29383d;
const cloth = [0x426463, 0x9c4637, 0x355378, 0xc29242, 0x784732, 0x778863];

// The borders, aisle and inset dots stay in the original grid as the
// exposed span changes. A missing tile also takes its inlay with it.
export function civicFloor(
  g: Graphics,
  b: Building,
  gx: number,
  gy: number,
  z: number,
  alpha: number,
  floor: number,
) {
  const a = civic(b)!,
    cs = b.cellSize,
    x = b.x + gx * cs,
    y = b.y + gy * cs;
  if (a.station && !floor && roomAt(b, gx, gy, floor)?.kind === "production")
    return motorFloor(g, b, gx, gy, z, alpha);
  const edge = gx === 0 || gx === b.w - 1 || gy === 0 || gy === b.d - 1;
  const aisle = a.windows === "arch" && Math.abs(gx - (b.w - 1) / 2) < 1;
  const tile =
    a.windows === "ribbon"
      ? 0xd9dcd1
      : a.windows === "sash"
        ? 0xd0ab77
        : 0xd4bd95;
  const color = aisle ? a.trim : edge ? shade(tile, 0.67) : tile;
  drawTopCap(g, x, y, cs, cs, z, shade(color, 0.67), alpha);
  drawTopCap(
    g,
    x + 0.014,
    y + 0.014,
    cs - 0.028,
    cs - 0.028,
    z,
    (gx + gy) % 2 ? color : shade(color, 0.94),
    alpha,
  );
  if (aisle) {
    for (const j of [0, 1])
      if (Math.abs(gx + 2 * j - 1 - (b.w - 1) / 2) >= 1)
        drawTopCap(g, x + cs * (0.07 + j * 0.82), y, 0.04, cs, z, brass, alpha);
  } else drawTopCap(g, x, y, 0.108, 0.108, z, a.trim, alpha * 0.63);
}

export function civicLining(g: Graphics, b: Building, c: Cell, alpha: number) {
  if (c.state !== "intact" || c.cladding?.hp === 0 || c.sag) return;
  const n = c.exterior.north,
    cs = b.cellSize,
    i = n ? c.gx : c.gy;
  const p = new DetailPen(
    g,
    (u, v, out = 0) => ({
      x: b.x + c.gx * cs + (n ? u * cs : 0.16 + out),
      y: b.y + c.gy * cs + (n ? 0.16 + out : u * cs),
      z: c.floor * FLOOR_Z + v,
    }),
    alpha,
    1,
  );
  const a = civic(b)!,
    school = b.archetypeId === "school-classroom-wing";
  const clinic = b.archetypeId === "neighborhood-clinic";
  const wood = clinic ? 0x88bab6 : a.windows === "arch" ? oak : a.trim;
  p.rect(0, 0.18, 1, 2.16, clinic ? 0xe7f1e8 : 0xe4d4b3);
  p.rect(0, 0.18, 1, 0.7, wood);
  p.rect(0.08, 0.29, 0.84, 0.46, shade(wood, 1.17));
  p.box(0, 0, 0.84, 1, 0.086, 0.08, clinic ? a.trim : ash);
  p.rect(0, 0.19, 1, 0.11, iron);
  if (a.station && n && c.floor && i % 3 !== 0) {
    p.box(0.026, 0, 1, 0.948, 0.086, 1.14, iron);
    p.rect(0.08, 1.08, 0.84, 0.96, 0x385768, 0.1);
    for (let j = 0; j < 3; j++) {
      p.rect(0.14, 1.24 + j * 0.21, 0.63, 0.044, 0x82acad, 0.12);
      p.rect(0.16 + 0.202 * j, 1.15, 0.035, 0.77, 0x82acad, 0.12);
    }
    p.rect(0.19 + (i % 2) * 0.31, 1.45, 0.13, 0.13, brass, 0.13);
  } else if (school && n && i % 5 > 0 && i % 5 < 4) {
    p.rect(0, 0.99, 1, 1.12, 0x214d45);
    p.box(0, 0, 0.94, 1, 0.12, 0.065, ash);
    for (let j = 0; j < 4; j++)
      p.rect(0.13, 1.21 + 0.18 * j, 0.28 + ((i + j) % 3) * 0.18, 0.025, marble);
    p.rect(0.4, 0.99, 0.35, 0.062, brass);
  } else if (n ? c.windowN : c.windowW) {
    p.rect(0.11, 1, 0.78, 1.12, wood);
    p.rect(0.165, 1.08, 0.67, 0.99, 0x81a6b1);
    p.rect(0.47, 1.07, 0.042, 1, marble);
    p.rect(0.16, 1.61, 0.68, 0.06, marble);
    p.box(0.07, 0, 0.955, 0.86, 0.135, 0.08, marble);
  } else if (i % 3 === 1 || clinic) {
    p.rect(0.12, 1, 0.76, 1.03, iron);
    p.rect(0.168, 1.06, 0.665, 0.91, marble);
    p.rect(0.18, 1.74, 0.64, 0.19, a.trim);
    for (let j = 0; j < 3; j++)
      p.rect(0.26, 1.23 + j * 0.13, 0.2 + 0.116 * j, 0.048, 0x978e75);
  }
}

// Only the original props receive new fittings. Keep every piece in
// prop-local coordinates through rotation, crushing and floor loss.
export function civicFixture(
  g: Graphics,
  b: Building,
  f: InteriorFixture,
  z: number,
  alpha: number,
) {
  const { box, w, d } = fixturePen(g, f, z, alpha);
  const id = b.archetypeId,
    trim = civic(b)!.trim,
    kind = f.kind;
  const library = id === "branch-library" || id.startsWith("library-"),
    mail = id === "post-office",
    clinic = id === "neighborhood-clinic";
  const colors = (i: number) =>
    cloth[Math.floor(address(b, 199 + f.id * 137 + i) * cloth.length)]!;
  const station = civic(b)!.station;
  if (!f.floor && station && motorFixture(box, f, trim, station)) return true;
  if (kind === "rack" || kind === "shelf" || kind === "filing-cabinet") {
    const count = Math.max(1, Math.round(d / (library ? 0.72 : 1.03)));
    const shell = library ? oak : mail ? 0x465872 : 0x667470;
    const rows = library ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const v = j / count,
        step = 1 / count;
      box(0, v, 0.86, step, 0, 1, shell);
      for (let k = 0; k < rows; k++) {
        const base = 0.06 + (k * 0.9) / rows;
        if (library) {
          const books = 4 + ((j + k) % 2);
          for (let s = 0; s < books; s++) {
            const y = v + step * (0.05 + (0.9 * s) / books);
            box(
              0.84,
              y,
              0.15,
              (0.85 * step) / books,
              base,
              0.27 - (s % 3) * 0.035,
              colors(j * 31 + k * 7 + s),
            );
            if (s % 2)
              box(
                0.988,
                y,
                0.012,
                (0.85 * step) / books,
                base + 0.07,
                0.031,
                marble,
              );
          }
        } else {
          const color = mail
            ? j % 3 === k
              ? ash
              : 0xf4ddaf
            : kind === "filing-cabinet"
              ? 0x879590
              : 0xc4b393;
          box(0.84, v + 0.04 * step, 0.13, 0.92 * step, base, 0.405, color);
          box(
            0.963,
            v + 0.24 * step,
            0.035,
            0.52 * step,
            base + 0.16,
            0.126,
            marble,
          );
          box(
            0.993,
            v + 0.32 * step,
            0.007,
            0.36 * step,
            base + 0.133,
            0.061,
            iron,
          );
        }
      }
      box(0, v, 1, step, 0.94, 0.06, library ? ash : 0x9faaa2);
      if (j === count - 1) {
        box(0, 0.97, 1, 0.03, 0, 1, shell);
        box(0.15, 0.995, 0.7, 0.005, 0.64, 0.18, marble);
      }
    }
  } else if (kind === "counter") {
    box(0, 0.03, 1, 0.86, 0, 0.83, trim);
    box(0, 0, 1, 1, 0.83, 0.17, clinic ? marble : ash);
    const bays = Math.max(1, Math.round(w / 1.95));
    for (let j = 0; j < bays; j++) {
      const u = j / bays,
        s = 1 / bays;
      box(u + s * 0.04, 0.86, s * 0.92, 0.08, 0.08, 0.62, shade(trim, 1.35));
      box(u + s * 0.19, 0.26, s * 0.35, 0.49, 1, 0.068, marble);
      box(u + s * 0.66, 0.16, s * 0.25, 0.44, 1, 0.21, iron);
      box(u + s * 0.64, 0.18, s * 0.27, 0.13, 1.2, 0.54, iron);
      box(u + s * 0.67, 0.3, s * 0.21, 0.025, 1.26, 0.415, 0x87b0b3);
      if (w > 2 && !clinic) {
        for (const k of [0, 0.97])
          box(u + k * s, 0.34, s * 0.03, 0.13, 1, 1.13, trim);
        box(u, 0.32, s, 0.17, 2.09, 0.18, trim);
        box(u + 0.31 * s, 0.49, 0.38 * s, 0.04, 2.09, 0.16, brass);
        if (mail) box(u + 0.07 * s, 0.05, 0.22 * s, 0.58, 1, 0.42, ash);
      }
    }
  } else if (kind === "examination-table") {
    box(0.08, 0.18, 0.84, 0.46, 0, 0.74, 0x738988);
    box(0.02, 0.12, 0.94, 0.57, 0.74, 0.23, trim);
    box(0.04, 0.15, 0.86, 0.5, 0.97, 0.07, marble);
    box(0.06, 0.18, 0.19, 0.44, 1.04, 0.178, 0xf9f9ed);
    box(0.7, 0.14, 0.17, 0.54, 1.04, 0.09, 0x91b8c6);
    for (const u of [0.32, 0.65]) box(u, 0.78, 0.08, 0.2, 0, 0.48, iron);
    box(0.29, 0.75, 0.47, 0.25, 0.48, 0.11, 0xc3d7d3);
    box(0.79, 0, 0.2, 0.11, 0, 1.64, 0x678084);
    box(0.81, 0.11, 0.16, 0.016, 1.1, 0.46, iron);
    box(0.83, 0.13, 0.12, 0.01, 1.24, 0.08, 0x83e8ad);
  } else if (
    kind === "table" ||
    kind === "office-desk" ||
    kind === "school-desks"
  ) {
    const school = kind === "school-desks",
      office = kind === "office-desk";
    const n = school ? 2 : Math.max(1, Math.round(w / 1.28));
    const council = w > 3;
    for (let j = 0; j < n; j++) {
      const x = j / n,
        s = 1 / n,
        top = school ? 0xe4b267 : library ? oak : 0xb17a4a;
      for (const u of [0.08, 0.85])
        box(x + s * u, 0.055, s * 0.07, 0.55, 0, 0.82, school ? iron : oak);
      box(x + s * 0.025, 0.025, s * 0.95, 0.62, 0.82, 0.15, top);
      box(
        x + s * 0.09,
        0.09,
        s * 0.76,
        0.48,
        0.97,
        0.025,
        council ? trim : top,
      );
      if (office) {
        box(x + 0.36 * s, 0.155, s * 0.25, 0.11, 1, 0.24, iron);
        box(x + 0.24 * s, 0.13, s * 0.5, 0.07, 1.21, 0.71, iron);
        box(x + 0.27 * s, 0.201, s * 0.44, 0.019, 1.28, 0.55, 0x89acaf);
        box(x + 0.27 * s, 0.37, s * 0.43, 0.12, 1, 0.044, iron);
      } else if (mail) {
        box(x + 0.14 * s, 0.06, 0.38 * s, 0.41, 1, 0.52, ash);
        box(x + 0.28 * s, 0.06, 0.061 * s, 0.41, 1.52, 0.018, marble);
        box(x + 0.6 * s, 0.19, 0.29 * s, 0.23, 1, 0.133, marble);
      } else {
        box(x + s * 0.2, 0.31, 0.36 * s, 0.24, 1, 0.046, colors(j));
        for (const u of [0.21, 0.38])
          box(x + s * u, 0.32, 0.16 * s, 0.21, 1.046, 0.024, marble);
        if (!school) {
          box(x + s * 0.68, 0.15, 0.12 * s, 0.11, 1, 0.09, brass);
          box(x + s * 0.73, 0.18, 0.028 * s, 0.025, 1, 0.49, brass);
          box(
            x + s * (library ? 0.59 : 0.68),
            0.14,
            s * (library ? 0.29 : 0.13),
            0.12,
            1.47,
            library ? 0.245 : 0.11,
            library ? 0x317861 : iron,
          );
        }
      }
      if (!mail) {
        const seat = school ? colors(j + 17) : trim;
        box(x + 0.41 * s, 0.735, 0.18 * s, 0.16, 0, 0.51, iron);
        box(x + 0.24 * s, 0.635, 0.52 * s, 0.33, 0.51, 0.14, seat);
        box(x + 0.24 * s, 0.912, 0.52 * s, 0.085, 0.64, 0.56, seat);
        box(x + 0.24 * s, 0.912, 0.52 * s, 0.085, 1.19, 0.068, ash);
      }
    }
  } else if (kind === "partition") {
    box(0, 0, 1, 1, 0, 0.96, clinic ? 0xafd4d1 : 0xe1d4b8);
    if (clinic)
      for (let j = 0; j < 9; j++)
        box(j / 9, 0.9, 0.038, 0.1, 0.12, 0.84, 0x88b5b2);
    box(0, 0, 1, 1, 0.96, 0.04, trim);
  } else return homeFixture(g, b, f, z, alpha);
  return true;
}
