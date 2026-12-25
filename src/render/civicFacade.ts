import { entranceDamage } from './entryWear';
import { synagogueBay, synagogueEntry } from "./synagogue";
import { responseBay, postBadge } from "./responseFacade";
import type { Graphics } from "pixi.js";
import type { Building } from "../structure/types";
import { FLOOR_Z } from "../game/constants";
import type { WallSpan } from "./buildingSurfaces";
import { DetailPen } from "./facadeDetails";
import { civic, civicEntryMounted } from "./civicStyle";
import { address } from "./homeStyles";
import { shade } from "./palette";
import { depthKey } from "../world/iso";

const stone = 0xe6d4ad,
  sill = 0xbfa985,
  iron = 0x2b3839,
  brass = 0xd09c50;
const cream = 0xf7eccf,
  deep = 0x202b32;

function arch(
  p: DetailPen,
  radius: number,
  z: number,
  color: number,
  out: number,
) {
  const line: number[][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = (Math.PI * i) / 12;
    line.push([0.5 + radius * Math.cos(t), z + radius * 1.26 * Math.sin(t)]);
  }
  p.poly(line, color, out);
}

function windowBay(
  p: DetailPen,
  b: Building,
  i: number,
  f: number,
  front: boolean,
  glass: number,
) {
  const { windows, trim } = civic(b)!;
  const id = b.archetypeId;
  if (civic(b)?.bay?.(p, i, f, front, glass)) return;
  if (civic(b)?.station && responseBay(p, b, i, f, front, glass)) return;
  if (windows === "arch" && (!f || id === "branch-library" || civic(b)?.bay)) {
    // A deep stone reveal around a fanlight. The bottom edge meets the transom.
    p.rect(0.085, 0.39, 0.83, 1.05, stone);
    arch(p, 0.415, 1.44, stone, 0.06);
    arch(p, 0.345, 1.44, iron, 0.07);
    arch(p, 0.277, 1.44, glass, 0.08);
    for (let n = -1; n <= 1; n++) {
      const u = 0.5 + n * 0.204,
        z = 1.44 + (n ? 0.25 : 0.353);
      p.poly(
        [
          [0.48, 1.44],
          [u - 0.014, z],
          [u + 0.014, z],
          [0.52, 1.44],
        ],
        stone,
        0.09,
      );
    }
    p.box(0.435, 0.035, 1.87, 0.13, 0.093, 0.18, cream);
    p.rect(0.154, 0.43, 0.692, 1.04, iron);
    p.rect(0.205, 0.5, 0.59, 0.87, glass);
    p.rect(0.48, 0.46, 0.04, 0.94, sill);
    p.rect(0.195, 1.11, 0.61, 0.04, sill);
    p.box(0.1, 0, 0.33, 0.8, 0.13, 0.105, cream);
  } else if (windows === "ribbon") {
    const clinic = id === "neighborhood-clinic";
    p.rect(0, 0.53, 1, 1.31, trim);
    p.rect(0.035, 0.59, 0.93, 1.18, deep);
    p.rect(0.07, 0.63, 0.86, 1.08, glass);
    p.rect(0.075, 1.44, 0.85, 0.24, 0x9ab2af);
    p.rect(0.055, 1.4, 0.895, 0.045, cream);
    p.rect(0.475, 0.61, 0.046, 1.12, stone);
    if (clinic) p.rect(0.064, 0.63, 0.867, 0.53, 0xb5ccc8);
    p.box(0, 0, 1.8, 1, clinic ? 0.39 : 0.22, 0.085, trim);
    p.box(0, 0, 0.49, 1, 0.13, 0.08, cream);
    if (i % 3 === 0) p.box(0.005, 0, 0.12, 0.13, 0.225, 2.04, sill);
  } else if (windows === "pier") {
    p.rect(0.08, 0, 0.84, FLOOR_Z, trim);
    p.rect(0.19, 0.29, 0.61, 1.67, deep);
    p.rect(0.245, 0.38, 0.5, 1.5, glass);
    p.rect(0.47, 0.34, 0.028, 1.6, sill);
    p.rect(0.2, 1.58, 0.58, 0.055, stone);
    for (const u of [0.025, 0.83]) p.box(u, 0, 0, 0.14, 0.19, FLOOR_Z, stone);
    if (f === b.floors - 1 || !f)
      for (let j = 0; j < 3; j++)
        p.box(0.32 + j * 0.145, 0.05, 1.98, 0.065, 0.06, 0.28, brass);
  } else {
    const paired = id === "post-office" || id === "township-hall";
    p.rect(0.12, 0.38, 0.76, 1.44, cream);
    p.rect(0.18, 0.44, 0.64, 1.33, iron);
    p.rect(0.218, 0.5, 0.564, 1.22, glass);
    p.rect(0.19, 1.07, 0.61, 0.065, stone);
    p.rect(0.48, 0.45, 0.04, 1.33, paired ? cream : sill);
    p.box(0.065, 0, 0.315, 0.87, 0.152, 0.09, stone);
    p.box(0.075, 0, 1.8, 0.85, 0.14, 0.12, stone);
    if (paired)
      for (const u of [0.015, 0.874])
        p.box(u, 0, 0.44, 0.11, 0.065, 1.33, trim);
    if (front && f && id === "clock-hall")
      p.rect(0.19, 0.11, 0.62, 0.134, trim);
  }
}

