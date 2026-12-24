import { expect, it } from 'vitest';
import { Graphics } from 'pixi.js';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { drawBank, drawJet } from '../render/looseDraw';
import { applyCellDamage, createBuildingFromArchetype } from '../structure/building';
import { siloCells, siloPose } from '../structure/silos';
import { createDozer } from '../vehicle/dozer';
import { createRelief } from '../world/elevation';
import { createTown } from '../world/town';
import { AREA, FLIGHT, LooseField, rupture } from './loose';
import { bulk, stockFor, seamFails } from './stores';
import { stepWorld } from './worldSim';

function lot() {
  const town = createTown();
  town.props = [];
  town.buildings = [];
  town.vehicles = [];
  const field = (town.loose = new LooseField()),
    d = createDozer(2, 2, 0);
  const step = (n: number) => {
    for (let i = 0; i < n; i++) field.step(town, d, SIM_DT);
  };
  const volume = () => [...field.cells.values()].reduce((sum, c) => sum + c.h * AREA, 0);
  return { town, field, d, step, volume };
}

it('keeps the reserve finite through flight, slump, a blade pass and a second cut', () => {
  const { town, field, d, step, volume } = lot();
  const b = createBuildingFromArchetype('grain-elevator', 'Reserve', 10, 10);
  town.buildings = [b];
  const bin = b.silos![0],
    p = siloPose(b, bin);
  rupture(town, b, bin, 0, 1, true);
  rupture(town, b, bin, 0, 1, true);
  expect(field.sources.length).toBe(1);
  const jet = field.sources[0];
  step(Math.floor(FLIGHT / SIM_DT) - 1);
  expect(volume()).toBe(0);
  step(44);
  expect(volume()).toBeCloseTo(jet.delivered, 7);
  step(470);
  expect(field.sources).toHaveLength(0);
  expect(field.lost).toBe(0);
  expect(volume()).toBeCloseTo(jet.volume, 7);
  for (const c of field.cells.values()) expect(Math.hypot(c.x - p.x, c.y - p.y)).toBeGreaterThanOrEqual(p.radius);
  const versions = () => [...field.banks.values()].map((b) => b.revision);
  const asleep = versions();
  step(60);
  expect(versions()).toEqual(asleep);
  for (const pass of [0, 1]) {
    const before = field.displaced;
    Object.assign(d, { x: p.x + pass, y: p.y + 11, heading: -Math.PI / 2, bladeDown: true });
    for (let i = 0; i < 70; i++) {
      d.y -= 0.1;
      d.vy = -6;
      step(1);
    }
    expect(field.displaced).toBeGreaterThan(before);
    expect(volume()).toBeCloseTo(jet.volume, 7);
    d.vy = 0;
    step(50);
  }
});

it.each(['sand', 'gravel'] as const)('presses two track bands in %s and leaves a central ridge', (kind) => {
  const { town, field, d, step, volume } = lot();
  for (let j = -2; j <= 2; j++) field.add(town, 10, 10 + j * 0.5, 0.16, kind);
  const initial = volume();
  Object.assign(d, { x: 10, y: 10, vx: 2, bladeDown: false });
  step(1);
  expect(field.height(10, 10)).toBeGreaterThan(field.height(10, 10.5));
  expect(field.height(10, 10)).toBeGreaterThan(field.height(10, 9.5));
  expect(field.displaced).toBe(0);
  expect(volume()).toBeCloseTo(initial, 8);
  field.clearArea(8, 8, 4, 4);
  step(20);
  expect(volume()).toBe(0);
});

it('uses local ground for flow, settled grain and the airborne stream', () => {
  const { town, field, step } = lot();
  town.network.grade = createRelief(0, 0, 40, 40, (x) => x * 0.34);
  field.add(town, 15, 15, 8, 'grain');
  step(80);
  expect([...field.cells.values()].reduce((sum, c) => sum + (c.x - 15) * c.h, 0)).toBeLessThan(0);
  const bank = [...field.banks.values()].find((p) => p.cells.size)!;
  const g = new Graphics();
  drawBank(g, field, bank);
  const low = g.context.bounds.minY;
  g.clear();
  drawBank(g, field, bank, town.network.grade);
  expect(g.context.bounds.minY).toBeLessThan(low - 20);
  g.clear();
  drawJet(
    g,
    field,
    { x: 12, y: 11, dx: 0, dy: 1, age: 1, duration: 3, volume: 9, reach: 3, z: 7, contract: false, delivered: 1 },
    town.network.grade,
  );
  expect(g.context.bounds.height).toBeGreaterThan(24);
  g.destroy();
});

