import { FLOOR_Z } from '../game/constants';
import { hashSeed } from '../game/rng';
import { eachSquare, gridId, type Block, type BlockPlan } from './blockPlan';
import { cashFor } from './cellCash';
import { fixtureCatalog, makeFixture } from './interior';
import { floorIndex } from './floorIndex';
import { MATERIALS } from './materials';
import { makeSection, roofCoverage } from './roof';
import { ROOFTOP_KINDS } from './rooftop';
import { materialHp, type Building, type Cell } from './types';

const point = (c: { gx: number; gy: number }) => ({ gx: c.gx, gy: c.gy });
const durability = (p: Block) => [0.35, 0.65, 1, 1.6, 2.5][p.strength - 1] ?? 1;

function wall(b: Building, p: Block, x: number, y: number) {
  const c = b.grid[p.floor][x][y];
  const existing = p.id === gridId('cell', p.floor, x, y);
  const original =
    existing &&
    c.maxHp > 0 &&
    p.kind === (c.role === 'column' ? 'pillar' : 'wall') &&
    p.turn === (c.exterior.south || c.exterior.north ? 0 : 1) &&
    p.height === FLOOR_Z;
  const hp = materialHp(p.material) * durability(p);
  Object.assign(c, {
    material: p.material,
    facadeMaterial: p.material,
    hp,
    maxHp: hp,
    state: 'intact',
    isSupport: p.bearing,
    role: p.kind === 'pillar' ? 'column' : 'wall',
    cladding: undefined,
    salvageMultiplier: undefined,
  });
  if (!original) {
    c.exterior = { north: false, south: false, west: false, east: false };
    c.coreSupport = false;
    c.block = p.kind === 'room' ? { ...p, turn: y === p.y || y === p.y + p.d - 1 ? 0 : 1 } : p;
    c.doorS = c.loadingS = c.windowE = c.windowS = false;
  } else c.finish = p;
  c.salvageMultiplier = p.cash / cashFor(c, 'breach');
  return c;
}

/** Only nearby load paths transfer weight to freestanding blocks. Leave an empty line on an unsupported span. */
function supports(b: Building, floor: number, x: number, y: number, reach: number) {
  const line = [];
  for (let gx = Math.max(0, x - reach); gx <= Math.min(x + reach, b.w - 1); gx++)
    for (let gy = Math.max(0, y - reach); gy <= Math.min(y + reach, b.d - 1); gy++) {
      const c = b.grid[floor]?.[gx]?.[gy];
      if (c?.state === 'intact' && c.isSupport && Math.abs(gx - x) + Math.abs(gy - y) <= reach) line.push(point(c));
    }
  return line;
}

// Individual panels use the normal roof release and equipment handoff paths.
// Keep a shared block id for selecting and painting the whole brush stroke.
function roof(b: Building, p: Block) {
  const cs = b.cellSize,
    z = (p.floor + 1) * FLOOR_Z;
  eachSquare(p, (gx, gy) => {
    const x = b.x + gx * cs,
      y = b.y + gy * cs;
    const line = supports(b, p.floor, gx, gy, p.bearing ? MATERIALS[p.material].beamSpan + 1 : 0);
    const r = makeSection(
      b.roofs.length + 1,
      'flat',
      line,
      [
        { x, y, z },
        { x: x + cs, y, z },
        { x: x + cs, y: y + cs, z },
        { x, y: y + cs, z },
      ],
      p.material,
    );
    b.roofs.push({ ...r, floor: p.floor, coverage: [{ gx, gy }], block: p });
  });
}

function addUnit(b: Building, p: Block, id: number) {
  const kind = p.unit!,
    def = ROOFTOP_KINDS[kind];
  b.rooftop.push({
    id,
    kind,
    floor: p.floor,
    gx: p.x,
    gy: p.y,
    span: def.span,
    axis: p.turn % 2 ? 'y' : 'x',
    heavy: p.weight !== 'light',
    mass: p.weight === 'crushing' ? 10 : p.weight === 'heavy' ? 4 : 0.6,
    salvage: def.salvage ?? 'mechanical',
    value: p.cash,
    state: 'mounted',
    fallFloor: p.floor,
    fallT: 0,
    fallen: 0,
    seed: hashSeed(p.id),
    block: p,
  });
}

/** Compile declarative changes after the standard package has generated its envelope and interiors.
 * The base definition is frozen. Only this instance and its own cells are changed. */
