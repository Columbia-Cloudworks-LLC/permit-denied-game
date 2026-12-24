import { expect, it } from 'vitest';
import { Graphics } from 'pixi.js';
import { DOZER, SIM_DT } from '../game/constants';
import { drawBladeBank, submitLoose } from '../render/looseDraw';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { validateBuildingDefinition } from '../world/archetypes';
import { bulkSites, prairie, storesFor, works } from '../world/bulkSites';
import { DESTINATIONS } from '../world/destinations';
import '../world/landmarkPack';
import { createTown } from '../world/town';
import { AREA, LooseField, component, openStore, property, rupture } from './loose';
import { bulk, stockFor, type LooseKind } from './stores';

const kinds = Object.keys(bulk) as LooseKind[];

function lot() {
  const town = createTown({ populate: (t) => t });
  town.regionId = 'CA-SK';
  town.season = 'autumn';
  const field = (town.loose = new LooseField());
  const d = createDozer(2, 2, 0);
  const step = (n: number) => {
    for (let i = 0; i < n; i++) field.step(town, d, SIM_DT);
  };
  const cells = () => [...field.cells.values()];
  const volume = (kind: LooseKind) => cells().reduce((s, c) => s + component(c, kind) * AREA, 0);
  return { town, d, field, step, cells, volume };
}

it('gives every bulk material a reachable home and keeps the Saskatchewan row in order', () => {
  const { town } = lot();
  const sites = DESTINATIONS.filter((d) => !d.planId && d.index !== 7);
  const ids = new Set(sites.flatMap(storesFor));
  for (const type of bulkSites) {
    expect(validateBuildingDefinition(type)).toEqual([]);
    expect(ids.has(type.id)).toBe(true);
  }
  expect(storesFor(sites.find((d) => d.id === 'gn-6160603')!)).toEqual([prairie]);
  expect(works.find((w) => w.id === prairie)!.bins).toEqual([
    'wheat',
    'greenPea',
    'barley',
    'redLentil',
    'canola',
    'yellowPea',
  ]);
  const seen = new Set(works.flatMap((w) => w.bins));
  for (const region of ['CA-SK', 'US-ID', 'US-AR', 'US-KS', 'US-IN']) {
    town.regionId = region;
    for (let i = 0; i < 512; i++) seen.add(stockFor(town, i, 11, 40, i === 0).kind);
  }
  expect(kinds.filter((k) => !seen.has(k))).toEqual([]);
});

it('allows the same stock in separate bins and rejects unknown contents', () => {
  const spec = structuredClone(bulkSites.find((w) => w.id === prairie)!);
  const [first, second] = spec.silos!;
  expect(first.id).not.toBe(second.id);
  second.contents = first.contents;
  expect(validateBuildingDefinition(spec)).toEqual([]);
  Object.assign(second, { contents: 'not-a-material' });
  expect(validateBuildingDefinition(spec)).toContain('Unknown silo contents not-a-material');
});

it.each(works)('keeps the $id bins independent across simultaneous discharges', ({ id, name, bins }) => {
  const { town, field, step, volume, cells } = lot();
  const b = createBuildingFromArchetype(id, name, 4, 4);
  town.buildings = [b];
  for (const s of b.silos!) rupture(town, b, s, 0, 1, false, 0.95);
  expect(b.silos!.map((s) => s.stock!.kind)).toEqual(bins);
  step(420);
  expect(field.sources).toHaveLength(0);
  expect(field.lost).toBe(0);
  expect(cells().some((c) => (c.mix?.size ?? 0) >= 2)).toBe(true);
  for (const s of b.silos!) {
    const { kind, capacity, remaining, initial } = s.stock!;
    expect(remaining).toBeCloseTo((capacity * 0.95) / s.definition.height, 7);
    expect(volume(kind)).toBeCloseTo(initial - remaining, 7);
  }
});

