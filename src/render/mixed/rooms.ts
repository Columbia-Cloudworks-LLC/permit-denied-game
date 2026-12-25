import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import type { DebugView } from "../../debug/view";
import { DETAILED_FLOORS } from "../../structure/coreCollapse";
import { floorIndex } from "../../structure/floorIndex";
import { planInteriors, fixtureSupported, roofCoversCell } from "../../structure/interior";
import { roomAt } from "../../structure/construction";
import type { Building, Cell, InteriorFixture, FloorFinish } from "../../structure/types";
import { depthKey } from "../../world/iso";
import { drawTopCap, drawIsoBox } from "../drawIso";
import { DetailPen as Pen } from "../facadeDetails";
import { drawInteriorFixture, type InteriorCmd, type LocalFade } from "../interiorDraw";
import { homeFixture, roomSurface, lining as homeLining } from "../homeInterior";
import { address } from "../homeStyles";
import { shade } from "../palette";
import {
  bakery,
  corner,
  shop,
  brew,
  tap,
  hotel,
  lofts,
  market,
  river,
  iron,
  shadow,
  copper,
  brass,
  slate,
  oak,
  ivory,
  has,
  openBay,
  style,
} from "./style";
import { fitout } from "./fitout";

export function floor(
  g: Graphics,
  b: Building,
  gx: number,
  gy: number,
  f: number,
  z: number,
  a: number,
  finish: FloorFinish,
) {
  const id = b.archetypeId,
    cs = b.cellSize,
    x = b.x + gx * cs,
    y = b.y + gy * cs;
  const cap = (u: number, v: number, w: number, d: number, c: number, alpha = 1) =>
    drawTopCap(g, x + u * cs, y + v * cs, w * cs, d * cs, z, c, a * alpha);
  const lodging = id === hotel,
    timber = id === river || id === tap || (id === brew && gx < 3) || (f && finish === "plank");
  if (lodging) {
    const hall = gy === 4 || gy === 5,
      runner = (!f && gx >= 5 && gx <= 6 && gy >= 5) || (f && hall);
    cap(0, 0, 1, 1, runner ? 0x943929 : f ? 0x668283 : 0xf4e4c4);
    if (runner) {
      if (f) cap(0, gy === 4 ? 0.12 : 0.82, 1, 0.056, brass);
      else cap(gx === 5 ? 0.094 : 0.86, 0, 0.057, 1, brass);
    } else if (!f) {
      cap(0, 0, 0.96, 0.96, (gx + gy) % 2 ? 0xc6ac8c : 0xe3d2ab);
      cap(0, 0, 0.136, 0.136, iron);
    }
  } else if (!f && id === corner) {
    // Glazed quarry tiles around the old lunch counter.
    cap(0, 0, 1, 1, 0x958d7d);
    for (const u of [0, 0.5])
      for (const v of [0, 0.5]) cap(u, v, 0.483, 0.483, u === v ? 0xe0ceaf : 0xa46043);
  } else if (!f && id === shop && style(b).sign === "BOOKS") {
    cap(0, 0, 1, 1, oak);
    roomSurface(g, "plank", x, y, cs, z, a);
  } else if (timber) {
    cap(0, 0, 1, 1, shade(oak, 0.91 + 0.14 * address(b, gx + gy * 31 + f)));
    roomSurface(g, "plank", x, y, cs, z, a);
  } else if (id === brew || (id === market && gy === 0) || (id === lofts && !f)) {
    cap(0, 0, 0.975, 0.982, 0x939791);
    if ((id === brew && gx === 5) || (id === lofts && gy === 1)) {
      cap(0.34, 0, 0.22, 1, iron);
      for (let j = 0; j < 6; j++) cap(0.34, j / 6, 0.22, 0.071, 0x909c9a);
    }
  } else roomSurface(g, !f && id === bakery ? "linoleum" : finish, x, y, cs, z, a);
  if (!gx) cap(0, 0, 0.26, 1, iron, 0.24);
  if (!gy) cap(0, 0, 1, 0.26, iron, 0.24);
}
export function lining(g: Graphics, b: Building, c: Cell, a: number) {
  const id = b.archetypeId;
  if (c.floor && id !== hotel && id !== lofts) return homeLining(g, b, c, a);
  if (c.state !== "intact") return;
  const n = c.exterior.north,
    s = b.cellSize,
    i = n ? c.gx : c.gy;
  const p = new Pen(
    g,
    (u, h, d = 0) => ({
      x: b.x + c.gx * s + (n ? u * s : d + 0.16),
      y: b.y + c.gy * s + (n ? d + 0.16 : u * s),
      z: c.floor * H + h,
    }),
    a,
    1,
  );
  const pub = id === brew || id === tap,
    mill = id === lofts;
  const paint = style(b).paint;
  p.rect(0, 0.22, 1, 2.12, pub || mill ? 0xa76442 : 0xe0d4be);
  p.rect(0, 0.24, 1, 0.71, pub ? 0x6d4431 : paint);
  p.rect(0, 0.94, 1, 0.069, brass);
  p.rect(0, 2.088, 1, 0.235, pub || id === river ? 0x683a26 : slate);
  p.box(0.01, 0.012, 0.21, 0.077, 0.113, 2.12, mill ? iron : oak);
  if (n && pub && i < 3) {
    p.rect(0.103, 1.041, 0.86, 0.954, iron);
    for (let j = 0; j < 2; j++) {
      const z = j * 0.434 + 1.03;
      p.box(0.102, 0.048, z, 0.883, 0.13, 0.071, oak);
      for (let k = 0; k < 5; k++) {
        const x = 0.159 + k * 0.157;
        p.rect(x + 0.024, z + 0.17, 0.052, 0.194, brass, 0.096);
        p.rect(x, z + 0.082, 0.108, 0.194, k % 2 ? 0x7f944b : 0xc97428, 0.112);
        p.rect(x, z + 0.135, 0.101, 0.062, ivory, 0.117);
      }
    }
  } else if (n && id === corner && !c.floor && i < 3) {
    p.box(0.02, 0.01, 0.25, 0.96, 0.19, 1.886, slate);
    p.rect(0.072, 0.398, 0.856, 1.489, shadow, 0.209);
    for (let k = 0; k < 4; k++) {
      const h = 0.421 + k * 0.35;
      p.rect(0.081, h, 0.846, 0.042, ivory, 0.22);
      for (let j = 0; j < 4; j++) {
        const u = 0.12 + j * 0.202;
        const color = [copper, brass, 0xb85730, ivory][(i + k) % 4];
        p.rect(u, h + 0.043, 0.136, 0.192, color, 0.234);
        p.rect(u + 0.028, h + 0.212, 0.075, 0.077, color, 0.235);
      }
    }
    p.rect(0.073, 1.912, 0.854, 0.145, ivory, 0.221);
    p.rect(0.867, 0.967, 0.047, 0.443, ivory, 0.242);
    p.plane(p.point, 1, 0.21).poly(
      [
        [0.067, 0.72],
        [0.925, 1.07],
        [0.925, 1.834],
        [0.067, 1.834],
      ],
      0xc0f2fc,
      0.25,
    );
  } else if (n && mill) {
    p.box(0.29, 0.057, 0.28, 0.123, 0.134, 1.87, slate);
    p.box(0.07, 0.041, 1.688, 0.93, 0.101, 0.089, brass);
    p.box(0.226, 0.088, 1.21, 0.227, 0.102, 0.265, 0xccc4a1);
  } else if (!c.floor && i === 1 && !n) {
    p.rect(0.103, 0.245, 0.838, 1.784, iron);
    p.rect(0.183, 0.32, 0.676, 1.612, paint, 0.072);
    p.rect(0.262, 1.22, 0.49, 0.47, 0x7b999e, 0.08);
    p.rect(0.65, 0.91, 0.121, 0.04, brass, 0.089);
  } else if ((id === market && n) || (!n && id === bakery)) {
    p.rect(0.111, 0.39, 0.82, 1.52, iron);
    for (let j = 0; j < 3; j++) {
      const z = j * 0.431 + 0.483;
      p.rect(0.12, z, 0.8, 0.061, ivory, 0.068);
      for (let k = 0; k < 4; k++)
        p.rect(
          0.161 + k * 0.185,
          z + 0.07,
          0.144,
          0.22 + (k % 2) * 0.091,
          id === bakery ? 0xefaa5c : [0xb45235, 0x8eab75, 0xf7efca][(k + j) % 3],
          0.076,
        );
    }
  } else {
    p.rect(0.144, 1.013, 0.707, 0.965, iron);
    p.rect(0.191, 1.063, 0.61, 0.84, 0x83a3ae, 0.066);
    p.rect(0.466, 1.048, 0.051, 0.89, ivory, 0.088);
    p.rect(0.168, 1.46, 0.66, 0.047, ivory, 0.09);
  }
}
export function fixture(g: Graphics, b: Building, f: InteriorFixture, z: number, a: number) {
  if (!has(b)) return false;
  if (f.broken) return true;
  if (fitout(g, b, f, z, a)) return true;
  return homeFixture(g, b, f, z, a);
}

