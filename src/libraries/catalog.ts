import { BUILDING_FILES, parseBuildingPackages } from '../world/archetypes';

const brick = 'brick-mixed-use',
  concrete = 'concrete-bearing',
  timber = 'timber-house',
  steel = 'steel-hall';
type Wing = [name: string, x: number, y: number, w: number, d: number, floor?: number, levels?: number];
function library(
  key: string,
  name: string,
  wall: number,
  trim: number,
  construction: string,
  wings: Wing[],
  peak = 0,
  entry = 3,
) {
  return { key, id: 'library-' + key, name: name + ' Library', wall, trim, construction, wings, peak, entry };
}

// Each wing is an occupied rectangle. Coordinates are in structural cells.
export const libraries = [
  library(
    'carnegie',
    'Carnegie Classical Revival',
    0xad533f,
    0x38615c,
    brick,
    [
      ['reading-parlors', 0, 4, 11, 5],
      ['rear-stacks', 3, 0, 5, 4],
    ],
    1.05,
    5,
  ),
  library(
    'beaux-arts',
    'Beaux-Arts Central',
    0xe9dfc6,
    0x486268,
    concrete,
    [
      ['grand-hall', 4, 0, 7, 9],
      ['upper-reading', 4, 0, 7, 9, 1],
      ['west-stacks', 0, 0, 4, 9, 0, 2],
      ['east-stacks', 11, 0, 4, 9, 0, 2],
    ],
    0,
    5,
  ),
  library(
    'gothic',
    'Collegiate Gothic',
    0x918d85,
    0x39435a,
    brick,
    [
      ['nave', 2, 0, 5, 12, 0, 2],
      ['west-carrels', 0, 1, 2, 10],
      ['east-carrels', 7, 1, 2, 10],
    ],
    1.3,
  ),
  library('romanesque', 'Richardsonian Romanesque', 0x92513b, 0x44545b, brick, [
    ['fireplace-hall', 0, 4, 11, 5],
    ['archives', 0, 0, 5, 4],
    ['tower-nook', 8, 6, 3, 3, 1],
  ]),
  library(
    'georgian',
    'Georgian Revival',
    0xa44734,
    0x30544b,
    brick,
    [
      ['circulation', 4, 0, 3, 7],
      ['parlor', 0, 0, 4, 7],
      ['stacks', 7, 0, 4, 7],
    ],
    0.62,
  ),
  library('brutalist', 'Brutalist Concrete Fortress', 0x989588, 0x354346, concrete, [
    ['atrium', 0, 0, 11, 9, 0, 3],
  ]),
  library('pavilion', 'Mid-Century Modern Pavilion', 0xd3aa70, 0x20655d, steel, [
    ['low-stacks', 0, 0, 13, 3],
    ['west-reading', 0, 3, 4, 3],
    ['east-reading', 9, 3, 4, 3],
    ['lobby', 0, 6, 13, 3],
  ]),
  library(
    'formalist',
    'New Formalist Civic',
    0xece8d9,
    0x344a59,
    concrete,
    [['reading-deck', 0, 0, 11, 11, 0, 2]],
    0,
    5,
  ),
  library(
    'googie',
    'Googie Space-Age',
    0xe4b578,
    0x008884,
    steel,
    [
      ['fan-hall', 0, 3, 13, 5],
      ['reference', 2, 0, 9, 3],
    ],
    0,
    5,
  ),
  library('bermed', 'Earth-Sheltered', 0x968e73, 0x395744, concrete, [
    ['quiet-stacks', 0, 0, 11, 4],
    ['west-study', 0, 4, 3, 4],
    ['east-study', 8, 4, 3, 4],
    ['vestibule', 3, 4, 5, 2],
  ]),
  library('flagship', 'High-Tech Glass Flagship', 0x59899b, 0x203f56, steel, [
    ['cafe', 0, 0, 13, 9],
    ['atrium', 0, 0, 13, 9, 1, 2],
    ['sky-reading', 2, 0, 9, 7, 3],
  ]),
  library('timber', 'Pacific Northwest Mass Timber', 0xc07d44, 0x394c47, timber, [
    ['fireplace-lounge', 0, 0, 15, 6],
  ]),
  library(
    'postmodern',
    'Postmodern Civic',
    0xb45a44,
    0x28626d,
    brick,
    [
      ['teen-media', 0, 0, 11, 8],
      ['local-history', 0, 0, 11, 8, 1],
      ['rotunda', 7, 4, 4, 4, 2],
    ],
    1.34,
    5,
  ),
  library('net-zero', 'Net-Zero Eco', 0xcb9f64, 0x396c51, steel, [
    ['maker-space', 0, 0, 5, 6],
    ['spine', 5, 0, 5, 6],
    ['study-pods', 10, 0, 5, 6],
  ]),
  library(
    'podium',
    'Urban Mixed-Use Podium',
    0x7d999e,
    0x9f3931,
    concrete,
    [
      ['pickup', 0, 0, 11, 10],
      ['mezzanine', 0, 0, 11, 10, 1],
      ['offices', 2, 1, 7, 6, 2, 6],
    ],
    0,
    5,
  ),
  library('suburban', 'Suburban Brick Branch', 0xba6948, 0x355665, brick, [
    ['children', 0, 0, 4, 8],
    ['returns', 4, 0, 5, 8],
    ['computer-bank', 9, 0, 4, 5],
    ['meeting', 9, 5, 4, 3],
  ]),
  library('pueblo', 'Southwestern Pueblo Mission', 0xe0ac77, 0x99482e, brick, [
    ['plaza-hall', 0, 0, 13, 4],
    ['west-stacks', 0, 4, 4, 4],
    ['east-reading', 9, 4, 4, 4],
  ]),
  library('prairie', 'Small-Town Prairie', 0xe3d29f, 0x41635e, timber, [
    ['town-hall', 0, 0, 5, 6],
    ['office', 0, 6, 2, 2],
    ['porch', 2, 6, 3, 2],
  ]),
  library('mill', 'Converted Industrial Mill', 0x994634, 0x354444, steel, [
    ['loft-stacks', 0, 0, 13, 9, 0, 2],
    ['study', 13, 0, 2, 9, 0, 2],
  ]),
  library('storefront', 'Strip-Mall Storefront', 0xdbc5a7, 0x265882, steel, [
    ['shop-stacks', 0, 3, 5, 9],
    ['office', 0, 0, 3, 3],
    ['restroom', 3, 0, 2, 3],
  ]),
];
export type Library = (typeof libraries)[number];

