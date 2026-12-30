import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../../game/constants";
import { impactWear, type Building } from "../../structure/types";
import { depthKey } from "../../world/iso";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen } from "../facadeDetails";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  house,
  gate,
  coach,
  wing,
  utility,
  style,
  materials,
  houseLayout,
  houseBlock,
  finishes,
  type Style,
} from "./style";

const gold = 0xe0b364,
  dark = 0x292827;
function arch(
  p: DetailPen,
  x: number,
  z: number,
  r: number,
  col: number,
  out: number,
) {
  p.poly(
    Array.from({ length: 13 }, (_, j) => [
      x - r * Math.cos((j * Math.PI) / 12),
      z + r * Math.sin((j * Math.PI) / 12),
    ]),
    col,
    out,
  );
}
function post(
  p: DetailPen,
  x: number,
  d: number,
  z: number,
  h: number,
  width: number,
  col: number,
) {
  p.box(
    x - width * 0.64,
    d - 0.04,
    z,
    width * 1.28,
    width + 0.08,
    h * 0.11,
    col,
  );
  p.box(x - width * 0.44, d, z + h * 0.1, width * 0.88, width, h * 0.83, col);
  p.rect(
    x - width * 0.29,
    z + h * 0.13,
    width * 0.17,
    h * 0.75,
    shade(col, 1.24),
    d + width + 0.006,
  );
  p.box(
    x - width * 0.65,
    d - 0.04,
    z + h * 0.9,
    width * 1.3,
    width + 0.08,
    h * 0.1,
    col,
  );
}
function rail(
  p: DetailPen,
  lo: number,
  w: number,
  d: number,
  z: number,
  col: number,
) {
  p.box(lo, d, z + 0.43, w, 0.112, 0.078, col);
  const n = Math.ceil(w / 0.18);
  for (let i = 0; i < n; i++)
    p.box(
      lo + (w * (i + 0.5)) / n - 0.024,
      d + 0.02,
      z,
      0.048,
      0.055,
      0.44,
      col,
    );
}
export function wall(
  g: Graphics,
  b: Building,
  s: WallSpan,
  alpha: number,
  detail: boolean,
) {
  const key = style(b);
  if (!key || s.visual !== "intact") return false;
  const [base, trim, , wood] = materials(b, key),
    front = s.dir === "south",
    cs = b.cellSize,
    f = s.floor;
  const id = b.archetypeId,
    main = id === house,
    lodge = key === "alpine",
    ranch = key === "prairie",
    arc = key === "villa",
    south = key === "south";
  for (let i = front ? s.gx0 : s.gy0; i <= (front ? s.gx1 : s.gy1); i++) {
    const gx = front ? i : s.gx0,
      gy = front ? s.gy0 : i,
      c = b.grid[f]?.[gx]?.[gy];
    if (!c?.exterior[s.dir] || c.cladding?.hp === 0) return false;
    const p = new DetailPen(
      g,
      (u, z, out = 0) => ({
        x: b.x + gx * cs + (front ? u * cs : cs + out),
        y: b.y + gy * cs + (front ? cs + out : u * cs),
        z: f * FLOOR_Z + z,
      }),
      alpha,
      1,
    );
    const block = houseBlock(b, gx, gy);
    const n = front ? block?.w ?? b.w : block?.d ?? b.d;
    const local = i - (front ? block?.x ?? 0 : block?.y ?? 0);
    const corner = local === 0 || local === n - 1;
    const bay = main && (front ? local < 2 || local >= n - 2 : local > 1 && local < n - 2);
    const d = bay ? (ranch ? 0.39 : arc ? 0.18 : 0.28) : 0.025;
    const face = shade(
      lodge && !f ? 0x93816e : base,
      (front ? 0.81 : 1.04) * (0.96 + 0.074 * address(b, i + f * 31)),
    );
    const glass =
      address(b, 301 + f * 29 + gx * 7 + gy) < 0.16
        ? 0xb58d57
        : f === 2
          ? 0x496577
          : 0x334954;
    // Full-depth end pavilions, with layered reveals inside the projecting surrounds.
    p.box(0, -0.02, 0, 1, d + 0.02, FLOOR_Z, shade(face, front ? 1.38 : 1.1));
    p.rect(0, 0, 1, FLOOR_Z, face, d + 0.002);
    if (!f) p.box(0, d, 0, 1, 0.1, 0.29, 0x827668);
    if (detail && (lodge || key === "atlantic" || ranch))
      for (let j = 1; j < 7; j++) {
        p.rect(0, j * 0.322, 1, 0.024, shade(face, 0.84), d + 0.009);
        if (!lodge || !f)
          p.rect(
            j % 2 ? 0.22 : 0.72,
            j * 0.322,
            0.018,
            0.32,
            shade(face, 0.83),
            d + 0.01,
          );
      }
    const e = d + 0.045;
    if (id === coach && front && i > 0 && i < 5) {
      p.rect(0, 0, 1, 2.12, dark, e);
    } else if (front && c.doorS) {
      p.rect(0.02, 0, 0.96, 2.22, dark, e);
      p.rect(0.13, 0.15, 0.74, 1.65, wood, e + 0.018);
      for (const u of [0.2, 0.54]) {
        p.rect(u, 0.38, 0.26, 0.5, shade(wood, 1.5), e + 0.021);
        p.rect(u, 1.01, 0.26, 0.62, glass, e + 0.025);
      }
      p.rect(0.64, 0.88, 0.07, 0.16, gold, e + 0.027);
      p.rect(0.12, 1.85, 0.76, 0.25, 0xcda36a, e + 0.03);
    } else {
      const broad = ranch || (id === gate && f > 0) || id === utility;
      const w = broad ? 0.89 : arc ? 0.67 : 0.56,
        l = (1 - w) / 2,
        z = !f ? 0.39 : 0.46,
        top = arc ? 1.56 : broad ? 1.86 : 1.91;
      if (south || key === "atlantic")
        for (const x of [l - 0.195, l + w + 0.065])
          p.box(x, d, 0.48, 0.13, 0.075, 1.37, wood);
      if (arc) {
        arch(p, 0.5, top, w / 2 + 0.095, trim, e);
        arch(p, 0.5, top, w / 2, dark, e + 0.01);
        arch(p, 0.5, top, w / 2 - 0.05, glass, e + 0.02);
      }
      p.rect(l - 0.05, z - 0.065, w + 0.1, top - z + 0.07, trim, e);
      p.rect(l, z, w, top - z, dark, e + 0.018);
      p.rect(l + 0.055, z + 0.055, w - 0.11, top - z - 0.14, glass, e + 0.025);
      p.rect(l + 0.055, top - 0.37, w - 0.11, 0.25, 0x759097, e + 0.03);
      if (detail) {
        for (const u of broad ? [0.29, 0.69] : [0.48])
          p.rect(l + w * u, z, 0.035, top - z, trim, e + 0.035);
        p.rect(l, z + (top - z) * 0.57, w, 0.053, trim, e + 0.04);
        if (!arc)
          p.box(l - 0.08, e, top, w + 0.16, 0.12, 0.113, lodge ? wood : trim);
      }
      p.box(l - 0.07, e, z - 0.09, w + 0.14, 0.16, 0.11, trim);
    }
    if (corner || lodge || (id === wing && i === 1))
      p.box(
        i === n - 1 ? 0.88 : 0,
        d,
        0.03,
        0.12,
        0.14,
        2.27,
        lodge ? wood : trim,
      );
    if (ranch || f === b.floors - 1 || bay || id === gate)
      p.box(
        0,
        d,
        2.12,
        1,
        ranch ? 0.43 : 0.17,
        0.2,
        ranch || lodge ? wood : trim,
      );
    p.box(0, d, 2.29, 1, ranch ? 0.45 : 0.18, 0.06, trim);
    if (south && main && !front) {
      p.box(0, 0.09, 0, 1, 0.68, 0.096, trim);
      post(p, 0.1, 0.52, 0.07, 2.17, 0.122, trim);
      p.box(0, 0.09, 2.19, 1, 0.69, 0.16, trim);
      if (f && detail) rail(p, 0, 1, 0.6, 0.08, trim);
    }
    if ((arc || south) && front && f === 1 && bay && detail) {
      p.box(0, d, 0, 1, 0.54, 0.11, trim);
      rail(p, 0, 1, d + 0.4, 0.11, arc ? dark : trim);
    }
    if ((lodge && bay && f === 1) || (ranch && f === 1 && corner)) {
      p.box(0, d, 0.05, 1, 0.51, 0.12, wood);
      rail(p, 0, 1, d + 0.4, 0.17, wood);
    }
  }
  return true;
}