it('opens a regular bin at the failed support and leaves its neighbour sealed', () => {
  const { town, d } = lot();
  const b = createBuildingFromArchetype('grain-elevator', 'Elevator', 10, 10);
  town.buildings = [b];
  const particles = new ParticlePool(),
    bin = b.silos![0];
  const support = siloCells(b, bin)[2];
  applyCellDamage(b, support, 10000, 1, 0, particles, []);
  for (let i = 0; i < 70; i++) stepWorld(town, d, particles, SIM_DT);
  expect(bin.tear).toBeCloseTo(support.silo!.angle);
  expect(b.silos![1].tear).toBeUndefined();
  expect(town.loose!.sources).toHaveLength(1);
  expect(town.loose!.cells.size).toBeGreaterThan(0);
});

it('keeps an airborne stream on the near side of a wall, then wakes the bank at a later breach', () => {
  const { town, field, volume, step } = lot();
  const wall = createBuildingFromArchetype('colonial', 'Wall', 10, 10);
  town.buildings = [wall];
  const x = wall.x + 0.5 * wall.w * wall.cellSize;
  const y = wall.y + wall.d * wall.cellSize;
  field.sources.push({
    x,
    y: y + 1.5,
    z: 1.8,
    dx: 0,
    dy: -1,
    age: 0,
    volume: 4,
    duration: 2,
    reach: 3.4,
    delivered: 0,
    contract: false,
  });
  step(390);
  expect(volume()).toBeCloseTo(4, 6);
  const inside = () => [...field.cells.values()].some((c) => c.y < y && Math.abs(c.x - x) < 1);
  expect(inside()).toBe(false);
  for (const c of wall.cells) if (c.gy === wall.d - 1) c.state = 'gone';
  wall.visualRevision++;
  step(60);
  expect(inside()).toBe(true);
  expect(volume()).toBeCloseTo(4, 6);
});

it('accounts for several simultaneous spills and only credits the contract stock', () => {
  const { town, field, volume, step, d } = lot();
  for (const x of [8, 16, 24])
    field.sources.push({
      x,
      y: 12,
      z: 2,
      dx: 0,
      dy: 1,
      age: 0,
      volume: 12,
      duration: 2,
      reach: 2,
      delivered: 0,
      contract: x === 24,
    });
  step(360);
  expect(volume()).toBeCloseTo(36, 6);
  town.exhibit = { kind: 'grain' } as NonNullable<typeof town.exhibit>;
  for (const x of [8, 24]) {
    Object.assign(d, { x, y: 12, heading: Math.PI / 2, vy: 4, bladeDown: true });
    step(1);
    expect(!!town.exhibit.pushed).toBe(x === 24);
  }
  expect(volume()).toBeCloseTo(36, 6);
});

it.each([true, false])(
  'loads the rear, pushes out at both shoulders and keeps blade credit separate (blade %s)',
  (bladeDown) => {
    const { town, field, d, step, volume } = lot();
    town.exhibit = { kind: 'grain' } as NonNullable<typeof town.exhibit>;
    Object.assign(d, { x: 10, y: 10, heading: 0, vx: -4, bladeDown });
    for (const y of [9.5, 10.5]) field.add(town, 9, y, 1.3, 'grain', true);
    field.add(town, 8.5, 10, 1.3, 'grain', true);
    const initial = volume();
    step(1);
    expect(field.height(8.5, 9)).toBeGreaterThan(0.01);
    expect(field.height(8.5, 11)).toBeGreaterThan(0.01);
    expect(field.height(8, 10)).toBeGreaterThan(0.01);
    expect(field.rearLoad).toBeGreaterThan(0.1);
    expect(d.vx).toBeGreaterThan(-4);
    expect(d.vx).toBeLessThan(0);
    expect(field.displaced).toBe(0);
    expect(town.exhibit.pushed).toBeFalsy();
    expect(volume()).toBeCloseTo(initial, 9);
    d.vx = 2;
    step(1);
    expect(field.rearLoad).toBe(0);
  },
);

