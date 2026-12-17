import { BUILDING_FILES, parseBuildingPackages } from '../world/archetypes';

const timber = 'timber-house',
  brick = 'brick-mixed-use',
  stone = 'concrete-bearing',
  steel = 'steel-hall';
export const east = 'ME NH VT MA RI CT NY NJ PA DE MD',
  south = 'VA WV KY TN NC SC GA FL AL MS AR LA OK TX',
  midwest = 'OH IN IL MI WI MN IA MO ND SD KS NE',
  plains = 'ND SD KS NE OK MT WY CO AB SK MB',
  west = 'CA OR WA ID NV UT MT WY CO AZ NM',
  maritime = 'NB NS PE';

function church<const K extends string>(
  key: K,
  name: string,
  regions: string,
  settings: string,
  material: string,
  width: number,
  depth: number,
  height: number,
  wall: number,
  roof: number,
  wing = 0,
  parking = 0,
) {
  return {
    key,
    id: 'church-' + key,
    name,
    regions: regions.split(' '),
    settings: settings.split(' '),
    material,
    width,
    depth,
    height,
    wall,
    roof,
    wing,
    parking,
  };
}

export const churches = [
  church(
    'meetinghouse',
    'New England Meetinghouse',
    'ME NH VT MA RI CT ' + maritime + ' ' + midwest,
    'village historic',
    timber,
    7,
    11,
    5,
    0xf8f5df,
    0x455260,
  ),
  church(
    'carpenter',
    'Carpenter Gothic Chapel',
    midwest + ' ' + plains + ' ' + west + ' BC',
    'rural village',
    timber,
    5,
    9,
    4,
    0xe1d8ad,
    0x365958,
  ),
  church(
    'country',
    'Southern Country Church',
    south + ' MO',
    'rural village exurb',
    brick,
    7,
    10,
    4,
    0xad5943,
    0x485464,
    5,
  ),
  church(
    'revival',
    'Red-Brick Gothic Revival',
    midwest + ' NY PA ON',
    'town historic urban',
    brick,
    9,
    14,
    6,
    0xa34a35,
    0x374752,
  ),
  church(
    'silver',
    'Québécois Silver-Steeple',
    'QC ' + maritime,
    'village town historic',
    stone,
    9,
    14,
    6,
    0xbfb7a6,
    0xa7bac9,
  ),
  church(
    'cathedral',
    'Urban Stone Gothic Cathedral',
    '*',
    'metropolitan',
    stone,
    13,
    21,
    9,
    0xd4c8ae,
    0x46665f,
  ),
  church(
    'romanesque',
    'Romanesque Revival',
    east + ' ' + midwest + ' ON QC NL ' + maritime,
    'historic urban',
    brick,
    11,
    15,
    6,
    0x985b46,
    0x524d59,
  ),
  church(
    'classical',
    'Neoclassical / Greek Revival',
    east + ' ' + south,
    'historic town',
    stone,
    11,
    14,
    6,
    0xe1ceab,
    0x505c62,
  ),
  church(
    'basilica',
    'Renaissance / Beaux-Arts Basilica',
    '*',
    'metropolitan',
    stone,
    13,
    17,
    7,
    0xe1cba4,
    0x47877c,
  ),
  church(
    'mission',
    'Spanish Colonial Mission',
    'CA AZ NM NV TX FL CO',
    'historic town rural',
    stone,
    8,
    12,
    4,
    0xffebc7,
    0xc35932,
  ),
  church(
    'onion',
    'Eastern / Ukrainian Orthodox',
    'AB SK MB AK PA OH IN MI IL WI NY ON',
    'rural town urban',
    timber,
    7,
    13,
    5,
    0xe1c584,
    0x377976,
    3,
  ),
  church(
    'byzantine',
    'Greek / Byzantine Orthodox',
    '*',
    'urban suburban metropolitan',
    stone,
    11,
    13,
    5,
    0xfae7c5,
    0xb95231,
  ),
  church(
    'lds',
    'LDS Meetinghouse',
    'UT ID NV AZ WY MT CO NM AB',
    'town suburban exurb',
    brick,
    9,
    15,
    3,
    0xc59777,
    0x685953,
    7,
    8,
  ),
  church(
    'log',
    'Timber / Log Mountain Chapel',
    'CO WY MT ID UT WA OR BC AB YT NT NU AK NL QC ON WV PA VA NC TN KY GA',
    'mountain rural',
    timber,
    6,
    10,
    3,
    0x99623d,
    0x355f57,
  ),
  church('aframe', 'Mid-Century A-Frame', '*', 'postwar suburban', timber, 8, 12, 1, 0xb97640, 0x414957),
  church('modern', 'Mid-Century Modernist', '*', 'postwar suburban', stone, 10, 13, 5, 0xbb694d, 0xb9b8ac),
  church(
    'colonial',
    'Suburban Colonial Revival',
    east + ' ' + south,
    'suburban',
    brick,
    8,
    12,
    5,
    0x9d4734,
    0x404959,
    6,
  ),
  church(
    'metal',
    'Rural Metal / Pole-Barn Church',
    south + ' ' + midwest,
    'rural exurb',
    steel,
    9,
    14,
    3,
    0xd1d2c6,
    0x35657e,
  ),
  church('mega', 'Suburban Megachurch', '*', 'exurb', stone, 22, 19, 7, 0xd2c6b2, 0x78828a, 0, 14),
  church(
    'storefront',
    'Storefront / Strip-Mall Church',
    '*',
    'commercial strip',
    brick,
    8,
    7,
    3,
    0xbe956e,
    0x646466,
  ),
] as const;
export type Church = (typeof churches)[number];

