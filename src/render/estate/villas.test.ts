import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { biomeById } from '../../world/biomes';
import { climateById } from '../../world/climate';
import { countyAt, countyEnvironment } from '../../world/counties';
import { overlaps, parcelSurvey } from '../../world/parcelSpace';
import { regionalPlacement } from '../../world/regionalCatalog';
import { REGIONS } from '../../world/regions';
import { surfaceAt } from '../../world/terrain';
import { createTown } from '../../world/town';
import { drawForestGarnish } from '../forestCanopy';
import { outfitVillas, villas } from './villas';
import { paintYards, villaYards } from './villaGardens';
import { paintWaterfront, waterfront } from './waterfront';

it.each([
  ['US-CO', 'lodge', false],
  ['US-AZ', 'hacienda', false],
  ['US-FL', 'riviera', true],
  ['US-HI', 'lanai', true],
  ['US-ME', 'shingle', true],
  ['CA-AB', 'lodge', false],
  ['CA-BC', 'cedar', true],
] as const)(
  '%s fits homes, gardens and slips to existing parcels',
  (id, form, wet) => {
    const region = REGIONS.find((r) => r.id === id)!;
    const c = countyAt(id, 7)!,
      env = countyEnvironment(region, 7);
    const t = createTown({
      district: 'd30',
      campaign: c.level,
      seed: c.seed,
      regional: regionalPlacement(region, 7),
      biome: biomeById(env.biomeId),
      climate: climateById(env.climateId),
    });
    const survey = parcelSurvey(t),
      props = t.props.length;
    const homes = villas(t);
    expect(homes.length).toBeGreaterThan(10);
    expect(homes.some((v) => v.design.form === form)).toBe(true);
    expect(new Set(homes.map((v) => v.design.wall)).size).toBeGreaterThan(2);
    outfitVillas(t);
    expect(homes.every((v) => v.house.placeModel?.key?.startsWith('villa:'))).toBe(true);
    expect(t.buildings.some((b) => b.campaignLandmark && b.placeModel?.key?.startsWith('villa:'))).toBe(false);
    const g = new Graphics();
    for (const { house } of new Map(homes.map((h) => [h.house.archetypeId, h])).values()) {
      for (const part of [house.placeModel!, house.placeModel!.distant!]) {
        part.run(g);
        const bounds = g.getLocalBounds();
        expect(bounds.height).toBeGreaterThan(0);
        expect(Number.isFinite(bounds.width + bounds.height)).toBe(true);
        g.clear();
      }
    }

    const yards = villaYards(t);
    expect(yards.filter((y) => y.pool).length).toBeGreaterThan(1);
    expect(yards.flatMap((y) => y.beds).length).toBeGreaterThan(homes.length);
    for (const { home, pool, beds, trees } of yards) {
      const space = survey(home.lot);
      if (pool) {
        expect(space.clear(pool)).toBe(true);
        expect(t.props.some((p) => p.lotId === home.lot.id && ['hot-tub', 'yard-pool'].includes(p.assetId))).toBe(
          false,
        );
        expect(beds.some((b) => overlaps(pool, b))).toBe(false);
      }
      for (const tree of trees) drawForestGarnish(g, tree);
    }
    paintYards(g, t, false);
    expect(Number.isFinite(g.getLocalBounds().width)).toBe(true);
    expect(t.props.length).toBe(props);
    expect(villaYards(t)).toBe(yards);

    const docks = waterfront(t);
    expect(docks.length > 0).toBe(wet);
    expect(new Set(docks.map((p) => p.home)).size).toBe(docks.length);
    for (const { x, y, dx, dy, bank, marina } of docks) {
      expect(surfaceAt(t.surface, x - dx * bank, y - dy * bank)).not.toBe('water');
      for (let i = 1; i <= (marina ? 12 : 8); i++) {
        for (let j = marina ? -9 : -4; j <= (marina ? 9 : 4); j++)
          expect(surfaceAt(t.surface, x + i * dx - j * dy, y + i * dy + j * dx)).toBe('water');
      }
    }
    paintWaterfront(g, t);
    expect(Number.isFinite(g.getLocalBounds().height)).toBe(true);
    expect(waterfront({ ...t, frozen: true })).toHaveLength(0);
    g.destroy(true);
  },
  30000,
);
