import type { Graphics } from 'pixi.js';
import { Rng } from '../../game/rng';
import type { Building, CollapsedSite } from '../../structure/types';
import { shade } from '../../render/palette';
import { drawOrientedGround } from '../../render/drawIso';
import { pavement, slab, stripe } from './art';
import { bar, shard } from './scrap';

const tau = Math.PI * 2;
const ash = 0x343735,
  iron = 0x424f54,
  zinc = 0xb7c3c1,
  rust = 0x995532,
  copper = 0xd08846;
const rock = 0xa3a298,
  brick = 0xa95138,
  beam = 0x945836;
const families: Record<string, string> = {
  'data-hall': 'rack',
  'cloud-factory': 'rack',
  'ccgt-hall': 'turbine',
  'ccgt-condenser': 'pipe',
  'sawtooth-factory': 'mill',
  'cloud-cooling-tower': 'tower',
  'elevated-water-tower': 'tower',
  'parking-garage': 'garage',
  'printing-works': 'print',
  'branch-library': 'print',
  'elementary-school': 'school',
  'public-works-office': 'print',
  'community-hall': 'print',
  'permit-office': 'print',
  'campus-office': 'print',
  'telephone-exchange': 'rack',
  warehouse: 'mill',
  'grain-elevator': 'mill',
  greenhouse: 'glass',
};

/** A fixed footprint under the tracks and the editable material, never a second
 * layer of solid obstacles. Use the same low passages as siteFeel. */
