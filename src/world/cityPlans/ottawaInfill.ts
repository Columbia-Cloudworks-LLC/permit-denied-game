import { createBuildingFromDefinition } from '../../structure/building';
import { FLOOR_Z } from '../../game/constants';
import type { Building } from '../../structure/types';
import { archetypeById } from '../archetypes';
import { SURFACE_ID } from '../terrain';
import type { Town } from '../town';
import { METRES_PER_UNIT as M } from './districtScale';
import lots from './ottawaBlocks.json';

// Centres are game coordinates. Every length, including the roof apex, is in
// metres. Render against the original envelope, never the rounded cell count.
// See docs/ottawa.md for survey extent and the estimates for the Québec bank.
export const precinct = {
  centre: ['Centre Block', 486, 617, 150, 79, 44.7],
  peace: ['Peace Tower', 486.7, 642.7, 12.2, 18.9, 92.2],
  library: ['Library of Parliament', 486.8, 584.8, 40.9, 45.2, 58.2],
  west: ['West Block', 411.2, 686, 93.6, 115, 91.2],
  east: ['East Block', 557.5, 689, 87.5, 100, 49.2],
  court: ['Supreme Court of Canada', 207.8, 647, 108.6, 141.4, 41.8],
  confederation: ['Confederation Building', 370, 757, 163.6, 65.3, 42.9],
  bytown: ['Bytown Museum', 582.8, 628, 19.2, 26.4, 13.7],
  chateau: ['Fairmont Château Laurier', 658, 688, 96, 126, 64.5],
  gallery: ['National Gallery of Canada', 655, 427, 174, 126, 48.5],
  basilica: ['Notre-Dame Cathedral Basilica', 748, 467, 74, 40, 67],
  hall: ['ByWard Market Heritage Hall', 812, 648, 30, 97.1, 13.9],
  senate: ['Senate of Canada Building', 669, 769, 87, 97, 29.8],
  arts: ['National Arts Centre', 657, 842, 160, 127.6, 21.2],
  history: ['Canadian Museum of History', 325, 218, 186, 113, 35],
  portage: ['Place du Portage', 149, 208, 126, 92, 78],
  terrasses: ['Les Terrasses de la Chaudière', 96, 101, 92, 105, 124],
} as const;
export type Form = keyof typeof precinct | 'brick' | 'tower' | 'stone';
export interface Envelope {
  form: Form;
  width: number;
  depth: number;
  height: number;
}
export const survey = new WeakMap<Building, Envelope>();

// Pick a square cell pitch that minimises error on both axes. The shell can
// break into many smaller pieces without allocating metre cells in a city block.
export function shell(width: number, depth: number, height: number) {
  const a = width / M,
    b = depth / M;
  const floors = Math.max(1, Math.round(height / (M * FLOOR_Z)));
  let result = { w: 1, d: 1, floors, cellSize: 1 },
    score = Infinity;
  for (let k = 0; k <= 140; k++) {
    const c = 4 - k * 0.025,
      w = Math.round(a / c),
      d = Math.round(b / c);
    if (Math.min(w, d) < 2 || Math.max(w, d) > 64 || w * d * floors > 8192) continue;
    const cost = Math.hypot(w * c - a, d * c - b) + 0.00045 * w * d;
    if (cost < score) {
      result = { w, d, floors, cellSize: c };
      score = cost;
    }
  }
  if (!Number.isFinite(score)) throw Error('Split large Ottawa envelope ' + [a, b, height]);
  return result;
}

