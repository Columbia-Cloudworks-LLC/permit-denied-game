import '../installCityArt';
import '../../world/landmarkPack';
import { finishProp } from '../../world/cloud/propFinish';
import '../farms/install';
import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { createBuildingFromArchetype } from '../../structure/building';
import { getAsset, spawnAsset } from '../../world/catalog';
import { drawCatalogProp } from '../assets';
import { drawInteriorFixture } from '../interiorDraw';
import { salvage } from './cargo';
import { lumberTruck } from './service';
import { courier } from './street';

function render(paint: (g: Graphics) => void) {
  const g = new Graphics();
  try {
    paint(g);
    const count = g.context.instructions.length;
    const { x, y, width, height } = g.getLocalBounds();
    if (count) {
      expect([x, y, width, height].every(Number.isFinite)).toBe(true);
      expect(width * height).toBeGreaterThan(0);
    }
    return { count, width, height };
  } finally {
    g.destroy({ context: true });
  }
}

it.each([
  ['fire-station', 'machine', 3],
  ['mini-golf-karts', 'kart', 2],
] as const)('draws all %s fixtures independently and removes their shadows on destruction', (id, kind, n) => {
  const b = createBuildingFromArchetype(id, 'bay', 0, 0);
  const fleet = b.fixtures.filter((f) => f.kind === kind);
  expect(fleet).toHaveLength(n);
  for (const f of fleet) {
    const draw = () => render((g) => drawInteriorFixture(g, b, f, 1, true));
    const full = draw();
    expect(full.count).toBeGreaterThan(30);
    f.pose.crush = 1;
    expect(draw().height).toBeLessThan(full.height);
    f.broken = true;
    expect(draw().count).toBe(0);
  }
});

it.each([
  'boat-trailer',
  'outrigger-canoe',
  'kayak-rack',
  'bicycle',
  'wheelbarrow',
  'fuel-bowser',
  'farm-implement',
  'water-trailer',
  'pier-crane',
])('draws %s without modifying the prop across variants and headings', (id) => {
  for (let i = 0; i < getAsset(id).variants; i++) {
    for (const a of [0, Math.PI / 2, Math.PI]) {
      const p = spawnAsset(id, 2, 1, a, i);
      const copy = structuredClone(p);
      for (const season of ['summer', 'winter'] as const) {
        const { count } = render((g) => drawCatalogProp(g, p, season));
        expect(count).toBeGreaterThan(15);
      }
      expect(p).toEqual(copy);
    }
  }
});

it.each(['parked-school-bus', 'fuel-bowser'])(
  'does not paint a second set of Clearwater details over %s',
  (id) => {
    const p = spawnAsset(id, 0, 0);
    expect(render((g) => drawCatalogProp(g, p)).count).toBeGreaterThan(15);
    expect(render((g) => finishProp(g, p)).count).toBe(0);
  },
);

it('updates and clears cargo independently on the same truck and trailer', () => {
  for (const [draw, max] of [
    [lumberTruck, 4],
    [salvage, 1],
  ] as const) {
    const at = (f: number) => render((g) => draw(g, 1, 1, 0, f * max));
    const empty = at(0),
      partial = at(0.5),
      full = at(1);
    expect(full.count).toBeGreaterThan(partial.count);
    expect(partial.count).toBeGreaterThan(empty.count);
    expect(at(0)).toEqual(empty);
  }
});

it('leaves the surviving sections of the delivery van visible when walls fall', () => {
  const b = createBuildingFromArchetype('dc-van', 'van', 0, 0);
  const draw = () => render((g) => courier(g, b, 1)).count;
  const full = draw();
  for (const c of b.cells) if (c.gx === 2) c.state = 'falling';
  const part = draw();
  expect(part).toBeGreaterThan(0);
  expect(part).toBeLessThan(full);
  for (const c of b.cells) c.state = 'gone';
  expect(draw()).toBe(0);
});