export function paintFoundation(g: Graphics, s: CollapsedSite, b?: Building) {
  const rng = new Rng(s.seed),
    { x, y, w, d } = s;
  const id = b?.archetypeId ?? '',
    mat = s.foundationMaterial;
  const type = families[id] ?? (b?.name === 'TRADE SECRET WATER CO' ? 'pipe' : mat);
  const wood = mat === 'wood',
    masonry = mat === 'brick';
  const industrial = ['rack', 'turbine', 'pipe', 'tower', 'mill', 'garage'].includes(type);
  const base = wood ? 0x887362 : industrial ? 0x8b9290 : 0x9b9485;
  const tint = b?.wallColor ?? (wood ? beam : masonry ? brick : industrial ? iron : rock);
  const yaw = Math.atan2(s.collapseDirectionY, s.collapseDirectionX);
  const rand = (lo: number, hi: number) => rng.range(lo, hi);
  const flat = (cx: number, cy: number, heading: number, length: number, width: number, c: number, a = 1) =>
    drawOrientedGround(g, cx, cy, heading, length, width, c, a, 0.018);
  const shadow = (cx: number, cy: number, a: number, l: number, v: number) =>
    flat(cx + 0.07, cy + 0.08, a, l + 0.14, v + 0.1, 0x181f1d, 0.56);
  const scratch = (ax: number, ay: number, bx: number, by: number, width: number, col: number) =>
    stripe(g, ax, ay, bx, by, width, col);
  const onPath = (cx: number, cy: number) => s.channels.some((ch) => Math.hypot(cx - ch.x, cy - ch.y) < ch.r);
  // A sunken footprint, interrupted slab joints and gouged expansion seams.
  flat(x + w / 2, y + d / 2, 0, w, d, base, 0.76);
  const edge = shade(base, 0.69);
  for (const [u, v, l, r] of [
    [x + 0.06, y + 0.08, w - 0.12, 0.13],
    [x + 0.06, y + 0.08, 0.13, d - 0.16],
    [x + 0.08, y + d - 0.23, w - 0.16, 0.17],
    [x + w - 0.23, y + 0.08, 0.17, d - 0.16],
  ])
    slab(g, u, v, l, r, edge);
  const spacing = type === 'rack' ? 3 : wood ? 1.78 : 3.45;
  for (let j = spacing; j < w - 0.46; j += spacing) flat(x + j, y + d * 0.5, 0, 0.057, d - 0.7, ash, 0.44);
  for (let j = spacing; j < d - 0.45; j += spacing) flat(x + w * 0.5, y + j, 0, w - 0.65, 0.052, ash, 0.47);

  // Exposed service channels correspond to the lost equipment. Breaks leave
  // bare sockets, cable bends and a few strips of the original safety paint.
  if (type === 'rack' || type === 'pipe' || type === 'mill') {
    const n = Math.max(1, Math.floor(d / 3.3));
    for (let j = 0; j < n; j++) {
      const v = y + ((j + 0.5) * d) / n,
        u = x + rand(0.52, 1.42),
        l = w - rand(1.65, 2.55);
      flat(u + l / 2, v, 0, l, 0.54, iron, 0.74);
      flat(u + l / 2, v - 0.2, 0, l, 0.068, zinc);
      for (let k = 0; k < l - 1; k += 2.4) {
        if (rng.next() < 0.33) continue;
        flat(u + k + 0.55, v, 0, 1.1, 0.17, type === 'pipe' ? 0x477b85 : rust);
        flat(u + k + 0.17, v + 0.32, 0, 0.21, 0.18, ash);
      }
    }
  } else if (type === 'garage') {
    for (let k = 1; k < w / 2.6; k++) flat(x + 2.6 * k, y + d - 0.95, Math.PI / 2, 1.72, 0.1, 0xe2d6b1);
  } else if (wood) {
    for (let i = 0; i < 3; i++) flat(x + w * rand(0.16, 0.84), y + d * 0.5, 0, 0.22, d * 0.83, shade(beam, 0.52), 0.58);
  }
  const limit = Math.min(14, Math.max(4, Math.round((w + d) / 2.8)));
  // Irregular contact stains at former stress points, well inside the curbs.
  for (let i = 0; i < limit; i++) {
    const cx = x + rand(0.14, 0.86) * w,
      cy = y + rand(0.17, 0.83) * d;
    const radius = Math.min(w * 0.125, d * 0.16, rand(0.65, 2));
    const ring = Array.from({ length: 9 }, (_, k) => {
      const a = (k * tau) / 9,
        l = radius * rand(0.5, 1);
      return [cx + Math.cos(a) * l, cy + Math.sin(a) * l];
    });
    pavement(g, ring, ash, 0.028, rand(0.16, 0.37));
    let px = cx,
      py = cy;
    for (let k = 0; k < 3; k++) {
      const a = yaw + Math.PI * (i % 2) + rand(-0.77, 0.77);
      const qx = Math.min(x + w - 0.07, Math.max(x + 0.07, px + Math.cos(a) * radius * 0.62));
      const qy = Math.min(y + d - 0.07, Math.max(y + 0.07, py + Math.sin(a) * radius * 0.62));
      scratch(px, py, qx, qy, 0.086 - k * 0.021, shade(base, 0.48));
      px = qx;
      py = qy;
    }
  }
  // Follow actual wall remnants rather than scattering a uniform confetti field.
  const points = s.marks
    .filter((m) => m.kind === 'outline' || m.kind === 'ridge' || m.kind === 'remnant')
    .map((m) => [m.x + m.w * 0.5, m.y + m.d * 0.5, m.w > m.d ? 0 : Math.PI / 2]);
  for (let i = 0; i < limit; i++)
    points.push([x + w * rand(0.12, 0.88), y + d * rand(0.15, 0.85), yaw + rand(-0.65, 0.65)]);
  points.sort(([a, b], [c, d]) => a + b - c - d);
  for (const [i, [u, v, angle]] of points.entries()) {
    const cx = Math.min(x + w - 0.56, Math.max(x + 0.56, u)),
      cy = Math.min(y + d - 0.56, Math.max(y + 0.56, v));
    if (onPath(cx, cy)) continue;
    const a = angle + rand(-0.29, 0.29),
      ca = Math.cos(a),
      sa = Math.sin(a);
    const L = Math.min(rand(0.64, 1.97), 2 * Math.min(cx - x, x + w - cx, cy - y, y + d - cy));
    const ox = (r: number, t: number) => cx + ca * r - sa * t,
      oy = (r: number, t: number) => cy + sa * r + ca * t;
    const part = (r: number, t: number, z: number, len: number, d: number, h: number, c: number, turn = 0) =>
      bar(g, ox(r, t), oy(r, t), z, a + turn, len, d, h, c);
    shadow(cx, cy, a, L, 0.46);
    if (type === 'rack' && i % 3 === 0) {
      // Black perforated trays, a copper bus and an unpowered status strip.
      part(0, 0, 0, L, 0.73, 0.18, iron);
      part(-0.05, 0, 0.18, L * 0.88, 0.61, 0.024, 0x263234);
      for (let k = -2; k <= 2; k++) part(L * k * 0.135, 0, 0.21, 0.05, 0.46, 0.03, k === 1 ? copper : 0x63777d);
      part(0.02, 0.33, 0.19, L * 0.87, 0.066, 0.07, 0x167c81);
      scratch(ox(L * 0.4, 0.12), oy(L * 0.4, 0.12), ox(L * 0.54, 0.43), oy(L * 0.54, 0.43), 0.063, copper);
      scratch(ox(L * 0.54, 0.43), oy(L * 0.54, 0.43), ox(L * 0.34, 0.78), oy(L * 0.34, 0.78), 0.052, rust);
    } else if ((type === 'pipe' || type === 'turbine' || type === 'tower') && i % 2 === 0) {
      const paint = i % 4 ? 0xaf503b : 0x267897;
      part(0, 0, 0, L, 0.28, 0.22, paint);
      for (const r of [-0.32, 0.29]) part(r * L, 0, 0, 0.12, 0.39, 0.28, zinc);
      part(0.53 * L, 0.12, 0, 0.46, 0.23, 0.16, iron, 0.64);
    } else if (wood || (type === 'mill' && i % 2 === 0)) {
      part(-0.06, 0.1, 0.02, L, 0.24, 0.12, wood ? beam : iron);
      part(0, -0.08, 0.13, L * 0.95, 0.18, 0.1, wood ? 0xcd9660 : rust, rand(0.14, 0.7));
      part(-0.32 * L, 0.1, 0.15, 0.1, 0.23, 0.017, wood ? 0xe1b67d : zinc);
    } else if (masonry && i % 2) {
      for (let j = 0; j < 3; j++)
        part(
          (j - 1) * 0.36,
          rand(-0.06, 0.06),
          0.02,
          0.34,
          0.22,
          0.18,
          rng.pick([brick, 0xc47559, 0x8f4630]),
          rand(-0.15, 0.15),
        );
      part(0.06, 0.03, 0.2, 0.39, 0.21, 0.13, brick, 0.13);
    } else {
      shard(g, cx, cy, 0, a, L, rand(0.4, 0.8), rand(0.2, 0.44), i % 4 ? rock : tint, rng.int(1, 65535));
      if (industrial && i % 3 === 1) {
        for (const side of [-1, 1]) part(0.38 * L, side * 0.1, 0.11, 0.52, 0.04, 0.06, rust, 0.13);
      }
    }
    if ((type === 'print' || type === 'school') && i % 3 === 0) {
      for (let j = 0; j < 4; j++)
        flat(
          ox(-0.43 + j * 0.24, 0.42),
          oy(-0.43 + j * 0.24, 0.42),
          a + rand(-0.8, 0.8),
          0.34,
          0.26,
          j === 1 ? 0x418680 : 0xeee1c1,
        );
    }
    for (let k = 0; k < 3; k++) {
      const u = rand(-0.51, 0.51),
        v = rand(0.22, 0.59) * (k % 2 ? 1 : -1);
      const c =
        type === 'glass' ? 0x87c4c1 : rng.pick([tint, shade(base, 1.22), rock, wood ? beam : masonry ? brick : iron]);
      if (k === 0) shard(g, ox(u, v), oy(u, v), 0.01, a + k, rand(0.23, 0.49), 0.25, 0.13, c, i * 121);
      else flat(ox(u, v), oy(u, v), a + k, rand(0.13, 0.27), 0.092, c);
    }
  }
}
