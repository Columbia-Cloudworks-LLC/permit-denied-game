import type { Graphics } from 'pixi.js';
import { Rng } from '../../game/rng';
import { Masonry } from '../../world/cityPlans/districtStone';
import { overlaps, parcelSurvey, type Rect } from '../../world/parcelSpace';
import { walkRects } from '../../world/residentialAccess';
import type { Town } from '../../world/town';
import type { ForestGarnish } from '../forestCanopy';
import { palmCrown } from '../fanPalm';
import { shade } from '../palette';
import { Gardens } from './gardens';
import { villas, type Villa } from './villas';

interface Yard {
  home: Villa;
  pool?: Rect;
  beds: Rect[];
  trees: ForestGarnish[];
}
const yards = new WeakMap<Town, Yard[]>();

// Use the same polygon, street, terrain and prop tests as the household
// pass. Reserve access walks and the projecting gallery before trying the
// sunny sides of the grounds, then tuck flowers into the remaining gaps.
export function villaYards(t: Town): Yard[] {
  const cached = yards.get(t);
  if (cached) return cached;
  const homes = villas(t);
  if (!homes.length) return [];
  const survey = parcelSurvey(t);
  const result = homes.map((home, index) => {
    const { house: b, design: p, seed, lot } = home;
    const rng = new Rng(seed);
    const yard: Yard = { home, beds: [], trees: [] };
    const space = survey(lot),
      access = lot.access;
    if (access) {
      space.occupied.push(...access.stoops, ...access.paths.flatMap((path) => walkRects(path, access.pathWidth)));
      if (access.apron) space.occupied.push(access.apron);
    }
    space.occupied.push(
      { x: b.x - 0.2, y: b.y - 0.2, w: b.w * b.cellSize + 0.4, d: b.d * b.cellSize + 1.31 },
      ...t.ground.filter((patch) => patch.finish && overlaps(patch, lot)),
    );
    function reserve(length: number, width: number, tries: number, edge = false) {
      const turn = rng.chance(0.5);
      for (let i = 0; i < tries; i++) {
        const sideways = turn === (i % 2 === 0),
          w = sideways ? width : length,
          d = sideways ? length : width;
        const a = rng.next(),
          inset = rng.range(0.14, edge ? 1.55 : 2.6);
        const across = i % 4 < 2 ? inset : (sideways ? lot.w - w : lot.d - d) - inset;
        const x = lot.x + (sideways ? across : a * (lot.w - w)),
          y = lot.y + (sideways ? a * (lot.d - d) : across);
        const pad = { x, y, w, d };
        if (!space.clear(pad)) continue;
        space.occupied.push(pad);
        return pad;
      }
    }
    const palms = ['lanai', 'riviera', 'hacienda', 'modern'].includes(p.form);
    const pine = ['lodge', 'cedar', 'shingle'].includes(p.form);
    const desert = p.form === 'pueblo' || p.garden === 'cloister';
    const bath = t.props.find((q) => q.lotId === lot.id && (q.assetId === 'yard-pool' || q.assetId === 'hot-tub'));
    if (bath) {
      // Keep the interactive object, including breakage and the existing hitbox.
      bath.drawSiteProp = (g, q) =>
        pool(
          new Gardens(new Masonry(g, 0, 0), p, t.groundCondition === 'snow', false),
          q,
          seed,
          q.assetId === 'hot-tub',
        );
    } else if (rng.chance(palms || desert || p.form === 'creole' ? 0.95 : pine ? 0.37 : 0.63)) {
      for (const [w, d] of [
        [6.45, 3.75],
        [5.48, 3.21],
        [4.55, 2.78],
        [3.91, 2.46],
      ]) {
        yard.pool = reserve(w, d, 90);
        if (yard.pool) break;
      }
    }
    const count = rng.int(3, 5);
    for (let i = 0; i < count; i++) {
      const bed = reserve(i === 0 ? 3.85 : 2.94, i === 0 ? 1.95 : 1.48, 54, true) ?? reserve(1.88, 1.1, 32);
      if (!bed) continue;
      yard.beds.push(bed);
      if (i > 1 || Math.min(bed.w, bed.d) < 1.4 || (i === 1 && !rng.chance(0.36))) continue;
      yard.trees.push({
        x: bed.x + bed.w * 0.45,
        y: bed.y + bed.d * 0.45,
        species: desert && !palms ? 'scrub' : palms ? 'jungle-palm' : pine ? 'pine' : 'oak',
        paint: ornamental,
        scale: rng.range(0.79, 1.17),
        heading: rng.range(-0.48, 0.48),
        seed: 0x200000000 + index * 2 + i,
        tint: (index + i) % 3,
        form: 'edge',
        phenology: t.look,
      });
    }
    return yard;
  });
  yards.set(t, result);
  return result;
}

