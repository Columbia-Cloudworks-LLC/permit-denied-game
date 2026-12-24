import { cellCenter } from '../structure/types';
import { EncoreWorld } from '../fx/encoreWorld';
import { kindle } from './ignition';
import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { createTown } from '../world/town';
import { createRelief } from '../world/elevation';
import { spawnAsset } from '../world/catalog';
import { WaterPass } from '../render/deluge';
import { addDebrisBody } from './debris';
import { LocalGrid, PITCH } from './localGrid';
import { CELL, spill, WATER_LIMIT, waterKey, type Deluge } from './deluge';
import { destroyProp } from './assets';
import { lightGroundFire, hazardsOf } from './fuse';
import { stepWorld } from './worldSim';

function lot() {
  const t = createTown({ populate: (v) => v });
  t.network.grade = undefined;
  t.weather = { ...t.weather, condition: 'clear', kind: 'clear' };
  const d = createDozer(3, 3, 0),
    fx = new ParticlePool();
  const flow = (n: number) => {
    for (let i = 0; i < n; i++) t.water?.step(t, d, fx, SIM_DT);
  };
  return { t, d, fx, flow };
}
function volume(w: Deluge) {
  let sum = 0;
  for (const c of w.cells.values()) {
    if (!Number.isFinite(c.u + c.v + c.h) || c.h < 0) throw Error('Invalid water sample');
    sum += c.h * CELL * CELL;
  }
  return sum;
}
describe('Deluge', () => {
  it('keeps the compact stencil identical to sparse transport including new cells, impacts and drying', () => {
    const a = lot(), b = lot();
    for (const scene of [a, b]) {
      scene.t.buildings.push(createBuildingFromArchetype('ranch','Dam', 12, 8));
      scene.d.x = 10;
      scene.d.y = 11;
      scene.d.vx = 3;
      spill(scene.t, 'tower', 8, 11, 2.8, 1, 0, 3);
      scene.flow(12);
    }
    const packed = a.t.water!, sparse = b.t.water!;
    const check = new LocalGrid();
    expect(check.prepare(packed.cells)).toBe(true);
    // A far, dry stain forces the fallback without exchanging any flux.
    const far = waterKey(200, 200);
    sparse.cells.set(far, { x:200, y:200, z:0, h:0, wet:1, foam:0, u:0, v:0, dh:0, du:0, dv:0 });
    expect(check.prepare(sparse.cells)).toBe(false);
    for (const frames of [1, 29, 60, 120]) {
      a.flow(frames);
      b.flow(frames);
      expect([...packed.cells]).toEqual([...sparse.cells].filter(([k]) => k !== far));
      expect(packed.drained).toBe(sparse.drained);
    }
  });
  it('addresses negative survey keys, clears previous walls and refuses grid wraparound', () => {
    const patch = new LocalGrid<number>();
    const k = -7000 * 65536 - 891;
    const cells = new Map<number, number>();
    for (let j=0; j<10; j++) for (let i=-5; i<5; i++) cells.set(k+j*65536+i,i);
    expect(patch.prepare(cells, new Set([k+1,k+PITCH]))).toBe(true);
    const p = patch.index(k);
    expect(patch.values[p-PITCH+1]).toBeUndefined();
    expect(patch.mask[p+1]).toBe(1);
    expect(patch.mask[p+PITCH]).toBe(0);
    cells.delete(k+1);
    expect(patch.prepare(cells)).toBe(true);
    expect(patch.values[p+1]).toBeUndefined();
    expect(patch.mask[p+1]).toBe(0);
    cells.set(k+PITCH, 42);
    expect(patch.prepare(cells)).toBe(false);
  });
  it('empties a finite tank at the same rate across frame splits and accounts for every remaining litre', () => {
    const { t, d, fx, flow } = lot();
    spill(t, 'tower', 17, 17, 2.35, 0.63, 0.82, 2.1);
    const w = t.water!,
      clone = w.fork();
    flow(60);
    clone.step(t, d, fx, 1);
    expect(w.injected).toBeCloseTo(Math.PI * 2.35 ** 2 * 2.1, 7);
    expect(volume(w) + w.drained).toBeCloseTo(w.injected, 7);
    expect(volume(w)).toBeCloseTo(volume(clone), 7);
    expect(w.cells.size).toBe(clone.cells.size);
    expect(w.sources[0]).not.toBe(clone.sources[0]);
    const before = volume(clone);
    flow(60);
    expect(volume(clone)).toBe(before);
    expect(volume(w)).toBeLessThan(before);
  });
  it('holds a front against the intact wall, then admits water when the wall falls', () => {
    const { t, flow } = lot();
    const b = createBuildingFromArchetype('steel-warehouse', 'Store', 16, 12);
    t.buildings.push(b);
    spill(t, 'tower', 13, 14.85, 1.8, 1, 0, 2);
    flow(48);
    const covered = () =>
      [...t.water!.cells.values()].filter((c) => c.x >= 16 && c.x < 16.9 && c.y > 13 && c.y < 16 && c.h > 0.01).length;
    expect(covered()).toBe(0);
    b.fullyDown = true;
    flow(44);
    expect(covered()).toBeGreaterThan(0);
  });
  it('follows a grade and carries floating debris, leaving heavy pieces at rest', () => {
    const { t, flow } = lot();
    t.network.grade = createRelief(0, 0, 36, 36, (x) => 5 - 0.17 * x);
    spill(t, 'tower', 16.5, 16.5, 1.9, 0, 0, 2);
    const body = { x: 17.6, y: 16.5, w: 0.4, d: 0.5, layer: 'remnant' as const };
    const wood = addDebrisBody(t, { ...body, material: 'wood', mass: 0.22 });
    const heavy = addDebrisBody(t, { ...body, material: 'metal', mass: 5 });
    flow(12);
    expect(wood.vx).toBeGreaterThan(0.3);
    expect(heavy.vx).toBe(0);
    flow(146);
    let down = 0,
      up = 0;
    for (const c of t.water!.cells.values())
      if (c.x > 16.5) down += c.h;
      else up += c.h;
    expect(down).toBeGreaterThan(up * 1.2);
  });
  it('deflects water at the blade and the rear, but not from the top of a bridge', () => {
    for (const sign of [1, -1]) {
      const { t, d, flow } = lot();
      spill(t, 'pool', 16.5, 16.5, 1.4, 0, 0, 0.66);
      flow(25);
      d.x = 16.5;
      d.y = 16.5;
      d.vx = sign * 5;
      d.bladeDown = true;
      d.deckId = 'bridge';
      flow(2);
      expect(t.water!.wake).toBe(0);
      d.deckId = undefined;
      flow(2);
      expect(t.water!.wake).toBeGreaterThan(0.25);
      expect(volume(t.water!) + t.water!.drained).toBeCloseTo(t.water!.injected, 6);
    }
  });
  it('breaks a hydrant once, tapers off, and cleans up the wet trail', () => {
    const { t, fx, flow, d } = lot();
    const prop = spawnAsset('fire-hydrant', 14, 14);
    t.props.push(prop);
    destroyProp(t, prop, fx, [], 12, 14);
    const w = t.water!;
    expect(w.sources[0]!.kind).toBe('hydrant');
    flow(180);
    expect(w.injected).toBeGreaterThan(0);
    expect(w.injected).toBeLessThan(10);
    const pass = new WaterPass(false);
    let draws = 0;
    pass.draw(t, d, true, () => {
      draws++;
    });
    expect(draws).toBe(1);
    flow(480);
    expect(w.sources).toHaveLength(0);
    expect(w.injected).toBeCloseTo(10, 5);
    flow(3100);
    expect(t.water).toBeUndefined();
    pass.draw(t, d, true, () => {
      draws++;
    });
    expect(pass.ground.visible).toBe(false);
  });
  it('limits overlapping spills even under an extreme number of breaks', () => {
    const { t, flow } = lot();
    for (let i = 0; i < 55; i++) spill(t, 'tower', 6 + (i % 5) * 13, 6 + Math.floor(i / 5) * 13, 2.1, 1, 1, 2);
    flow(65);
    expect(t.water!.sources.length).toBeLessThanOrEqual(16);
    expect(t.water!.cells.size).toBeLessThanOrEqual(WATER_LIMIT);
    expect(volume(t.water!) + t.water!.drained).toBeCloseTo(t.water!.injected, 6);
  });
});

