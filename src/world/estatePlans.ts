import { estateGround } from './estateGround';
import { STATE_ESTATES } from './estateRegions';
import { sharedRoomEdge, type RoomRecipe } from '../structure/construction';
import { ARCHETYPES, archetypeById, type Archetype } from './archetypes';
import { instantiateBuildingSite, type BuildingSite } from './buildingSites';

type Pad = { x: number; y: number };
type Block = Pad & { w: number; d: number };
type Form =
  | 'patio'
  | 'ridge'
  | 'stagger'
  | 'pavilion'
  | 'portal'
  | 'ell'
  | 'step'
  | 'lagoon'
  | 'prairie'
  | 'pine'
  | 'gallery'
  | 'veranda'
  | 'court';
type Drive = 'avenue' | 'switchback' | 'court' | 'crescent' | 'terrace' | 'island';
type Ground = 'orchard' | 'bluff' | 'casita' | 'park' | 'pool' | 'lodge' | 'crescent' | 'cove' | 'court';

// The first two pads are offices, then the gate lodge, garden lodge, motor
// house, service cottage and the 16 x 8 leisure garden. Site coordinates.
const grounds: Record<Ground, [number, number][]> = {
  orchard: [
    [7, 10],
    [54, 29],
    [24, 44],
    [51, 4],
    [10, 42],
    [57, 17],
    [6, 24],
  ],
  bluff: [
    [8, 34],
    [54, 7],
    [42, 44],
    [10, 3],
    [51, 44],
    [9, 20],
    [47, 24],
  ],
  casita: [
    [6, 18],
    [54, 31],
    [42, 44],
    [15, 46],
    [56, 3],
    [58, 19],
    [6, 30],
  ],
  park: [
    [7, 7],
    [54, 17],
    [24, 44],
    [51, 45],
    [9, 20],
    [15, 43],
    [47, 29],
  ],
  pool: [
    [8, 31],
    [54, 10],
    [23, 43],
    [56, 43],
    [8, 2],
    [10, 20],
    [47, 25],
  ],
  lodge: [
    [6, 17],
    [54, 38],
    [42, 45],
    [53, 18],
    [9, 44],
    [9, 2],
    [6, 31],
  ],
  crescent: [
    [6, 9],
    [54, 37],
    [23, 44],
    [12, 38],
    [57, 9],
    [10, 25],
    [47, 22],
  ],
  cove: [
    [7, 38],
    [54, 18],
    [42, 44],
    [9, 9],
    [55, 32],
    [63, 4],
    [6, 24],
  ],
  court: [
    [7, 26],
    [54, 6],
    [23, 44],
    [49, 45],
    [6, 11],
    [8, 42],
    [47, 28],
  ],
};
// Form, length of extensions, arrival, entrance axis, rear setback, grounds.
// Hawaiʻi has its own historic precinct. Keep these choices stable across seeds.
const plans: Record<string, [Form, number, Drive, number, number, Ground]> = {
  AL: ['pavilion', 3, 'avenue', 34, 10, 'orchard'],
  AK: ['stagger', 3, 'switchback', 30, 8, 'bluff'],
  AZ: ['patio', 3, 'court', 39, 9, 'casita'],
  AR: ['ell', 4, 'switchback', 31, 12, 'park'],
  CA: ['step', 4, 'terrace', 33, 8, 'pool'],
  CO: ['ridge', 4, 'switchback', 33, 9, 'lodge'],
  CT: ['pavilion', 2, 'avenue', 37, 11, 'crescent'],
  DE: ['court', 1, 'crescent', 34, 9, 'cove'],
  FL: ['lagoon', 3, 'crescent', 32, 10, 'pool'],
  GA: ['pavilion', 4, 'island', 35, 8, 'orchard'],
  ID: ['pine', 2, 'island', 39, 11, 'bluff'],
  IL: ['prairie', 3, 'avenue', 33, 8, 'crescent'],
  IN: ['ell', 3, 'crescent', 35, 10, 'orchard'],
  IA: ['prairie', 4, 'island', 38, 10, 'park'],
  KS: ['step', 3, 'terrace', 36, 8, 'lodge'],
  KY: ['gallery', 1, 'avenue', 37, 8, 'orchard'],
  LA: ['gallery', 3, 'crescent', 39, 10, 'cove'],
  ME: ['pine', 4, 'switchback', 38, 7, 'bluff'],
  MD: ['pavilion', 1, 'terrace', 34, 11, 'court'],
  MA: ['court', 3, 'avenue', 35, 10, 'crescent'],
  MI: ['lagoon', 1, 'terrace', 33, 8, 'cove'],
  MN: ['stagger', 4, 'switchback', 40, 9, 'lodge'],
  MS: ['lagoon', 2, 'island', 31, 9, 'pool'],
  MO: ['ell', 2, 'terrace', 36, 10, 'crescent'],
  MT: ['ridge', 2, 'island', 37, 8, 'orchard'],
  NE: ['prairie', 2, 'crescent', 34, 12, 'bluff'],
  NV: ['step', 2, 'court', 39, 10, 'casita'],
  NH: ['pine', 3, 'switchback', 32, 11, 'lodge'],
  NJ: ['lagoon', 4, 'island', 36, 9, 'cove'],
  NM: ['portal', 4, 'court', 30, 12, 'court'],
  NY: ['gallery', 4, 'island', 36, 7, 'bluff'],
  NC: ['ell', 1, 'crescent', 32, 8, 'orchard'],
  ND: ['prairie', 1, 'switchback', 36, 11, 'cove'],
  OH: ['court', 2, 'avenue', 32, 9, 'park'],
  OK: ['patio', 1, 'court', 35, 11, 'pool'],
  OR: ['stagger', 2, 'switchback', 30, 10, 'crescent'],
  PA: ['gallery', 2, 'avenue', 35, 12, 'park'],
  RI: ['court', 4, 'crescent', 36, 10, 'pool'],
  SC: ['veranda', 2, 'crescent', 34, 10, 'cove'],
  SD: ['ridge', 3, 'avenue', 36, 11, 'court'],
  TN: ['veranda', 4, 'island', 34, 8, 'lodge'],
  TX: ['patio', 4, 'court', 34, 8, 'orchard'],
  UT: ['portal', 2, 'terrace', 38, 9, 'casita'],
  VT: ['veranda', 1, 'avenue', 37, 11, 'lodge'],
  VA: ['veranda', 3, 'avenue', 34, 9, 'court'],
  WA: ['stagger', 1, 'terrace', 37, 9, 'park'],
  WV: ['pine', 1, 'terrace', 31, 10, 'bluff'],
  WI: ['ridge', 1, 'island', 38, 9, 'cove'],
  WY: ['portal', 3, 'switchback', 32, 9, 'lodge'],
};