export function installBlocks(b: Building, plan: BlockPlan) {
  const { blocks } = plan,
    cs = b.cellSize;
  if (!blocks.length && !plan.removed.length) return;
  b.authoredBlocks = true;
  const replaced = new Set([...plan.removed, ...blocks.map((p) => p.id)]);
  const oldCells = b.cells;
  b.cells = oldCells.filter((c) => {
    if (!replaced.has(gridId('cell', c.floor, c.gx, c.gy))) return true;
    c.state = 'gone';
    c.hp = 0;
    return false;
  });
  b.floorTiles = b.floorTiles.filter((t) => !replaced.has(gridId('tile', t.floor, t.gx, t.gy)));
  b.fixtures = b.fixtures.filter((f) => !replaced.has('fixture-' + f.id));
  b.rooftop = b.rooftop.filter((f) => !replaced.has('unit-' + f.id));
  b.facadeDetails = b.facadeDetails.filter((d) => !replaced.has('detail-' + d.id));
  // Retain panel indices for adjacency and peaked roof geometry for surface-only edits.
  const edits = new Map(blocks.map((p) => [p.id, p]));
  const preserved = new Set<string>();
  for (const r of b.roofs) {
    const id = 'roof-' + r.id;
    if (!replaced.has(id)) continue;
    const p = edits.get(id),
      cells = roofCoverage(r);
    if (
      p &&
      p.floor === r.floor &&
      !p.turn &&
      cells.every((c) => c.gx >= p.x && c.gx < p.x + p.w && c.gy >= p.y && c.gy < p.y + p.d)
    ) {
      r.material = p.material;
      r.block = p;
      if (!p.bearing) r.support = r.support.filter((s) => cells.some((c) => c.gx === s.gx && c.gy === s.gy));
      preserved.add(id);
    } else {
      r.state = 'gone';
      r.coverage = [];
    }
  }

  const live = new Set<Cell>(b.cells);
  for (const p of blocks)
    if (['wall', 'pillar', 'room'].includes(p.kind))
      eachSquare(p, (x, y, edge) => {
        if (p.kind !== 'room' || edge) live.add(wall(b, p, x, y));
      });
  b.cells = [...live];
  for (const c of b.cells)
    if (c.floor && c.block) c.transferSupport = supports(b, c.floor - 1, c.gx, c.gy, MATERIALS[c.material].beamSpan);
  const tiles = new Map(b.floorTiles.map((t) => [gridId('tile', t.floor, t.gx, t.gy), t]));
  const rooms = [...b.layout.rooms];
  function slab(p: Block, gx: number, gy: number, base = false) {
    const floor = p.floor,
      key = gridId('tile', floor, gx, gy);
    if (base && tiles.has(key)) return;
    const support = floor ? supports(b, floor - 1, gx, gy, p.bearing ? MATERIALS[p.material].beamSpan + 1 : 0) : [];
    tiles.set(key, { gx, gy, floor, roomId: p.id, state: 'intact', fallT: 0, support, block: p });
  }
  for (const p of blocks)
    if (p.kind === 'slab' || p.kind === 'room') {
      rooms.unshift({
        id: p.id,
        kind: 'living',
        floor: p.floor,
        x: p.x / b.w,
        y: p.y / b.d,
        w: p.w / b.w,
        d: p.d / b.d,
        finish: p.material === 'wood' ? 'plank' : p.material === 'brick' ? 'tile' : 'concrete',
        contents: [],
      });
      eachSquare(p, (x, y) => slab(p, x, y));
    }
  // A freestanding furnishing has a small plinth if no slab is already present.
  for (const p of blocks)
    if (p.kind === 'prop') {
      const x = Math.floor(p.x),
        y = Math.floor(p.y);
      const key = gridId('tile', p.floor, x, y);
      if (!tiles.has(key)) {
        slab(p, x, y, true);
        rooms.push({
          id: p.id,
          kind: 'living',
          floor: p.floor,
          x: x / b.w,
          y: y / b.d,
          w: 1 / b.w,
          d: 1 / b.d,
          finish: 'concrete',
          contents: [],
        });
      }
    }
  b.layout = { ...b.layout, rooms };
  b.floorTiles = [...tiles.values()];
  for (const t of b.floorTiles)
    if (t.floor && !t.block) {
      const extra = supports(b, t.floor - 1, t.gx, t.gy, 2).filter((s) => b.grid[t.floor - 1][s.gx][s.gy].block);
      if (extra.length) t.support = t.support.concat(extra);
    }
  let fid = Math.max(0, ...b.fixtures.map((f) => f.id)),
    uid = Math.max(0, ...b.rooftop.map((f) => f.id));
  for (const p of blocks) {
    if (p.kind === 'roof' && !preserved.has(p.id)) roof(b, p);
    if (p.kind === 'unit') addUnit(b, p, ++uid);
    if (p.kind === 'sign')
      b.facadeDetails.push({
        id: p.id.startsWith('detail-') ? p.id.slice(7) : p.id,
        kind: 'signboard',
        floor: p.floor,
        gx: p.x,
        gy: p.y,
        side: p.turn % 2 ? 'east' : 'south',
        width: p.turn % 2 ? p.d : p.w,
        text: p.text || 'OPEN',
        faceColor: p.color ?? 0xffbf4a,
      });
    if (p.kind === 'prop') {
      const kind = p.fixture!,
        def = fixtureCatalog(kind);
      const ref = floorIndex(b).at(p.floor, Math.floor(p.x), Math.floor(p.y));
      const f = makeFixture(
        b,
        ++fid,
        kind,
        'living',
        p.floor,
        b.x + p.x * cs,
        b.y + p.y * cs,
        p.w * cs,
        p.d * cs,
        p.height ?? 0.85,
        ref?.roomId,
        p.id,
        p.turn * 90,
      );
      f.block = p;
      f.salvageMultiplier = p.cash / Math.max(1, def.cash);
      f.hp = f.maxHp = def.hp * durability(p);
      b.fixtures.push(f);
    }
  }
  b.structureDirty = b.roofDirty = true;
}
