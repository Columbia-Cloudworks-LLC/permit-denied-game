import { EncounterField, FIELD_SIDE } from './encounterField';
import { SpatialHash } from './spatial';
import { terrainTraversalAt } from '../world/terrainFeatures';
import { offset, range, type Point } from '../game/worksSites';
import type { Town } from '../world/town';
import type { Prop } from '../structure/types';
import { vehicleDefinition } from '../vehicle/definitions';

export const species = {
  moose: {
    name: 'Bull moose',
    size: 7,
    speed: 13,
    force: 10,
    step: 2.5,
    warning: 'Bulls turn on intruders. A raised blade costs 15 heat and 10 track stress.',
  },
  caribou: {
    name: 'Caribou',
    size: 22,
    speed: 14,
    force: 6,
    step: 1.7,
    warning: 'A wide crossing. Each rank can hit the same car again. Get behind the herd to drive it forward.',
  },
  muskox: {
    name: 'Muskoxen',
    size: 7,
    speed: 9,
    force: 12,
    step: 2.4,
    warning: 'The crescent stops a slow push. Drop a flare behind the horns to break formation.',
  },
  bison: {
    name: 'Bison',
    size: 10,
    speed: 11,
    force: 11,
    step: 2.45,
    warning: 'Bulls charge approaching engines. Put a patrol between you and the lead bull.',
  },
  gator: {
    name: 'Drain gators',
    size: 5,
    speed: 8,
    force: 5,
    step: 2.5,
    warning:
      'A burst main draws gators out of the drains. They spin tires and bite exposed tracks. Face them blade down.',
  },
  elk: {
    name: 'Elk',
    size: 12,
    speed: 13,
    force: 7,
    step: 2,
    warning: 'A fast, narrow break away from noise. Slam the blade behind the herd to scatter it.',
  },
  deer: {
    name: 'Whitetails',
    size: 16,
    speed: 13,
    force: 4.8,
    step: 1.7,
    warning: 'Light on their feet. Drive several ranks through the same patrol to spin it out.',
  },
  boar: {
    name: 'Feral hogs',
    size: 14,
    speed: 10,
    force: 6,
    step: 1.6,
    warning: 'Hogs rush a close engine in a tight pack. Their low charge chews up exposed tracks.',
  },
} as const;
export type Species = keyof typeof species;
export function localHerds(region: string): [Species, Species] {
  const state = region.slice(3);
  if (region === 'US-AK') return ['moose', 'caribou'];
  if (region === 'CA-NU') return ['muskox', 'caribou'];
  if (region === 'CA-NT' || region === 'CA-YT') return ['caribou', 'muskox'];
  if (region.startsWith('CA-')) {
    if (['AB', 'SK', 'MB'].includes(state)) return ['bison', 'moose'];
    if (['NL', 'QC'].includes(state)) return ['moose', 'caribou'];
    return ['moose', state === 'BC' ? 'elk' : 'deer'];
  }
  if (['LA', 'FL', 'GA', 'MS', 'SC', 'AL'].includes(state)) return ['gator', 'boar'];
  if (['ND', 'SD', 'OK', 'NE', 'KS', 'MT', 'WY'].includes(state)) return ['bison', 'elk'];
  if (['ME', 'NH', 'VT', 'MN', 'WI'].includes(state)) return ['moose', 'deer'];
  if (['CO', 'UT', 'WA', 'OR', 'ID', 'AZ', 'NM', 'KY', 'PA', 'CA', 'NV'].includes(state)) return ['elk', 'deer'];
  if (['HI', 'TX', 'AR', 'TN', 'NC'].includes(state))
    return ['boar', state === 'HI' ? 'boar' : state === 'TX' ? 'gator' : 'deer'];
  return ['deer', 'boar'];
}

const fragile =
  /^(fence.*|mailbox|trash-can|traffic-barrel|barricade|bench|cone|sign|parking-meter|patio.*|picnic-table|fire-hydrant)$/;
