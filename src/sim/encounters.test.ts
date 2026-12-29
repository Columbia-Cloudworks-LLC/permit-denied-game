import { describe, expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { SIM_DT } from '../game/constants';
import { hashSeed } from '../game/rng';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles } from '../vehicle/traffic';
import { DISTRICT, REGIONS } from '../world/regions';
import { SEASONS, type SeasonId } from '../world/season';
import { surfaceAt } from '../world/terrain';
import { createTown } from '../world/town';
import { encounterFor } from './encounters';
import { Pedestrians } from './pedestrians';

function surveyStreet(regionId: string, county: number, season: SeasonId) {
  const seed = hashSeed(regionId + '#' + county);
  const town = createTown({ district: 'd30', campaign: campaignLevelById('city-borough'), seed, season });
  town.regionId = regionId;
  return town;
}

// The two horde cases read the same autumn streets and doorways. Each
// gets its own fleet, traffic controller, agents, encounter and dozer.
let autumn: ReturnType<typeof surveyStreet> | undefined;
function hordeStreet() {
  const base = autumn ??= surveyStreet('US-DE', 5, 'autumn');
  const fleet = structuredClone({ vehicles: base.vehicles, roadCar: base.roadCar });
  return startEncounter({ ...base, ...fleet });
}

function startEncounter(town: ReturnType<typeof surveyStreet>) {
  const config = { civilians: 12, city: true };
  town.traffic = createTraffic(town, config);
  const life = new Pedestrians(town, config);
  const traffic = obstacles(town, createDozer(town.spawnX, town.spawnY, town.spawnHeading), town.traffic!);
  traffic.all = [traffic.dozer];
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) life.step(town, traffic, SIM_DT);
  };
  return { town, life, traffic, config, advance };
}

describe('Street encounters', () => {
  it('rolls once from the map and site seeds, with Halloween rare and confined to the calendar season of Autumn', () => {
    const seed = hashSeed('US-DE#5');
    let autumn = 0,
      other = 0;
    for (const season of SEASONS) {
      for (let map = 0; map < 16384; map++) {
        const kind = encounterFor({ seed, season, regionId: 'US-DE' }, map);
        if (kind === 'zombie') season === 'autumn' ? autumn++ : other++;
      }
    }
    expect(autumn).toBeGreaterThan(190);
    expect(autumn).toBeLessThan(330);
    expect(other).toBe(0);
    expect(encounterFor({ seed, season: 'autumn' })).toBe('zombie');
    expect(encounterFor({ seed, season: 'autumn' }, seed)).toBe('zombie');
    expect(encounterFor({ seed, season: 'autumn' }, 1)).not.toBe('zombie');
  });

  it('recognizes the Canadian provinces and territories and rejects US states, DC and unknown regions', () => {
    const seed = hashSeed('CA-BC#3');
    for (const region of [...REGIONS, DISTRICT])
      for (const season of SEASONS) {
        const kind = encounterFor({ seed, season, regionId: region.id });
        expect(kind === 'moose').toBe(region.country === 'CA');
      }
    for (const regionId of [undefined, 'CA', 'CA-ZZ', 'US-CA', 'US-AK']) {
      expect(encounterFor({ seed, season: 'winter', regionId })).not.toBe('moose');
    }
  });

  it('sends a finite horde after the driver, frightens nearby walkers, then ends the event without respawning', () => {
    const { life, traffic, town, advance, config } = hordeStreet();
    const event = life.encounter!;
    expect(event.kind).toBe('zombie');
    expect(event.members.length).toBeGreaterThanOrEqual(15);
    const dist = () =>
      event.members.reduce((sum, p) => sum + Math.hypot(p.x - traffic.dozer.x, p.y - traffic.dozer.y), 0) /
      event.members.length;
    const start = dist();
    const local = life.people.find((p) => !p.inside && !p.companion)!;
    const original = event.members[0];
    // Use the walker's actual footpath so the pedestrian simulation can still move them.
    const saved = { ...original };
    original.x = local.x;
    original.y = local.y;
    advance(2);
    expect(local.panic).toBeGreaterThan(0);
    Object.assign(original, saved);
    advance(330);
    expect(dist()).toBeLessThan(start - 1.5);
    for (const p of event.members) expect(surfaceAt(town.surface, p.x, p.y)).not.toBe('water');
    expect(life.people.length).toBeLessThanOrEqual(420);
    advance(48 * 60);
    expect(life.encounter).toBeUndefined();
    expect(new Pedestrians(town, { ...config, civilians: 0 }).encounter).toBeUndefined();
  });

  it('deflects the horde at the actual blade, never its forecast position', () => {
    const { life, traffic, advance } = hordeStreet();
    const member = life.encounter!.members[0];
    const at = { x: member.x - 0.6, y: member.y - 0.25, speed: 6, vx: 6, heading: 0 };
    traffic.all.push({ ...traffic.dozer, ...at });
    advance(1);
    expect(member.stagger).toBe(0);
    Object.assign(traffic.dozer, at);
    advance(1);
    expect(member.stagger).toBeGreaterThan(0);
    expect(member.vy).toBeGreaterThan(0);
    expect(traffic.dozer.speed).toBe(6);
  });

  it('makes the moose herd stampede away from an approaching dozer and settle after it leaves', () => {
    const { life, traffic, advance } = startEncounter(surveyStreet('CA-BC', 3, 'winter'));
    const event = life.encounter!;
    expect(event.kind).toBe('moose');
    const herd = event.members;
    const from = herd.map((p) => ({ ...p }));
    expect(herd.length).toBeGreaterThanOrEqual(2);
    advance(60);
    expect(event.running).toBe(false);
    Object.assign(traffic.dozer, { x: from[0].x - 4, y: from[0].y, speed: 4, vx: 4 });
    advance(60);
    expect(event.running).toBe(true);
    expect(
      herd.filter((p, i) => Math.hypot(p.x - from[i].x, p.y - from[i].y) > 1).length,
    ).toBeGreaterThanOrEqual(2);
    Object.assign(traffic.dozer, { x: -500, y: -500, speed: 0, vx: 0 });
    advance(300);
    expect(event.running).toBe(false);
  });

  it('lets a nearby collapse scatter ordinary wildlife while ignoring a distant one', () => {
    const { life, advance } = startEncounter(surveyStreet('US-IL', 5, 'summer'));
    const event = life.encounter!;
    expect(event.kind).toBe('raccoon');
    const { x, y } = event.members[0];
    life.react([{ kind: 'collapse', x: x - 90, y, z: 0, mag: 1 }]);
    advance(5);
    expect(event.running).toBe(false);
    life.react([{ kind: 'collapse', x: x - 4, y, z: 0, mag: 1 }]);
    advance(30);
    expect(event.running).toBe(true);
    expect(Math.hypot(event.members[0].x - x, event.members[0].y - y)).toBeGreaterThan(0.4);
  });
});
