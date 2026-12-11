import { FACADE_DETAIL_KINDS } from '../structure/facadeDetails';
import { MATERIALS } from '../structure/materials';
import { MONUMENT_FALLS, MONUMENT_FIGURES } from '../structure/monument';
import type { BuildingKind, FacadeTheme, FloorFinish, LotZone, RoofAxis, RoofStyle, RoomKind } from '../structure/types';
import { CONTENT_ASSETS } from '../world/contents';

/**
 * Field descriptors for the files the asset editor writes. They drive the form controls and the
 * key order of exported JSON. They are not a validator: the game's own parsers decide what is valid.
 */
interface FieldBase {
  label?: string;
  help?: string;
  /** Collapsible section a top-level field is filed under. */
  group?: string;
  /** May be absent; `make` supplies the value when the author adds it. */
  optional?: boolean;
  make?: () => unknown;
  /** Changing it reshapes other controls (the footprint grid), so the form is rebuilt on commit. */
  structural?: boolean;
}
export type Field = FieldBase & (
  | { type: 'string'; placeholder?: string }
  | { type: 'number'; min?: number; max?: number; step?: number; int?: boolean }
  | { type: 'boolean' }
  | { type: 'enum'; options: readonly string[] | (() => readonly string[]); numeric?: boolean }
  | { type: 'color' }
  | { type: 'tags' }
  | { type: 'json' }
  | { type: 'footprint' }
  | { type: 'object'; fields: Record<string, Field> }
  | { type: 'list'; item: Field; fixed?: boolean; title?: (item: unknown, index: number) => string }
);
export type ObjectField = Extract<Field, { type: 'object' }>;
export type FileKind = 'building' | 'layout' | 'construction' | 'vehicle';

const BUILDING_KINDS = ['house', 'shop', 'industrial'] as const satisfies readonly BuildingKind[];
const ROOF_STYLES = ['gable', 'flat', 'shed', 'sawtooth'] as const satisfies readonly RoofStyle[];
const ROOF_AXES = ['x', 'y'] as const satisfies readonly RoofAxis[];
const FACADE_THEMES = ['cottage', 'ranch', 'colonial', 'walkup', 'porch', 'storefront', 'corner', 'civic', 'warehouse'] as const satisfies readonly FacadeTheme[];
const ROOM_KINDS = ['kitchen', 'bathroom', 'living', 'retail', 'storage', 'bedroom', 'production'] as const satisfies readonly RoomKind[];
const FLOOR_FINISHES = ['plank', 'tile', 'linoleum', 'concrete'] as const satisfies readonly FloorFinish[];
const LOT_ZONES = ['residential', 'commercial', 'industrial'] as const satisfies readonly LotZone[];
const MATERIAL_IDS = Object.keys(MATERIALS);
/** Fixture kinds are the catalog's interior assets, so a new fixture appears here without an edit. */
const fixtureKinds = (): string[] => CONTENT_ASSETS.map(asset => asset.id.slice('interior-'.length)).sort();

export const VEHICLE_FAMILIES = ['passenger', 'truck', 'tractor', 'machine', 'rail', 'boat'] as const;
export const VEHICLE_BODIES = ['sedan', 'hatchback', 'pickup', 'humvee', 'van', 'box', 'bus', 'tractor', 'combine', 'forklift', 'skid', 'excavator', 'trailer', 'locomotive', 'boxcar', 'tanker', 'monorail', 'ferry'] as const;
export const VEHICLE_STEERING = ['front', 'rear', 'tracks'] as const;

const int = (min: number, max: number, extra: FieldBase = {}): Field => ({ type: 'number', int: true, min, max, step: 1, ...extra });
const num = (min: number, max: number, step: number, extra: FieldBase = {}): Field => ({ type: 'number', min, max, step, ...extra });
const frac = (extra: FieldBase = {}): Field => num(0, 1, 0.01, extra);
const text = (extra: FieldBase = {}): Field => ({ type: 'string', ...extra });
const pick = (options: readonly string[] | (() => readonly string[]), extra: FieldBase = {}): Field => ({ type: 'enum', options, ...extra });
const color = (extra: FieldBase = {}): Field => ({ type: 'color', ...extra });
const flag = (extra: FieldBase = {}): Field => ({ type: 'boolean', ...extra });
const titled = (key: string) => (item: unknown, index: number): string => String((item as Record<string, unknown> | null)?.[key] ?? index);
const gridPoint = (): Field => ({ type: 'object', fields: { x: int(0, 63), y: int(0, 63) } });
const columnSet = (help: string): Field => ({
  type: 'object', optional: true, group: 'Structure', help, make: () => ({ columns: [] }),
  fields: { columns: { type: 'list', item: gridPoint(), title: (item) => { const p = item as { x: number; y: number }; return `${p.x},${p.y}`; } } },
});

