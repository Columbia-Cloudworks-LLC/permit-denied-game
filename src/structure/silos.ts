import { cellPresent, type Building, type Cell } from './types';
import type { ParticlePool } from '../fx/particles';
import type { StructureStepResult } from './building';

export interface SiloDef {
  id: string;
  /** Omit for regional, seasonal farm inventory. Independent of the shell ID. */
  contents?: import('../sim/stores').LooseKind;
  gx: number;
  gy: number;
  diameter: number;
  height: number;
  minimumSupports: number;
  feed: { gx: number; gy: number; floor: number };
}
export interface SiloState {
  tear?: number;
  stock?: import('../sim/stores').Inventory;
  reported?: number;
  burst?: boolean;
  definition: SiloDef;
  phase: 'standing' | 'falling' | 'gone';
  progress: number;
  dx: number;
  dy: number;
}
export function siloSupports(d: SiloDef) {
  const radius = (d.diameter - 1) / 2;
  return Array.from({ length: 8 }, (_, i) => ({
    gx: d.gx + Math.round(radius + radius * Math.cos((i * Math.PI) / 4)),
    gy: d.gy + Math.round(radius + radius * Math.sin((i * Math.PI) / 4)),
    angle: (i * Math.PI) / 4,
  }));
}
export function siloAt(definitions: readonly SiloDef[], gx: number, gy: number) {
  return definitions.find((d) => gx >= d.gx && gx < d.gx + d.diameter && gy >= d.gy && gy < d.gy + d.diameter);
}
// Membership is assigned at construction. Ruptures change the state of
// those same cells, so share references, never a snapshot of their health.
const membership = new WeakMap<SiloState, { source: Cell[]; length: number; cells: Cell[] }>();
// Shadows follow every bin pose. Only launch, landing and actual damage
// invalidate the adjacent building's walls, roof and interior commands.
const freeFlight = new WeakMap<Building, number>();
export function shellRevision(b: Building): number {
  return b.silos ? b.visualRevision - (freeFlight.get(b) ?? 0) : b.visualRevision;
}

