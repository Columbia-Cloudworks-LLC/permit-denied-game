import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SPLINTER_LIFETIME, wallStrength } from '../fx/wallHits';
import { applyCellDamage, applyContactDamage, createBuildingFromArchetype } from '../structure/building';
import { cellPresent } from '../structure/types';
import { drawWallHits } from './wallHits';

function setup() {
  const b = createBuildingFromArchetype('bakery', 'BAKERY', 0, 0);
  const walls = b.cells.filter(c => !c.floor && cellPresent(c) && !c.cladding);
  const fx = new ParticlePool(), hits = fx.wallHits.recent;
  return { b, walls, fx, hits };
}

it('reports even a light tap without invalidating the facade, and ignores misses and indirect damage', () => {
  const { b, walls: [c], fx, hits } = setup();
  const revision = b.visualRevision;
  applyCellDamage(b, c, .1, 1, 0, fx, []);
  applyContactDamage(b, c, 0, 1, 0, fx, []);
  expect(hits).toHaveLength(0);
  applyContactDamage(b, c, .01, 1, 0, fx, []);
  expect(b.visualRevision).toBe(revision);
  expect(hits).toHaveLength(1);
  expect(hits[0].cell).toBe(c);
  expect(c.state).toBe('intact');
  fx.step(SPLINTER_LIFETIME);
  expect(hits).toHaveLength(0);
});

it('combines glass with its backing, merges a grind and restarts the flash on a new impact', () => {
  const { b, fx, hits } = setup();
  const c = b.cells.find(c => c.cladding)!;
  const before = wallStrength(c);
  applyContactDamage(b, c, 1, 1, 0, fx, []);
  fx.step(.02);
  applyContactDamage(b, c, 1, 1, 0, fx, []);
  expect(c.hp).toBe(c.maxHp);
  expect(wallStrength(c)).toBe(before - 2);
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({ pulse: .02, age: 0 });
  fx.step(.2);
  applyContactDamage(b, c, c.cladding!.hp, 1, 0, fx, []);
  expect(hits[0]).toMatchObject({ pulse: 0, age: 0 });
  expect(wallStrength(c)).toBe(c.hp);
  fx.reseed(41);
  expect(hits).toHaveLength(0);
});

it('draws only splinters on simultaneous hits and breaches at both gameplay zooms', () => {
  const { b, walls: [a, c], fx, hits } = setup();
  const g = new Graphics();
  function checkSpray() {
    for (const zoom of [.88, 1.15]) {
      g.clear();
      drawWallHits(g, hits, zoom);
      const ink = g.context.instructions;
      expect(ink.length).toBeGreaterThan(0);
      expect(ink.every(i => i.action === 'stroke')).toBe(true);
    }
  }
  applyContactDamage(b, a, 1, 1, 0, fx, []);
  applyContactDamage(b, c, 5, 1, 0, fx, []);
  expect(hits).toHaveLength(2);
  checkSpray();
  fx.step(.08);
  applyContactDamage(b, c, c.hp, 1, 0, fx, []);
  expect(c.state).toBe('breached');
  checkSpray();
  fx.step(SPLINTER_LIFETIME);
  g.clear();
  drawWallHits(g, hits, 1.15);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy(true);
});

it('bounds the number of contacts during a wide sweep and clears them with the pool', () => {
  const { b, walls, fx, hits } = setup();
  for (const c of walls) applyContactDamage(b, c, 1, 1, 0, fx, []);
  expect(walls.length).toBeGreaterThan(6);
  expect(hits).toHaveLength(6);
  expect(hits.some(h => h.cell === walls.at(-1))).toBe(true);
  fx.clear();
  expect(hits).toHaveLength(0);
});