const plans = new WeakMap<Building, Map<number, InteriorFixture[]>>();
function levelPlan(b: Building, f: number) {
  let floors = plans.get(b);
  if (!floors) plans.set(b, (floors = new Map()));
  let plan = floors.get(f);
  if (!plan) floors.set(f, (plan = planInteriors(b, f, f + 1)));
  return plan;
}
// Keep the existing three simulated storeys. Upper cutaways use the actual
// room plan and only draw while their physical host tiles are still present.
export function sections(b: Building, view: DebugView, fade: LocalFade, reveal: boolean) {
  const commands: InteriorCmd[] = [],
    s = b.cellSize,
    idx = floorIndex(b),
    id = b.archetypeId;
  if (b.fullyDown) return commands;
  const max = Math.min(view.maxFloor, b.floors - 1);
  for (let f = 0; f <= max; f++) {
    const open = b.cells.some(
      (c) => c.floor === f && (c.state === "gone" || c.state === "falling" || c.state === "breached" || openBay(c)),
    );
    if (!open && !(reveal && f === max)) continue;
    const exposed = f >= DETAILED_FLOORS;
    for (const t of idx.byFloor[f]) {
      if (t.state !== "intact") continue;
      const { gx, gy } = t,
        x = b.x + gx * s,
        y = b.y + gy * s,
        z = f * H;
      const lift = id === hotel && gy === 4 && (gx === 7 || gx === 8);
      const post =
        !f &&
        ((id === hotel && (gx === 3 || gx === 8) && (gy === 3 || gy === 6)) ||
          (id === brew && gx === 3 && (gy === 2 || gy === 5)) ||
          (id === river && gx === 2 && gy === 2));
      const column = post && (idx.at(f + 1, gx, gy)?.state === "intact" || roofCoversCell(b, gx, gy, f));
      if (!exposed && !column && !lift) continue;
      const alpha = fade("bay:" + f + ":" + gx + ":" + gy, x, y, s, s, z, z + H);
      if (exposed && view.floors)
        commands.push({
          kind: "floor",
          floor: f,
          paintAlpha: alpha,
          depth: depthKey(x, y, z + 0.23),
          run(g) {
            drawIsoBox(g, x, y, s + 0.012, s + 0.012, z, 0.23, 0xae9174, 0x584539, 0x78604e, alpha);
            floor(g, b, gx, gy, f, z + 0.23, alpha, roomAt(b, gx, gy, f)?.finish ?? "plank");
          },
        });
      if (view.walls && (lift || column))
        commands.push({
          kind: "stub",
          floor: f,
          paintAlpha: alpha,
          depth: depthKey(x + s * 0.46, y + s * 0.46, z + 0.61),
          run(g) {
            const p = new Pen(g, (u, h, v = 0) => ({ x: x + u * s, y: y + v * s, z: z + h }), alpha, 1);
            if (lift) {
              p.box(0.01, 0, 0.223, 0.99, 0.744, 2.125, slate);
              p.rect(0.081, 0.25, 0.847, 1.924, brass, 0.749);
              for (const u of [0.127, 0.514]) p.rect(u, 0.26, 0.361, 1.82, iron, 0.752);
              p.rect(0.393, 2.151, 0.207, 0.102, ivory, 0.768);
            } else {
              p.box(0.31, 0.31, 0.23, 0.38, 0.38, 0.39, iron);
              p.box(0.368, 0.368, 0.62, 0.264, 0.264, 1.459, id === hotel ? ivory : oak);
              if (id === hotel) {
                for (const u of [0.397, 0.462, 0.527]) p.rect(u, 0.688, 0.024, 1.277, 0xb69b73, 0.635);
                p.box(0.337, 0.337, 1.987, 0.326, 0.326, 0.09, brass);
              }
              p.box(0.287, 0.287, 2.048, 0.42, 0.42, 0.16, brass);
              p.box(0, 0.31, 2.209, 1, 0.38, 0.131, iron);
            }
          },
        });
    }
    if (exposed)
      for (const q of levelPlan(b, f)) {
        const partition = q.kind === "partition";
        if (
          !(partition ? view.walls : view.contents) ||
          !fixtureSupported(b, q) ||
          q.support.some((k) => idx.at(f, k.gx, k.gy)?.state !== "intact")
        )
          continue;
        const depth = Math.max(
          ...q.support.map((k) => depthKey(b.x + k.gx * s, b.y + k.gy * s, f * H + 0.6)),
        );
        const alpha = fade("room:" + f + ":" + q.id, q.x, q.y, q.w, q.d, f * H, f * H + q.h);
        commands.push({
          kind: partition ? "partition" : "fixture",
          floor: f,
          depth,
          paintAlpha: alpha,
          run: (g) => drawInteriorFixture(g, b, q, alpha, true),
        });
      }
  }
  return commands;
}
