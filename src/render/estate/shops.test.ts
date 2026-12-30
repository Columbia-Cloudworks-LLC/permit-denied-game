import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { biomeById } from '../../world/biomes';
import { climateById } from '../../world/climate';
import { countyAt, countyEnvironment } from '../../world/counties';
import { parcelSurvey } from '../../world/parcelSpace';
import { regionalPlacement } from '../../world/regionalCatalog';
import { REGIONS } from '../../world/regions';
import { createTown } from '../../world/town';
import { paintShopPatios, shopPatios } from './shopPatios';
import { outfitShops, shops } from './shops';

it.each([
  ['US-CO', 'ski', 'lodge'],
  ['US-AZ', 'clay', 'hacienda'],
  ['US-FL', 'couture', 'riviera'],
  ['US-HI', 'surf', 'lanai'],
  ['US-ME', 'couture', 'shingle'],
  ['CA-QC', 'ski', 'manor'],
  ['CA-NU', 'ski', 'lodge'],
] as const)(
  '%s dresses only resort shops and keeps their patios clear',
  (id, goods, form) => {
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
    const local = shops(t);
    expect(local).toHaveLength(id === 'US-HI' ? 6 : t.estateApproach!.villages.length * 2);
    expect(local.find((s) => s.use === 'boutique')?.goods).toBe(goods);
    expect(local.some((s) => s.use === 'dining')).toBe(true);
    expect(local.some((s) => s.side === 'CAFE')).toBe(true);
    expect(local.every((s) => s.design.form === form)).toBe(true);
    expect(shops({ ...t, estateApproach: undefined })).toEqual([]);
    expect(shops({ ...t, regionId: 'CA-ZZ' })).toEqual([]);
    outfitShops(t);
    expect(t.buildings.filter((b) => b.placeModel?.key?.startsWith('shopfront:'))).toHaveLength(local.length);
    const g = new Graphics();
    for (const { house, side, name } of local) {
      expect(house.kind).toBe('shop');
      expect(house.placeModel!.key).toBe('shopfront:' + house.id);
      expect(side + name).toMatch(/^[A-Z ]+$/);
      for (const part of [house.placeModel!, house.placeModel!.distant!]) {
        part.run(g);
        const { width, height } = g.getLocalBounds();
        expect(width > 0 && height > 0 && Number.isFinite(width + height)).toBe(true);
        g.clear();
      }
    }
    const patios = shopPatios(t);
    expect(patios.some((p) => p.settings.some((s) => s.kind === 'parasol'))).toBe(true);
    for (const { shop, settings } of patios) {
      const space = survey(shop.lot);
      for (const { box } of settings) {
        expect(space.clear(box)).toBe(true);
        space.occupied.push(box);
      }
    }
    for (const snow of [false, true]) {
      paintShopPatios(g, t, snow);
      expect(Number.isFinite(g.getLocalBounds().height)).toBe(true);
      g.clear();
    }
    expect(t.props).toHaveLength(props);
    g.destroy(true);
  },
  30000,
);
