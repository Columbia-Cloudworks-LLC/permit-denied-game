import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../../game/constants';
import { mixSeed } from '../../game/rng';
import type { Building, Lot } from '../../structure/types';
import { Masonry } from '../../world/cityPlans/districtStone';
import { depthKey } from '../../world/iso';
import type { Town } from '../../world/town';
import { Exterior } from './exterior';
import { residence, type EstateDesign } from './residences';

export interface Villa {
  house: Building;
  lot: Lot;
  seed: number;
  design: EstateDesign;
}

// The neighbourhood shares the estate's local materials. Choose combinations
// as sets so the metalwork and joinery still contrast with the siding.
function finishes(p: EstateDesign, seed: number): EstateDesign {
  const alternatives: Partial<Record<EstateDesign['form'], EstateDesign['form']>> = {
    hacienda: 'pueblo',
    pueblo: 'hacienda',
    modern: p.garden === 'cloister' ? 'pueblo' : 'riviera',
    riviera: 'modern',
    manor: 'federal',
    federal: 'manor',
    creole: 'gallery',
    shingle: 'federal',
  };
  const other = alternatives[p.form];
  const form = other && (seed >>> 18) % 4 === 0 ? other : p.form;
  const wood = p.form === 'lodge' || p.form === 'cedar';
  const pastel = ['riviera', 'creole', 'gallery', 'lanai'].includes(p.form);
  const adobe = p.form === 'hacienda' || p.form === 'pueblo';
  const slate = [p.roof, 0x45505a, 0x596961, 0x745344, 0x43505f];
  const tiles = [p.roof, 0xa7462d, 0xc17446, 0x99513a, 0xbc5e35];
  const walls = wood
    ? [p.wall, 0xb17340, 0x996343, 0xd5b588, 0x82513b]
    : pastel
      ? [p.wall, 0xf8d4b1, 0xf6efdc, 0x98bcb2, 0xefb4a0]
      : adobe
        ? [p.wall, 0xecbe94, 0xf9e5c4, 0xce8c60, 0xffefd6]
        : p.form === 'modern' || p.form === 'prairie'
          ? [p.wall, 0xdbc9b1, 0xefede3, 0xb8906f, 0xfff4dc]
          : [p.wall, 0x95abaf, 0xf4e7d1, 0xc18267, 0xccb996];
  return {
    ...p,
    form,
    wall: walls[seed % 5],
    roof: (adobe || form === 'riviera' ? tiles : slate)[(seed >>> 6) % 5],
    frame: wood ? p.frame : [p.frame, 0x4c3328, 0x264e50][(seed >>> 14) % 3],
    bloom: [p.bloom, 0xffba63, 0xe77478, 0xffefd8][(seed >>> 9) % 4],
  };
}

const homes = new WeakMap<Town, Villa[]>();
export function villas(t: Town) {
  const cached = homes.get(t);
  if (cached) return cached;
  const p = residence(t),
    villages = t.estateApproach?.villages;
  if (!p || !villages?.length) return [];
  const lots = new Map(t.lots.map((l) => [l.id, l]));
  const result: Villa[] = [];
  for (const b of t.buildings) {
    if (b.kind !== 'house' || !b.lotId || b.campaignLandmark || b.commandHq) continue;
    const lot = lots.get(b.lotId);
    if (!lot || !villages.some((v) => b.y >= v.north - 14 && b.y < v.south + 14)) continue;
    const seed = mixSeed(t.seed ^ Math.round(b.x * 97) ^ (Math.round(b.y * 61) << 13)) >>> 0;
    result.push({ house: b, lot, seed, design: finishes(p, seed) });
  }
  homes.set(t, result);
  return result;
}

function flowers(e: Exterior, x: number, y: number, z: number, w: number) {
  const { m, p } = e;
  m.box(x, y, w, 0.27, z, 0.21, p.frame);
  m.box(x - 0.02, y - 0.02, w + 0.04, 0.31, z + 0.2, 0.12, e.snow ? 0xeaf0ed : 0x456b3c);
  if (!e.snow && !e.far)
    for (let u = 0.04; u < w - 0.04; u += 0.16)
      m.box(x + u, y + 0.14, 0.11, 0.14, z + 0.28 + 0.055 * Math.sin(u * 14), 0.105, p.bloom);
}

