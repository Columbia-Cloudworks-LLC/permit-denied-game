import type { AudioBus } from '../audio/synth';
import { expect, it, vi } from 'vitest';
import { Encore, pickShow } from '../fx/encore';
import { createDozer } from '../vehicle/dozer';
import { beaconOn, beaconLight } from './cityPlans/jordanValleyArt';
import { ParticlePool } from '../fx/particles';
import { ArcadeRun } from '../game/arcade';
import { SIM_DT } from '../game/constants';
import { MapObjectives } from '../game/objectives';
import { countyAt, placementForRules, projectsForCity, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { applyCellDamage, stepStructures } from '../structure/building';
import type { Building } from '../structure/types';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { destinationFor } from './destinations';
import { validateTown } from './districts';
import { publicStreetsReachable } from './roads';
import { createTown } from './town';

const id = 'gn-5734089';
function run(season: 'summer' | 'winter' = 'summer') {
  const link = '?mode=challenge&weather=clear&season=' + season + '&destination=' + id;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  const county = countyAt('US-OR', 1)!;
  const regional = placementForRules(rules)!;
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional,
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  const arcade = new ArcadeRun(town, 'standard', id);
  const city = regional.cityPlan!.id;
  const mission = projectsForCity(city, town)!;
  const list = new MapObjectives(town, arcade, county.level, city, undefined, mission);
  const site = (name: string) => town.buildings.find(b => b.archetypeId === 'jv-' + name)!;
  const tick = () => {
    mission.step(1);
    return list.step(9000 + list.bonusPaid).cash;
  };
  return { county, town, list, arcade, mission, site, tick };
}

const particles = new ParticlePool();
function drop(b: Building) {
  for (const c of b.cells) if (!c.floor) applyCellDamage(b, c, 100000, 1, 0, particles, []);
  for (let i = 0; i < 480; i++) stepStructures([b], SIM_DT, particles, []);
  expect(b.fullyDown, b.name).toBe(true);
}

it.each(['summer', 'winter'] as const)('keeps Main, the creek crossing and Yturri connected in %s', season => {
  const { county, town, list, arcade } = run(season);
  expect([town.spawnX, town.spawnY]).toEqual([76, 10]);
  expect(validateTown(town).issues).toEqual([]);
  expect(destinationFor('US-OR', 1)).toMatchObject({ id, planId: 'jordan-valley', districtId: 'US-OR#1' });
  expect(placementForRules({ regionId: 'US-OR', countyIndex: 1, kind: 'sandbox' })?.cityPlan?.id).toBe('jordan-valley');
  expect(county.seed).toBe(town.seed);
  expect(arcade.timeLimit(county.level.timeLimit)).toBe(140);
  expect(arcade.title).toBe('Turn Left at the Blinking Light');
  expect(arcade.objective).toContain('Leave the light blinking.');
  expect(new ArcadeRun(town, 'standard', 'gn-0000000').title).toBe('My list');
  expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
  expect(list.required.map(t => t.short)).toEqual(['Onion Reload', 'Scenic Office', 'Traffic Center']);
  expect(list.extras).toHaveLength(2);
});

it('clears in reverse without the detours and reports the signal once', () => {
  const { list, mission, site, tick } = run();
  drop(site('traffic'));
  expect(tick()).toBe(0);
  expect(list.next?.target).toBe(site('onion'));
  drop(site('scenic'));
  tick();
  expect(list.ready).toBe(false);
  drop(site('onion'));
  expect(tick()).toBe(0);
  expect(list.ready).toBe(true);
  expect(mission.notices.filter(s => s.includes('unaffected'))).toHaveLength(1);
});

it.each([['neither', 3250], ['stands', 2000], ['fronton', 1250]] as const)(
  'settles once after both detours when %s is scratched on the last tick', (scratched, award) => {
    const { list, site, tick } = run();
    for (const id of ['rope', 'onion', 'rec', 'scenic']) {
      drop(site(id));
      expect(tick()).toBe(0);
    }
    drop(site('traffic'));
    if (scratched !== 'neither') site(scratched).cells[0].hp--;
    expect(tick()).toBe(award);
    expect(list.ready).toBe(true);
    expect(tick()).toBe(0);
  });

it('lets the amber filament cool over successive frames without shifting the signal', () => {
  const levels = [0,1,2,3,4,5,6,7,8].map(i => beaconLight(12.5+i/60));
  expect(levels[0]).toBe(1);
  expect(levels.at(-1)).toBeLessThan(.01);
  expect(levels.slice(1).every((a,i)=>a < levels[i])).toBe(true);
  expect(beaconLight(13+3/60)).toBeGreaterThan(.97);
});

it('keeps the beacon on its own clock and returns to mile zero after a clear', () => {
  const { town, site } = run();
  const phases = (t: number) => [0,.49,.5,.99,1].map(offset => beaconOn(t+offset));
  expect(phases(0)).toEqual([true,true,false,false,true]);
  drop(site('traffic'));
  expect(phases(12)).toEqual(phases(0));
  const driver = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const show = pickShow(undefined, .5, town);
  expect(show).toBe('Mile Zero');
  for (const reduced of [false,true]) {
    const camera = { camX: 4, camY: 5, zoom: 1 };
    const shot = new Encore(show, town, driver, camera, particles, reduced);
    expect(shot.bursts).toHaveLength(0);
    const audio = { permitStamp: vi.fn() } as unknown as AudioBus;
    shot.step(2, audio);
    shot.frame(camera, 1280, 760);
    shot.step(shot.duration - 2, audio);
    expect(shot.done).toBe(true);
    expect(audio.permitStamp).not.toHaveBeenCalled();
    shot.frame(camera,1280,720);
    if (reduced) expect(camera).toEqual({ camX: 4, camY: 5, zoom: 1 });
    else {
      expect(camera.zoom).toBeLessThanOrEqual(1);
      for(const p of [shot.origin,shot.signal!]){
        expect(Math.abs(p.x*camera.zoom-camera.camX)).toBeLessThan(640);
        expect(Math.abs(p.y*camera.zoom-camera.camY)).toBeLessThan(360);
      }
    }
  }
});