const connection: Field = {
  type: 'object',
  fields: { a: text(), b: text(), at: frac({ help: 'Centre of the door along the shared wall' }), width: frac() },
};
const stair: Field = {
  type: 'object',
  fields: {
    a: text({ label: 'lower room' }), b: text({ label: 'upper room' }), x: frac(), y: frac(), w: frac(), d: frac(),
    kind: pick(['ramp'], { optional: true, make: () => 'ramp' }),
    rotation: { type: 'enum', options: ['90'], numeric: true, optional: true, make: () => 90 },
  },
};
const connections = (group?: string): Field => ({ type: 'list', optional: true, group, item: connection, make: () => [], title: (item) => { const c = item as { a: string; b: string }; return `${c.a} ↔ ${c.b}`; } });
const stairs = (group?: string): Field => ({ type: 'list', optional: true, group, item: stair, make: () => [], title: (item) => { const s = item as { a: string; b: string }; return `${s.a} → ${s.b}`; } });

export const BUILDING_SCHEMA: ObjectField = {
  type: 'object',
  fields: {
    version: int(1, 1, { group: 'Identity' }),
    id: text({ group: 'Identity' }),
    label: text({ group: 'Identity' }),
    kind: pick(BUILDING_KINDS, { group: 'Identity', help: 'Sets the collapse bonus and lot profile' }),
    generationOrder: int(0, 9999, { group: 'Identity', optional: true, make: () => 0, help: 'Legacy weighted-generation order; leave off for new packages' }),

    w: int(1, 64, { group: 'Footprint & floors', structural: true, label: 'width (cells)' }),
    d: int(1, 64, { group: 'Footprint & floors', structural: true, label: 'depth (cells)' }),
    floors: int(1, 64, { group: 'Footprint & floors', structural: true }),
    cellSize: num(0.5, 4, 0.05, { group: 'Footprint & floors', optional: true, make: () => 1.15, help: 'World units per cell; absent is 1.15' }),
    footprint: { type: 'footprint', group: 'Footprint & floors', optional: true, structural: true, make: () => [], help: 'Click a cell to add or remove it. Right-click a ground cell to toggle a core support.' },
    layout: text({ group: 'Footprint & floors', optional: true, make: () => 'main.layout.json', help: 'Sibling layout file (flat packages)' }),
    sections: {
      type: 'list', group: 'Footprint & floors', optional: true, structural: true, make: () => [], title: titled('id'),
      help: 'Stacked wings in place of footprint + layout',
      item: {
        type: 'object',
        fields: {
          id: text(), role: text(), x: int(0, 63), y: int(0, 63), w: int(1, 64), d: int(1, 64), floor: int(0, 63), floors: int(1, 64),
          layout: text({ help: 'Sibling layout file used as this wing\'s floor template' }),
          cantilever: flag({ optional: true, make: () => true }),
        },
      },
    },
    partitions: flag({ group: 'Footprint & floors', optional: true, make: () => false, help: 'Sectioned packages only' }),
    connections: connections('Footprint & floors'),
    stairs: stairs('Footprint & floors'),
    floorVoids: {
      type: 'list', group: 'Footprint & floors', optional: true, make: () => [], title: (item) => `floor ${(item as { floor: number }).floor}`,
      item: { type: 'object', fields: { floor: int(1, 63), x: int(0, 63), y: int(0, 63), w: int(1, 64), d: int(1, 64) } },
    },

    construction: pick([], { group: 'Materials', help: 'Shared construction preset: wall assembly and the four materials' }),

    roof: pick(ROOF_STYLES, { group: 'Roof' }),
    roofAxis: pick(ROOF_AXES, { group: 'Roof', optional: true, make: () => 'x', help: 'Ridge direction for gable, shed and sawtooth' }),

    theme: pick(FACADE_THEMES, { group: 'Facade' }),
    windowStride: int(0, 16, { group: 'Facade', help: 'A window every N cells; 0 is a blind wall' }),
    wallColor: color({ group: 'Facade', optional: true, make: () => 0xb9b0a0, help: 'One wall colour in place of regional paint' }),
    fasciaColor: color({ group: 'Facade', optional: true, make: () => 0x8a3a2a }),
    features: {
      type: 'object', group: 'Facade',
      fields: { porch: flag(), awning: flag(), parapet: flag(), chimney: flag(), garage: flag() },
    },
    openings: {
      type: 'list', group: 'Facade', make: () => [], title: (item) => { const o = item as { kind: string; floor: number }; return `${o.kind} · floor ${o.floor}`; },
      item: {
        type: 'object',
        fields: {
          floor: int(0, 63), side: pick(['south']), at: frac({ help: 'Share of the south frontage' }), kind: pick(['door', 'loading']),
          cell: { ...gridPoint(), optional: true, make: () => ({ x: 0, y: 0 }) },
        },
      },
    },
    facadeDetails: {
      type: 'list', group: 'Facade', optional: true, make: () => [], title: (item) => { const d = item as { id: string; kind: string }; return `${d.id} · ${d.kind}`; },
      item: {
        type: 'object',
        fields: {
          id: text(), kind: pick(FACADE_DETAIL_KINDS), floor: int(0, 63), gx: int(0, 63), gy: int(0, 63), side: pick(['south', 'east']),
          width: int(1, 4), text: text({ optional: true, make: () => 'OPEN', help: 'A–Z, 0–9 and spaces, up to 16' }),
          faceColor: color({ optional: true, make: () => 0xe8dcc0 }), trimColor: color({ optional: true, make: () => 0x2a2f2b }), textColor: color({ optional: true, make: () => 0x1b211f }),
        },
      },
    },

    coreCollapse: {
      type: 'object', group: 'Structure', optional: true, structural: true,
      make: () => ({ supports: [], capacityThreshold: 0.5, warningDuration: 1.2, duration: 4 }),
      help: 'Authored core for flat-roofed buildings of four floors or more; other tall buildings get an automatic one',
      fields: {
        supports: {
          type: 'list', structural: true, make: () => [], title: (item) => { const s = item as { x: number; y: number; weight: number }; return `${s.x},${s.y} · weight ${s.weight}`; },
          item: { type: 'object', fields: { x: int(0, 63), y: int(0, 63), weight: num(0.1, 10, 0.1) } },
        },
        capacityThreshold: num(0.01, 0.99, 0.01, { help: 'Collapse starts when standing support weight drops below this share' }),
        warningDuration: num(0.5, 5, 0.1), duration: num(2, 12, 0.1),
      },
    },
    canopy: columnSet('One-level open roof on 4–8 columns'),
    openDecks: columnSet('2–6 open levels on 4–16 continuous columns'),

    monument: {
      type: 'object', group: 'Monument & special', optional: true,
      make: () => ({ figure: 'liberty', height: 10, minimumSupport: 0.5, warningDuration: 1.4, fallDuration: 2.6, bonus: 1500, color: 0x6fb39a }),
      help: 'A drawn figure on a flat-roofed plinth of at most three floors',
      fields: {
        figure: pick(MONUMENT_FIGURES), fall: pick(MONUMENT_FALLS, { optional: true, make: () => 'topple' }),
        height: num(2, 48, 0.5), girth: num(0.02, 0.4, 0.01, { optional: true, make: () => 0.2 }),
        reach: num(4, 80, 1, { optional: true, make: () => 20, help: 'Rolling figures only' }),
        crush: num(1, 400, 1, { optional: true, make: () => 180, help: 'Toppling figures only: wall damage along the line it lands on' }),
        minimumSupport: num(0.01, 0.99, 0.01), warningDuration: num(0.2, 4, 0.1), fallDuration: num(1, 6, 0.1),
        bonus: int(0, 20000), color: color(),
        span: {
          type: 'object', optional: true, make: () => ({ reach: 30, piers: [0.4, 0.8], interval: 0.6 }), help: 'Cable-stay figures only',
          fields: {
            reach: num(8, 80, 1), piers: { type: 'list', item: num(0.01, 0.99, 0.01, { make: () => 0.5 }) },
            mast: int(0, 7, { optional: true, make: () => 0 }), interval: num(0.2, 2, 0.1),
          },
        },
      },
    },
    elevatedTank: {
      type: 'object', group: 'Monument & special', optional: true,
      make: () => ({ radius: 2, height: 2, minimumLegs: 3, warningDuration: 0.8, fallDuration: 2 }),
      help: 'A tank on four corner legs: frame construction, flat roof, odd 3–9 cell sides',
      fields: { radius: num(0.5, 6, 0.05), height: num(0.5, 4, 0.05), minimumLegs: int(3, 4), warningDuration: num(0.2, 2, 0.1), fallDuration: num(1, 5, 0.1) },
    },
    silos: {
      type: 'list', group: 'Monument & special', optional: true, make: () => [], title: titled('id'),
      item: {
        type: 'object',
        fields: {
          id: text(), gx: int(0, 63), gy: int(0, 63), diameter: int(5, 9, { help: 'Odd, 5–9 cells' }), height: num(3, 150, 0.1),
          minimumSupports: int(3, 7), feed: { type: 'object', fields: { gx: int(0, 63), gy: int(0, 63), floor: int(0, 63) } },
        },
      },
    },

    zones: { type: 'object', group: 'Placement', fields: Object.fromEntries(LOT_ZONES.map(zone => [zone, num(0, 100, 0.1)])) },
    traits: {
      type: 'object', group: 'Placement', optional: true, make: () => ({}),
      fields: Object.fromEntries(['use', 'form', 'construction', 'style', 'era', 'scale'].map(key => [key, { type: 'tags', optional: true, make: () => [] } satisfies Field])),
    },
    campaign: { type: 'json', group: 'Placement', optional: true, make: () => ({ levels: {} }) },
  },
};

