import { expect, it } from 'vitest';
import { Graphics } from 'pixi.js';
import { OverviewBatches } from './overviewBatches';

function art(key: string, depth: number, version = 1, offsetY = 0) {
  return { key, depth, version, offsetY, run(g: Graphics) { g.rect(0, 0, 2, 2).fill(0xffaa99); } };
}

it('reuses vector runs and invalidates changes inside a run', () => {
  const cache = new OverviewBatches();
  const pieces = [art('a', 30), art('b', 50), art('c', 80)];
  const first = cache.ordered(pieces)[0]!;
  expect(cache.ordered(pieces.map(p => ({ ...p })))[0]).toBe(first);
  pieces[1] = art('b', 50, 2);
  const second = cache.ordered(pieces)[0]!;
  expect(second.version).not.toBe(first.version);
  pieces[1] = art('b', 50, 2, -40);
  const third = cache.ordered(pieces)[0]!;
  expect(third.version).not.toBe(second.version);
  const g = new Graphics();
  third.run(g);
  expect(g.getLocalBounds().minY).toBe(-40);
  expect(g.getLocalBounds().maxY).toBe(2);
  g.destroy({context: true});
});

it('keeps movers, unversioned effects and faded pieces in exact stable order', () => {
  const cache = new OverviewBatches();
  const a = art('a', 100), b = art('b', 200);
  const car = { ...art('car', 150), mobile: true };
  expect(cache.ordered([b,car,a])).toEqual([a,car,b]);
  car.depth = 200;
  expect(cache.ordered([b,car,a])).toHaveLength(2);
  expect(cache.ordered([a,car,b])).toEqual([a,car,b]);
  expect(cache.ordered([a,{...car, mobile:false, alpha:.4},b])).toHaveLength(3);
  expect(cache.ordered([a,{...car, mobile:false, version:undefined},b])).toHaveLength(3);
  expect(cache.ordered([])).toEqual([]);
  expect(cache.ordered([a,b])).toHaveLength(1);
});

it('keeps individual moving shadows independent of static casters', () => {
  const cache = new OverviewBatches();
  const shadows = ['a','b'].map(key => ({ key, version:1, retain:true, run() {} }));
  const moving = { key: 'car', version:1, run() {} };
  const first = cache.collect([...shadows,moving]);
  expect(first).toHaveLength(2);
  expect(cache.collect([...shadows,{...moving,version:2}])[0]).toBe(first[0]);
  cache.clear();
  expect(cache.collect(shadows)[0]).not.toBe(first[0]);
});

it('keeps shadow runs beyond a retired building intact', () => {
  const cache = new OverviewBatches();
  const casters = Array.from({length: 200}, (_, i) =>
    ({ key: 'shadow' + i, version: 1, retain: true, run() {} }));
  const before = cache.collect(casters);
  const after = cache.collect(casters.slice(1));
  expect(after[0]).not.toBe(before[0]);
  for (let i=1; i<before.length; i++) expect(after[i]).toBe(before[i]);
  const moved = casters.slice(1);
  moved[90] = { ...moved[90]!, version: 2 };
  expect(cache.collect(moved)[1]).not.toBe(after[1]);
});

it('paints consecutive airborne effects in order and never merges across other art', () => {
  const cache = new OverviewBatches();
  const log: number[] = [];
  const effect = (depth: number) => ({ chunk: 'fx', mobile: true, depth, run() { log.push(depth); } });
  const calls = cache.ordered([effect(3), effect(1), {...art('wall', 2), run() { log.push(2); }}, effect(4)]);
  expect(calls).toHaveLength(3);
  const g = new Graphics();
  for (const c of calls) c.run(g);
  expect(log).toEqual([1,2,3,4]);
  g.destroy({ context: true });
});

it('reuses projected paint after a split, but respects changes and clearing', () => {
  let draws = 0;
  const cache = new OverviewBatches();
  const a = { ...art('a', 1), run(g: Graphics) {
    draws++;
    g.rect(0, 0, 2, 2).fill(0xffaa99);
  }};
  const b = art('b', 2), c = art('c', 3);
  const car = { ...art('car', 2.5), mobile: true };
  function paint(pieces: typeof a[]) {
    const g = new Graphics();
    cache.ordered(pieces)[0]!.run(g);
    const size = g.context.instructions.length;
    const top = g.getLocalBounds().minY;
    g.destroy({ context: true });
    return { size, top };
  }
  expect(paint([a,b,c]).size).toBe(3);
  expect(paint([a,b,car,c]).size).toBe(2);
  expect(draws).toBe(1);
  expect(paint([{...a, offsetY:-16},b,c]).top).toBe(-16);
  expect(draws).toBe(2);
  paint([{...a, offsetY:-16, version:2},b,c]);
  expect(draws).toBe(3);
  cache.clear();
  paint([{...a, offsetY:-16, version:2},b,c]);
  expect(draws).toBe(4);
});

it('preserves exact depth and tie order through bursts, movement and retirement', () => {
  const cache = new OverviewBatches();
  const pieces = Array.from({ length: 700 }, (_, i) =>
    art(String(i), [1e7, -1e7, 128.5, 128.25, -0.5, 0, 128.5][i % 7]!));
  const check = () => {
    const expected = [...pieces].sort((a, b) => a.depth - b.depth);
    expect(cache.sort(pieces).map(p => p.key)).toEqual(expected.map(p => p.key));
  };
  check();
  pieces[13]!.depth = 128.5;
  check();
  pieces.splice(10, 350);
  check();
  pieces.reverse();
  check();
  pieces.length = 0;
  check();
});

it('keeps zeroes, subpixel depths and ties stable across growth, reuse and large depth jumps', () => {
  const cache = new OverviewBatches();
  const pieces = Array.from({length: 1300}, (_,i) => art(String(i), i % 2 ? 0 : 1e8 - i * 1e-6));
  const check = () => {
    const expected = [...pieces].sort((a,b) => a.depth - b.depth);
    expect(cache.sort(pieces).map(p => p.key)).toEqual(expected.map(p => p.key));
  };
  check();
  pieces[101]!.depth = -1e9;
  pieces[200]!.depth = pieces[202]!.depth;
  check();
  pieces.splice(0,650);
  check();
  pieces.push(...pieces.map((p,i) => art('extra'+i, -p.depth)));
  check();
  pieces.reverse();
  check();
  cache.clear();
  check();
});

it('keeps dense clouds in stable painter order for signed and nearly equal depths', () => {
  const cache = new OverviewBatches();
  const pieces = Array.from({length: 9200}, (_, i) => art(i.toString(), i % 7 ?
    (i%2 ? 1 : -1)*(57222 + (i*387 % 41)*1e-8) : 0));
  for (let i = 0; i < 4; i++) {
    const sorted = [...pieces].sort((a,b) => a.depth-b.depth);
    expect(cache.sort(pieces).map(c=>c.key)).toEqual(sorted.map(c=>c.key));
    if (i===0) pieces[189].depth = -1e6;
    if (i===1) pieces.reverse();
    if (i===2) pieces.length = 42;
  }
});