it('bridges two ruts, follows the slope continuously and ignores ground on a deck', () => {
  const { town, field, d, step, volume } = lot();
  Object.assign(d, { x: 10, y: 10, heading: 0, vx: -3, bladeDown: false });
  for (let i = -3; i <= 3; i++)
    for (let j = -2; j <= 2; j++) field.add(town, 10 + i * 0.5, 10 + j * 0.5, 1 - i * 0.1 + j * 0.07, 'sand');
  const bed = field.support(d);
  expect(bed.z).toBeGreaterThan(0.5);
  expect(bed.pitch).toBeLessThan(0);
  expect(bed.roll).toBeGreaterThan(0);
  d.x += 0.001;
  expect(field.support(d).z).toBeCloseTo(bed.z, 3);
  const initial = volume();
  Object.assign(d, { deckId: 'bridge' });
  step(1);
  expect(d.vx).toBe(-3);
  expect(field.rearLoad).toBe(0);
  expect(volume()).toBeCloseTo(initial, 8);
});

function elevator() {
  const l = lot(),
    b = createBuildingFromArchetype('grain-elevator', 'Granary', 10, 10);
  l.town.buildings = [b];
  l.town.season = 'autumn';
  const bin = b.silos![0],
    p = siloPose(b, bin);
  return { ...l, b, bin, p };
}
it('stops at each lip, leaves dry openings dry, and never refills the bin', () => {
  const { town, b, bin, field, p, volume, step } = elevator();
  rupture(town, b, bin, 0, 1, false, p.height);
  const stock = bin.stock!;
  expect(field.sources).toHaveLength(0);
  expect(stock.remaining).toBe(stock.initial);
  for (const level of [0.72, 0.42, 0.15]) {
    rupture(town, b, bin, 0.5 - level, 1, false, p.height * level);
    step(500);
    expect(field.sources).toHaveLength(0);
    expect(stock.remaining).toBeCloseTo(stock.capacity * level, 8);
    expect(volume()).toBeCloseTo(stock.initial - stock.remaining, 7);
    rupture(town, b, bin, 1, -1, false, p.height * (level + 0.1));
    expect(field.sources).toHaveLength(0);
  }
  expect(b.silos![1].stock).toBeUndefined();
  expect(field.lost).toBe(0);
});
it('shares stock between overlapping streams and accounts for grain still on its way down', () => {
  const { town, b, bin, field, p, volume, step } = elevator();
  rupture(town, b, bin, 0, 1, false, p.height * 0.61);
  step(15);
  const stock = bin.stock!;
  expect(stock.remaining).toBeLessThan(stock.initial);
  expect(volume()).toBe(0);
  rupture(town, b, bin, 0.45, 1, false, p.height * 0.3);
  expect(field.sources).toHaveLength(2);
  const high = field.sources[0];
  for (let i = 0; i < 22; i++) {
    step(21);
    const flying = field.sources.reduce((v, j) => v + j.outlet!.released - j.delivered, 0);
    expect(stock.remaining + volume() + flying).toBeCloseTo(stock.initial, 7);
  }
  expect(high.delivered).toBeLessThan(high.volume);
  expect(stock.remaining).toBeCloseTo(0.3 * stock.capacity, 8);
  expect(field.lost).toBe(0);
});

it('splits under load, pays out the heel under the shell and sends separate sheets downhill', () => {
  const { town, b, bin, field, p, d, volume } = elevator();
  const support = siloCells(b, bin)[2];
  const particles = new ParticlePool();
  for (let i = 1; i <= 100; i++) {
    town.seed = i;
    if (seamFails(town, p.x, p.y, support.silo!.angle, stockFor(town, p.x, p.y, 100))) break;
  }
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) stepWorld(town, d, particles, SIM_DT);
  };
  applyCellDamage(b, support, support.maxHp * 0.56, 1, 0, particles, []);
  advance(6);
  expect(bin.stock!.holes[0].z).toBeGreaterThan(p.height * 0.5);
  applyCellDamage(b, support, 10000, 1, 0, particles, []);
  advance(1);
  expect(bin.burst).toBe(true);
  expect(bin.stock!.remaining).toBe(0);
  advance(54);
  const sheets = town.rubble.filter((r) => r.binSheet);
  expect(sheets).toHaveLength(12);
  expect(field.surface(p.x, p.y)).toBeGreaterThan(0);
  advance(230);
  expect(field.sources).toHaveLength(0);
  expect(volume()).toBeCloseTo(bin.stock!.initial, 6);
  expect(sheets.some((r) => r.damage > 0)).toBe(true);
  expect(sheets.some((r) => Math.hypot(r.x - p.x, r.y - p.y) > p.radius + 2)).toBe(true);
  expect(b.silos![1].phase).toBe('standing');
}, 30000);

