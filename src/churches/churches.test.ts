import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { applyCellDamage, createBuildingFromDefinition, stepStructures } from '../structure/building';
import { REGIONS } from '../world/regions';
import { churchWeight } from './regions';
import { churches, churchBuildings } from './catalog';
import { drawChurch } from './exterior';

it.each(churches)('$name compiles, renders and takes damage', (c) => {
  const def = churchBuildings.find((a) => a.id === c.id)!;
  const b = createBuildingFromDefinition(def, c.name, 10, 10);
  expect(b.cells.length).toBeGreaterThan(0);
  expect(b.roofs.length).toBeGreaterThan(0);
  expect(b.fixtures.length).toBeGreaterThan(0);
  expect(REGIONS.some((r) => churchWeight(c, r.id, c.settings[0]) > 0)).toBe(true);
  for (const postal of c.regions)
    if (postal !== '*') expect(REGIONS.some((r) => r.postal === postal)).toBe(true);
  expect(churchWeight(c, 'US-MA', 'industrial')).toBe(0);
  const g = new Graphics();
  drawChurch(g, c, 10, 10);
  const { x, y, width, height } = g.getLocalBounds();
  expect([x, y, width, height].every(Number.isFinite)).toBe(true);
  expect(width * height).toBeGreaterThan(10000);
  g.destroy();
  const pool = new ParticlePool();
  for (const cell of b.cells) applyCellDamage(b, cell, 100000, 1, 0, pool, []);
  for (let i = 0; i < 180; i++) stepStructures([b], 1 / 60, pool, []);
  expect(b.cells.every((cell) => cell.state === 'gone')).toBe(true);
  expect(b.roofs.every((roof) => roof.state === 'gone')).toBe(true);
});
it('limits sensitive regional and urban contexts', () => {
  expect(new Set(churchBuildings.map((a) => a.id)).size).toBe(20);
  expect(churchWeight(churches[4], 'CA-QC', 'village')).toBe(3);
  expect(churchWeight(churches[4], 'US-AZ', 'village')).toBe(0);
  expect(churchWeight(churches[5], 'US-NY', 'rural')).toBe(0);
  expect(churchWeight(churches[9], 'US-NM', 'town')).toBe(3);
  expect(churchWeight(churches[10], 'CA-MB', 'town')).toBe(3);
  expect(churchWeight(churches[12], 'US-UT', 'suburban')).toBeGreaterThan(
    churchWeight(churches[12], 'US-OH', 'suburban'),
  );
});
