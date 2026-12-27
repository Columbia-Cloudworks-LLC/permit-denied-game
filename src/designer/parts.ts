import { FLOOR_Z } from '../game/constants';
import { gridId, type Block, type BlockKind } from '../structure/blockPlan';
import { markSupported } from '../structure/building';
import { facadeDetailPose } from '../structure/facadeDetails';
import { cashFor } from '../structure/cellCash';
import { fixtureCatalog } from '../structure/interior';
import { roofCoverage, displacedRoofVerts } from '../structure/roof';
import { ROOFTOP_KINDS, rooftopPose } from '../structure/rooftop';
import {
  cellPresent,
  cellWorldBox,
  type Building,
  type Material,
  type FixtureKind,
  type RooftopKind,
} from '../structure/types';
import type { ViewState } from './preview';

export type Point = { x: number; y: number };
export type Vertex = Point & { z: number };
export interface Piece {
  p: Block;
  label: string;
  faces: Vertex[][];
  key?: string;
  room?: string;
  unsupported?: boolean;
  hidden?: boolean;
}
export const names: Record<BlockKind, string> = {
  wall: 'Wall',
  slab: 'Floor slab',
  room: 'Room',
  pillar: 'Pillar',
  roof: 'Roof',
  prop: 'Furniture',
  unit: 'Rooftop unit',
  sign: 'Sign',
};
export function pretty(s: string) {
  if (s === 'rtu') return 'AC unit';
  if (s === 'rtu-large') return 'Large AC unit';
  const wheel = /^wheel-(-?1)-(-?1)$/.exec(s);
  if (wheel) return (wheel[1] === '1' ? 'Front' : 'Rear') + (wheel[2] === '1' ? ' Right' : ' Left') + ' Wheel';
  if (s === 'trailer-wheel--1') return 'Left Trailer Wheel';
  if (s === 'trailer-wheel-1') return 'Right Trailer Wheel';
  return s.replaceAll('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
export const materials = {
  wood: 'Wood frame',
  brick: 'Brick',
  concrete: 'Reinforced concrete',
  glass: 'Glass',
  metal: 'Steel frame',
  hazard: 'Explosive',
  paint: 'Facade color',
};
export type Swatch = keyof typeof materials;
export const structure = (p: Block) => !['prop', 'unit', 'sign'].includes(p.kind);
export const paintable = (p: Block) => p.kind !== 'unit' && p.kind !== 'prop';
export const turn = (p: Block) => ({ ...p, turn: (p.turn + 1) % 4, w: p.d, d: p.w });
export function painted(p: Block, swatch: Swatch, color: number) {
  if (swatch === 'paint') return { ...p, color };
  return {
    ...p,
    material: swatch === 'hazard' ? ('metal' as const) : swatch,
    hazard: swatch === 'hazard' || undefined,
    color: undefined,
  };
}
export function primitive(
  kind: BlockKind,
  x: number,
  y: number,
  floor: number,
  id: string,
  fixture: FixtureKind,
  unit: RooftopKind,
): Block {
  const p: Block = {
    id,
    kind,
    x,
    y,
    floor,
    w: 1,
    d: 1,
    turn: 0,
    material: 'wood',
    bearing: true,
    strength: 3,
    cash: 22,
    height: FLOOR_Z,
  };
  switch (kind) {
    case 'room':
      return { ...p, w: 3, d: 3 };
    case 'prop':
      return {
        ...p,
        fixture,
        material: fixtureCatalog(fixture).material,
        cash: fixtureCatalog(fixture).cash,
        height: 0.85,
      };
    case 'pillar':
      return { ...p, material: 'concrete' };
    case 'slab':
      return { ...p, material: 'concrete', height: 0.15, cash: 8 };
    case 'roof':
      return { ...p, material: 'metal', height: 0.18, cash: 15 };
    case 'sign':
      return { ...p, material: 'metal', height: 0.6, text: 'OPEN', cash: 0 };
    case 'unit':
      return {
        ...p,
        unit,
        w: ROOFTOP_KINDS[unit].span,
        weight: ROOFTOP_KINDS[unit].heavy ? 'heavy' : 'light',
        material: 'metal',
        cash: 60,
        height: ROOFTOP_KINDS[unit].h,
      };
    default:
      return p;
  }
}

export function extend(p: Block, end: Point) {
  const x = Math.min(p.x, end.x),
    y = Math.min(p.y, end.y),
    w = Math.abs(end.x - p.x) + 1,
    d = Math.abs(end.y - p.y) + 1;
  if (p.kind === 'wall') return w >= d ? { ...p, x, w, d: 1, turn: 0 } : { ...p, y, d, w: 1, turn: 1 };
  if (['room', 'slab', 'roof'].includes(p.kind)) return { ...p, x, y, w, d };
  return p;
}
export const overlap = (a: Block, b: Block) =>
  a.floor === b.floor &&
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.d - 1e-6 &&
  b.y < a.y + a.d - 1e-6;
function layers(kind: BlockKind) {
  if (kind === 'room') return ['wall', 'slab'];
  return [kind === 'pillar' ? 'wall' : kind];
}
export function blocked(b: Building, parts: Piece[], p: Block) {
  if (p.x < 0 || p.y < 0 || p.w + p.x > b.w + 1e-6 || p.d + p.y > b.d + 1e-6) return 'Outside the lot';
  const others = parts.filter((o) => o.p.id !== p.id && overlap(o.p, p));
  if (others.some((o) => layers(p.kind).some((k) => layers(o.p.kind).includes(k)))) return 'That space is taken';
  if (
    p.kind === 'unit' &&
    !others.some(
      (o) =>
        o.p.kind === 'roof' && p.x >= o.p.x && p.x + p.w <= o.p.x + o.p.w && p.y >= o.p.y && p.y + p.d <= o.p.y + o.p.d,
    )
  ) {
    for (let x = p.x; x < p.x + p.w; x++)
      for (let y = p.y; y < p.y + p.d; y++)
        if (!others.some(({ p: q }) => q.kind === 'roof' && x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.d))
          return 'Place on a roof';
  }
  if (
    p.kind === 'sign' &&
    !others.some(
      ({ p: q }) =>
        q.kind === 'wall' ||
        (q.kind === 'room' && (p.x === q.x || p.y === q.y || p.x + p.w === q.x + q.w || p.y + p.d === q.y + q.d)),
    )
  )
    return 'Attach to a wall';
  return '';
}

export function box(x: number, y: number, w: number, d: number, z: number, h: number): Vertex[][] {
  const top = [
    { x, y, z: z + h },
    { x: x + w, y, z: z + h },
    { x: x + w, y: y + d, z: z + h },
    { x, y: y + d, z: z + h },
  ];
  const side = (i: number, j: number) => [top[i], top[j], { ...top[j], z }, { ...top[i], z }];
  return [top, side(2, 3), side(1, 2)];
}
export function faces(b: Building, p: Block) {
  const cs = b.cellSize,
    side = p.turn % 2;
  let x = b.x + p.x * cs,
    y = b.y + p.y * cs,
    w = p.w * cs,
    d = p.d * cs,
    z = p.floor * FLOOR_Z,
    h = p.height ?? FLOOR_Z;
  if (p.kind === 'roof' || p.kind === 'unit') z += FLOOR_Z;
  if (p.kind === 'roof') z -= h;
  if (p.kind === 'unit') z += 0.15;
  if (p.kind === 'pillar') {
    x += (w - 0.46) / 2;
    y += (d - 0.46) / 2;
    w = d = 0.46;
  }
  if (p.kind === 'wall') {
    if (side) {
      x += (w - 0.26) / 2;
      w = 0.26;
    } else {
      y += (d - 0.26) / 2;
      d = 0.26;
    }
  }
  if (p.kind === 'sign') {
    z += 1.45;
    if (side) {
      x += w;
      w = 0.1;
    } else {
      y += d;
      d = 0.1;
    }
  }
  return box(x, y, w, d, z, h);
}

/** Derive editor identities and pick faces from what the game actually built. */
export function pieces(b: Building): Piece[] {
  const out = new Map<string, Piece>(),
    support: boolean[] = [];
  markSupported({ ...b, cells: b.cells.map((c) => ({ ...c })) }, support);
  function part(id: string, kind: BlockKind, floor: number, x: number, y: number, material: Material): Block {
    return { id, kind, floor, x, y, w: 1, d: 1, turn: 0, material, bearing: true, strength: 3, cash: 0 };
  }
  const add = (p: Block, polys: Vertex[][], extra: Partial<Piece> = {}) => {
    const prev = out.get(p.id);
    if (prev && p.kind === 'room' && extra.room) prev.p = p;
    if (prev) {
      prev.faces.push(...polys);
      prev.unsupported ||= extra.unsupported;
      prev.hidden &&= extra.hidden;
      return;
    }
    out.set(p.id, { p, faces: polys, label: names[p.kind], ...extra });
  };
  const cs = b.cellSize;
  for (const c of b.cells) {
    const { floor, gx: x, gy: y, exterior: ex } = c;
    const p = c.block ??
      c.finish ?? {
        ...part(gridId('cell', floor, x, y), c.role === 'column' ? 'pillar' : 'wall', floor, x, y, c.material),
        bearing: c.isSupport,
        cash: cashFor(c, 'breach'),
        height: FLOOR_Z,
        turn: ex.south || ex.north ? 0 : 1,
      };
    const q = cellWorldBox(b, c),
      z = floor * FLOOR_Z;
    const sides = box(b.x + x * cs, b.y + y * cs, cs, cs, z, FLOOR_Z);
    const polys =
      c.block || c.coreSupport || b.openDecks || b.canopy || b.elevatedTank
        ? box(q.x, q.y, q.w, q.d, z, p.height ?? FLOOR_Z)
        : [...(ex.south ? [sides[1]] : []), ...(ex.east ? [sides[2]] : [])];
    add(p, polys.length ? polys : box(q.x, q.y, q.w, q.d, z, FLOOR_Z), {
      hidden: !cellPresent(c),
      unsupported: !support[(floor * b.w + x) * b.d + y],
      label: p.kind === 'room' ? 'Room' : c.doorS ? 'Entry wall' : names[p.kind],
    });
  }
  for (const t of b.floorTiles)
    if (!t.void && t.block?.kind !== 'prop') {
      const p = t.block ?? {
        ...part(gridId('tile', t.floor, t.gx, t.gy), 'slab', t.floor, t.gx, t.gy, b.construction.floor),
        height: 0.15,
        cash: 8,
      };
      const unstable = !!t.floor && !t.support.some((s) => support[((t.floor - 1) * b.w + s.gx) * b.d + s.gy]);
      add(
        p,
        box(b.x + t.gx * cs, b.y + t.gy * cs, cs, cs, t.floor * FLOOR_Z, p.kind === 'slab' ? (p.height ?? 0.15) : 0.23),
        { room: t.roomId, hidden: t.state === 'gone', unsupported: unstable },
      );
    }
  for (const f of b.fixtures) {
    const p = f.block ?? {
      ...part('fixture-' + f.id, 'prop', f.floor, (f.x - b.x) / cs, (f.y - b.y) / cs, f.material),
      fixture: f.kind,
      w: f.w / cs,
      d: f.d / cs,
      turn: Math.round(f.heading / (Math.PI / 2)) % 4,
      cash: fixtureCatalog(f.kind).cash,
      height: f.h,
    };
    add(p, box(f.x, f.y, f.w, f.d, f.floor * FLOOR_Z, f.h), {
      key: 'fixture:' + f.id,
      label: pretty(f.kind),
      room: f.roomId,
      hidden: f.broken,
    });
  }
  for (const r of b.roofs) {
    if (r.state === 'gone' && !r.block) continue;
    const occupied = roofCoverage(r);
    if (!occupied.length) continue;
    const xs = occupied.map((c) => c.gx),
      ys = occupied.map((c) => c.gy),
      x = Math.min(...xs),
      y = Math.min(...ys);
    const p = r.block ?? {
      ...part('roof-' + r.id, 'roof', r.floor, x, y, r.material),
      w: Math.max(...xs) - x + 1,
      d: Math.max(...ys) - y + 1,
      cash: 15,
      height: 0.18,
    };
    const available = r.support.filter((s) => support[(r.floor * b.w + s.gx) * b.d + s.gy]).length;
    const unstable = available < 0.55 * Math.max(1, r.support.length);
    add(p, [displacedRoofVerts(r)], {
      label: pretty(r.style) + ' roof',
      key: 'roof:' + r.id,
      unsupported: unstable,
      hidden: r.state === 'gone',
    });
  }
  for (const f of b.rooftop) {
    const pose = rooftopPose(b, f),
      def = ROOFTOP_KINDS[f.kind];
    const p = f.block ?? {
      ...part('unit-' + f.id, 'unit', f.floor, f.gx, f.gy, 'metal'),
      unit: f.kind,
      w: f.axis === 'x' ? f.span : 1,
      d: f.axis === 'y' ? f.span : 1,
      turn: Number(f.axis === 'y'),
      weight: f.heavy ? (f.mass >= 7 ? ('crushing' as const) : ('heavy' as const)) : ('light' as const),
      cash: f.value,
      height: def.h,
    };
    const q = pose?.box;
    add(p, q ? box(q.x, q.y, q.w, q.d, pose!.z, def.h) : faces(b, p), {
      key: 'gear:' + f.id,
      label: pretty(f.kind),
      unsupported: !pose,
      hidden: f.state === 'gone',
    });
  }
  for (const s of b.facadeDetails) {
    const x = s.side === 'south';
    const p = {
      ...part(s.id.startsWith('part-') ? s.id : 'detail-' + s.id, 'sign', s.floor, s.gx, s.gy, 'metal'),
      turn: x ? 0 : 1,
      w: x ? s.width : 1,
      d: x ? 1 : s.width,
      height: 0.6,
      text: s.text,
      color: s.faceColor,
    };
    add(p, faces(b, p), { label: pretty(s.kind), key: 'detail:' + s.id, unsupported: !facadeDetailPose(b, s) });
  }
  return [...out.values()];
}
export function visible(v: ViewState, item: Piece) {
  const { p } = item,
    l = v.layers;
  if (item.hidden || p.floor > v.maxFloor) return false;
  if (p.kind === 'unit') return v.roofs && l.gear;
  if (p.kind === 'roof') return v.roofs;
  if (p.kind === 'prop') return p.fixture === 'partition' ? l.walls : l.contents;
  if (p.kind === 'sign') return l.details;
  if (p.kind === 'slab') return l.floors;
  return l.walls || (p.kind === 'room' && l.floors);
}
