import type { Town } from '../town';
import { createBuildingFromArchetype } from '../../structure/building';
import { SURFACE_ID } from '../terrain';
import { envelope } from './districtScale';

const types = {
  block: 'Courtyard offices',
  flat: 'Apartment house',
  terrace: 'Brick rowhouses',
  cross: 'Bay-front rowhouses',
};
type Type = keyof typeof types;
// Lots face the avenues first. Build down to walk-ups and rows in the gaps,
// admitting only complete footprints, with side alleys between the runs.
export function fillDistrict(town: Town) {
  const { cols, rows, surface } = town.surface;
  const blocked = new Uint8Array(cols * rows);
  const reserve = (x: number, y: number, w: number, d: number, margin = 0) => {
    const l = Math.max(0, Math.floor(x - margin)),
      r = Math.min(cols, Math.ceil(x + w + margin));
    if (l >= r) return;
    const end = Math.min(rows, Math.ceil(y + d + margin));
    for (let j = Math.max(0, Math.floor(y - margin)); j < end; j++) blocked.fill(1, j * cols + l, j * cols + r);
  };
  for (let i = 0; i < blocked.length; i++) if (surface[i] === SURFACE_ID.water) blocked[i] = 1;
  for (const b of town.buildings) reserve(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, 1);
  for (const p of town.props) reserve(p.x, p.y, p.w, p.d, 0.5);
  for (const seg of town.network.segments) {
    const r = seg.width / 2 + seg.shoulder + (seg.roadClass === 'driveway' ? 0.45 : 1.4);
    for (let k = 1; k < seg.points.length; k++) {
      const a = seg.points[k - 1],
        b = seg.points[k],
        n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
      for (let i = 0; i <= n; i++) reserve(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, 0, 0, r);
    }
  }
  // Mall, basins, Ellipse, the Capitol lawns, civic squares, and work areas.
  for (const [x, y, w, d] of [
    [0, 302, 915, 167],
    [349, 204, 157, 100],
    [308, 424, 191, 139],
    [0, 451, 406, 417],
    [652, 39, 80, 30],
    [981, 155, 109, 23],
    [656, 490, 49, 80],
    [1006, 794, 52, 43],
    [588, 195, 88, 115],
    [661, 28, 47, 22],
    [1008, 805, 39, 33],
    [798, 95, 53, 39],
    [804, 210, 124, 87],
    [914, 331, 84, 69],
    [915, 409, 82, 78],
    [617, 543, 35, 30],
    [727, 166, 36, 27],
    [443, 166, 33, 32],
    [1051, 311, 34, 22],
    [914, 648, 33, 39],
  ])
    reserve(x, y, w, d);
  for (const x of [710, 1036, 888]) reserve(x - 6, 0, 12, x === 710 ? 308 : 818);
  const dimensions = Object.fromEntries(Object.keys(types).map((k) => [k, envelope(k)]));
  function build(type: Type, x: number, y: number) {
    const { w, d } = dimensions[type],
      endX = Math.ceil(x + w),
      endY = Math.ceil(y + d);
    if (x < 3 || y < 3 || endX > cols - 3 || endY > rows - 3) return false;
    for (let j = y; j < endY; j++) for (let i = x; i < endX; i++) if (blocked[i + j * cols]) return false;
    const b = createBuildingFromArchetype('dc-' + type, types[type], x, y);
    town.buildings.push(b);
    reserve(x, y, w, d, 0.85);
    return true;
  }
  // Rectangles describe neighbourhoods, never individual scaled footprints.
  const blocks = [
    [4, 4, 563, 301],
    [573, 4, 799, 299],
    [790, 4, 977, 204],
    [941, 205, 1116, 304],
    [506, 474, 915, 567],
    [646, 576, 881, 703],
    [899, 506, 1116, 648],
    [925, 309, 1034, 403],
  ];
  const midrise = [
    [3, 3, 1116, 301],
    [918, 309, 1116, 567],
    [504, 472, 915, 564],
    [653, 577, 760, 703],
    [899, 576, 1116, 662],
    [944, 773, 1109, 865],
  ];
  const housing = [
    [3, 3, 1116, 301],
    [918, 308, 1116, 638],
    [504, 470, 915, 566],
    [657, 575, 757, 704],
    [892, 575, 1041, 676],
    [923, 768, 1116, 865],
    [1044, 718, 1116, 766],
  ];
  function strips(type: Type, areas: number[][], ystep: number, pass: number) {
    const { w, d } = dimensions[type];
    for (const [l, top, right, bottom] of areas) {
      for (let y = top + pass; y + d <= bottom; y += ystep) {
        const reverse = (y + pass) % 2 === 1;
        for (let i = 0; i + w <= right - l;) {
          const x = reverse ? right - Math.ceil(w) - i : l + i;
          if (build(type, x, y)) i += Math.ceil(w + 0.85) + 1;
          else i += 2;
        }
      }
    }
  }
  // First anchor larger floor plates on the principal commercial streets.
  for (const y of [6, 63, 115, 169, 209, 246, 267, 474, 533, 577, 610]) {
    for (let x = y < 300 ? 4 : y < 570 ? 504 : 663; x < 1082;) {
      if ((y < 300 && x > 978) || (y > 570 && x > 1040)) break;
      if (build('block', x, y)) x += 39;
      else x += 2;
    }
  }
  strips('block', blocks, 4, 0);
  strips('flat', midrise, 15, 0);
  strips('flat', midrise, 15, 6);
  strips('terrace', housing, 11, 0);
  strips('cross', housing, 4, 0);
  strips('terrace', housing, 11, 5);
}