function entrance(p: DetailPen, trim: number) {
  p.box(0.01, 0, 0.05, 0.98, 0.05, 1.97, deep);
  p.rect(0.1, 0.19, 0.8, 1.65, trim, 0.057);
  for (const u of [0.14, 0.52]) {
    p.rect(u, 0.43, 0.34, 1.18, 0x48616b, 0.072);
    p.rect(u, 1.42, 0.34, 0.16, 0x91adb1, 0.074);
    p.rect(u, 0.36, 0.34, 0.065, brass, 0.08);
    p.box(
      u + (0.3 - (u > 0.5 ? 0.29 : 0)),
      0.08,
      0.83,
      0.035,
      0.06,
      0.25,
      brass,
    );
  }
  p.rect(0.12, 1.71, 0.76, 0.14, 0xacbdb1, 0.076);
  for (const u of [0.01, 0.9]) p.box(u, 0.02, 0.03, 0.09, 0.19, 1.98, cream);
}

export function civicWall(
  g: Graphics,
  b: Building,
  s: WallSpan,
  alpha: number,
) {
  const style = civic(b);
  if (!style || s.visual !== "intact") return false;
  const id = b.archetypeId,
    front = s.dir === "south",
    cs = b.cellSize,
    f = s.floor;
  const clock = b.facadeDetails.find(
    (d) => d.kind === "clock-face" && d.side === s.dir && d.floor === f,
  );
  const first = front ? s.gx0 : s.gy0,
    last = front ? s.gx1 : s.gy1;
  for (let i = first; i <= last; i++) {
    const gx = front ? i : s.gx0,
      gy = front ? s.gy0 : i;
    const c = b.grid[f]![gx]![gy]!;
    if (c.state !== "intact" || c.cladding?.hp === 0 || !c.exterior[s.dir])
      continue;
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
    if (id.startsWith("synagogue-")) {
      synagogueBay(p, b, i, f, front, front && c.doorS);
      continue;
    }
    const roll = address(b, 71 + f * 197 + gx * 17 + gy);
    const glass = roll < 0.16 ? 0x917b55 : roll < 0.58 ? 0x476270 : 0x374955;
    if (style.storefront?.(p, i, f, front, glass)) continue;
    const tower = (id === "city-hall" || id === "clock-hall") && f >= 2;
    if (!f) {
      p.rect(0, 0, 1, 0.29, 0x716758);
      p.box(0, 0, 0.2, 1, 0.12, 0.095, sill);
    }
    if (
      clock &&
      i >= (front ? clock.gx : clock.gy) &&
      i < (front ? clock.gx : clock.gy) + clock.width
    ) {
      p.rect(0, 0, 1, FLOOR_Z, style.trim);
      for (const z of [0.03, 2.12]) p.box(0, 0, z, 1, 0.153, 0.105, stone);
    } else if (front && c.doorS) entrance(p, style.trim);
    else if (tower && f === 3) {
      p.rect(0.1, 0.25, 0.8, 1.78, stone);
      p.rect(0.18, 0.3, 0.64, 1.68, deep);
      for (let j = 0; j < 7; j++)
        p.box(0.2, 0, 0.38 + j * 0.215, 0.6, 0.12, 0.064, style.trim);
    } else if (id === "civic-records-tower" && !front && (i === 0 || i === 7)) {
      for (let k = 0; k < 3; k++)
        p.box(0.12 + 0.3 * k, 0, 0, 0.12, 0.16, FLOOR_Z, sill);
    } else windowBay(p, b, i, f, front, glass);
    if (style.windows !== "pier") {
      p.box(0, 0, 2.105, 1, 0.13, 0.08, sill);
      p.box(0, 0.017, 2.19, 1, 0.2, 0.153, stone);
      if (!f && id === "post-office") p.rect(0, 1.96, 1, 0.12, style.trim);
    }
    if (
      !front &&
      (i === 1 || i === b.d - 2) &&
      !tower &&
      style.windows !== "pier"
    ) {
      p.box(0.012, 0.14, 0, 0.074, 0.07, FLOOR_Z, shade(style.trim, 0.8));
      for (const z of [0.36, 1.88])
        p.box(0.002, 0.12, z, 0.094, 0.106, 0.045, brass);
    }
    const corner = front
      ? c.exterior.west || c.exterior.east
      : c.exterior.north || c.exterior.south;
    if (corner || tower || (id === "city-hall" && !(i % 2))) {
      const u = (front ? c.exterior.east : c.exterior.south) ? 0.86 : 0;
      p.box(u, 0, 0, 0.14, 0.17, 2.23, stone);
      for (let j = 0; j < (corner ? 5 : 1); j++)
        p.box(u, 0.14, 0.2 + j * 0.395, 0.14, 0.055, 0.104, sill);
    }
  }
  return true;
}

