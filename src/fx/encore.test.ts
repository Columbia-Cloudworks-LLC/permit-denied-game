import { it, expect, vi } from 'vitest';
import { Encore, pickShow, type Show } from './encore';
import { ParticlePool } from './particles';
import { createTown } from '../world/town';
import { createDozer } from '../vehicle/dozer';
import { cellPresent } from '../structure/types';
import type { AudioBus } from '../audio/synth';

const audio = new Proxy({}, { get: () => vi.fn() }) as AudioBus;
function scene(name: Show, reduced = false) {
  const town = createTown();
  const b = town.buildings.slice().sort((a, b) => b.floors - a.floors)[0]!;
  b.placeRoof = () => {};
  b.placeWall = () => {};
  const driver = createDozer(b.x, b.y, 0);
  const show = new Encore(name, town, driver, { camX: 0, camY: 0, zoom: 1 }, new ParticlePool(), reduced);
  return { show, town, driver };
}

it('strikes the highest remaining floor and ignites a fire without changing the run', () => {
  const { show, town } = scene('Storm Front');
  const tower = show.world!.sim.buildings[0]!;
  const original = town.buildings.find((b) => b.id === tower.id)!;
  const top = Math.max(...tower.cells.map((c) => c.floor));
  expect(top).toBeGreaterThan(0);
  show.step(1.81, audio);
  expect(tower.cells.some((c) => c.floor === top && !cellPresent(c))).toBe(true);
  expect(tower.cells.filter((c) => c.floor < top).every(cellPresent)).toBe(true);
  expect(show.world!.view.hazards?.pools.length).toBeGreaterThan(0);
  for (let i = 0; i < 300; i++) show.step(1 / 60, audio);
  expect(tower.cells.some((c) => c.floor < top && !cellPresent(c))).toBe(true);
  expect(original.cells.every((c) => cellPresent(c) && !c.burning)).toBe(true);
  expect(town.hazards?.pools.length ?? 0).toBe(0);
});

it('blasts supports and settles the copy without moving the original or paying damage', () => {
  const { show, town, driver } = scene('Controlled Demolition');
  const before = JSON.stringify(town.buildings.map((b) => b.cells));
  for (let i = 0; i < 380; i++) show.step(1 / 60, audio);
  expect(show.world!.sim.buildings.some((b) => b.cells.every((c) => c.floor > 0 || !cellPresent(c)))).toBe(true);
  expect(show.world!.view.marks.length).toBeGreaterThan(town.marks.length);
  show.skip();
  expect(show.done).toBe(true);
  expect(JSON.stringify(town.buildings.map((b) => b.cells))).toBe(before);
  expect(driver.heat).toBe(0);
});

it('avoids repeat selections and honors reduced motion', () => {
  const { show } = scene('Storm Front', true);
  expect(show.world).toBeUndefined();
  for (let i = 0; i < 100; i++) expect(pickShow('Storm Front', i / 100)).not.toBe('Storm Front');
});

it('plays every victory sequence through its stamp without changing the original town', () => {
  const names = new Set(Array.from({ length: 500 }, (_, i) => pickShow(undefined, i / 500)));
  expect(names.size).toBe(22);
  for (const name of names) {
    const { show, town, driver } = scene(name);
    const sceneBefore = JSON.stringify([town.vehicles, town.props, town.trees, town.yardBreaks, town.hazards]);
    const original = [driver.x, driver.y, town.pile.revision, town.rubble.length, town.marks.length];
    for (let i = 0; i < 120; i++) show.step(0.1, audio);
    expect(show.stamp).toBe(true);
    expect(show.done).toBe(true);
    expect([driver.x, driver.y, town.pile.revision, town.rubble.length, town.marks.length]).toEqual(original);
    expect(JSON.stringify([town.vehicles, town.props, town.trees, town.yardBreaks, town.hazards])).toBe(sceneBefore);
    expect(town.buildings.every((b) => b.cells.every(cellPresent))).toBe(true);
  }
}, 30000);