it('carries a slice of every ingredient with the blade, tracks and rear guard without losing the reserve', () => {
  const { town, d, field, cells, volume, step } = lot();
  for (const kind of kinds) field.add(town, 12, 12, 0.05, kind);
  field.add(town, 12, 12, 0.02, 'grain', true);
  const c = cells()[0];
  expect(c.mix?.size).toBe(kinds.length);
  expect(property(c, 'weight')).toBeCloseTo(
    (kinds.reduce((n, k) => n + bulk[k].weight * 0.05, 0) + bulk.grain.weight * 0.02) / c.h,
    9,
  );
  Object.assign(d, { x: 12 - DOZER.bladeReach, y: 12, bladeDown: true, vx: 4 });
  step(1);
  expect(field.bladeLoad).toBeGreaterThan(0);
  const front = cells().find((p) => p.x > 12)!;
  expect(front.mix?.size).toBe(kinds.length);
  expect(component(front, 'resin')).toBeCloseTo(component(front, 'alfalfa'), 8);
  const g = new Graphics();
  drawBladeBank(g, field, d, undefined, field.support(d));
  expect(g.context.bounds.maxX).toBeGreaterThan(g.context.bounds.minX);
  g.destroy();
  const displaced = field.displaced;
  Object.assign(d, { x: 13.28, y: 12, bladeDown: false, vx: -3 });
  step(1);
  expect(field.rearLoad).toBeGreaterThan(0);
  expect(field.displaced).toBe(displaced);
  for (let i = 0; i < 44; i++) {
    d.x -= 0.08;
    d.vx = -4;
    step(1);
  }
  d.vx = 0;
  step(150);
  for (const k of kinds) expect(volume(k), k).toBeCloseTo((k === 'grain' ? 0.07 : 0.05) * AREA, 8);
  expect(cells().reduce((n, c) => n + (c.credit ?? 0), 0)).toBeCloseTo(0.02, 9);
  for (const c of cells()) {
    expect(c.credit ?? 0).toBeLessThanOrEqual(component(c, 'grain') + 1e-10);
    if (c.mix) expect([...c.mix.values()].reduce((v, h) => v + h, 0)).toBeCloseTo(c.h, 10);
  }
});

it('sorts a slumping mixture by mobility and keeps wet material nearer the crest', () => {
  const { town, field, cells, step, volume } = lot();
  for (const kind of ['yellowPea', 'alfalfa'] as const) field.add(town, 10, 10, 6, kind);
  step(140);
  const radius = (kind: LooseKind) =>
    cells().reduce((s, c) => s + component(c, kind) * Math.hypot(c.x - 10, c.y - 10), 0) / 6;
  expect(radius('yellowPea')).toBeGreaterThan(radius('alfalfa') * 1.25);
  expect(volume('yellowPea')).toBeCloseTo(6 * AREA, 9);
  expect(volume('alfalfa')).toBeCloseTo(6 * AREA, 9);
});

it('puts up bounded dust and rolling samples without double-counting their volume', () => {
  const { field, step, volume } = lot();
  for (const kind of ['flour', 'blueResin', 'redResin', 'greenPea', 'sawdust'] as const)
    field.sources.push({
      kind,
      x: 6,
      y: 6,
      z: 4,
      dx: 0,
      dy: 1,
      age: 0,
      duration: 3,
      volume: 22,
      delivered: 0,
      contract: false,
      reach: 3,
    });
  step(135);
  expect(field.clouds.length).toBeGreaterThan(0);
  expect(field.clouds.length).toBeLessThanOrEqual(42);
  expect(field.tubers).toHaveLength(96);
  expect(new Set(field.tubers.map((p) => p.kind))).toEqual(new Set(['blueResin', 'redResin', 'greenPea']));
  const g = new Graphics();
  submitLoose(
    field,
    undefined,
    false,
    () => true,
    (cmd) => cmd.run(g),
  );
  expect(Number.isFinite(g.context.bounds.maxY)).toBe(true);
  g.destroy();
  step(220);
  expect(field.clouds).toHaveLength(0);
  for (const k of ['flour', 'blueResin', 'redResin', 'greenPea', 'sawdust'] as const)
    expect(volume(k)).toBeCloseTo(22, 7);
});

it('empties each flat store through only the first breach', () => {
  for (const [id, kind] of [
    ['valley-rice-mill', 'rice'],
    ['sugar-mill', 'sugar'],
    ['brewery-brickworks', 'spentGrain'],
    ['brick-brewpub', 'malt'],
    ['feed-store', 'feedPellet'],
  ] as const) {
    const { town, field, volume, step } = lot();
    const b = createBuildingFromArchetype(id, id, 5, 5);
    town.buildings = [b];
    const y = b.y + b.d * b.cellSize;
    openStore(town, b, 7, y);
    openStore(town, b, 8, y);
    expect(field.sources).toHaveLength(3);
    const initial = field.sources.reduce((s, p) => s + p.volume, 0);
    step(360);
    expect(volume(kind)).toBeCloseTo(initial, 7);
  }
});
