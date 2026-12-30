import { it, expect } from 'vitest';
import { createTown } from './town';
import { ARCHETYPES } from './archetypes';
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16); };
// Captured from the monolithic catalog before migration (seed 19).
it('preserves the legacy definitions byte-for-byte apart from explicit estate eligibility', () => {
  expect(ARCHETYPES.filter(a => a.generationOrder !== undefined).map(a => {
    const { generationOrder: _order, ...original } = a;
    // Check the two new estate opt-ins separately so the pre-migration
    // fingerprints still cover every field of the original catalog.
    if (a.id === 'porch-house' || a.id === 'corner-shop') {
      const campaign = a.campaign!;
      const { 'governors-mansion': weight, ...levels } = campaign.levels;
      const [band, ...urbanBands] = campaign.urbanBands!;
      expect({ weight, band }, a.id).toEqual({ weight: 1, band: 'estate' });
      original.campaign = { ...campaign, levels, urbanBands };
    }
    return [a.id, hash(JSON.stringify(original))];
  })).toEqual([["rivertown","8b43b088"],["steel-warehouse","3c1adcd"],["ranch","e52a60b7"],["cottage","fb31fe5d"],["colonial","f8076de0"],["walkup","9384814c"],["porch-house","269fee02"],["storefront","e8606da1"],["corner-shop","4827b279"],["civic","181ea844"],["warehouse","ac0b8d09"]]);
});
// Generator v3 varies valley orientation and validates snapped drives before cutting streets.
// The inset upper wall of each porch-house now records its slab supports in the cell data.
it.each([['classic','5faf2f30'],['d10','1fd40afe'],['d30','fe65d1e'],['d100','23340f3f']] as const)('preserves seed 19 positions, cells, roofs, fixtures and slabs in %s', (district, expected) => {
  const t = createTown({ district, seed: 19 });
  expect(hash(JSON.stringify(t.buildings.map(b => [b.archetypeId,b.name,b.x,b.y,b.w,b.d,b.floors,b.cells,b.roofs,b.fixtures,b.floorTiles])))).toBe(expected);
});
