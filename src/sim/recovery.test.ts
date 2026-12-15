import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { createTown } from '../world/town';
import { findRooftop, RoofStrike } from './recovery';

function street(id: string) {
  const town = createTown({ seed: 7, district: 'classic' });
  const b = createBuildingFromArchetype(id, 'TARGET', 18, 7);
  town.buildings = [b];
  return { town, b, dz: createDozer(5, 7 + (b.cellSize * b.d) / 2, 0) };
}
it('sweeps forward along the heading and ignores low, off-course, spent and already flattened rooftops', () => {
  const { town, dz, b } = street('rowhouse-unit');
  const farther = createBuildingFromArchetype('apartment-tower', 'FAR', 42, 7);
  const off = createBuildingFromArchetype('apartment-tower', 'OFF', 10, 30);
  const low = createBuildingFromArchetype('cottage', 'LOW', 10, 7);
  town.buildings.unshift(farther, off, low);
  expect(b.floors).toBe(3);
  expect(findRooftop(town, dz)?.building).toBe(b);
  dz.heading = Math.PI;
  expect(findRooftop(town, dz)).toBeUndefined();
  dz.heading = 0;
  b.fullyDown = true;
  expect(findRooftop(town, dz)?.building).toBe(farther);
  farther.collapseBonusPaid = true;
  expect(findRooftop(town, dz)).toBeUndefined();
  b.fullyDown = false;
  for (const c of b.cells) if (c.floor >= 2) c.state = 'gone';
  expect(findRooftop(town, dz)).toBeUndefined();
});
it.each(['rowhouse-unit', 'apartment-tower', 'grain-elevator', 'parking-garage'])(
  'settles the real %s once and pays the same for a skip',
  (id) => {
    function run(skip: boolean) {
      const { town, b, dz } = street(id);
      const fx = new ParticlePool();
      const strike = new RoofStrike(findRooftop(town, dz)!);
      const before = structuredClone(dz);
      if (!skip) for (let i = 0; i < 45; i++) strike.advance(town, dz, fx, i / 45);
      strike.advance(town, dz, fx, 1);
      expect(b.fullyDown).toBe(true);
      expect(b.collapseBonusPaid).toBe(true);
      expect(town.collapsedSites.some((s) => s.buildingId === b.id)).toBe(true);
      expect(dz).toEqual(before);
      const total = strike.cash;
      expect(total).toBeGreaterThan(0);
      strike.advance(town, dz, fx, 1);
      expect(strike.cash).toBe(total);
      expect(findRooftop(town, dz)).toBeUndefined();
      return total;
    }
    expect(run(true)).toBe(run(false));
  }
);
