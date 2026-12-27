import { facadeDetailPose, facadeDetailSupports, type FacadeDetailDef } from '../structure/facadeDetails';
import { FLOOR_Z } from '../game/constants';
import { gridId } from '../structure/blockPlan';
import {
  cellCenter,
  cellPresent,
  type Building,
  type Cell,
  type FloorTile,
  type InteriorFixture,
  type Prop,
  type RoofSection,
  type RooftopFixture,
} from '../structure/types';
import { rooftopBox } from '../structure/rooftop';
import { vehicleDefinition } from '../vehicle/definitions';
import { partPose } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { resistance, type Rule } from './plan';

export interface Host {
  building?: Building;
  prop?: Prop;
  vehicle?: VehicleState;
}
export type Point = { x: number; y: number; z: number };
export interface Target extends Point {
  id: string;
  group: string;
  floor: number;
  cell?: Cell;
  detail?: FacadeDetailDef;
  mounts?: Cell[];
  tile?: FloorTile;
  roof?: RoofSection;
  unit?: RooftopFixture;
  fixture?: InteriorFixture;
  prop?: Prop;
  part?: number;
  monument?: boolean;
  hp: number;
  broken: boolean;
  fallen: boolean;
  rule?: Rule;
}
export const whole = '@asset';
export const level = (floor: number) => '@floor-' + floor;

export function health(n: Target, host: Host): number {
  if (n.cell) return n.cell.hp + (n.cell.cladding?.hp ?? 0);
  if (n.fixture) return n.fixture.hp;
  if (n.prop) return n.prop.hp;
  if (n.part !== undefined) return 1 - host.vehicle!.parts[n.part].damage;
  if (n.roof) return 1 - n.roof.sag;
  return 1;
}
export function falling(n: Target, host: Host): boolean {
  if (n.detail) {
    return (
      !host.building!.facadeDetails.includes(n.detail) ||
      !!n.mounts?.some((c) => c.state === 'falling' || c.state === 'gone')
    );
  }
  if (n.cell) return n.cell.state === 'falling' || n.cell.state === 'gone';
  if (n.tile) return n.tile.state !== 'intact';
  if (n.roof) return n.roof.state === 'falling' || n.roof.state === 'gone';
  if (n.unit) return n.unit.state !== 'mounted';
  if (n.part !== undefined) return host.vehicle!.parts[n.part].detached;
  if (n.monument) return !['standing', 'warning'].includes(host.building!.monument!.phase);
  return !!(n.fixture?.broken || n.prop?.broken);
}