export const LAYOUT_SCHEMA: ObjectField = {
  type: 'object',
  fields: {
    partitions: flag({ group: 'Plan', help: 'Rooms are walled off and joined by the listed doors' }),
    rooms: {
      type: 'list', group: 'Rooms & furniture', make: () => [],
      title: (item) => { const r = item as { id: string; kind: string; floor: number; contents?: unknown[] }; return `${r.id} · ${r.kind} · floor ${r.floor} · ${r.contents?.length ?? 0} objects`; },
      item: {
        type: 'object',
        fields: {
          id: text(), kind: pick(ROOM_KINDS), floor: int(0, 63),
          x: frac(), y: frac(), w: frac(), d: frac(), finish: pick(FLOOR_FINISHES),
          contents: {
            type: 'list', make: () => [], title: (item) => { const c = item as { id: string; kind: string }; return `${c.id} · ${c.kind}`; },
            item: {
              type: 'object',
              fields: {
                id: text(), kind: pick(fixtureKinds), x: frac(), y: frac(), w: frac(), d: frac(), h: num(0.05, 6, 0.01),
                rotation: { type: 'enum', options: ['0', '90', '180', '270'], numeric: true },
              },
            },
          },
          floorDesigns: {
            type: 'list', optional: true, make: () => [], title: titled('id'),
            item: { type: 'object', fields: { id: text(), kind: pick(['bowling-lane']), x: frac(), y: frac(), w: frac(), d: frac() } },
          },
        },
      },
    },
    connections: connections('Plan'),
    stairs: stairs('Plan'),
  },
};