function balcony(e: Exterior, x: number, y: number, w: number, z: number) {
  const { m, p } = e,
    rail = e.timber ? p.frame : e.tile || p.form === 'creole' ? 0x313d3c : p.trim;
  m.box(x, y, w, 0.79, z - 0.16, 0.17, e.timber ? p.frame : p.trim);
  const face = m.panel(x, y + 0.74, z, w);
  if (!e.far) for (let i = 0.09; i < w; i += 0.22) face.rect(i, 0, 0.04, 0.61, rail);
  for (const dx of [x, x + w - 0.08]) {
    m.box(dx, y, 0.08, 0.79, z + 0.58, 0.075, rail);
    m.box(dx, y + 0.7, 0.08, 0.08, z, 0.69, rail);
  }
  face.box(0, 0, 0.56, w, 0.09, 0.1, rail);
  for (let dx = 0.22; dx < w - 0.82; dx += 1.66) flowers(e, x + dx, y + 0.7, z + 0.32, Math.min(1.25, w - dx - 0.1));
}

// Open porches sit on the actual front wall. The arcade is hollow between
// columns so the real entrances remain visible, including both duplex doors.
function porch(e: Exterior, x: number, y: number, w: number, levels: number, full: boolean) {
  const { p, m } = e;
  const posts = e.timber || e.glass || p.form === 'pueblo' ? p.frame : p.trim;
  const arc = e.tile || p.form === 'creole',
    n = full ? Math.max(2, Math.round(w / 1.74)) : 1;
  const span = (w - 0.18) / n;
  m.box(x, y, w, 0.75, 0.01, 0.12, e.timber ? 0x8f6848 : 0xbaa98e);
  if (!e.far) for (let i = 0.48; i < w; i += 0.55) m.box(x + i, y, 0.016, 0.75, 0.13, 0.01, 0x91775b);
  for (let i = 0; i <= n; i++) {
    const u = x + 0.09 + span * i;
    m.box(u - 0.112, y + 0.49, 0.224, 0.24, 0.16, 0.38, e.timber ? 0x948373 : posts);
    m.box(u - 0.076, y + 0.54, 0.152, 0.15, 0.54, 1.61, posts);
    m.box(u - 0.127, y + 0.484, 0.254, 0.26, 1.96, 0.19, posts);
    if (arc && i < n) {
      const pen = m.panel(u, y + 0.72, 0, span);
      const soffit = [
        [0, 2.29],
        [span, 2.29],
      ];
      for (let j = 0; j <= 10; j++) {
        const a = (j * Math.PI) / 10;
        soffit.push([(span / 2) * (1 + Math.cos(a)), 1.67 + 0.46 * Math.sin(a)]);
      }
      pen.poly(soffit, p.trim);
    }
  }
  m.box(x - 0.08, y, w + 0.16, 0.82, 2.12, 0.14, posts);
  if (levels > 1 && full) balcony(e, x - 0.055, y, w + 0.11, FLOOR_Z);
  else if (levels === 1) {
    // Recess the porch into the deep eaves of one-storey houses.
    m.box(x - 0.065, y, w + 0.13, 0.81, 2.25, 0.09, e.cover);
  } else if (!full && (e.classical || e.timber))
    e.gable(x - 0.09, y - 0.08, w + 0.18, 0.94, 2.24, e.timber ? 0.87 : 0.63, e.timber);
  else if (p.form !== 'modern' && p.form !== 'pueblo')
    e.roof(x - 0.04, y - 0.08, w + 0.08, 0.81, 2.44, 0.38, true, 0.13);
  else m.box(x - 0.12, y, w + 0.24, 1.02, 2.24, 0.13, p.trim);
}

