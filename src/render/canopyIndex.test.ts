import { expect, it } from 'vitest';
import { CanopyIndex } from './canopyIndex';
import type { ForestGarnish } from './forestCanopy';

it('keeps the original painter order at signed bin edges, including off-camera shadow casters', () => {
  const trees: ForestGarnish[] = Array.from({ length: 1201 }, (_, i) => ({
    x: ((i * 83) % 173) - 86,
    y: ((i * 37) % 199) - 99.01,
    scale: 0.7 + (i % 13) * 0.2,
    seed: i,
    tint: 0,
    heading: 0,
    species: 'pine',
    form: 'edge',
    phenology: 'autumn',
  }));
  const index = new CanopyIndex(trees);
  for (let cam = -75; cam < 70; cam += 9) {
    const sees = (x: number, y: number, w: number, d: number) =>
      x < cam + 13 && y < 21 && x + w > cam && y + d > 4;
    const casts = (x: number, y: number, w: number, d: number, h: number) => sees(x - h, y, w + h, d + 2 * h);
    const shows = (p: ForestGarnish) =>
      sees(p.x - 1.1, p.y - 1.1, 2.2, 2.2) || casts(p.x - 1.6, p.y - 1.6, 3.2, 3.2, 3.6 * p.scale);
    const list = index.query(-3, 6, sees, casts);
    expect(list.filter(shows)).toEqual(trees.filter(shows));
    expect(list.length).toBeLessThan(trees.length / 2);
  }
  expect(
    index.query(
      -6,
      52,
      () => true,
      () => false,
    ),
  ).toEqual(trees);
  expect(
    index.query(
      0,
      0,
      () => false,
      () => false,
    ),
  ).toHaveLength(0);
});
