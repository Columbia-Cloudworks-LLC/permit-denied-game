import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { validateTown } from './districts';
import { expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { createTown } from './town';

import { pickSchool, schoolById, schools } from './schoolVariants';
import { archetypeById, validateBuildingDefinition } from './archetypes';

it('fits both schools on separate township lots with their own facilities', () => {
  const town = createTown({
    district: 'd30', seed: 1, campaign: campaignLevelById('township'),
    regional: regionalPlacement(regionById('US-WI')!, 3),
  });
  expect(validateTown(town).issues).toEqual([]);
  const schools = town.buildings.filter(b => schoolById.has(b.archetypeId));
  expect(schools.map(b => b.archetypeId).sort()).toEqual([false, true].map(high =>
    pickSchool(high, 1, 'US-WI', 'township').id));
  expect(new Set(schools.map(b => b.lotId)).size).toBe(2);
  for (const b of schools) {
    const elementary = !schoolById.get(b.archetypeId)!.high;
    expect(b.floors).toBe(elementary ? 1 : 2);
    const fixtures = b.fixtures.map(f => f.kind);
    expect(fixtures).toEqual(expect.arrayContaining(['school-desks', 'commercial-oven', 'shelf']));
    if (!elementary) expect(fixtures).toEqual(expect.arrayContaining(['hoop', 'bleachers', 'staircase']));
    const yard = town.props.filter(p => p.lotId === b.lotId).map(p => p.assetId);
    const lot = town.lots.find(l => l.id === b.lotId)!;
    expect(lot.w * lot.d).toBeGreaterThan(400);
    const pads = town.ground.filter(p => p.campus && p.x >= lot.x && p.y >= lot.y &&
      p.x + p.w <= lot.x + lot.w && p.y + p.d <= lot.y + lot.d);
    expect(pads.map(p => p.campus).sort()).toEqual(elementary
      ? ['loop', 'parking', 'playground'] : ['field', 'loop', 'parking']);
    const loop = pads.find(p => p.campus === 'loop')!;
    expect(lot.arrivalX).toBeGreaterThan(loop.x);
    expect(lot.arrivalX).toBeLessThan(loop.x + loop.w);
    expect(lot.arrivalY).toBeGreaterThan(loop.y);
    expect(lot.arrivalY).toBeLessThan(loop.y + loop.d);
    expect(yard).toContain('parked-school-bus');
    if (elementary) {
      expect(yard).toEqual(expect.arrayContaining(['swing-set', 'play-tower', 'picnic-table']));
    } else {
      expect(yard.filter(id => id === 'field-bleachers')).toHaveLength(3);
      expect(yard.filter(id => id === 'football-upright')).toHaveLength(2);
    }
    for (const prop of town.props.filter(p => p.lotId === lot.id)) {
      expect(prop.x).toBeGreaterThanOrEqual(lot.x);
      expect(prop.y).toBeGreaterThanOrEqual(lot.y);
      expect(prop.x + prop.w).toBeLessThanOrEqual(lot.x + lot.w);
      expect(prop.y + prop.d).toBeLessThanOrEqual(lot.y + lot.d);
    }
  }
}, 30000);

it('keeps the high school out of village lots', () => {
  const town = createTown({
    district: 'd30', seed: 1, campaign: campaignLevelById('village'),
    regional: regionalPlacement(regionById('US-WI')!, 2),
  });
  const ids = town.buildings.map(b => b.archetypeId);
  expect(ids.filter(id => schoolById.has(id))).toEqual([pickSchool(false, 1, 'US-WI', 'village').id]);
}, 30000);

it('selects all 22 distinct campus plans reproducibly', () => {
  expect(schools).toHaveLength(22);
  for (const high of [true, false]) {
    const plans = schools.filter(s => s.high === high);
    const ids = new Set(Array.from({length: 100}, (_, seed) => pickSchool(high, seed, 'US-WI', 'township').id));
    expect(ids).toEqual(new Set(plans.map(s => s.id)));
    const defs = plans.map(s => archetypeById(s.id));
    expect(new Set(defs.map(a => JSON.stringify(a.footprint))).size).toBe(11);
    for (const def of defs) expect(validateBuildingDefinition(def)).toEqual([]);
  }
});

it('allows every pairing and repeats the same plan on a return visit', () => {
  const pair = (seed: number, region: string) => [true, false].map(high =>
    pickSchool(high, seed, region, 'township').id).join('/');
  const sample = (region: string) => Array.from({ length: 2048 }, (_, seed) => pair(seed, region));
  const towns = sample('US-WI');
  expect(new Set(towns).size).toBe(121);
  expect(sample('US-WI')).toEqual(towns);
  expect(sample('CA-ON')).not.toEqual(towns);
});
