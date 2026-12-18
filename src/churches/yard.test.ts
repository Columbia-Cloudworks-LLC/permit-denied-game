import './install';
import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { applyCellDamage, stepStructures } from '../structure/building';
import { createTown } from '../world/town';
import { restoreBay } from '../world/testYard';
import { ARCHETYPES } from '../world/archetypes';
import { churches } from './catalog';
import { churchArt, churchHeadroom } from './registry';

it.each(churches)('damages and restores $name in a focused yard bay', (c) => {
  const town = createTown({ testMap: { kind: 'asset', assetId: 'building:' + c.id, variant: 0 } });
  expect(town.yard!.issues).toEqual([]);
  const bay = town.yard!.bays[0],
    b = bay.building!;
  expect(ARCHETYPES.some((a) => a.id === c.id)).toBe(false);
  expect(bay.asset.d).toBeCloseTo((b.d + c.parking) * b.cellSize);
  expect(churchHeadroom.get(c.id)!()).toBeGreaterThan(0);
  const art = churchArt.get(b.archetypeId)!;
  const pool = new ParticlePool();
  const render = () => {
    const g = new Graphics();
    for (const cmd of art(bay.building!, 1)) cmd.run(g);
    const bounds = g.getLocalBounds();
    const result = [g.context.instructions.length, bounds.width, bounds.height];
    g.destroy();
    return result;
  };
  const intact = render();
  expect(intact[0]).toBeGreaterThan(50);
  const targets = b.cells.filter((cell) => cell.gy === b.d - 1 && cell.gx >= Math.floor(b.w / 2) - 1);
  expect(targets.length).toBeGreaterThan(0);
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) stepStructures([b], 1 / 60, pool, []);
  };
  for (const cell of targets)
    applyCellDamage(b, cell, (cell.cladding?.hp ?? 0) + cell.maxHp * 0.6, 0, -1, pool, []);
  expect(targets.every((cell) => cell.state === 'cracked')).toBe(true);
  expect(render().every(Number.isFinite)).toBe(true);
  for (const cell of targets) applyCellDamage(b, cell, 10000, 0, -1, pool, []);
  expect(targets.every((cell) => cell.state === 'breached')).toBe(true);
  advance(55);
  expect(targets.some((cell) => cell.state === 'falling')).toBe(true);
  expect(render().every(Number.isFinite)).toBe(true);
  advance(75);
  expect(targets.every((cell) => cell.state === 'gone')).toBe(true);
  expect(render()[0]).toBeGreaterThan(0);
  for (const cell of b.cells) applyCellDamage(b, cell, 10000, 0, -1, pool, []);
  advance(200);
  expect(art(b, 1).map((cmd) => cmd.key)).toEqual(
    c.parking
      ? ['parking:' + b.id]
      : c.key === 'cathedral' || c.key === 'aframe' || c.key === 'romanesque'
        ? ['nave:' + b.id]
        : [],
  );
  restoreBay(town, bay, pool);
  expect(bay.building).not.toBe(b);
  expect(render()).toEqual(intact);
});