function furniture(name: string, w: number, d: number) {
  const contents: {
    id: string;
    kind: string;
    x: number;
    y: number;
    w: number;
    d: number;
    h: number;
    rotation: number;
  }[] = [];
  function add(kind: string, x: number, y: number, width: number, depth: number, h: number) {
    contents.push({
      id: kind + '-' + contents.length,
      kind,
      x: x / w,
      y: y / d,
      w: width / w,
      d: depth / d,
      h,
      rotation: 0,
    });
  }
  if (name === 'restroom') {
    add('partition', 0.9, 0.2, 0.12, 1.4, 1.6);
    add('toilet', 0.18, 0.33, 0.52, 0.76, 0.74);
    add('toilet', 1.28, 0.33, 0.52, 0.76, 0.74);
  } else if (name === 'reading-parlors') {
    add('counter', 4.25, 2.87, 2.5, 0.64, 0.94);
    for (const x of [0.28, w - 0.86]) add('shelf', x, 0.4, 0.58, d - 0.86, 1.48);
    for (const x of [1.43, w - 3.42]) {
      for (const y of [0.78, 2.69]) add('table', x, y, 1.99, 0.84, 0.72);
    }
  } else if (name === 'fan-hall') {
    for (let i = -2; i <= 2; i++) {
      add('counter', w / 2 - 0.46 + i * 0.94, 2.92 - 0.21 * i * i, 0.91, 0.52, 0.93);
      add('table', w / 2 - 0.6 + i * 2.28, 0.37 + 0.15 * i * i, 1.18, 0.7, 0.72);
    }
    for (const x of [0.27, w - 0.83]) add('shelf', x, 0.45, 0.56, d - 0.92, 1.21);
  } else if (name === 'fireplace-lounge') {
    for (const x of [0.4, 2.22, 4.04]) add('shelf', x, 0.33, 0.56, 4.91, 1.55);
    for (const y of [0.66, 2.65]) add('table', 5.48, y, 2.67, 0.82, 0.72);
    add('counter', 5.48, 4.54, 2.67, 0.57, 0.94);
    add('radiator', 11.27, 0.08, 1.78, 0.35, 1.28);
    for (const x of [9.25, 12.31]) add('sofa', x, 2.24, 2.07, 0.9, 0.84);
    add('table', 10.8, 1.09, 2.24, 0.65, 0.5);
  } else if (name === 'tower-nook') {
    add('shelf', 0.15, 0.23, 0.52, 2.25, 1.42);
    add('sofa', 2.13, 0.29, 0.76, 1.65, 0.8);
  } else if (name === 'study-pods') {
    for (const x of [0.26, 2.85]) {
      for (const y of [0.26, 3.29]) add('office-desk', x, y, 1.72, 0.72, 0.81);
      add('partition', x, 2.26, 1.76, 0.12, 1.78);
    }
    add('partition', 2.4, 0.28, 0.14, 4.08, 1.78);
  } else if (name === 'cafe') {
    for (const x of [0.32, w - 1]) add('shelf', x, 0.47, 0.58, d - 1, 1.36);
    add('counter', 3.1, 1, 6.65, 0.78, 1.02);
    for (const x of [2.35, 4.64, 7.29, 9.6]) for (const y of [3.4, 5.58]) add('table', x, y, 1.01, 0.76, 0.73);
  } else if (name === 'returns') {
    for (const x of [0.22, 3.97]) add('shelf', x, 0.47, 0.62, 4.71, 1.5);
    add('counter', 1.33, 4.72, 2.23, 0.66, 0.94);
    add('cabinet', 0.22, 6.65, 0.93, 0.74, 1.04);
  } else if (name === 'town-hall') {
    for (const x of [0.15, w - 0.65]) add('shelf', x, 0.25, 0.5, d - 0.65, 1.56);
    for (const y of [0.94, 2.72]) add('table', 1.26, y, 2.41, 0.78, 0.73);
    add('counter', 1.27, 4.53, 1.91, 0.62, 0.94);
  } else if (/office|computer|maker|study|carrel/.test(name)) {
    for (let y = 0.5; y < d - 1; y += 2)
      for (let x = 0.3; x < w - 1; x += 2) add('office-desk', x, y, 1, 0.65, 0.82);
  } else if (/stacks|archives/.test(name)) {
    for (let x = 0.35; x < w - 0.6; x += 1.65)
      add('shelf', x, 0.3, 0.53, d * 0.56, name === 'low-stacks' ? 0.85 : 1.65);
    if (name === 'shop-stacks') add('counter', 0.3, d - 2, 1.65, 0.65, 0.95);
  } else if (name === 'atrium') {
    for (const x of [0.35, w - 1]) add('shelf', x, 0.6, 0.55, d - 0.95, 1.45);
    for (const x of [1.6, w - 3]) add('table', x, d - 2, 1.35, 0.75, 0.7);
  } else {
    if (w >= 4) {
      for (const x of [0.2, w - 0.72]) add('shelf', x, 0.35, 0.52, d * 0.72, name === 'children' ? 0.84 : 1.35);
      for (let y = 1; y < d - 1.8; y += 2)
        for (let x = 1.2; x < w - 2.3; x += 2.65) add('table', x, y, 1.22, 0.72, 0.72);
    }
    if (!/reading|nave|meeting|parlor|nook|rotunda|history|mezzanine/.test(name))
      add('counter', w * 0.31, d - 0.97, w * 0.38, 0.54, 0.94);
  }
  return contents;
}
const files: Record<string, unknown> = Object.fromEntries(
  Object.entries(BUILDING_FILES).filter(([path]) => path.endsWith('.construction.json')),
);
for (const c of libraries) {
  const sections = c.wings.map(([id, x, y, w, d, floor = 0, floors = 1]) => {
    const layout = id + '.layout.json';
    files[c.id + '/' + layout] = {
      partitions: true,
      connections: [],
      rooms: [
        {
          id: 'room',
          kind: 'living',
          floor: 0,
          x: 0,
          y: 0,
          w: 1,
          d: 1,
          finish: c.construction === timber ? 'plank' : 'linoleum',
          contents: furniture(id, w, d),
        },
      ],
    };
    return { id, role: id, x, y, w, d, floor, floors, layout };
  });
  const w = Math.max(...sections.map((s) => s.x + s.w)),
    d = Math.max(...sections.map((s) => s.y + s.d)),
    floors = Math.max(...sections.map((s) => s.floor + s.floors));
  const connections = [],
    stairs = [],
    floorVoids = [];
  for (let f = 0; f < floors; f++) {
    const here = sections.filter((s) => s.floor <= f && s.floor + s.floors > f);
    for (const a of here)
      for (const b of here) {
        if (
          (a.x + a.w === b.x && Math.max(a.y, b.y) < Math.min(a.y + a.d, b.y + b.d)) ||
          (a.y + a.d === b.y && Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w))
        )
          connections.push({ a: a.id + '/' + f + '/room', b: b.id + '/' + f + '/room', at: 0.5, width: 0.35 });
      }
    if (!f) continue;
    const upper = here[0]!,
      lower = sections.find(
        (s) =>
          s.floor < f &&
          s.floor + s.floors >= f &&
          s.x <= upper.x &&
          s.x + s.w >= upper.x + upper.w &&
          s.y <= upper.y &&
          s.y + s.d >= upper.y + upper.d,
      )!;
    const sx = upper.x + (f % 2 ? 1 : upper.w - 2),
      sy = upper.y + 1;
    floorVoids.push({ floor: f, x: sx, y: sy, w: 1, d: 2 });
    // Keep the flight and landing clear in both templates, including repeated storeys.
    for (const wing of [lower, upper]) {
      const room = (files[c.id + '/' + wing.layout] as { rooms: { contents: ReturnType<typeof furniture> }[] })
        .rooms[0];
      room.contents = room.contents.filter(
        (q) =>
          wing.x + (q.x + q.w) * wing.w <= sx ||
          wing.x + q.x * wing.w >= sx + 1 ||
          wing.y + q.y * wing.d >= sy + 2 ||
          wing.y + (q.y + q.d) * wing.d <= sy - 1,
      );
    }
    stairs.push({
      a: lower.id + '/' + (f - 1) + '/room',
      b: upper.id + '/' + f + '/room',
      x: (sx + 0.05) / w,
      y: (upper.y + 1.05) / d,
      w: 0.85 / w,
      d: 1.65 / d,
    });
    if (upper.id === 'atrium') floorVoids.push({ floor: f, x: 4, y: 3, w: w - 8, d: 3 });
  }
  files[c.id + '/main.building.json'] = {
    version: 1,
    id: c.id,
    label: c.name,
    w,
    d,
    floors,
    kind: 'shop',
    construction: c.construction,
    roof: 'flat',
    theme: 'civic',
    windowStride: 1,
    wallColor: c.wall,
    fasciaColor: c.trim,
    features: { porch: false, awning: false, parapet: false, chimney: false, garage: false },
    zones: { residential: 0, commercial: 0, industrial: 0 },
    traits: { use: ['library'], style: [c.key] },
    sections,
    partitions: true,
    connections,
    stairs,
    floorVoids,
    openings: [
      { floor: 0, side: 'south', at: 0.5, kind: 'door', cell: { x: Math.floor(w / 2), y: d - 1 - recess(c) } },
    ],
  };
}
export const libraryBuildings = parseBuildingPackages(files);

export function recess(c: Library) {
  return c.key === 'pueblo' ? 4 : c.key === 'bermed' ? 2 : 0;
}