// A shaded roof room on the lower wing, open on the two view sides.
function terrace(e: Exterior, x: number, w: number, d: number, z: number, pergola: boolean) {
  const { m, p } = e;
  const pueblo = p.form === 'pueblo';
  const edge = pueblo ? p.wall : p.trim;
  m.box(x - 0.1, -0.1, w + 0.2, d + 0.2, z - 0.1, 0.21, edge);
  m.box(x + 0.065, 0.065, w - 0.13, d - 0.13, z + 0.11, 0.04, e.snow ? e.cover : pueblo ? 0xca8958 : 0xc2b6a3);
  for (const y of [0, d - 0.16]) m.box(x, y, w, 0.16, z + 0.12, pueblo ? 0.38 : 0.24, edge);
  for (const u of [x, x + w - 0.16]) m.box(u, 0, 0.16, d, z + 0.12, pueblo ? 0.38 : 0.24, edge);
  if (pueblo) for (let i = 0.32; i < w; i += 0.57) m.box(x + i, d, 0.12, 0.23, z - 0.28, 0.14, p.frame);
  if (!pergola) return;
  const length = Math.min(3.08, d * 0.57),
    span = w - 0.98;
  for (const u of [x + 0.46, x + w - 0.61]) {
    for (const y of [0.46, length + 0.27]) m.box(u, y, 0.13, 0.13, z + 0.15, 1.68, p.frame);
    m.box(u - 0.035, 0.25, 0.2, length + 0.36, z + 1.79, 0.16, p.frame);
  }
  for (let i = 0; i < 9; i++)
    m.box(x + 0.25, 0.24 + ((length + 0.3) * i) / 8, span + 0.52, 0.127, z + 1.95, 0.12, e.snow ? e.cover : 0xb37948);
  for (let i = 0; i < 2; i++) {
    const u = x + 0.53 + (i * (w - 1.34)) / 2;
    m.box(u, d - 2.21, 0.83, 1.38, z + 0.16, 0.17, p.frame);
    m.box(u, d - 2.18, 0.8, 1.31, z + 0.33, 0.085, p.trim);
    m.box(u, d - 2.2, 0.8, 0.34, z + 0.41, 0.14, i ? 0xcc7650 : 0x4b918a);
  }
  flowers(e, x + w - 1.44, d - 0.31, z + 0.31, 1.18);
}

function crown(e: Exterior, x: number, d: number, w: number, h: number, variant: number, lower: boolean) {
  const { p, m } = e;
  if (p.form === 'pueblo' || p.form === 'modern' || (lower && (e.tile || p.form === 'prairie'))) {
    terrace(e, x, w, d, h, lower || variant === 0);
    return;
  }
  const island = p.form === 'lanai',
    prairie = p.form === 'prairie';
  const pitch = e.timber ? 0.52 : e.tile || prairie ? 0.216 : island ? 0.34 : 0.416;
  const rise = Math.min(2.4, d * pitch);
  const hip = e.tile || prairie || island || (!e.timber && variant !== 0);
  if (e.timber && variant === 1) {
    e.gable(x - 0.1, -0.29, w + 0.2, d + 0.63, h, rise + 0.22, true);
  } else {
    e.roof(x, 0, w, d, h, rise, hip, prairie || island ? 0.47 : 0.27);
    if (e.timber || (!hip && p.form === 'shingle')) {
      const span = w * (variant === 2 ? 0.5 : 0.68);
      e.gable(
        x + (w - span) * (variant === 2 ? 0.12 : 0.78),
        d * 0.62,
        span,
        d * 0.38 + 0.31,
        h + 0.03,
        rise * 0.94,
        e.timber,
      );
    } else if (!e.tile && !prairie && !island && (variant !== 2 || p.form === 'shingle')) {
      const n = w > 4.3 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const u = x + w * ((i + 0.5) / n) - 0.46,
          y = d * 0.87;
        m.box(u, y - 0.65, 0.92, 0.72, h + rise * 0.28, 0.66, p.trim);
        const pen = m.panel(u, y + 0.08, h + rise * 0.28, 0.92);
        pen.rect(0.14, 0.06, 0.64, 0.56, 0x395661);
        pen.rect(0.429, 0.06, 0.062, 0.56, p.trim);
        e.gable(u - 0.04, y - 0.59, 1, 0.72, h + rise * 0.28 + 0.66, 0.43, false);
      }
    }
  }
  if (island && variant !== 1) {
    m.box(x + w * 0.35, d * 0.39, w * 0.3, d * 0.22, h + rise - 0.32, 0.46, p.frame);
    e.roof(x + w * 0.35, d * 0.39, w * 0.3, d * 0.22, h + rise + 0.22, 0.39, true, 0.13);
  }
  if (e.timber || (!island && variant === 2) || p.form === 'federal' || p.form === 'manor')
    e.stack(x + w - 0.87, d * 0.25, h + rise * 0.38, rise * 0.53 + 0.74);
}