export const CONSTRUCTION_SCHEMA: ObjectField = {
  type: 'object',
  fields: {
    id: text({ group: 'Assembly' }),
    walls: pick(['bearing', 'masonry', 'frame'], { group: 'Assembly' }),
    structure: pick(MATERIAL_IDS, { group: 'Materials', help: 'Cell HP, debris and collapse behaviour' }),
    skin: pick(MATERIAL_IDS, { group: 'Materials', help: 'Facade material the walls are drawn in' }),
    floor: pick(MATERIAL_IDS, { group: 'Materials' }),
    roof: pick(MATERIAL_IDS, { group: 'Materials' }),
    fallDuration: num(0.05, 5, 0.01, { group: 'Collapse timing' }),
    failureDelay: num(0, 5, 0.01, { group: 'Collapse timing', help: 'Seconds an unsupported cell hangs before it lets go' }),
  },
};

export const VEHICLE_SCHEMA: ObjectField = {
  type: 'object',
  fields: {
    id: text({ group: 'Identity' }),
    name: text({ group: 'Identity' }),
    family: pick(VEHICLE_FAMILIES, { group: 'Chassis', structural: true }),
    body: pick(VEHICLE_BODIES, { group: 'Chassis', structural: true, help: 'Body plan: decides the cab, running gear and which attachments are built' }),
    steering: pick(VEHICLE_STEERING, { group: 'Chassis', help: 'tracks swaps the wheels for a track pair' }),
    length: num(0.5, 40, 0.05, { group: 'Chassis' }),
    width: num(0.3, 12, 0.05, { group: 'Chassis' }),
    height: num(0.3, 10, 0.05, { group: 'Chassis' }),
    mass: num(0.1, 400, 0.1, { group: 'Chassis', help: 'Up to 5 crushes under the dozer unless overridden' }),
    speed: num(0.1, 40, 0.1, { group: 'Chassis' }),
    lightbar: flag({ group: 'Attachments', optional: true, make: () => true, help: 'Roof beacon pair' }),
    crushable: flag({ group: 'Attachments', optional: true, make: () => true, help: 'Overrides the mass rule' }),
    paints: { type: 'list', group: 'Paint scheme', fixed: true, item: color(), title: (_item, index) => `variant ${index}` },
    cash: int(0, 100000, { group: 'Payout' }),
  },
};

