import { sanctuaryDetails } from './sanctuaryDetails';
import '../libraries/install';
import '../grocers/install';
import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { applyCellDamage, stepStructures } from '../structure/building';
import { createTown } from '../world/town';
import { restoreBay } from '../world/testYard';
import { civic } from './civicStyle';

it.each([
  'library-pavilion',
  'grocer-independent',
  'library-beaux-arts',
  'grocer-hall',
  'mosque-brick',
  'synagogue-byzantine',
])('%s clears the spill on yard reset', (id) => {
  const town = createTown({ testMap: { kind: 'asset', assetId: 'building:' + id, variant: 0 } });
  const bay = town.yard!.bays[0],
    b = bay.building!,
    pool = new ParticlePool();
  const count = (front: boolean) => {
    const g = new Graphics(),
      current = bay.building!;
    (civic(current)?.detail ?? sanctuaryDetails)(g, current, front);
    const n = g.context.instructions.length;
    if (n) expect(Number.isFinite(g.getLocalBounds().width)).toBe(true);
    g.destroy(true);
    return n;
  };
  const garden = id === 'library-pavilion',
    start = count(!garden);
  if (garden) expect(count(true)).toBeGreaterThan(0);
  else if (id === 'mosque-brick') expect(start).toBeGreaterThan(0);
  else expect(start).toBe(0);
  applyCellDamage(b, b.grid[0][6][b.d - 1], 10000, 0, -1, pool, []);
  expect(count(!garden)).toBeGreaterThan(start);
  for (const cell of b.cells) applyCellDamage(b, cell, 10000, 0, -1, pool, []);
  for (let i = 0; i < 200; i++) stepStructures([b], 1 / 60, pool, []);
  if (garden) expect(count(true)).toBe(0);
  expect(count(!garden)).toBeGreaterThan(start);
  restoreBay(town, bay, pool);
  expect(count(!garden)).toBe(start);
});