type Box = Point & { w: number; d: number };
export function habitat(town: Town) {
  const barriers = new SpatialHash<Box>(5),
    brush = new SpatialHash<Prop>(4),
    boxes: Box[] = [];
  for (const b of town.buildings) {
    if (b.fullyDown || b.retired) continue;
    const box = { x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize };
    barriers.insert(b.x, b.y, box.w, box.d, box);
  }
  for (const p of town.props) {
    if (p.broken) continue;
    if (fragile.test(p.assetId)) brush.insert(p.x, p.y, p.w, p.d, p);
    else if (p.w > 0.08 && p.d > 0.08) barriers.insert(p.x, p.y, p.w, p.d, p);
  }
  function clear(x: number, y: number) {
    if (
      x < town.minX ||
      y < town.minY ||
      x > town.maxX ||
      y > town.maxY ||
      terrainTraversalAt(town.features, x, y, town.surface) !== 'open'
    )
      return false;
    for (const b of barriers.query(x - 0.45, y - 0.45, 0.9, 0.9, boxes))
      if (x > b.x - 0.45 && x < b.x + b.w + 0.45 && y > b.y - 0.45 && y < b.y + b.d + 0.45) return false;
    return true;
  }
  return { brush, clear };
}
export type Habitat = ReturnType<typeof habitat>;
export const bearing = (p: Point, q: Point) => Math.atan2(q.y - p.y, q.x - p.x);
export function lineOpen(f: EncounterField, p: Point, q: Point) {
  const n = Math.ceil(range(p, q) / 0.42);
  let prev = f.cell(p.x, p.y);
  for (let i = 1; i <= n; i++) {
    const at = f.cell(p.x + ((q.x - p.x) * i) / n, p.y + ((q.y - p.y) * i) / n);
    if (!f.canStep(prev, at)) return false;
    prev = at;
  }
  return true;
}
export function ground(f: EncounterField, i: number) {
  return { x: f.x(i), y: f.y(i), z: f.height(i) };
}

// Rank grazing patches by the width of the open approach to the road.
// Keep the actual animals in the connected component of that crossing.
export function crossing(t: Town, map: Habitat, at: Point, kind: Species, avoid?: Point) {
  const field = new EncounterField(t, map.clear, 0, at);
  if (field.target < 0) return;
  const anchor = ground(field, field.target),
    info = species[kind];
  const start = { x: t.spawnX, y: t.spawnY };
  const cars = t.vehicles
    .filter((v) => !v.layer && range(v, anchor) < 47)
    .map((v) => ({ x: v.x, y: v.y, r: vehicleDefinition(v.definitionId).length * v.scale * 0.5 + 0.9 }));
  const blocked = (p: Point) =>
    range(p, start) < 7.2 ||
    !!(avoid && range(p, avoid) < 9) ||
    cars.some((v) => Math.abs(v.x - p.x) < v.r && range(v, p) < v.r);
  let best = -Infinity,
    patch = anchor;
  for (let j = 0; j < 32; j++) {
    const a = (j * Math.PI) / 16;
    for (let r = 15; r >= 8; r -= 3) {
      const u = offset(anchor, a, r),
        cell = field.cell(u.x, u.y);
      if (!field.reachable(cell) || blocked(u) || !lineOpen(field, u, anchor)) continue;
      let score = r + Math.min(17, range(start, u)) * 0.5 + Math.abs(Math.cos(a + Math.PI / 4)) * 3;
      for (const m of [-4, -2, 2, 4]) {
        const wing = offset(u, a + Math.PI / 2, m);
        if (!blocked(wing) && lineOpen(field, wing, offset(anchor, a + Math.PI / 2, m * 0.6))) score += 2;
      }
      if (score > best) {
        patch = ground(field, cell);
        best = score;
      }
    }
  }
  const candidates: { i: number; cost: number }[] = [];
  for (let i = 0; i < FIELD_SIDE * FIELD_SIDE; i++) {
    if (!field.reachable(i)) continue;
    const p = ground(field, i),
      gap = range(p, patch);
    if (gap > 10 || range(p, anchor) < 5 || blocked(p)) continue;
    candidates.push({ i, cost: gap + (lineOpen(field, p, anchor) ? 0 : 5) });
  }
  candidates.sort((a, b) => a.cost - b.cost);
  const places: ReturnType<typeof ground>[] = [];
  for (const entry of candidates) {
    const p = ground(field, entry.i);
    if (places.some((q) => range(q, p) < info.step)) continue;
    places.push(p);
    if (places.length === info.size) break;
  }
  if (!places.length) return;
  const angle = bearing(places[0], anchor);
  // The shield is a real bowed line with horns facing the road.
  if (kind === 'muskox') {
    const bow: typeof places = [];
    for (const i of [0, 1, -1, 2, -2, 3, -3]) {
      const aim = offset(offset(places[0], angle + Math.PI / 2, i * 2.25), angle, -0.45 * i * i);
      const fit = candidates.find(({ i }) => {
        const p = ground(field, i);
        return range(p, aim) < 1.35 && bow.every((q) => range(q, p) > 1.95);
      });
      if (fit) bow.push(ground(field, fit.i));
    }
    if (bow.length >= 4) places.splice(0, places.length, ...bow);
  }
  return { field, anchor, places, angle };
}
