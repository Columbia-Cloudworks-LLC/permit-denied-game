import { afterEach, expect, it } from 'vitest';
import { CountyProgress } from '../game/countyProgress';
import { clearJournal, logVisit } from '../game/journal';
import { capitalZone } from '../game/districtReferences';
import { schematicAtlas } from '../world/atlas';
import { REGIONS } from '../world/regions';
import { atlasKey, countyMarkers, stateZone, zoneOverlay } from './atlasZones';

const atlas = schematicAtlas(REGIONS);
const progress = () => new CountyProgress({ getItem: () => null, setItem: () => {} });
afterEach(clearJournal);

it('shows no default state, distinguishes a first visit, then reports the most counties cleared', () => {
  const p = progress();
  expect(p.districtReferences().map(r => r.name)).toEqual(['', '', '', '']);
  logVisit('gn-4907959'); // Rockford shares County 2 with Galena and Peoria.
  expect(p.districtReferences()[1]).toMatchObject({ name: 'Illinois', count: 0, verified: false });
  p.markCleared('US-TX', 2);
  p.markCleared('US-IL', 1);
  p.markCleared('US-TX', 3);
  expect(p.districtReferences()[1]).toMatchObject({ name: 'Texas', count: 2, verified: false });
});

it('centers one symbol in each of the seven atlas cells and lets a clear override a visit', () => {
  const p = progress();
  logVisit('gn-4907959');
  const draw = () => countyMarkers(atlas, REGIONS, p);
  const marks = draw();
  expect(marks.match(/data-marker=/g)).toHaveLength(441);
  for (const { id } of REGIONS) {
    atlas.regions[id]!.counties.forEach(({ label: [x,y] }, i) => {
      const status = id === 'US-IL' && i === 1 ? 'fire' : 'city';
      if (!marks.includes(`translate(${x} ${y})" data-marker="${id}#${i+1}" data-city="${status}"`)) {
        throw Error('Missing or misplaced ' + id + '#' + (i + 1));
      }
    });
  }
  p.markCleared('US-IL', 2, 'gn-4905687');
  expect(draw()).toContain('data-marker="US-IL#2" data-city="rubble"');
  p.clearAll();
  expect(draw()).not.toMatch(/data-city="(fire|rubble)"/);
});

it('shows split time zones on the state sheet and credits the state only once', () => {
  const p = progress();
  const tn = REGIONS.find(r => r.id === 'US-TN')!;
  expect(capitalZone(tn.id)).toBe('Central');
  expect(stateZone(tn, p, false)).toMatch(/Central.*Eastern.*Tennessee gives you credit for Central Time/);
  for (let i = 1; i <= 7; i++) p.markCleared(tn.id, i);
  const refs = p.districtReferences();
  expect(refs.filter(r => r.verified).map(r => r.zone)).toEqual(['Central']);
  expect(zoneOverlay(atlas, REGIONS, refs)).toContain('data-time-zone="Central" class="zone-band earned"');
  expect(atlasKey(refs).match(/zone-key earned/g)).toHaveLength(1);
  expect(capitalZone('CA-BC')).toBeUndefined();
  expect(capitalZone('US-HI')).toBeUndefined();
  expect(capitalZone('US-AK')).toBeUndefined();
});
