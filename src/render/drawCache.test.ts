import { expect, it } from 'vitest';
import { DrawCache } from './drawCache';
it('reuses unchanged geometry, invalidates changes, and releases absent objects', () => {
  const cache = new DrawCache();
  let paints = 0;
  const cmd = { key: 'wreck:1', version: 1, run: (g: import('pixi.js').Graphics) => { paints++; g.rect(0, 0, 1, 1).fill(0xff0000); } };
  cache.draw([cmd]);
  const graphic = cache.root.children[0]!;
  cache.draw([cmd]);
  expect(paints).toBe(1);
  expect(cache.root.children[0]).toBe(graphic);
  cache.draw([{ ...cmd, version: 2 }]);
  expect(paints).toBe(2);
  cache.draw([]);
  expect(graphic.destroyed).toBe(true);
  expect(cache.size).toBe(0);
  expect(cache.root.children).toHaveLength(0);
});
it('keeps cached and moving objects in the submitted painter order', () => {
  const cache = new DrawCache();
  const a = { key: 'a', version: 1, run: () => {} }, b = { key: 'b', version: 1, run: () => {} };
  cache.draw([a, b]);
  const [ga, gb] = cache.root.children;
  cache.draw([b, a]);
  expect(cache.root.children).toEqual([gb, ga]);
  cache.clear();
});
it('appends, inserts, and drops children without disturbing the stable prefix', () => {
  const cache = new DrawCache();
  const cmd = (key: string) => ({ key, version: 1, run: () => {} });
  cache.draw([cmd('a'), cmd('b')]);
  const [ga, gb] = cache.root.children;
  cache.draw([cmd('a'), cmd('b'), cmd('c')]);
  const gc = cache.root.children[2];
  expect(cache.root.children).toEqual([ga, gb, gc]);
  cache.draw([cmd('a'), cmd('x'), cmd('b'), cmd('c')]);
  expect(cache.root.children[0]).toBe(ga);
  expect(cache.root.children.slice(2)).toEqual([gb, gc]);
  cache.draw([cmd('a'), cmd('c')]);
  expect(cache.root.children).toEqual([ga, gc]);
  expect(gb!.destroyed).toBe(true);
  cache.clear();
});
it('shifts translate-only geometry without repainting it', () => {
  const cache = new DrawCache();
  let paints = 0;
  const shell = (offsetY: number) => ({ key: 'core:1:3', version: 'shell', offsetY, run: () => { paints++; } });
  cache.draw([shell(0)]);
  const graphic = cache.root.children[0]!;
  cache.draw([shell(12.5)]);
  expect(paints).toBe(1);
  expect(graphic.y).toBe(12.5);
  cache.draw([{ key: 'core:1:3', version: 2, run: () => { paints++; } }]);
  expect(paints).toBe(2);
  expect(graphic.y).toBe(0);
  cache.clear();
});

it('fades foreground yard objects without repainting or leaving a stale alpha', () => {
  const cache = new DrawCache();
  const cmd = { key: 'tree', version: 1, run: () => {} };
  cache.draw([{ ...cmd, alpha: .37 }]);
  const g = cache.root.children[0]!;
  expect(g.alpha).toBeCloseTo(.37);
  cache.draw([cmd]);
  expect(g.alpha).toBe(1);
  expect(cache.rebuilt).toBe(0);
  cache.clear();
});

it('keeps only opted-in static paint, detached and bounded by age, item and instruction count', () => {
  const c = new DrawCache(2, 3, 4);
  const cmd = (key: string, version: number, count = 1) => ({
    key, version, retain: true,
    run(g: import('pixi.js').Graphics) { for (let i = 0; i < count; i++) g.rect(0, i, 1, 1).fill(i); },
  });
  c.draw([cmd('front', 1), { ...cmd('moving', 1), retain: false }]);
  const [front, moving] = c.root.children;
  c.draw([cmd('front', 2)]);
  expect(front!.parent).toBeNull();
  expect(moving!.destroyed).toBe(true);
  const alternate = c.root.children[0]!;
  c.draw([cmd('front', 1)]);
  expect(c.root.children[0]).toBe(front);
  expect(c.restored).toBe(1);
  expect(c.rebuilt).toBe(0);
  c.draw([cmd('side', 1, 2)]);
  c.draw([]);
  expect(alternate.destroyed).toBe(true);
  expect(c.retained).toBe(2);
  expect(c.retainedPaint).toBe(3);
  c.draw([cmd('road', 1, 3)]);
  c.draw([]);
  expect(front!.destroyed).toBe(true);
  expect(c.retained).toBe(1);
  for (let i=0; i<4; i++) c.draw([]);
  expect(c.retainedPaint).toBe(0);
  c.draw([cmd('old', 1)]);
  const old = c.root.children[0]!;
  c.draw([]);
  c.clear();
  expect(old.destroyed).toBe(true);
  c.draw([cmd('old', 1)]);
  expect(c.rebuilt).toBe(1);
  c.clear();
});

it('returns from an animated pass to the original paint without orphaning a context', () => {
  const c = new DrawCache(3, 4);
  const cmd = { key: 'panel', version: 'street', retain: true, run: () => {} };
  c.draw([cmd]);
  const panel = c.root.children[0]!;
  c.draw([{...cmd, version: undefined, retain:false}]);
  const animated = c.root.children[0]!;
  c.draw([cmd]);
  expect(c.root.children[0]).toBe(panel);
  expect(animated.destroyed).toBe(true);
  expect(c.retained).toBe(0);
  c.clear();
  expect(panel.destroyed).toBe(true);
});
