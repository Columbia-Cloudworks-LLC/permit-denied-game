import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { Run } from '../destruction/run';
import { initialTarget } from '../destruction/targets';
import { assets } from '../destruction/verify';
import { applyCellDamage } from '../structure/building';
import { coveredSupport, supportWear } from '../structure/covered';
import { damageView } from './damageView';
import { buckledPost, courtSpall } from './coveredDamage';
import { wallPaintSpans } from './wallPaint';

const ids = [
  'ccgt-condenser', 'mega-beaver-travel-plaza', 'courtyard-apartment',
  'courtyard-midrise', 'creole-court', 'garden-apartment-block', 'la-palazzo',
];
const load = (id: string) => new Run(assets.find(a => a.id === 'building:' + id)!);

it.each(ids)('shows real damage to %s with no contact effect and leaves neighbouring bays intact', id => {
  const run = load(id);
  const t = run.all[initialTarget(run.all)];
  if (t.kind !== 'cell') throw Error(id);
  const { b, c } = t;
  expect(coveredSupport(b, c)).toBe(true);
  const other = b.cells.find(n => n !== c && coveredSupport(b, n))!;
  const g = new Graphics();
  const draw = (cell = c) => {
    g.clear();
    return b.canopy ? buckledPost(g, b, cell) : courtSpall(g, b, cell, cell.exterior.south, 1);
  };
  const hit = (fraction: number) => applyCellDamage(b, c, c.maxHp * fraction, 0, -1, run.fx, []);
  expect(damageView(b)).toBeUndefined();
  expect(draw()).toBe(false);
  hit(.01);
  const view = damageView(b)!, revision = b.visualRevision;
  expect(view).toBeDefined();
  expect(view.blocks(b.x - 3, b.y - 3, 1, 1, 0, 10)).toBe(false);
  expect(view.blocks(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, 0, .2)).toBe(false);
  expect(draw()).toBe(true);
  expect(g.context.instructions.length).toBeGreaterThan(0);
  expect(draw(other)).toBe(false);
  hit(.001);
  expect(b.visualRevision).toBe(revision);
  expect(damageView(b)).toBe(view);
  for (const [index, amount] of [.24, .25, .1, .2].entries()) {
    const before = b.visualRevision;
    hit(amount);
    expect(b.visualRevision).toBeGreaterThan(before);
    expect(supportWear(c)).toBe(2 + index);
    expect(draw()).toBe(true);
  }
  expect(other.hp).toBe(other.maxHp);
  expect(run.fx.wallHits.recent).toHaveLength(0);
  hit(1);
  expect(draw()).toBe(false);
  expect(damageView(b)).toBeDefined();
  g.destroy(true);
});

it.each(ids)('keeps the %s breach exposed after settling and resets on rewind', id => {
  const run = load(id);
  const index = initialTarget(run.all);
  run.append({ kind: 'hit', indices: [index], side: 'south', force: 100, frames: 1 });
  run.append({ kind: 'wait', frames: 85 });
  expect(damageView(run.lot.town.buildings[0])).toBeDefined();
  run.seek(0);
  expect(damageView(run.lot.town.buildings[0])).toBeUndefined();
});

it('opens a sightline for a recessed east wall only when hit, preserving the struck face', () => {
  const run = load('courtyard-apartment'), b = run.lot.town.buildings[0];
  const front = b.cells.find(c => !c.floor && c.gy === b.d - 1 && !coveredSupport(b, c))!;
  applyCellDamage(b, front, 5, 0, -1, run.fx, []);
  expect(damageView(b)).toBeUndefined();
  const east = b.cells.find(c => !c.floor && c.exterior.east && c.gx < b.w - 1)!;
  applyCellDamage(b, east, 5, -1, 0, run.fx, []);
  const view = damageView(b)!;
  const spans = wallPaintSpans(b);
  const face = spans.find(s => !s.floor && s.dir === 'east' && s.gx0 === east.gx && s.gy0 === east.gy)!;
  expect(view.wall(b, face, .15)).toBe(1);
  const x = b.x + (east.gx + 1) * b.cellSize, y = b.y + (east.gy + .5) * b.cellSize;
  expect(view.blocks(x + .7, y + .7, .5, .5, 2, 3)).toBe(true);
  expect(view.blocks(x + .7, y + 5, .5, .5, 2, 3)).toBe(false);
  expect(b.roofs.every(r => r.state === 'intact')).toBe(true);
  expect(spans.some(s => s.floor && view.wall(b, s, 1) === 1)).toBe(true);
});

it('leaves other canopies in their original cutaway mode', () => {
  const run = load('service-station-canopy'), b = run.lot.town.buildings[0];
  applyCellDamage(b, b.cells[0], 5, 0, -1, run.fx, []);
  expect(damageView(b)).toBeUndefined();
});