it('cuts two thin legs while driving and puts out loading-yard fires in order of contact', () => {
  const { t, d, fx } = lot();
  const X = 23,
    Y = 15;
  const tower = createBuildingFromArchetype('elevated-water-tower', 'Water', X, Y);
  const shop = createBuildingFromArchetype('steel-warehouse', 'Store', X - 9.55, Y - 0.45);
  t.buildings.push(tower, shop);
  Object.assign(d, { x: X + 0.575, y: Y + 11.42, heading: -Math.PI / 2 });
  const h = hazardsOf(t);
  for (const [x, y] of [
    [-2.12, 1.28],
    [-3.2, 6.32],
    [-17, 13],
  ]) {
    t.props.push(spawnAsset('pallet-stack', X + x - 0.475, Y + y - 0.425));
    lightGroundFire(t, X + x, Y + y, 1.05, 25);
  }
  let impact = -1,
    first = -1,
    second = -1;
  for (let i = 0; i < 560; i++) {
    stepDozer(d, { throttle: i < 34 ? 0 : i < 209 ? 1 : i < 321 ? -1 : 0, steer: 0, blade: i < 209 }, SIM_DT);
    stepWorld(t, d, fx, SIM_DT);
    if (impact < 0 && tower.elevatedTank!.phase === 'gone') impact = i;
    if (first < 0 && h.pools.length < 3) first = i;
    if (second < 0 && h.pools.length < 2) second = i;
  }
  expect(impact).toBeGreaterThan(0);
  expect(first).toBeGreaterThan(impact);
  expect(second).toBeGreaterThan(first);
  expect(t.water!.putOut).toBeGreaterThanOrEqual(2);
  expect(h.pools.map((p) => p.x)).toEqual([X - 17]);
  expect(t.props[0]!.scorched).toBe(true);
  expect(h.burn.hot.every((a) => a.x < X - 10)).toBe(true);
});