export function fillOttawa(t: Town) {
  const { cols, rows, surface } = t.surface;
  const occupied = new Uint8Array(cols * rows);
  function reserve(x: number, y: number, w: number, d: number, gap = 0) {
    const start = Math.max(0, Math.floor(x - gap)),
      end = Math.min(cols, Math.ceil(x + w + gap));
    for (let j = Math.max(0, Math.floor(y - gap)); j < Math.min(rows, Math.ceil(y + d + gap)); j++)
      occupied.fill(1, cols * j + start, cols * j + end);
  }
  for (let i = 0; i < occupied.length; i++) if (surface[i] === SURFACE_ID.water) occupied[i] = 1;
  for (const s of t.network.segments) {
    const r = s.width / 2 + s.shoulder + 0.55;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1],
        b = s.points[i];
      reserve(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y), r);
    }
  }
  const pitches = new Map<string, ReturnType<typeof shell>>();
  function place(
    form: Form,
    name: string,
    cx: number,
    cy: number,
    width: number,
    depth: number,
    height: number,
    required = false,
  ) {
    const dimensions = [width, depth, height].join(',');
    if (!pitches.has(dimensions)) pitches.set(dimensions, shell(width, depth, height));
    const size = pitches.get(dimensions)!,
      w = Math.max(width / M, size.w * size.cellSize),
      d = Math.max(depth / M, size.d * size.cellSize);
    const left = cx - w / 2,
      top = cy - d / 2;
    if (!required) {
      if (left < 2 || top < 2 || left + w > cols - 2 || top + d > rows - 2) return;
      for (let y = Math.floor(top); y < top + d; y++)
        for (let x = Math.floor(left); x < left + w; x++) if (occupied[y * cols + x]) return;
    }
    const key = required ? 'stone' : form;
    const a = archetypeById('ott-' + key);
    const rooms = Array.from({ length: size.floors }, (_, floor) => ({
      ...a.layout.rooms[0],
      id: 'floor' + floor,
      floor,
      x: 0,
      y: 0,
      w: 1,
      d: 1,
    }));
    const footprint = rooms.map(() => Array.from({ length: size.d }, () => '#'.repeat(size.w)));
    const b = createBuildingFromDefinition(
      { ...a, ...size, sections: undefined, footprint, layout: { partitions: false, rooms } },
      name,
      cx - (size.w * size.cellSize) / 2,
      cy - (size.d * size.cellSize) / 2,
    );
    survey.set(b, { form, width, depth, height });
    b.rooftop = [];
    t.buildings.push(b);
    reserve(left, top, w, d, 0.8);
  }
  for (const b of t.buildings) reserve(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, 1);
  for (const k of Object.keys(precinct) as (keyof typeof precinct)[]) {
    const [name, x, y, w, d, h] = precinct[k];
    place(k, name, x, y, w, d, h, true);
  }
  // Keep park paths and both approaches to the operating gear clear.
  t.props = t.props.filter(
    (p) =>
      !(
        (p.x > 587 && p.x < 612 && p.y > 495 && p.y < 740) ||
        (p.y > 712 && p.y < 728 && p.x > 450 && p.x < 611) ||
        (p.y > 599 && p.y < 612 && p.x > 710 && p.x < 855) ||
        (p.y > 143 && p.y < 159 && p.x > 385 && p.x < 558) ||
        (p.x > 541 && p.x < 559 && p.y > 162 && p.y < 508) ||
        t.buildings.some(
          (b) =>
            p.x + p.w > b.x - 0.5 &&
            p.x < b.x + b.w * b.cellSize + 0.5 &&
            p.y + p.d > b.y - 0.5 &&
            p.y < b.y + b.d * b.cellSize + 0.5,
        )
      ),
  );
  for (const p of t.props) reserve(p.x, p.y, p.w, p.d, 0.3);
  for (const [x, y, w, d] of [
    [0, 510, 612, 224],
    [590, 450, 21, 280],
    [611, 388, 90, 96],
    [604, 732, 42, 268],
    [614, 790, 92, 119],
    [710, 591, 125, 28],
    [316, 712, 380, 21],
    [245, 161, 307, 151],
    [381, 136, 184, 33],
    [284, 740, 126, 33],
    [618, 638, 74, 95],
    [796, 610, 28, 69],
    [439, 0, 120, 143],
  ])
    reserve(x, y, w, d);
  // City of Ottawa 3-D buildings, Centretown and Lowertown West.
  for (const [x, y, w, d, h] of lots) {
    const type = h >= 29 ? 'tower' : y < 733 ? 'brick' : 'stone';
    place(type, type === 'tower' ? 'Downtown Ottawa' : type === 'brick' ? 'Lowertown' : 'Centretown', x, y, w, d, h);
  }
  // Close gaps outside the two municipal survey tiles with full-size frontage
  // modules, including the Hull side and the Rideau Centre neighbourhood.
  const districts = [
    [5, 5, 460, 246, 'Hull'],
    [724, 738, 1038, 991, 'Sandy Hill'],
    [756, 5, 1038, 580, 'Lowertown'],
    [4, 737, 590, 995, 'Centretown'],
    [717, 582, 1038, 732, 'ByWard Market'],
    [660, 298, 728, 576, 'Sussex Drive'],
    [76, 628, 375, 723, 'Wellington Street'],
  ] as const;
  for (const [x0, y0, x1, y1, name] of districts) {
    const homes = name === 'Lowertown' || name === 'Hull';
    for (const [w, d, h] of homes
      ? [
          [39, 29, 17],
          [19, 24, 10],
          [12, 16, 9],
        ]
      : [
          [60, 48, 43],
          [36, 38, 24],
          [22, 26, 15],
          [16, 19, 12],
        ]) {
      for (let y = y0; y < y1 - d / 2; y += 3)
        for (let x = x0; x < x1 - w / 2; x += 3) {
          if (occupied[x + y * cols]) continue;
          const v = (x * 13 + y * 17) % 13;
          place(h < 21 ? 'brick' : h > 33 ? 'tower' : 'stone', name, x + w / 4, y + d / 4, w, d, h * (0.82 + v / 28));
        }
    }
  }
}