export function plan(c: Church) {
  const cross = c.key === 'onion';
  const nave = { id: 'nave', x: cross ? c.wing : 0, y: 0, w: c.width, d: c.depth };
  const arms = cross
    ? [0, c.width + c.wing].map((x, i) => ({ id: 'arm' + i, x, y: 4, w: c.wing, d: 5 }))
    : c.wing
      ? [
          {
            id: c.key === 'lds' ? 'gym' : c.key === 'country' ? 'fellowship' : 'education',
            x: c.width,
            y: 0,
            w: c.wing,
            d: c.depth - 3,
          },
        ]
      : [];
  return [nave, ...arms];
}

// Keep the pack opt-in. No global registration or generation weights.
const files: Record<string, unknown> = Object.fromEntries(
  Object.entries(BUILDING_FILES).filter(([p]) => p.endsWith('.construction.json')),
);
for (const c of churches) {
  const parts = plan(c),
    w = Math.max(...parts.map((p) => p.x + p.w)),
    d = c.depth;
  const sections = parts.map((p) => {
    const contents = [
      { id: 'lectern', kind: 'table', x: 0.4, y: 0.08, w: 0.2, d: 0.1, h: 0.95, rotation: 0 },
    ];
    if (p.id === 'nave')
      for (let i = 0; i < Math.floor(d / 2) - 1; i++)
        for (const x of [0.1, 0.59])
          contents.push({
            id: 'bench' + contents.length,
            kind: 'table',
            x,
            y: 0.25 + (1.3 * i) / d,
            w: 0.31,
            d: 0.58 / d,
            h: 0.55,
            rotation: 0,
          });
    const layout = p.id + '.layout.json';
    files[c.id + '/' + layout] = {
      rooms: [{ id: 'hall', kind: 'living', floor: 0, x: 0, y: 0, w: 1, d: 1, finish: 'plank', contents }],
      connections: [],
      partitions: true,
    };
    return { ...p, role: p.id, layout, floor: 0, floors: 1 };
  });
  const flat = ['modern', 'mega', 'storefront'].includes(c.key);
  files[c.id + '/main.building.json'] = {
    version: 1,
    id: c.id,
    label: c.name,
    w,
    d,
    floors: 1,
    kind: 'shop',
    construction: c.material,
    roof: flat ? 'flat' : 'gable',
    roofAxis: 'y',
    theme: 'porch',
    windowStride: 2,
    wallColor: c.wall,
    features: { porch: false, awning: false, parapet: flat, chimney: false, garage: false },
    zones: { residential: 0, commercial: 0, industrial: 0 },
    traits: { use: ['church'], style: [c.key] },
    sections,
    partitions: true,
    connections: parts.slice(1).map((p) => ({ a: 'nave/0/hall', b: p.id + '/0/hall', at: 0.5, width: 0.35 })),
    openings: [{ floor: 0, side: 'south', at: 0.5, kind: 'door' }],
  };
}
export const churchBuildings = parseBuildingPackages(files);