// A portico can step down to the next surviving lintel. A missing foundation
// or centre jamb removes the assembly; the adjacent bays still paint separately.
export function entry(b: Building, max: number, key: Style) {
  const id = b.archetypeId;
  if (id === coach || id === utility || max < 0) return;
  const hall = houseLayout(b)?.base;
  const main = id === house,
    x0 = (hall?.x ?? 0) + (main || id === wing ? 3 : 1),
    front = hall ? hall.y + hall.d - 1 : b.d - 1;
  const supports = (f: number) =>
    [x0, x0 + 1].every((i) => {
      const cell = b.grid[f]?.[i]?.[front];
      return cell?.state === "intact" && cell.cladding?.hp !== 0;
    });
  if (!supports(0)) return;
  const south = key === "south",
    alpine = key === "alpine",
    wide =
      main &&
      [x0 - 1, x0 + 2].every((i) => b.grid[0]?.[i]?.[front]?.state === "intact");
  const levels =
    main && max > 0 && supports(1)
      ? south && max > 1 && supports(2)
        ? 3
        : 2
      : 1;
  const [base, trim, roof, wood] = materials(b, key),
    beam = alpine ? wood : trim;
  const w = b.cellSize * (wide ? 4 : 2),
    x = b.x + (x0 + 1) * b.cellSize - w / 2,
    y = b.y + (front + 1) * b.cellSize;
  const d = main ? 1.44 : 0.79,
    h = levels * FLOOR_Z - 0.22;
  return {
    x: x - 0.24,
    y,
    w: w + 0.48,
    d: d + 1,
    z0: 0,
    z1: h + 1.48,
    depth: depthKey(b.x + b.w * b.cellSize + 0.22, y + 0.31, h),
    draw(g: Graphics, alpha: number) {
      const p = new DetailPen(
        g,
        (u, z, out = 0) => ({ x: x + u, y: y + out, z }),
        alpha,
        w,
      );
      for (let j = 0; j < 4; j++)
        p.box(
          -0.21 + j * 0.052,
          0.02,
          j * 0.086,
          w + 0.42 - j * 0.104,
          d + 0.84 - j * 0.223,
          0.086,
          shade(trim, 0.75 + j * 0.069),
        );
      // The stairs hide the lower wall. Chip the tread in front of the struck jamb.
      for (let i = 0; i < 2; i++) {
        const c = b.grid[0]![x0+i]![front]!;
        if (!impactWear(c.hp, c.maxHp)) continue;
        const u = w / 2 + (i - .5) * b.cellSize;
        const q = (x: number, y: number) => p.point(u + x, .344, d + y);
        p.world([q(-.46,.18), q(-.26,-.04), q(-.17,.03), q(.36,-.21), q(.23,.19)], shade(trim, .45));
        p.rect(u-.46, .26, .69, .08, dark, d+.191);
      }
      // Recessed doors and amber sidelights below the entablature.
      p.rect(w / 2 - 0.63, 0.344, 1.26, 1.79, dark, 0.105);
      p.rect(w / 2 - 0.46, 0.35, 0.92, 1.57, wood, 0.14);
      for (const j of [-0.41, 0.04]) {
        p.rect(w / 2 + j, 0.49, 0.37, 0.61, shade(wood, 1.36), 0.15);
        p.rect(w / 2 + j, 1.18, 0.37, 0.61, 0x46535c, 0.15);
        p.rect(w / 2 + j + 0.17, 1.16, 0.025, 0.64, trim, 0.16);
      }
      for (const side of [-0.81, 0.7])
        p.rect(w / 2 + side, 0.63, 0.11, 1.14, gold, 0.165);
      const count = wide ? 4 : 2;
      if (levels > 1 && !south) {
        p.box(0, 0, 2.29, w, d, 0.15, trim);
        rail(p, 0, w, d - 0.16, 2.42, wood);
      }
      for (let i = 0; i < count; i++) {
        const u = 0.22 + ((w - 0.44) * i) / (count - 1);
        post(p, u, d - 0.33, 0.34, h - 0.34, alpine ? 0.29 : 0.22, beam);
      }
      p.box(-0.135, 0, h - 0.22, w + 0.27, d + 0.13, 0.29, beam);
      p.box(-0.18, 0, h + 0.06, w + 0.36, d + 0.19, 0.11, trim);
      if (key === "prairie" || key === "villa") {
        p.box(-0.38, 0, h + 0.15, w + 0.76, d + 0.4, 0.16, roof);
        p.box(-0.13, 0, h + 0.31, w + 0.26, d + 0.16, 0.18, base);
        if (key === "villa")
          for (let j = 0; j < 9; j++)
            p.box((j * w) / 9, 0, h + 0.49, 0.067, d + 0.19, 0.063, roof);
      } else {
        const peak = h + (alpine ? 1.6 : main ? 1.16 : 0.79);
        const point = p.point,
          front = d + 0.19;
        for (const [a, c] of [
          [-0.19, w / 2],
          [w + 0.19, w / 2],
        ] as const)
          p.world(
            [
              point(a, h + 0.16, 0),
              point(c, peak, 0),
              point(c, peak, front),
              point(a, h + 0.16, front),
            ],
            shade(roof, a < 0 ? 0.87 : 1.13),
          );
        p.poly(
          [
            [-0.19, h + 0.16],
            [w / 2, peak],
            [w + 0.19, h + 0.16],
          ],
          beam,
          front,
        );
        p.poly(
          [
            [0.16, h + 0.25],
            [w / 2, peak - 0.16],
            [w - 0.16, h + 0.25],
          ],
          shade(base, 0.67),
          front + 0.01,
        );
        arch(p, w / 2, h + 0.31, 0.17, trim, front + 0.02);
      }
    },
  };
}