// Construction cells relative to the existing eight-bay great hall. Each
// rectangle shares a wall with a previous room. The voids are open air.
function extensions(form: Form, n: number): Block[] {
  const west = (w: number, y: number, d: number) => ({ x: -w, y, w, d });
  const east = (w: number, y: number, d: number) => ({ x: 8, y, w, d });
  switch (form) {
    case 'patio':
      return [west(3, 1, 9 + n), east(3, 1, 9 + n), { x: -5, y: 6 + n, w: 2, d: 4 }];
    case 'ridge':
      return [west(4 + n, -2, 6), east(4, 3, 6), { x: -4 - n, y: 4, w: 3, d: 3 }];
    case 'stagger':
      return [west(4, -n, 5 + n), east(5, 4, 4), { x: 10, y: 8, w: 3, d: 2 + n }];
    case 'pavilion':
      return [west(3, 2, 3), east(3, 2, 3), { x: -7, y: 0, w: 4, d: 6 + n }, { x: 11, y: 0, w: 4, d: 6 + n }];
    case 'portal':
      return [west(4, 2, 7 + n), east(5, 1, 4), { x: -4, y: 9 + n, w: 6, d: 3 }];
    case 'ell':
      return [west(5, -1, 5), east(4, 2, 8 + n)];
    case 'step':
      return [west(3, 3, 4), east(4, 0, 4), { x: -7, y: 5, w: 4, d: 3 + n }, { x: 12, y: -n, w: 3, d: 4 + n }];
    case 'lagoon':
      return [west(3, 2, 7 + n), east(5, -2, 6), { x: 13, y: 0, w: 3, d: 6 }];
    case 'prairie':
      return [west(5 + n, 1, 4), east(5, 1, 4), { x: 10, y: 5, w: 3, d: 4 }];
    case 'pine':
      return [west(4, 3, 3 + n), east(3, 0, 4), { x: 8, y: 4, w: 6, d: 3 }, { x: 11, y: 7, w: 3, d: 3 }];
    case 'gallery':
      return [west(6, 3, 3), east(4, 3, 3), { x: -6, y: -n, w: 3, d: 3 + n }, { x: 8, y: -n, w: 4, d: 3 + n }];
    case 'veranda':
      return [west(4 + n, 0, 5), east(4 + n, 0, 5), { x: -4 - n, y: 5, w: 3, d: 3 }, { x: 9 + n, y: 5, w: 3, d: 3 }];
    case 'court':
      return [west(4, -2, 10 + n), east(4, -2, 10 + n)];
  }
}