function drawVilla(e: Exterior, b: Building, seed: number) {
  const unit = b.cellSize,
    w = b.w * unit,
    d = b.d * unit;
  const duplex = b.archetypeId === 'side-by-side-duplex';
  const stepped = b.archetypeId === 'stepped-house',
    sidePorch = b.archetypeId === 'porch-house';
  const left = duplex || stepped ? w / 2 : sidePorch ? w - unit : w;
  function wing(x: number, width: number, floors: number, variant: number) {
    const door = b.cells.find(
      (c) => !c.floor && c.doorS && c.gx * unit >= x - 0.01 && c.gx * unit < x + width - 0.01,
    );
    const u = door ? (door.gx + 0.5) * unit - x : width / 2;
    const bays = Math.round(width / unit);
    const offset = x && duplex ? 0.26 : 0;
    e.facade(x, 0, width, d, 0, floors, bays, Math.round(d / 1.49), door ? Math.floor((u / width) * bays) : false);
    if (
      (e.timber || e.p.form === 'lanai' || e.p.form === 'creole') &&
      floors > 1 &&
      variant !== 2 &&
      x + width >= w - 0.01
    ) {
      const beam = e.timber ? e.p.frame : e.p.trim;
      e.m.box(w, 0.09, 0.57, d - 0.11, FLOOR_Z - 0.11, 0.13, beam);
      e.m.box(w + 0.46, 0.09, 0.101, d - 0.11, FLOOR_Z + 0.49, 0.095, beam);
      for (let y = 0.12; y < d; y += e.far ? 0.66 : 0.24) e.m.box(w + 0.49, y, 0.047, 0.052, FLOOR_Z, 0.49, beam);
      for (let y = 0.13; y < d; y += 1.6) e.m.box(w + 0.43, y, 0.12, 0.125, 0, FLOOR_Z, beam);
    }
    if (offset) e.m.box(x, 0, width, d, floors * FLOOR_Z - 0.03, offset, e.p.trim);
    const full = e.timber || e.p.form === 'lanai' || e.p.form === 'gallery' || e.p.form === 'creole' || variant === 1;
    if (door || full) {
      const span = full ? width : Math.min(1.82, width);
      porch(e, x + Math.max(0, Math.min(width - span, u - span / 2)), d, span, floors, full);
      if (!full && floors > 1 && variant === 2) balcony(e, x + 0.05, d, width - 0.1, FLOOR_Z);
    } else if (floors > 1) balcony(e, x + 0.06, d, width - 0.12, FLOOR_Z);
    if (door) {
      const step = x + u - 0.56;
      e.m.box(step, d + 0.73, 1.12, 0.29, 0, 0.11, 0xc5b596);
    }
    crown(e, x, d, width, FLOOR_Z * floors + offset, variant, stepped && x > 0);
  }
  const variant = (seed >>> 11) % 3;
  wing(0, left, b.floors, variant);
  if (stepped || duplex) wing(left, w - left, duplex ? b.floors : 1, (variant + 1) % 3);
  if (sidePorch) {
    e.facade(left, 0, unit, d, 0, 1, 1, 2, false);
    e.roof(left, 0, unit, d, FLOOR_Z, 0.42, true, 0.2);
    flowers(e, left + 0.06, d, 0.64, unit - 0.12);
  }
}

export function outfitVillas(t: Town) {
  const snow = t.groundCondition === 'snow';
  for (const { house: b, design, seed } of villas(t)) {
    const part = (far: boolean) => ({
      key: 'villa:' + b.id + (far ? ':far' : ''),
      version: t.regionId + ':' + seed + ':' + snow,
      retain: true,
      depth: depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize, 4),
      run(g: Graphics) {
        drawVilla(new Exterior(new Masonry(g, b.x, b.y), design, snow, far), b, seed);
      },
    });
    b.placeRoofHeight = 3.65;
    b.placeModel = { ...part(false), distant: part(true) };
  }
}