it('keeps trapped discharge on the outside of obstructed ground', () => {
  const { t, flow } = lot();
  const b = createBuildingFromArchetype('steel-warehouse', 'Store', 16, 12);
  t.buildings.push(b);
  spill(t, 'tower', 15.6, 14.7, 2, 1, 0, 1.75);
  flow(48);
  const w = t.water!;
  expect(volume(w) + w.drained).toBeCloseTo(Math.PI * 4 * 1.75, 6);
});

it('leaves elevated heat alone and keeps the billows that were already in the air', () => {
  const { t, flow } = lot();
  const h = hazardsOf(t);
  lightGroundFire(t, 15.4, 15.4, 1, 12);
  kindle(h, 'wood', 15.4, 15.4, 0.4, 1.3, 12);
  h.burn.hot[0].age = 4.2;
  kindle(h, 'hay', 15.4, 15.4, 4, 1.1, 12);
  spill(t, 'pool', 15.4, 15.4, 1, 1, 0, 0.74);
  flow(5);
  expect(h.pools.length).toBe(0);
  expect(h.burn.hot.map((v) => v.fuel)).toEqual(['hay']);
  expect(h.burn.fronts.find((f) => f.kind === 'steam')?.cooling?.burned).toBe(4.2);
});

it('continues the active flood in the outro without draining the original world', () => {
  const { t, d, fx, flow } = lot();
  spill(t, 'tower', 14, 14, 2.35, 1, 0, 2);
  flow(6);
  const water = t.water!,
    v = volume(water);
  const encore = new EncoreWorld(t, d, [], fx);
  const copy = encore.view.water!;
  expect(copy).not.toBe(water);
  expect(copy.cells).not.toBe(water.cells);
  expect(copy.cells.values().next().value).not.toBe(water.cells.values().next().value);
  for (let i = 0; i < 50; i++) encore.step(SIM_DT);
  expect(copy.injected).toBeGreaterThan(water.injected);
  expect(volume(water)).toBe(v);
});
it('admits water past a loading door and keeps the other wall samples dry', () => {
  const { t, flow } = lot();
  const b = createBuildingFromArchetype('steel-warehouse', 'Store', 13, 12);
  t.buildings.push(b);
  const door = b.grid[0]![2]![b.d - 1]!;
  door.loadingS = true;
  const { x, y } = cellCenter(b, door);
  spill(t, 'tower', x, y + 3.1, 2, 0, -1, 1.65);
  flow(45);
  expect(t.water!.at(x, y)?.h ?? 0).toBeGreaterThan(0.01);
  expect(t.water!.at(b.x + 0.4, b.y + 1.7)?.h ?? 0).toBe(0);
});