function footprint(state: string, portal: Pad) {
  const [form, n, drive, axis, rear, ground] = plans[state];
  const boxes = extensions(form, n);
  const base = { x: -Math.min(...boxes.map((b) => b.x)), y: -Math.min(0, ...boxes.map((b) => b.y)), w: 8, d: 7 };
  const arms = boxes.map((b) => ({ ...b, x: b.x + base.x, y: b.y + base.y }));
  const w = Math.max(...arms.map((b) => b.x + b.w)),
    d = Math.max(base.y + 7, ...arms.map((b) => b.y + b.d));
  const mansion = { x: axis - (4 + base.x) * 1.15, y: rear };
  const [west, east, lodge, pavilion, garage, service, garden] = grounds[ground].map(([x, y], i) => ({
    x: x + (i === 6 ? 0 : (n - 2) * [0.6, 0.45, 0.5, 0.9, 0.65, 0.7][i]),
    y: y + (i === 6 ? 0 : (n - 2) * [0.65, -0.6, -0.4, 0.45, -0.5, 0.65][i]),
  }));
  // Set the lodge back from the inside of the tightest left turns.
  if (lodge.x < 35 && (drive === 'switchback' || drive === 'crescent' || drive === 'court')) lodge.y += 2.35;
  const pads: Record<string, Pad> = {
    mansion,
    'admin-west': west,
    'admin-east': east,
    'gate-south': lodge,
    'gate-north': pavilion,
    garage,
    service,
  };
  const equipment: Record<string, Pad> = {
    'court-tree-w': { x: 19, y: 39.9 + n * 0.25 },
    'court-tree-e': { x: drive === 'crescent' && axis > 37 ? 51 : 48, y: 41 + n * 0.4 },
    'lamp-s': { x: 30, y: 49 },
    'lamp-n': { x: 40, y: 49 },
    'car-west': { x: garage.x + 1.8, y: garage.y + 6.6 },
    'hedge-w': { x: lodge.x, y: lodge.y + 5.4 },
    'hedge-e': { x: lodge.x + 3.8, y: lodge.y + 5.4 },
  };
  const entry = rear + (base.y + base.d) * 1.15;
  return {
    X: portal.x - 35,
    Y: portal.y - 58,
    form,
    n,
    drive,
    axis,
    entry,
    rear,
    ground,
    garden,
    pads,
    equipment,
    base,
    arms,
    w,
    d,
  };
}
export type EstateFootprint = ReturnType<typeof footprint>;

export function estatePlan(state: string, portal: Pad) {
  const site = footprint(state, portal);
  return { ...site, landscape: estateGround(site, STATE_ESTATES[state][0]) };
}
export type EstatePlan = ReturnType<typeof estatePlan>;

// Bake the wings into the landmark itself. The renderer and simulation use
// exactly the same offsets. Upper floors stay over the original hall.
export function estateHouse(plan: EstatePlan, a: Archetype): Archetype {
  const { w, d, base, arms } = plan;
  const shift = <T extends Pad>(r: T) => ({ ...r, x: r.x + base.x, y: r.y + base.y });
  const project = <T extends Block>(r: T) => ({
    ...r,
    x: (r.x * a.w + base.x) / w,
    y: (r.y * a.d + base.y) / d,
    w: (r.w * a.w) / w,
    d: (r.d * a.d) / d,
  });
  const rooms: RoomRecipe[] = a.layout.rooms.map(project);
  const connections = [...(a.layout.connections ?? [])];
  arms.forEach((r, i) => {
    const room: RoomRecipe = {
      id: 'gallery-' + i,
      kind: 'living',
      floor: 0,
      x: r.x / w,
      y: r.y / d,
      w: r.w / w,
      d: r.d / d,
      finish: 'plank',
      contents: [{ id: 'settee-' + i, kind: 'sofa', x: 0.15, y: 0.16, w: 0.45, d: 0.28, h: 0.8, rotation: 0 }],
    };
    for (const prev of rooms)
      if (prev.floor === 0 && sharedRoomEdge(room, prev))
        connections.push({ a: prev.id, b: room.id, at: 0.5, width: 0.32 });
    rooms.push(room);
  });
  const footprint = a.footprint.map((layer, i) =>
    Array.from({ length: d }, (_, y) =>
      Array.from({ length: w }, (_, x) => {
        if (!i && arms.some((r) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.d)) return '#';
        return layer[y - base.y]?.[x - base.x] ?? '.';
      }).join(''),
    ),
  );
  return {
    ...a,
    w,
    d,
    footprint,
    features: { ...a.features, porch: false },
    layout: { ...a.layout, rooms, connections, stairs: a.layout.stairs?.map(project) },
    sections: a.sections?.map(shift),
    floorVoids: a.floorVoids?.map(shift),
    facadeDetails: a.facadeDetails?.map((f) => ({ ...f, gx: f.gx + base.x, gy: f.gy + base.y })),
    openings: a.openings.map((o) => ({ ...o, cell: shift({ x: 4, y: 6 }) })),
  };
}

export function placeEstate(plan: EstatePlan, site: BuildingSite, id: string) {
  const def = estateHouse(plan, archetypeById(id));
  return instantiateBuildingSite(
    {
      ...site,
      buildings: site.buildings.map((b) => ({
        ...b,
        ...plan.pads[b.id],
        building: b.id === 'mansion' ? id : b.building,
      })),
      equipment: site.equipment.map((p) => ({ ...p, ...plan.equipment[p.id] })),
    },
    plan.X,
    plan.Y,
    [def, ...ARCHETYPES.filter((a) => a.id !== id)],
  );
}