/** Resolve generated grid IDs in the asset's own orientation, including rotated map instances. */
export function targets(host: Host, turn = 0) {
  const nodes: Target[] = [],
    b = host.building,
    p = host.prop,
    v = host.vehicle;
  const add = (group: string, floor: number, pt: Point, data: Partial<Target>, id = group) => {
    const n: Target = { id, group, floor, ...pt, ...data, hp: 1, broken: false, fallen: false };
    n.hp = health(n, host);
    n.fallen = falling(n, host);
    n.broken = n.cell ? !cellPresent(n.cell) : n.fallen;
    nodes.push(n);
  };
  if (b) {
    const grid = (what: 'cell' | 'tile', f: number, x: number, y: number) => {
      for (let t = 0; t < turn; t++) [x, y] = [y, (t % 2 ? b.d : b.w) - 1 - x];
      return gridId(what, f, x, y);
    };
    const center = (x: number, y: number, z: number) => ({
      x: b.x + (x + 0.5) * b.cellSize,
      y: b.y + (y + 0.5) * b.cellSize,
      z,
    });
    for (const c of b.cells) {
      const local = grid('cell', c.floor, c.gx, c.gy),
        group = c.block?.id ?? c.finish?.id ?? local;
      add(group, c.floor, cellCenter(b, c), { cell: c }, group === local ? local : group + '/' + local);
    }
    for (const f of b.fixtures)
      add(
        f.block?.id ?? 'fixture-' + f.id,
        f.floor,
        { x: f.x + f.w / 2, y: f.y + f.d / 2, z: f.floor * FLOOR_Z + f.h / 2 },
        { fixture: f },
      );
    for (const r of b.roofs) {
      if (r.state === 'gone' || !r.verts.length) continue;
      const c = { x: 0, y: 0, z: 0 };
      for (const a of r.verts) {
        c.x += a.x / r.verts.length;
        c.y += a.y / r.verts.length;
        c.z += a.z / r.verts.length;
      }
      add(r.block?.id ?? 'roof-' + r.id, r.floor, c, { roof: r });
    }
    for (const d of b.facadeDetails) {
      const p = facadeDetailPose(b, d);
      if (!p) continue;
      const x = p.x + (d.side === 'south' ? p.width * 0.5 : 0);
      const y = p.y + (d.side === 'east' ? p.width * 0.5 : 0);
      add(
        d.id.startsWith('part-') ? d.id : 'detail-' + d.id,
        d.floor,
        { x, y, z: p.z + FLOOR_Z * 0.8 },
        { detail: d, mounts: facadeDetailSupports(b, d) },
      );
    }
    for (const u of b.rooftop) {
      const q = rooftopBox(b, u);
      add(
        u.block?.id ?? 'unit-' + u.id,
        u.floor,
        { x: q.x + q.w / 2, y: q.y + q.d / 2, z: (u.floor + 1) * FLOOR_Z + 0.3 },
        { unit: u },
      );
    }
    for (const t of b.floorTiles)
      if (!t.void && t.block?.kind !== 'prop') {
        const local = grid('tile', t.floor, t.gx, t.gy);
        add(t.block?.id ?? local, t.floor, center(t.gx, t.gy, t.floor * FLOOR_Z), { tile: t });
      }
    if (b.monument)
      add(
        '@monument',
        b.floors - 1,
        {
          x: b.x + (b.w * b.cellSize) / 2,
          y: b.y + (b.d * b.cellSize) / 2,
          z: b.floors * FLOOR_Z + b.monument.definition.height * 0.5,
        },
        { monument: true },
      );
  }
  if (p) add(whole, 0, { x: p.x + p.w / 2, y: p.y + p.d / 2, z: 0.55 }, { prop: p });
  if (v)
    vehicleDefinition(v.definitionId).parts.forEach((part, i) => {
      const q = partPose(v, i);
      add('part:' + part.id, 0, { x: q.x, y: q.y, z: q.z + q.height * 0.5 }, { part: i });
    });
  return nodes;
}

export function indexParts(host: Host, nodes: Target[]) {
  const groups = new Map<string, Target[]>();
  const put = (id: string, n: Target) => {
    const row = groups.get(id);
    if (row) row.push(n);
    else groups.set(id, [n]);
  };
  for (const n of nodes) {
    put(n.group, n);
    if (n.group !== n.id) put(n.id, n);
    if (n.group !== whole) put(whole, n);
    if (host.building) put(level(n.floor), n);
  }
  return groups;
}

export function applyRules(host: Host, nodes: Target[], rules: Rule[]) {
  if (!rules.length) return;
  const byId = new Map(rules.map((r) => [r.target, r]));
  for (const n of nodes) {
    const layers = [byId.get(whole), byId.get(level(n.floor)), byId.get(n.group), byId.get(n.id)].filter(
      (r): r is Rule => !!r,
    );
    if (!layers.length) continue;
    const r = layers.reduce((a, b) => ({ ...a, ...b }));
    n.rule = r;
    const k = resistance(r),
      part = n.cell ?? n.fixture ?? n.prop;
    if (part) {
      part.hp *= k;
      part.maxHp *= k;
    }
    if (n.cell?.cladding) {
      n.cell.cladding.hp *= k;
      n.cell.cladding.maxHp *= k;
    }
    if (n.part !== undefined) host.vehicle!.parts[n.part].resistance = k;
    if (n.cell) n.cell.wreckRule = r;
    const panel = n.roof ?? n.tile;
    if (panel) panel.wreckRule = { ...r, strength: k };
    n.hp = health(n, host);
  }
}