// Coach doors use the original multi-cell detail pose, including its tilt
// and damaged backing. A failed pair of jambs leaves a dark opening.
export function carriage(p: DetailPen, key: Style, damaged: boolean) {
  const [, trim, , wood] = finishes[key],
    w = p.w;
  p.rect(0.015, 0.03, w - 0.03, 2.08, shade(wood, 0.73), 0.09);
  for (const x of [0.04, w / 2 + 0.02]) {
    const width = w / 2 - 0.06;
    p.rect(x, 0.08, width, 1.91, damaged ? 0x755440 : wood, 0.098);
    for (let i = 0; i < 3; i++) {
      p.rect(
        x + 0.035 + (i * width) / 3,
        0.17,
        width / 3 - 0.062,
        1.02,
        shade(wood, 1.26),
        0.11,
      );
      p.rect(
        x + 0.035 + (i * width) / 3,
        1.37,
        width / 3 - 0.062,
        0.42,
        0x82979e,
        0.11,
      );
    }
    p.box(x, 0.125, 0.19, width, 0.045, 0.085, trim);
    p.box(x, 0.125, 1.24, width, 0.047, 0.081, trim);
    p.rect(x + width * 0.46, 0.76, 0.073, 0.26, gold, 0.17);
  }
  for (const x of [0, w - 0.09]) p.box(x, 0.12, 0, 0.09, 0.1, 2.12, trim);
  if (!damaged) p.box(0, 0.13, 2.08, w, 0.39, 0.14, trim);
}