export function siloCells(b: Building, s: SiloState): Cell[] {
  const old = membership.get(s);
  if (old?.source === b.cells && old.length === b.cells.length) return old.cells;
  const cells = b.cells.filter((c) => c.silo?.id === s.definition.id);
  membership.set(s, { source: b.cells, length: b.cells.length, cells });
  return cells;
}
export function siloPose(b: Building, s: SiloState) {
  const d = s.definition,
    p = s.burst ? 0 : s.progress,
    drop = p * p;
  return {
    x: b.x + (d.gx + d.diameter / 2) * b.cellSize + s.dx * drop,
    y: b.y + (d.gy + d.diameter / 2) * b.cellSize + s.dy * drop,
    radius: (d.diameter * b.cellSize) / 2,
    height: d.height * (1 - drop * 0.97),
    tilt: p * 0.35,
  };
}
export function stepSilos(b: Building, dt: number, result: StructureStepResult, particles: ParticlePool) {
  for (const s of b.silos ?? []) if (s.phase !== 'gone') stepSilo(b, s, dt, result, particles);
}
function stepSilo(b: Building, s: SiloState, dt: number, result: StructureStepResult, particles: ParticlePool) {
  const cells = siloCells(b, s);
  let supports = 0;
  if (s.phase === 'standing') for (const c of cells) if (cellPresent(c)) supports++;
  if (s.phase === 'standing' && supports < s.definition.minimumSupports) {
    toppleSilo(b, s, cells);
    // Report the failed support ring. The contents determine the spill and flash.
    const p = siloPose(b, s);
    result.ruptures.push({
      kind: 'silo',
      bin: s,
      building: b,
      x: p.x,
      y: p.y,
      dirX: s.dx,
      dirY: s.dy,
      radius: p.radius,
    });
  }
  if (s.phase === 'standing') {
    const p = siloPose(b, s),
      h = s.definition.height;
    const leak = (bit: number, a: number, z: number, side = false) => {
      if ((s.reported ?? 0) & bit) return;
      s.reported = (s.reported ?? 0) | bit;
      result.ruptures.push({
        kind: 'leak',
        bin: s,
        building: b,
        x: p.x,
        y: p.y,
        dirX: Math.cos(a),
        dirY: Math.sin(a),
        radius: p.radius,
        z,
        side,
      });
    };
    const f = s.definition.feed,
      mount = b.grid[f.floor]?.[f.gx]?.[f.gy];
    if (mount && !cellPresent(mount)) leak(256, Math.PI / 4, 0.81 * h);
    let gaps = 0;
    for (let n = (s.reported ?? 0) & 255; n; n >>= 1) gaps += n & 1;
    for (const c of cells) {
      const a = c.silo!.angle;
      if (!cellPresent(c) && !((s.reported ?? 0) & (1 << Math.round((a * 4) / Math.PI)))) {
        const z = [2.6, 1.25, 0.38][gaps++]!;
        leak(1 << Math.round((a * 4) / Math.PI), a, z, true);
      } else if (c.state === 'cracked' && s.tear === undefined && !gaps) leak(512, a, 0.64 * h);
    }
  }
  if (s.phase !== 'falling') return;
  const moving = s.progress > 0;
  s.progress = Math.min(1, s.progress + dt / (s.burst ? 0.88 : 2.4));
  b.visualRevision++;
  if (s.progress < 1) {
    if (moving) freeFlight.set(b, (freeFlight.get(b) ?? 0) + 1);
    return;
  }
  landSilo(b, s, result, particles);
}
/** Too few supports: the bin tips away from the lost ones and takes its remaining supports with it. */
export function toppleSilo(b: Building, s: SiloState, cells: Cell[]) {
  s.phase = 'falling';
  const lost = cells.filter((c) => !cellPresent(c));
  const dx = lost.reduce((sum, c) => sum + Math.cos(c.silo!.angle), 0),
    dy = lost.reduce((sum, c) => sum + Math.sin(c.silo!.angle), 0),
    len = Math.hypot(dx, dy);
  s.dx = len ? dx / len : 1;
  s.dy = len ? dy / len : 0;
  for (const c of cells)
    if (cellPresent(c)) {
      c.hp = 0;
      c.state = 'breached';
      c.lastHitNx = s.dx;
      c.lastHitNy = s.dy;
    }
  b.collisionDirty = true;
  b.structureDirty = true;
}
function landSilo(b: Building, s: SiloState, result: StructureStepResult, particles: ParticlePool) {
  s.phase = 'gone';
  const p = siloPose(b, s);
  particles.radialDust(p.x, p.y, p.radius, 22);
  if (s.burst) {
    const pairs = s.definition.diameter === 3;
    for (let i = 0; i < 12; i += pairs ? 2 : 1) {
      const wave = Math.sin(i * 8.54),
        a = ((i + 0.5) * Math.PI) / 6 + 0.16 * wave,
        dx = Math.cos(a),
        dy = Math.sin(a);
      result.rubbleSpawns.push({
        binSheet: true,
        x: p.x + dx * p.radius * 1.08,
        y: p.y + dy * p.radius * 1.08,
        dx,
        dy,
        material: 'metal',
        floor: 0,
        cellSize: b.cellSize,
        source: 'roof',
        panelW: pairs ? 2.24 : 4.05,
        panelD: p.radius * (pairs ? 0.59 : 0.48),
        elev: 1.91 + 0.85 * wave,
      });
    }
    return;
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8;
    result.rubbleSpawns.push({
      x: p.x + Math.cos(angle) * p.radius * 0.65,
      y: p.y + Math.sin(angle) * p.radius * 0.65,
      dx: Math.cos(angle),
      dy: Math.sin(angle),
      material: 'metal',
      floor: 0,
      cellSize: b.cellSize,
      source: 'roof',
      panelW: p.radius * 0.65,
      panelD: s.definition.height * 0.3,
    });
  }
}