export function civicEntry(b: Building, maxFloor: number) {
  const style = civic(b);
  if (!style || !civicEntryMounted(b)) return;
  const id = b.archetypeId,
    cs = b.cellSize,
    x = b.x + style.start * cs,
    y = b.y + (b.d - (style.recess ?? 0)) * cs;
  if (id.startsWith("synagogue-"))
    return synagogueEntry(b, x, y, style.width * cs, maxFloor);
  const tall = id === "city-hall" && maxFloor >= 1 && civicEntryMounted(b, 1);
  const canopy = style.canopy ||
    id === "neighborhood-clinic" ||
    id === "school-classroom-wing" ||
    (style.station && !style.peak && style.station !== "tower");
  const h = tall ? 4.51 : canopy ? 2.78 : 2.48,
    w = cs * style.width;
  const projection = canopy ? 0.99 : style.peak ? 0.73 : 0.62;
  return {
    x: x - (id === "post-office" ? 0.84 : 0.24),
    y,
    w: w + (id === "post-office" ? 1.08 : 0.48),
    d: projection + 0.84,
    z0: 0,
    z1:
      h +
      (id === "neighborhood-clinic" || (style.station && !style.peak)
        ? 0.96
        : style.peak
          ? style.peak + 0.08
          : 0.1),
    depth: depthKey(b.x + b.w * cs + 0.18, y + 0.22, h),
    draw(g: Graphics, alpha: number) {
      const p = new DetailPen(
        g,
        (u, z, out = 0) => ({ x: x + u, y: y + out, z }),
        alpha,
        w,
      );
      const color = b.fasciaColor ?? style.trim;
      if (style.storefront) {
        p.box(0, 0, 1.91, w, 0.69, 0.65, color);
        p.label(style.label, 2.01, 0.43, cream, 0.71, 1);
        return;
      }
      if (!canopy) {
        for (let j = 0; j < 4; j++) {
          const k = j * 0.055;
          p.box(
            -0.13 + k,
            0,
            j * 0.077,
            w + 0.26 - 2 * k,
            projection + 0.76 - j * 0.23,
            0.083,
            j % 2 ? 0xc3b59d : 0xb6a992,
          );
        }
        for (const u of [0.04, w - 0.13]) {
          for (const out of [projection + 0.05, projection + 0.64])
            p.box(u, out, 0.06, 0.049, 0.048, 0.68, iron);
          p.world(
            [
              p.point(u, 0.93, projection),
              p.point(u, 0.68, projection + 0.72),
              p.point(u, 0.73, projection + 0.72),
              p.point(u, 0.98, projection),
            ],
            brass,
          );
        }
      } else {
        p.box(-0.1, 0, 0, w + 0.2, projection + 0.17, 0.065, sill);
        p.box(0.02, projection - 0.14, 0.06, 0.32, 0.28, 0.6, 0x636c63);
        p.box(w - 0.32, projection - 0.14, 0.06, 0.32, 0.28, 0.6, 0x636c63);
      }
      const z = canopy ? 0.07 : 0.315;
      p.world(
        [
          p.point(0.04, z, 0),
          p.point(w - 0.04, z, 0),
          p.point(w - 0.21, z, projection * 0.85),
          p.point(0.1, z, projection * 0.92),
        ],
        0x786e60,
      );
      // Glazed vestibule behind the columns, mounted on the original
      // entry run. The canopy and stair use the same support test.
      const door = Math.min(1.76, w - 0.72);
      const left = (w - door) / 2;
      p.box(left - 0.09, 0.025, z, door + 0.18, 0.165, 1.72, deep);
      for (let j = 0; j < 2; j++) {
        const u = left + (j * door) / 2;
        p.rect(u, z + 0.06, door / 2 - 0.024, 1.57, color, 0.2);
        p.rect(u + 0.054, z + 0.22, door / 2 - 0.132, 1.33, 0x577580, 0.215);
        p.rect(u + 0.054, z + 1.21, door / 2 - 0.132, 0.21, 0x95afb2, 0.216);
        p.rect(u + 0.035, z + 0.2, door / 2 - 0.09, 0.06, brass, 0.219);
        p.box(
          u + (j ? 0.08 : door / 2 - 0.14),
          0.22,
          z + 0.54,
          0.035,
          0.05,
          0.41,
          brass,
        );
      }
      entranceDamage(p,b,style.start,b.d - 1 - (style.recess ?? 0),
        projection + (canopy ? .17 : .76), canopy ? .065 : .083, {left,width:door,base:z});
      p.box(-0.12, 0, h - 0.42, w + 0.24, projection + 0.16, 0.35, color);
      const columns = tall || (style.bay && style.peak && style.width >= 5)
        ? [0.21, 1.21, w - 1.21, w - 0.21]
        : [0.18, w - 0.18];
      for (const u of columns) {
        const col = canopy ? color : cream;
        const out = projection - 0.19;
        p.box(u - 0.17, out - 0.15, 0.29, 0.34, 0.35, 0.26, sill);
        p.box(u - 0.1, out - 0.1, 0.54, 0.2, 0.23, h - 1.05, col);
        p.rect(
          u - 0.06,
          0.57,
          0.044,
          h - 1.12,
          canopy ? 0x315663 : stone,
          out + 0.14,
        );
        for (let k = 0; k < 2; k++)
          p.box(
            u - 0.13 - 0.04 * k,
            out - 0.13 - 0.04 * k,
            h - 0.57 + 0.075 * k,
            0.26 + 0.08 * k,
            0.28 + 0.08 * k,
            0.08,
            col,
          );
      }
      const lip = projection + 0.15;
      p.box(
        -0.18,
        0,
        h - 0.08,
        w + 0.36,
        lip + 0.11,
        0.135,
        style.peak ? stone : shade(color, 1.31),
      );
      if (!style.peak) {
        for (let j = 0; j <= style.width * 2; j++)
          p.box(
            (j * w) / (style.width * 2),
            0.035,
            h + 0.055,
            0.026,
            lip,
            0.041,
            color,
          );
        p.box(-0.18, lip + 0.06, h + 0.022, w + 0.36, 0.05, 0.06, brass);
      }
      p.rect(-0.09, h - 0.46, w + 0.18, 0.39, color, lip + 0.025);
      p.label(
        b.lotId === "vp.archive" ? "MUSEO" : style.label,
        h - 0.4,
        0.26,
        cream,
        lip + 0.04,
        1,
      );
      if (style.peak && (id !== "city-hall" || tall)) {
        const peak = h + style.peak;
        p.poly(
          [
            [-0.16, h],
            [w + 0.16, h],
            [w / 2, peak],
          ],
          cream,
          lip + 0.015,
        );
        p.poly(
          [
            [0.2, h + 0.1],
            [w - 0.2, h + 0.1],
            [w / 2, peak - 0.1],
          ],
          sill,
          lip + 0.03,
        );
        for (const edge of [-0.24, w + 0.24]) {
          p.world(
            [
              p.point(edge, h, 0),
              p.point(w / 2, peak, 0),
              p.point(w / 2, peak, lip + 0.1),
              p.point(edge, h, lip + 0.1),
            ],
            edge < 0 ? shade(color, 0.75) : color,
          );
          p.world(
            [
              p.point(edge, h, lip + 0.1),
              p.point(w / 2, peak, lip + 0.1),
              p.point(w / 2, peak + 0.072, lip + 0.1),
              p.point(edge, h + 0.072, lip + 0.1),
            ],
            cream,
          );
        }
        // Relief in the pediment, an open book over the library entrance.
        if (id === "branch-library" || style.bay) {
          for (const k of [-1, 1])
            p.poly(
              [
                [w / 2, h + 0.18],
                [w / 2 + 0.38 * k, h + 0.255],
                [w / 2 + 0.38 * k, h + 0.46],
                [w / 2, h + 0.39],
              ],
              cream,
              lip + 0.046,
            );
        } else
          for (let j = 0; j < 2; j++) {
            const r = 0.202 - j * 0.057;
            p.poly(
              Array.from({ length: 12 }, (_, k) => [
                w / 2 + Math.cos((k * Math.PI) / 6) * r,
                h + 0.36 + Math.sin((k * Math.PI) / 6) * r,
              ]),
              j ? brass : color,
              lip + 0.045 + j * 0.018,
            );
          }
      }
      if (id === "neighborhood-clinic") {
        p.box(0.05, projection - 0.14, h, 0.89, 0.19, 0.96, color);
        p.rect(0.19, h + 0.36, 0.62, 0.21, cream, projection + 0.07);
        p.rect(0.395, h + 0.15, 0.21, 0.64, cream, projection + 0.073);
      }
      if (style.station && !style.peak) postBadge(p, color, h + 0.03);
      if (id === "post-office") {
        p.box(-0.81, 0.51, 0.01, 0.5, 0.47, 0.76, color);
        p.box(-0.83, 0.48, 0.77, 0.54, 0.52, 0.19, 0x406192);
        p.rect(-0.76, 0.775, 0.41, 0.072, deep, 1.01);
        p.rect(-0.74, 0.46, 0.38, 0.18, cream, 0.99);
      }
    },
  };
}
