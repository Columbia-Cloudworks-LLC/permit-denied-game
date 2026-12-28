import type { VehicleSource } from '../vehicle/definitions';

export const roles = ['parked', 'civilian_traffic', 'authority_pursuit', 'heavy_blockade', 'pr_van'] as const;
export type Role = (typeof roles)[number];
export const zones = ['front', 'hood', 'cabin', 'left', 'right', 'rear'] as const;
export type Zone = (typeof zones)[number];
export const softness = ['tank-plated', 'stiff', 'standard', 'tin-can'] as const;
export const bolts = ['welded', 'tight', 'standard', 'derby-loose', 'hair-trigger'] as const;
export const edges = ['boxy', 'beveled', 'smooth', 'rounded'] as const;
export const panels = ['roof', 'left', 'right', 'hood', 'rear'] as const;
export type Panel = (typeof panels)[number];
export const finishes = [
  'gloss',
  'matte',
  'metallic',
  'chrome',
  'primer',
  'reflective',
  'clear',
  'smoked',
  'mesh',
] as const;
export const symmetries = ['smart', 'mirror', 'single'] as const;
export const stamps = [
  'star',
  'county-seal',
  'hazard',
  'checks',
  'flames',
  'bolt',
  'parcel',
  'stripe',
  'shield',
  'mud',
  'rust',
  'scrape',
  'fade',
] as const;
export const fonts = ['police-block', 'derby-varsity', 'stencil', 'municipal'] as const;
export const parts = {
  front: ['push-bar', 'derby-plow', 'steel-bumper', 'chrome-bumper'],
  grille: ['grille-guard', 'rally-lights'],
  hood: ['scoop', 'hood-armor'],
  'roof-front': ['single-beacon', 'led-bar', 'rotators', 'loudspeaker'],
  roof: ['led-bar', 'rotators', 'single-beacon', 'roof-rack', 'loudspeaker', 'roll-cage'],
  'roof-rear': ['roof-rack', 'loudspeaker', 'single-beacon', 'spoiler'],
  left: ['side-armor', 'window-bars', 'mirror', 'side-step'],
  right: ['side-armor', 'window-bars', 'mirror', 'side-step'],
  rear: ['steel-bumper', 'chrome-bumper', 'spare'],
  deck: ['spoiler', 'roll-bar', 'crate', 'barrel', 'spare', 'equipment'],
  'bed-left': ['crate', 'barrel', 'spare', 'equipment'],
  'bed-right': ['crate', 'barrel', 'spare', 'equipment'],
  'skirt-left': ['side-step', 'side-armor'],
  'skirt-right': ['side-step', 'side-armor'],
  axles: ['steelies', 'alloy', 'knobby', 'run-flat'],
} as const;
export type Socket = keyof typeof parts;
export const sockets = Object.keys(parts) as Socket[];
export const aligns = ['body', 'level', 'center'] as const;
export const flashes = ['alternating', 'strobe', 'steady', 'off'] as const;
export const baseMorph = {
  noseLength: 1,
  hoodSlope: 1,
  windshieldRake: 1,
  roofHeight: 1,
  cabinLength: 1,
  rearSlope: 1,
  trunkLength: 1,
  bodyWidth: 1,
  fenderFlare: 1,
  rideHeight: 1,
  wheelbaseScale: 1,
};
export type Morph = keyof typeof baseMorph;
export const morphKeys = Object.keys(baseMorph) as Morph[];
export const profiles = ['hood', 'roof', 'rear', 'arches'] as const;
export type Pair = [number, number];
export type Paint = { color: string; finish: (typeof finishes)[number] };
export type Vinyl = Paint & {
  id: string;
  kind: 'stripe' | 'brush' | 'text' | 'decal' | 'wear' | 'logo';
  panel: Panel;
  u: number;
  v: number;
  scale: number;
  angle: number;
  opacity: number;
  symmetry: (typeof symmetries)[number];
  stamp: (typeof stamps)[number];
  text: string;
  font: (typeof fonts)[number];
  outline: string;
  reverse: boolean;
  arc: number;
  points: Pair[];
  group: string;
  cutout: boolean;
  image?: string;
};
export type Mount = {
  socket: Socket;
  part: string;
  u: number;
  v: number;
  offset: number;
  align: (typeof aligns)[number];
  scale: number;
  color: string;
  flash: (typeof flashes)[number];
  pair: boolean;
};
export type Joint = {
  bolts: (typeof bolts)[number];
  style: 'hinge' | 'fly';
  debris: 'metal' | 'plastic' | 'steel' | 'glass';
  pairLoss: boolean;
};
export const defaultJoint = (): Joint => ({
  bolts: 'standard',
  style: 'fly',
  debris: 'metal',
  pairLoss: true,
});
export type Sector = { softness: (typeof softness)[number]; maxCrush: number; crease: number };
export type Garage = {
  version: 1;
  /** Factory configuration of the selected body (e.g. fire bay or kart number). */
  style?: number;
  role: Role;
  morphs: typeof baseMorph;
  edges: Record<(typeof profiles)[number], (typeof edges)[number]>;
  hardpoints: Mount[];
  panels: Record<string, Paint>;
  layers: Vinyl[];
  sectors: Record<Zone, Sector>;
  joints: Record<string, Joint>;
  unit: string;
  fleet: string;
  groups: { name: string; layers: Vinyl[] }[];
};
export const colorHex = (n: number) => '#' + n.toString(16).padStart(6, '0');
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export function mount(socket: Socket, part: string = parts[socket][0]): Mount {
  return {
    socket,
    part,
    u: 0.5,
    v: 0.5,
    offset: 0,
    align: 'body',
    scale: 1,
    color: part === 'barrel' ? '#bf492d' : part === 'crate' ? '#bf8855' : '#25313d',
    flash: 'alternating',
    pair: false,
  };
}
export function put(g: Garage, m: Mount) {
  const i = g.hardpoints.findIndex((x) => x.socket === m.socket);
  if (i < 0) g.hardpoints.push(m);
  else g.hardpoints[i] = { ...g.hardpoints[i], ...m };
}
export function layer(kind: Vinyl['kind'], panel: Panel, id: string, patch: Partial<Vinyl> = {}): Vinyl {
  return {
    kind,
    panel,
    id,
    u: 0.5,
    v: 0.5,
    scale: kind === 'text' ? 0.56 : 0.23,
    angle: 0,
    opacity: 1,
    color: '#ffca55',
    finish: 'gloss',
    symmetry: 'smart',
    stamp: 'star',
    text: 'UNIT',
    font: 'police-block',
    outline: '',
    reverse: false,
    arc: 0,
    points: [],
    group: '',
    cutout: false,
    ...patch,
  };
}
export function fresh(s: VehicleSource, wheelSet = true): Garage {
  const g: Garage = {
    version: 1,
    role: 'parked',
    unit: '04',
    fleet: 'Custom',
    morphs: { ...baseMorph },
    edges: { hood: 'beveled', roof: 'smooth', rear: 'beveled', arches: 'rounded' },
    panels: {
      body: { color: colorHex(s.paints[0]), finish: 'gloss' },
      glass: { color: '#34586b', finish: 'smoked' },
    },
    layers: [],
    hardpoints: [],
    sectors: Object.fromEntries(
      zones.map((z) => [z, { softness: 'standard', maxCrush: 0.65, crease: 0.6 }]),
    ) as Garage['sectors'],
    joints: {},
    groups: [],
  };
  if (wheelSet && s.steering !== 'tracks' && s.family !== 'boat') put(g, mount('axles'));
  if (s.lightbar) put(g, mount('roof'));
  return g;
}
export const eras = {
  '1970s': { noseLength: 1.3, trunkLength: 1.24, cabinLength: 1.04, windshieldRake: 1.2, bodyWidth: 1.07 },
  '1980s': { noseLength: 1.1, roofHeight: 1.1, windshieldRake: 1.32, rearSlope: 1.28 },
  Modern: { roofHeight: 0.92, windshieldRake: 0.8, rearSlope: 0.82, trunkLength: 0.9 },
  Interceptor: {
    roofHeight: 0.84,
    rideHeight: 0.78,
    windshieldRake: 0.72,
    cabinLength: 1.1,
    rearSlope: 0.72,
    fenderFlare: 1.28,
  },
};
export function era(g: Garage, name: keyof typeof eras) {
  Object.assign(g.morphs, baseMorph, eras[name]);
  for (const key of profiles)
    g.edges[key] =
      name === '1980s' ? 'boxy' : name === '1970s' ? 'beveled' : name === 'Modern' ? 'rounded' : 'smooth';
}
export const fleets = {
  'County Sheriff': ['#203654', '#ede9d9', '#eeb84a', 'SHERIFF', 'star'],
  'Highway Patrol': ['#252c37', '#c5ad85', '#ffdb72', 'PATROL', 'shield'],
  'Public Works': ['#d97223', '#ffc248', '#f9f1ca', 'ROADS', 'hazard'],
  'Pine Ridge Fire': ['#ad2725', '#f6e4bf', '#f4c254', 'FIRE', 'county-seal'],
  'Parcel Express': ['#543b35', '#e7ac56', '#fae3b8', 'PARCEL', 'parcel'],
  'County Press': ['#245371', '#f4f3e8', '#fb5743', 'NEWS', 'bolt'],
  Derby: ['#a83730', '#e4ae37', '#fff3c0', 'DERBY', 'checks'],
} as const;
export function livery(g: Garage, name: keyof typeof fleets) {
  const [body, door, belt, text, stamp] = fleets[name];
  g.fleet = name;
  for (const [key, color] of Object.entries({
    body,
    left: door,
    right: door,
    roof: door,
    hood: body,
    rear: body,
  }))
    g.panels[key] = { color, finish: 'gloss' };
  g.layers = g.layers.filter(
    (l) => l.group !== 'fleet' && l.id !== 'derby-rust' && !l.id.startsWith('fleet-'),
  );
  const add = (kind: Vinyl['kind'], p: Panel, settings: Partial<Vinyl>) =>
    g.layers.push(layer(kind, p, 'fleet-' + g.layers.length, { ...settings, group: 'fleet' }));
  add('stripe', 'left', {
    points: [
      [0, 0.81],
      [0.65, 0.81],
      [1, 0.69],
    ],
    scale: 0.085,
    color: belt,
  });
  add('decal', 'left', { u: 0.66, v: 0.46, scale: 0.09, stamp, color: body });
  add('text', 'left', { text, u: 0.455, v: 0.47, color: body, scale: 0.29 });
  add('text', 'roof', {
    text: '{unit}',
    angle: 180,
    v: 0.72,
    scale: 0.32,
    color: body,
    font: 'stencil',
    symmetry: 'single',
  });
}
export function derby(g: Garage) {
  livery(g, 'Derby');
  put(g, mount('front', 'derby-plow'));
  put(g, mount('rear'));
  put(g, mount('roof', 'roll-cage'));
  for (const side of ['left', 'right'] as const) {
    put(g, mount(side, 'window-bars'));
    g.joints['door-' + side] = { ...defaultJoint(), bolts: 'welded' };
  }
  g.panels.right = { color: '#e3e4cc', finish: 'primer' };
  g.panels.glass = { color: '#19262c', finish: 'mesh' };
  g.layers.push(
    layer('wear', 'left', 'derby-rust', {
      stamp: 'rust',
      u: 0.82,
      v: 0.8,
      scale: 0.48,
      color: '#7c3825',
      opacity: 0.74,
    }),
  );
  g.sectors.front.softness = 'stiff';
}
export function other(s: Socket): Socket | undefined {
  return s.endsWith('left')
    ? (s.replace('left', 'right') as Socket)
    : s.endsWith('right')
      ? (s.replace('right', 'left') as Socket)
      : undefined;
}
export const isColor = (v: unknown) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v);
function valid(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid vehicle design. Check the parts, paint, dimensions and damage limits.');
}
const number = (v: number, a = 0, b = 1) => Number.isFinite(v) && v >= a && v <= b;
const short = (s: string, l = 64) => typeof s === 'string' && s.length <= l;
function validPaint(p: Paint) {
  valid(p && isColor(p.color) && finishes.includes(p.finish));
}
function validateLayers(layers: Vinyl[]) {
  valid(Array.isArray(layers) && layers.length <= 64);
  const ids = new Set<string>();
  for (const l of layers) {
    validPaint(l);
    valid(
      short(l.id) &&
        l.id &&
        !ids.has(l.id) &&
        ['stripe', 'brush', 'text', 'decal', 'wear', 'logo'].includes(l.kind) &&
        panels.includes(l.panel) &&
        number(l.u) &&
        number(l.v) &&
        number(l.opacity) &&
        number(l.scale, 0.003, 2) &&
        number(l.angle, -360, 360) &&
        number(l.arc, -1, 1),
    );
    valid(
      short(l.group) &&
        short(l.text) &&
        fonts.includes(l.font) &&
        stamps.includes(l.stamp) &&
        symmetries.includes(l.symmetry) &&
        (l.outline === '' || isColor(l.outline)) &&
        typeof l.reverse === 'boolean' &&
        typeof l.cutout === 'boolean',
    );
    valid(
      Array.isArray(l.points) &&
        l.points.length <= 256 &&
        l.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => number(n, -2, 2))),
    );
    if (l.kind === 'logo') {
      valid(
        l.image &&
          short(l.image, 90000) &&
          /^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAAC[A-Za-z0-9+/=]+$/.test(l.image),
      );
      const bytes = atob(l.image.slice(22)),
        view = new DataView(Uint8Array.from(bytes.slice(0, 24), (s) => s.charCodeAt(0)).buffer);
      valid(view.getUint32(16) === 128 && view.getUint32(20) === 128);
    } else valid(l.image === undefined);
    ids.add(l.id);
  }
}
export function validateGarage(raw: unknown): Garage {
  const g = raw as Garage;
  valid(g && g.version === 1 && roles.includes(g.role) && short(g.unit, 8) && short(g.fleet));
  valid(g.style === undefined || (Number.isInteger(g.style) && g.style >= 0 && g.style < 16));
  for (const k of morphKeys) valid(number(g.morphs[k], 0.7, 1.35));
  for (const k of profiles) valid(edges.includes(g.edges[k]));
  valid(Array.isArray(g.hardpoints) && g.hardpoints.length <= 16);
  const used = new Set<Socket>();
  for (const m of g.hardpoints) {
    valid(
      sockets.includes(m.socket) &&
        !used.has(m.socket) &&
        (parts[m.socket] as readonly string[]).includes(m.part) &&
        number(m.u) &&
        number(m.v) &&
        number(m.offset, -0.15, 0.15) &&
        number(m.scale, 0.8, 1.25) &&
        aligns.includes(m.align) &&
        flashes.includes(m.flash) &&
        isColor(m.color) &&
        typeof m.pair === 'boolean',
    );
    used.add(m.socket);
  }
  valid(g.panels.body && g.panels.glass && Object.keys(g.panels).length <= 64);
  for (const p of Object.values(g.panels)) validPaint(p);
  validateLayers(g.layers);
  valid(Array.isArray(g.groups) && g.groups.length <= 12);
  for (const h of g.groups) {
    valid(short(h.name));
    validateLayers(h.layers);
  }
  for (const z of zones) {
    const s = g.sectors[z];
    valid(softness.includes(s.softness) && number(s.maxCrush) && number(s.crease));
  }
  valid(g.joints && Object.keys(g.joints).length <= 64);
  for (const j of Object.values(g.joints))
    valid(
      bolts.includes(j.bolts) &&
        ['hinge', 'fly'].includes(j.style) &&
        ['metal', 'plastic', 'steel', 'glass'].includes(j.debris) &&
        typeof j.pairLoss === 'boolean',
    );
  return g;
}