// Local ornamental species use the forest pass for depth, shadows and
// flattening. Only the silhouettes change, including the winter canopy.
function ornamental(g: Graphics, t: ForestGarnish, alpha: number) {
  const s = t.scale,
    m = new Masonry(g, t.x, t.y, 0, alpha, s, s, s);
  if (t.species === 'jungle-palm') {
    const point = (x: number, y: number, z: number) => ({ x: t.x + x * s, y: t.y + y * s, z: z * s });
    palmCrown(g, point, 3.18, t.heading * 6, alpha);
    return;
  }
  const snow = t.phenology === 'winter';
  m.box(-0.085, -0.085, 0.17, 0.17, 0, 1.66, 0x67452e);
  if (t.species === 'pine') {
    for (let j = 0; j < 3; j++) {
      const z = 0.53 + j * 0.64,
        r = 1.07 - j * 0.206;
      m.turn(
        0,
        0,
        z,
        [
          [0, r],
          [1.46, 0.035],
        ],
        [0x264c3e, 0x356250, 0x4e7954][j],
        8,
      );
      if (snow)
        m.turn(
          0,
          0,
          z + 0.41,
          [
            [0, r * 0.79],
            [1.1, 0.01],
          ],
          0xe6efec,
          8,
        );
    }
    return;
  }
  const olive = t.species === 'scrub';
  const c = snow
    ? 0xc8d3ca
    : t.phenology === 'autumn'
      ? 0xc77b3d
      : olive
        ? 0x909861
        : [0x658239, 0x739547, 0x4e794d][t.tint];
  const h = olive ? 1.37 : 1.7;
  for (let i = 0; i < 4; i++) {
    const x = 0.51 * Math.cos(i * 2.14),
      y = 0.51 * Math.sin(i * 2.14);
    m.turn(
      i === 3 ? 0 : x,
      i === 3 ? 0 : y,
      h + (i === 3 ? 0.44 : 0),
      [
        [-0.46, 0.28],
        [0, 0.75],
        [0.46, 0.62],
        [0.77, 0.17],
      ],
      shade(c, 0.79 + i * 0.1),
      7,
    );
  }
}

function parasol(a: Gardens, x: number, y: number, r: number, colour: number) {
  const { m } = a;
  a.oval(x - 0.23, y + 0.39, r * 0.99, r * 0.82, 0x9e9276, 10);
  m.box(x - 0.037, y - 0.037, 0.074, 0.074, 0.05, 1.36, 0x6c4938);
  const point = (i: number): [number, number, number] => [
    x + Math.cos((i * Math.PI) / 5) * r,
    y + Math.sin((i * Math.PI) / 5) * r,
    1.23,
  ];
  for (let i = 0; i < 10; i++) m.face(i % 2 ? colour : 0xfff1d9, point(i), point(i + 1), [x, y, 1.58]);
  m.cylinder(x, y, 1.56, 0.06, 0.09, 0xf4db93, 6);
}