it('draws successively lower holes when the supports fail out of order without pressure', () => {
  const { town, b, bin, field, p, d, volume } = elevator();
  const particles = new ParticlePool();
  const stock = (bin.stock = stockFor(town, p.x, p.y, 100));
  stock.remaining = stock.initial = 34;
  for (const i of [5, 2, 1, 4]) {
    applyCellDamage(b, siloCells(b, bin)[i], 10000, 0, 1, particles, []);
    stepWorld(town, d, particles, SIM_DT);
  }
  expect(stock.holes.map((h) => h.z)).toEqual([2.6, 1.25, 0.38]);
  expect(bin.burst).toBeFalsy();
  expect(stock.remaining).toBe(0);
  for (let i = 0; i < 190; i++) field.step(town, d, SIM_DT);
  expect(volume()).toBeCloseTo(34, 6);
});
it('varies the load by crop calendar and keeps each plan reproducible', () => {
  const { town } = lot();
  const crops = new Set<string>();
  let turnover = 0;
  for (let seed = 1; seed < 80; seed++) {
    town.seed = seed;
    town.season = 'summer';
    const old = stockFor(town, 10, 10, 100);
    town.season = 'winter';
    const fresh = stockFor(town, 10, 10, 100);
    if (fresh.kind !== old.kind) turnover++;
    expect(fresh).toEqual(stockFor(town, 10, 10, 100));
    if (old.kind === 'wheat') expect(old.initial).toBeGreaterThan(fresh.initial);
    else expect(old.initial).toBeLessThan(fresh.initial);
    crops.add(fresh.kind);
  }
  expect(turnover).toBeGreaterThan(0);
  expect(crops.size).toBe(4);
  expect(new Set(Object.values(bulk).map((m) => m.ridge)).size).toBe(Object.keys(bulk).length);
});
it('rolls Idaho potatoes off the bank, keeps the budget fixed and clears the yard', () => {
  const { town, b, bin, field, step, p, volume } = elevator();
  town.regionId = 'US-ID';
  rupture(town, b, bin, 0.17, 1, false, 3.2);
  step(120);
  expect(bin.stock!.kind).toBe('potato');
  expect(field.tubers.length).toBeGreaterThan(12);
  const t = field.tubers[0],
    start = { ...t };
  step(18);
  expect(Math.hypot(start.x - t.x, start.y - t.y)).toBeGreaterThan(0.01);
  step(660);
  expect(field.tubers.length).toBeLessThanOrEqual(96);
  expect(field.tubers.some((v) => v.rest && field.height(v.x, v.y) < 0.01)).toBe(true);
  expect(volume() + bin.stock!.remaining).toBeCloseTo(bin.stock!.initial, 7);
  field.clearArea(p.x - 30, p.y - 30, 60, 60);
  expect(field.tubers).toHaveLength(0);
});
it('empties a packing shed only once through a ground-floor wall', () => {
  const { town, field, d, volume } = lot();
  const shed = createBuildingFromArchetype('orchard-packing-shed', 'Store', 10, 10);
  town.regionId = 'US-ID';
  town.season = 'autumn';
  town.buildings = [shed];
  const particles = new ParticlePool();
  for (const c of shed.cells.filter((c) => !c.floor && c.gy === shed.d - 1).slice(2, 5))
    applyCellDamage(shed, c, 10000, 0, 1, particles, []);
  for (let i = 0; i < 360; i++) stepWorld(town, d, particles, SIM_DT);
  expect(shed.storeOpened).toBe(true);
  expect(field.sources).toHaveLength(0);
  expect(volume()).toBeCloseTo(stockFor(town, shed.x, shed.y, 112).initial, 6);
  expect(field.tubers.length).toBeGreaterThan(0);
});

it('resists a drive through a loaded breach but never traps the dozer against it', () => {
  const { town, b, bin, p, d, step } = elevator();
  rupture(town, b, bin, 0, 1, false, 2.6);
  Object.assign(d, { x: p.x, y: p.y + p.radius + 0.75, heading: -Math.PI / 2, vx: 0.5, vy: -4 });
  step(1);
  expect(d.y).toBeGreaterThan(p.y + p.radius + 0.75);
  expect(d.vy).toBeCloseTo(0);
  expect(d.vx).toBeCloseTo(0.5);
  d.vy = 2;
  step(1);
  expect(d.vy).toBe(2);
  bin.phase = 'falling';
  d.vy = -2;
  step(1);
  expect(d.vy).toBe(-2);
});