const SCHEMAS: Record<FileKind, ObjectField> = { building: BUILDING_SCHEMA, layout: LAYOUT_SCHEMA, construction: CONSTRUCTION_SCHEMA, vehicle: VEHICLE_SCHEMA };

export function fileKind(name: string): FileKind | undefined {
  const match = /\.(building|layout|construction|vehicle)\.json$/.exec(name);
  return match?.[1] as FileKind | undefined;
}

export function schemaFor(name: string): ObjectField | undefined {
  const kind = fileKind(name);
  return kind && SCHEMAS[kind];
}

/**
 * The same value with object keys in schema order (unknown keys after, sorted), so an export
 * does not depend on the order the fields were edited or added in.
 */
export function canonicalize(value: unknown, field: Field | undefined): unknown {
  if (Array.isArray(value)) return value.map(item => canonicalize(item, field?.type === 'list' ? field.item : undefined));
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  const fields = field?.type === 'object' ? field.fields : {};
  const known = Object.keys(fields).filter(key => key in record);
  const extra = Object.keys(record).filter(key => !(key in fields)).sort();
  return Object.fromEntries([...known, ...extra].map(key => [key, canonicalize(record[key], fields[key])]));
}

/** Canonical file text: schema key order, two-space indent, one trailing newline (the authoring scripts' format). */
export function canonicalJson(name: string, value: unknown): string {
  return `${JSON.stringify(canonicalize(value, schemaFor(name)), null, 2)}\n`;
}

/**
 * Fit a footprint to new dimensions. Existing cells keep their place, new cells are occupied, and
 * an added floor copies the one below it so it is supported.
 */
export function fitFootprint(footprint: readonly (readonly string[])[], w: number, d: number, floors: number): string[][] {
  const out: string[][] = [];
  for (let floor = 0; floor < floors; floor++) {
    const source = footprint[floor] ?? out[floor - 1];
    out.push(Array.from({ length: d }, (_, y) => Array.from({ length: w }, (_, x) => source?.[y]?.[x] ?? '#').join('')));
  }
  return out;
}

/** Flip one footprint cell; clearing a cell clears the floors above it, which would overhang. */
export function toggleFootprintCell(footprint: readonly (readonly string[])[], floor: number, x: number, y: number): string[][] {
  const next = footprint.map(layer => [...layer]);
  const set = (f: number, value: string) => { const row = next[f]![y]!; next[f]![y] = row.slice(0, x) + value + row.slice(x + 1); };
  if (next[floor]?.[y]?.[x] === '#') for (let f = floor; f < next.length; f++) set(f, '.');
  else for (let f = 0; f <= floor; f++) set(f, '#');
  return next;
}

/** Keep derived shapes in step after an edit: a flat package's footprint follows w, d and floors. */
export function normalizeFile(name: string, value: Record<string, unknown>): void {
  if (fileKind(name) !== 'building' || !Array.isArray(value.footprint)) return;
  const { w, d, floors } = value as { w: number; d: number; floors: number };
  if (![w, d, floors].every(n => Number.isInteger(n) && n > 0 && n <= 64)) return;
  value.footprint = fitFootprint(value.footprint as string[][], w, d, floors);
}

/** The value a field starts with when the author adds it. */
export function defaultFor(field: Field): unknown {
  if (field.make) return field.make();
  switch (field.type) {
    case 'string': return '';
    case 'number': return Math.max(field.min ?? 0, 0);
    case 'boolean': return false;
    case 'enum': { const first = enumOptions(field)[0] ?? ''; return field.numeric ? Number(first) : first; }
    case 'color': return 0x808080;
    case 'tags': case 'list': case 'footprint': return [];
    case 'json': return {};
    case 'object': return Object.fromEntries(Object.entries(field.fields).filter(([, child]) => !child.optional).map(([key, child]) => [key, defaultFor(child)]));
  }
}

export function enumOptions(field: Extract<Field, { type: 'enum' }>): readonly string[] {
  return typeof field.options === 'function' ? field.options() : field.options;
}