// Warm coping, a band of glass mosaic and a shallow submerged staircase.
// Raised cedar spas are reserved for the game's breakable hot tub props.
function pool(a: Gardens, r: Rect, seed: number, spa = false) {
  const { m, snow, p } = a;
  const { x, y, w, d } = r;
  const edge = spa ? 0.13 : 0.26;
  const height = spa ? 0.58 : 0.105;
  const rim = spa ? 0xb67443 : snow ? 0xf0f4ee : 0xffeed3;
  const water = snow && !spa ? 0xa7d6dc : [0x27b5be, 0x2dbfab, 0x399fc1][seed % 3];
  const deck = !spa && Math.max(w, d) > 5.2 ? 1.18 : 0;
  const W = w - (w > d ? deck : 0),
    D = d - (w > d ? 0 : deck);
  a.rect(x - 0.09, y - 0.09, w + 0.18, d + 0.18, 0x665a49, 0.72);
  m.box(x, y, w, d, 0, height, spa ? 0x825138 : snow ? rim : 0xd6c49f);
  m.box(x + 0.025, y + 0.025, W - 0.05, D - 0.05, height, 0.044, rim);
  const surface = height + 0.052;
  function tile(u: number, v: number, sx: number, sy: number, c: number) {
    m.face(
      c,
      [x + u, y + v, surface],
      [x + u + sx, y + v, surface],
      [x + u + sx, y + v + sy, surface],
      [x + u, y + v + sy, surface],
    );
  }
  tile(edge, edge, W - edge * 2, D - edge * 2, 0x176576);
  const margin = edge + 0.093;
  const l = W - margin * 2,
    h = D - margin * 2;
  tile(margin, margin, l, h, water);
  for (let i = 0; i < 4; i++) tile(margin + (l * i) / 4, margin, l / 4 + 0.001, h, shade(water, 0.91 + 0.043 * i));
  if (!spa) {
    for (let i = 0.57; i < W - 0.15; i += 0.62) {
      tile(i, 0.035, 0.018, edge - 0.04, 0xbca78c);
      tile(i, D - edge, 0.018, edge - 0.038, 0xbca78c);
    }
    for (let j = 0.54; j < D - 0.15; j += 0.62) {
      tile(0.039, j, edge - 0.04, 0.018, 0xbca78c);
      tile(W - edge, j, edge - 0.042, 0.018, 0xbca78c);
    }
  }
  tile(margin, margin, l, 0.1, shade(water, 0.82));
  tile(margin, margin, 0.1, h, shade(water, 0.81));
  const steps = spa ? 0 : 3;
  for (let i = 0; i < steps; i++) {
    const size = 0.23 * (i + 1);
    tile(margin + l - size, margin + h - 0.82, 0.205, 0.82, shade(water, 1.49 - i * 0.12));
  }
  const rng = new Rng(seed);
  for (let i = 0; i < l * h * 1.9; i++) {
    const u = margin + rng.range(0.08, l - 0.26),
      v = margin + rng.range(0.1, h - 0.16);
    tile(u, v, rng.range(0.08, 0.24), 0.039, i % 3 ? shade(water, 1.25) : 0xe2ffff);
  }
  if (deck && !snow) {
    const tx = w > d ? x + W + 0.58 : x + 0.74,
      ty = w > d ? y + 0.74 : y + D + 0.58;
    parasol(a, tx, ty, 0.72, seed % 2 ? p.frame : 0x21778a);
    const u = w > d ? x + W + 0.2 : x + 1.56,
      v = w > d ? y + 1.56 : y + D + 0.2;
    const sw = w > d ? 0.68 : 1.46,
      sd = w > d ? 1.46 : 0.68;
    m.box(u, v, sw, sd, height, 0.12, 0x815a3a);
    m.box(u, v, sw, sd, height + 0.12, 0.09, 0xfff6de);
    m.box(u, v, w > d ? sw : 0.36, w > d ? 0.36 : sd, height + 0.21, 0.1, 0x54a4a6);
  }
}

export function paintYards(g: Graphics, t: Town, snow: boolean) {
  for (const { home, pool: pad, beds } of villaYards(t)) {
    const { design, seed } = home;
    const a = new Gardens(new Masonry(g, 0, 0), design, snow, t.look === 'autumn');
    if (pad) pool(a, pad, seed);
    const rng = new Rng(seed);
    for (const { x, y, w, d } of beds) {
      const r = Math.min(w, d) * 0.5;
      a.oval(x + w / 2, y + d / 2, w * 0.48, d * 0.45, snow ? 0xb3bdb5 : a.dry ? 0xaf7751 : 0x69583e, 15, 0.074);
      a.oval(x + w / 2, y + d / 2, w * 0.46, d * 0.39, snow ? 0xd7e1df : a.dry ? 0xe1b282 : 0x82714a, 14, 0.085);
      const feature = rng.next();
      if (feature < 0.26 && !a.dry) {
        // Clipped evergreen hedge with flowering end caps.
        const c = snow ? 0xe4edef : a.fall ? 0x89914a : 0x50753c;
        a.m.box(x + w * 0.12, y + d * 0.12, w * 0.76, d * 0.76, 0, r * 0.63, shade(c, 0.72));
        a.m.box(x + w * 0.14, y + d * 0.14, w * 0.72, d * 0.72, r * 0.63, r * 0.21, c);
        for (const i of [0.18, 0.82]) a.bush(x + w * (w > d ? i : 0.5), y + d * (w > d ? 0.5 : i), r * 0.59, true);
        continue;
      }
      const n = feature > 0.7 ? 5 : 3;
      for (let j = 0; j < n; j++) {
        const f = 0.16 + (j * 0.68) / (n - 1),
          k = 0.5 + 0.175 * Math.sin(j * 2.7 + feature * 8);
        const u = x + w * (w > d ? f : k),
          v = y + d * (w > d ? k : f);
        const size = r * rng.range(0.38, 0.78);
        if (a.dry && j % 2 === 1) a.agave(u, v, size * 1.26);
        else if ((a.dry || design.garden === 'cascade') && j === 0) a.rock(u, v, size);
        else {
          a.bush(u, v, size, feature > 0.57 || j % 2 === 0);
          if (j === 1 && !snow) {
            a.m.turn(
              u,
              v,
              0,
              [
                [0, size * 0.65],
                [size * 0.66, size * 0.97],
                [size * 1.48, 0.06],
              ],
              shade(a.foliage, 1.56),
              7,
            );
          }
        }
      }
    }
  }
}
