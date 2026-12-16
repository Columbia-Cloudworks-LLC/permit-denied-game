import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { displacedRoofVerts, roofCoverage } from "../../structure/roof";
import { rooftopCells } from "../../structure/rooftop";
import type { Building, RoofSection } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { address } from "../homeStyles";
import { shade } from "../palette";
import { daylight } from "../lighting";
import {
  bakery,
  brew,
  corner,
  tap,
  hotel,
  lofts,
  market,
  river,
  shop,
  iron,
  shadow,
  brass,
  slate,
  copper,
  terra,
  leaf,
  oak,
  ivory,
  has,
  style,
} from "./style";

function cylinder(p: Pen, detail: boolean, snow: boolean, lantern: boolean) {
  const n = detail ? 16 : 8;
  const point = (i: number, z: number, r = 0.46) =>
    p.point(0.5 + r * Math.cos((i * 2 * Math.PI) / n), z, 0.5 + r * Math.sin((i * 2 * Math.PI) / n));
  const base = lantern ? 0.067 : 0.84,
    top = lantern ? 0.93 : 2.09;
  if (!lantern) {
    for (const x of [0.2, 0.73]) for (const y of [0.19, 0.72]) p.box(x, y, 0, 0.069, 0.068, 0.83, iron);
    p.poly(
      [
        [0.2, 0.04],
        [0.27, 0.04],
        [0.81, 0.85],
        [0.74, 0.85],
      ],
      iron,
      0.75,
    );
    p.poly(
      [
        [0.74, 0.04],
        [0.81, 0.04],
        [0.27, 0.85],
        [0.2, 0.85],
      ],
      iron,
      0.75,
    );
    p.box(0.043, 0.041, 0.81, 0.914, 0.92, 0.095, slate);
  }
  for (let i = -n / 8; i < (n * 3) / 8; i++) {
    const color = lantern ? copper : oak;
    p.world(
      [point(i, base), point(i + 1, base), point(i + 1, top), point(i, top)],
      shade(color, 0.99 - ((i + n / 8) * 0.75) / n + (i % 2) * 0.058),
    );
    if (detail) {
      if (lantern)
        p.world(
          [
            point(i + 0.18, 0.3, 0.47),
            point(i + 0.8, 0.3, 0.47),
            point(i + 0.8, 0.78, 0.47),
            point(i + 0.18, 0.78, 0.47),
          ],
          iron,
        );
      for (const z of [base + 0.1, top - 0.14])
        p.world(
          [
            point(i, z, 0.469),
            point(i + 1, z, 0.469),
            point(i + 1, z + 0.043, 0.469),
            point(i, z + 0.043, 0.469),
          ],
          lantern ? brass : iron,
        );
    }
  }
  const peak = top + (lantern ? 0.91 : 0.42);
  for (let i = 0; i < n; i++)
    p.world(
      [point(i, top, 0.527), point(i + 1, top, 0.527), point(0, peak, 0)],
      shade(
        snow ? 0xe4ebe7 : lantern ? copper : slate,
        0.9 + 0.24 * Math.cos(((i + 0.5) * 2 * Math.PI) / n),
      ),
    );
  p.box(0.458, 0.463, peak - 0.04, 0.083, 0.082, lantern ? 0.33 : 0.112, lantern ? brass : iron);
}
function stack(p: Pen, h: number, snow: boolean, detail: boolean) {
  p.box(0.12, 0.11, 0, 0.78, 0.78, 0.16, iron);
  p.box(0.22, 0.21, 0.11, 0.56, 0.56, h, terra);
  if (detail) for (let i = 0.17; i < h; i += 0.212) p.rect(0.22, i, 0.56, 0.016, 0xc37a59, 0.771);
  p.box(0.185, 0.177, h - 0.22, 0.63, 0.63, 0.1, 0x854131);
  p.box(0.14, 0.14, h, 0.72, 0.72, 0.14, snow ? ivory : 0xd5b18a);
  p.box(0.265, 0.265, h + 0.143, 0.47, 0.47, 0.021, shadow);
}
function monitor(p: Pen, detail: boolean) {
  const a = p.point;
  p.box(0.054, 0.042, 0, 0.89, 0.921, 0.19, iron);
  p.world([a(0.06, 0.16, 0.05), a(0.06, 0.16, 0.96), a(0.06, 0.62, 0.49)], slate);
  p.world([a(0.94, 0.16, 0.05), a(0.94, 0.16, 0.96), a(0.94, 0.62, 0.49)], slate);
  for (const y of [0.04, 0.97]) {
    p.world(
      [a(0.052, 0.16, y), a(0.945, 0.16, y), a(0.945, 0.62, 0.49), a(0.052, 0.62, 0.49)],
      y < 0.5 ? 0xa7bbc2 : 0x5492a0,
    );
    if (detail)
      for (const x of [0.053, 0.48, 0.904])
        p.world([a(x, 0.16, y), a(x + 0.039, 0.16, y), a(x + 0.039, 0.63, 0.49), a(x, 0.63, 0.49)], iron);
  }
  p.box(0.018, 0.437, 0.6, 0.947, 0.09, 0.066, slate);
}
function terrace(p: Pen, x: number, y: number) {
  for (let j = 0; j < 5; j++) p.box(0, j * 0.2, 0, 1, 0.192, 0.071, 0xb18c67);
  if (y === 5 && x === 5) {
    p.box(0.44, 0.45, 0.05, 0.08, 0.08, 0.57, iron);
    p.box(0.18, 0.23, 0.62, 0.64, 0.55, 0.057, ivory);
    for (const u of [0.04, 0.78]) p.box(u, 0.34, 0.08, 0.18, 0.32, 0.28, copper);
  } else if (y === 5) {
    p.box(0.06, 0.4, 0.071, 0.86, 0.33, 0.246, terra);
    for (let i = 0; i < 5; i++)
      p.box(0.095 + 0.156 * i, 0.38, 0.32, 0.154, 0.32, 0.2 + 0.065 * (i % 3), i % 2 ? leaf : 0x475c32);
  }
}
function parapet(
  p: Pen,
  b: Building,
  i: number,
  f: number,
  front: boolean,
  snow: boolean,
  detail: boolean,
) {
  const { brick, paint, trim, sign } = style(b),
    id = b.archetypeId;
  const hotelTop = id === hotel && f === 7,
    deco = hotelTop || id === tap;
  const nearEnd = Math.min(i, (front ? b.w : b.d) - 1 - i);
  let h = 0.305;
  if (front) {
    if (id === brew) h = i < 3 ? 0.24 : ([0.48, 0.92, 1.42, 0.92, 0.48][i - 3] ?? h);
    if (id === bakery) h = [0.57, 0.43, 0.93, 0.93, 0.43, 0.57][i] ?? h;
    if (id === river) h = [0.67, 0.43, 1.11, 0.43, 0.67][i] ?? h;
    if (id === shop) h = sign === "MART" ? 0.29 : nearEnd ? 0.75 : 0.41;
    if (id === lofts) h = i % 3 === 0 ? 0.63 : 0.23;
    if (id === market) h = nearEnd === 1 ? 0.78 : 0.435;
  }
  if (id === tap) h = front && i >= 1 && i < 4 ? 1.084 : nearEnd === 0 ? 0.83 : 0.44;
  if (hotelTop) h = front ? ([0.8, 1.5, 2.08, 2.08, 1.5, 0.8][i - 3] ?? h) : 0.97;
  const color = deco ? paint : brick;
  p.box(-0.003, -0.17, -0.179, 1.006, 0.24, h + 0.18, color);
  p.box(-0.015, -0.213, h, 1.03, 0.361, 0.086, snow ? 0xe1ece9 : deco ? brass : trim);
  p.box(-0.005, -0.053, -0.13, 1.01, 0.258, 0.133, deco ? brass : trim);
  if (!detail) return;
  if (hotelTop) {
    p.box(0.354, 0.09, -0.016, 0.28, 0.117, h + 0.22, trim);
    p.rect(0.467, 0.15, 0.051, h - 0.19, brass, 0.216);
  } else if (id === tap) {
    p.rect(0, 0.156, 1, 0.074, brass, 0.092);
    if (front && i >= 1 && i < 4) p.label("TAP"[i - 1], 0.325, 0.62, ivory, 0.104, 0.98);
  } else {
    if (front) for (const u of [0.081, 0.419, 0.757]) p.box(u, 0.032, -0.256, 0.117, 0.108, 0.181, trim);
    if (front && h > 0.64) {
      p.rect(0.085, 0.107, 0.83, h - 0.218, trim, 0.082);
      p.rect(0.123, 0.149, 0.754, h - 0.3, paint, 0.095);
      if (id === brew && i === 5) p.label("1894", 0.56, 0.278, ivory, 0.117);
      if (id === river) p.label("1872", 0.41, 0.237, ivory, 0.111);
    }
  }
}
// Every membrane square, projection and piece of coping shares the pose of
// one roof section. No separate roof mesh remains when a section drops.
export function panel(
  g: Graphics,
  b: Building,
  r: RoofSection,
  alpha: number,
  snow: boolean,
  detail: boolean,
) {
  if (!has(b) || r.state === "gone") return false;
  const id = b.archetypeId,
    cs = b.cellSize,
    f = r.floor,
    { gx: x, gy: y } = roofCoverage(r)[0];
  const u0 = b.x + x * cs,
    v0 = b.y + y * cs,
    z = (f + 1) * H;
  const p = new Pen(
    g,
    (u, h, v = 0) => {
      const pt = { x: u0 + u * cs, y: v0 + v * cs, z: z + h };
      return r.state === "intact" && !r.sag ? pt : displacedRoofVerts(r, [pt])[0];
    },
    alpha,
    1,
  );
  const dx = id === hotel ? (f === 7 ? 3 : f ? 2 : 0) : id === brew && f ? 3 : 0;
  const dy = id === hotel ? (f === 7 ? 2 : f ? 1 : 0) : 0;
  const right = id === brew ? (f ? 8 : 3) : b.w - dx,
    end = b.d - dy;
  const seed = address(b, x + 89 * y + 211 * f);
  const roof = snow
    ? 0xe1e8e5
    : id === hotel
      ? 0x938673
      : id === river || id === brew
        ? 0x8e7660
        : id === lofts
          ? 0x525963
          : id === corner
            ? 0x948267
            : 0x625e57;
  const tone = shade(roof, 0.959 + 0.075 * seed);
  p.box(-0.003, -0.003, -0.154, 1.006, 1.006, 0.156, tone);
  if (detail) {
    const top = (u: number, v: number, w: number, d: number, c: number) =>
      p.world(
        [
          p.point(u, 0.004, v),
          p.point(u + w, 0.004, v),
          p.point(u + w, 0.004, v + d),
          p.point(u, 0.004, v + d),
        ],
        c,
      );
    if (x % 2 === 0) top(0.024, 0, 0.028, 1, shade(tone, 0.74));
    if (!snow && seed < 0.096) {
      top(0.12, 0.21, 0.764, 0.591, shade(tone, 0.68));
      top(0.15, 0.24, 0.704, 0.52, shade(tone, 0.85));
    }
    if (y === end - 1) top(0, 0.761, 1, 0.198, shade(tone, 0.63));
    if (x === dx) top(0.097, 0, 0.046, 1, shade(tone, 0.65));
    if (r.sag || r.state !== "intact")
      for (const u of [0.142, 0.78]) p.box(u, 0, -0.251, 0.087, 1, 0.14, oak);
  }
  if (y === dy) p.box(0, 0, 0, 1, 0.093, 0.264, style(b).trim);
  if (x === dx) p.box(0, 0, 0, 0.094, 1, 0.264, style(b).trim);
  const occupied = b.rooftop.some(
    (k) => k.floor === f && rooftopCells(k).some((c) => c.gx === x && c.gy === y),
  );
  if (!occupied) {
    const tank = id === lofts && x === 5 && y === 4,
      chimney =
        (id === brew && x === 6 && y === 1) ||
        (id === bakery && x === 1 && y === 2) ||
        (id === river && x === 3 && y === 1);
    if (detail && (tank || chimney)) {
      const sun = daylight(),
        u = Math.max(-0.27, Math.min(0.27, sun.dx)),
        v = Math.max(-0.27, Math.min(0.27, sun.dy));
      p.plane(p.point, 1, 0.26).world(
        [
          p.point(0.24, 0.01, 0.24),
          p.point(0.76, 0.01, 0.24),
          p.point(0.73 + u, 0.01, 0.73 + v),
          p.point(0.27 + u, 0.01, 0.73 + v),
        ],
        iron,
      );
    }
    if (tank) cylinder(p, detail, snow, false);
    if (chimney) stack(p, id === brew ? 3.07 : 1.64, snow, detail);
    if (detail && id === tap && x === 2 && y === 1) {
      p.box(0.06, 0.18, 0, 0.88, 0.66, 0.161, slate);
      p.box(0.16, 0.29, 0.16, 0.684, 0.452, 0.34, 0xb3b9ac);
      for (let j = 0; j < 4; j++) p.rect(0.21, 0.217 + 0.069 * j, 0.581, 0.037, iron, 0.746);
    }
    if (detail && id === bakery && x >= 2 && x <= 4 && y === 5) {
      for (let j = 0; j < 5; j++) p.box(0, 0.09 + j * 0.156, 0.011, 1, 0.141, 0.076, oak);
      if (x === 3) {
        p.box(0.472, 0.37, 0.081, 0.07, 0.078, 0.36, slate);
        p.box(0.146, 0.131, 0.44, 0.711, 0.533, 0.085, ivory);
      } else
        for (let k = 0; k < 3; k++) {
          p.box(0.09 + 0.291 * k, 0.213, 0.082, 0.257, 0.343, 0.289, terra);
          p.box(0.068 + 0.28 * k, 0.19, 0.371, 0.274, 0.39, 0.18 + 0.143 * k, leaf);
        }
    }
    if (id === hotel && f === 7 && x >= 5 && x <= 6 && y === 5) {
      p.box(0, 0.19, 0, 1, 0.741, 1.73, copper);
      p.box(0, 0.293, 1.73, 1, 0.461, 0.29, brass);
      p.box(0, 0.355, 2.02, 1, 0.34, 0.23, slate);
      for (let j = 0; j < 3; j++) p.rect(0.096 + j * 0.324, 0.134, 0.19, 1.432, iron, 0.94);
    }
    if (id === market && x >= 4 && x <= 6 && y >= 4 && y <= 5 && !snow && detail) terrace(p, x, y);
    if (
      (id === market && x === 2 && y === 3) ||
      (id === brew && x === 4 && y > 0 && y < 6) ||
      (id === lofts && x === 3 && y > 0 && y < 4) ||
      (id === shop && x === 2 && y === 1) ||
      (id === river && x === 1 && y === 1)
    )
      monitor(p, detail);
    if (id === hotel && f === 0 && y === 8 && x >= 4 && x < 8) {
      p.box(0.36, 0.15, 0, 0.267, 0.69, 0.355, copper);
      p.rect(0.406, 0.054, 0.188, 0.218, brass, 0.85);
    }
  }
  if (y === end - 1)
    parapet(
      p.plane((u, h, d = 0) => p.point(u, h, 1 + d), 1),
      b,
      x,
      f,
      true,
      snow,
      detail,
    );
  if (x === right - 1)
    parapet(
      p.plane((u, h, d = 0) => p.point(1 + d, h, u), 1),
      b,
      y,
      f,
      false,
      snow,
      detail,
    );
  if (id === corner && x === 3 && y === 2) cylinder(p, detail, snow, true);
  return true;
}
