import { it, expect } from 'vitest';
import { prepareSiteArt } from '../world/cityPlans/siteArt';
import { heightAt } from '../world/elevation';
import { countyAt, placementForRules, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from '../world/biomes';
import { climateById } from '../world/climate';
import { createTown } from '../world/town';
import { OTTAWA_ID as id } from '../game/nationalCapital';

function ottawa() {
  const link = '?battle=ottawa';
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  expect(rules).toMatchObject({ kind: 'challenge', battle: true, season: 'winter', destinationId: id });
  const county = countyAt('CA-ON', 7, id)!;
  return createTown({
    seed: rules.seed,
    district: rules.district,
    campaign: county.level,
    regional: placementForRules(rules),
    season: rules.season,
    weather: rules.weather,
    biome: biomeById(rules.biomeId!),
    climate: climateById(rules.climateId!),
  });
}

import { Command } from '../sim/command';

import { MapObjectives } from '../game/objectives';
import { CAMPAIGN_LEVELS } from '../game/campaign';
import { ArcadeRun } from '../game/arcade';
import { createAuthority } from '../sim/authority';
import { authorityProfile } from '../game/authority';
import { createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { CountyWorks } from '../game/countyWorks';
import { ParticlePool } from '../fx/particles';
import { stepWorld, prepareWorld } from '../sim/worldSim';
import { createDozer, stepDozer } from '../vehicle/dozer';
it('takes the winter expedition from a stock dozer to northbound pickup on the live map', async () => {
  await prepareSiteArt(id);
  const t = ottawa();
  t.campaignLevel = 'governors-mansion';
  t.traffic = createTraffic(t, { ...trafficConfigFor(t) }, true);
  t.authority = createAuthority(t, authorityProfile(7, { challenge: true }));
  const list = new MapObjectives(
    t,
    new ArcadeRun(t, 'standard', id, 7),
    CAMPAIGN_LEVELS[6],
    undefined,
    undefined,
    undefined,
    true
  );

  const w = new CountyWorks(t, 7, list, 'CA-ON');
  const c = (w.command = new Command(w, list, 5, undefined, true));
  const s = w.mobilize(list, 'CA-ON', id, false, 360);
  const b = s.battle!;
  const d = createDozer(t.spawnX, t.spawnY, t.spawnHeading),
    fx = new ParticlePool();
  prepareWorld(t);
  d.elev = heightAt(t.network.grade!, d.x, d.y);

  function step(n: number) {
    for (let r = 0; r < n && !c.captured; r++) {
      stepDozer(d, { throttle: 0, steer: 0, blade: c.winching }, 1 / 60);
      stepWorld(t, d, fx, 1 / 60);
      list.step(0);
      s.left -= 1 / 60;
    }
  }
  step(6);
  expect(b.arrival).toBe(0);
  expect(s.redirect('target')).toBe(false);
  expect(c.issue({ ...b.pad, kind: 'marine', winch: true, angle: 0 })).toBe(false);
  for (const count of [1, 2]) {
    expect(s.redirect('pier')).toBe(true);
    expect(s.redirect('pier')).toBe(false);
    step(186);
    expect(b.aa).toBe(count);
    expect(b.bridges).toBe(count);
  }
  expect(s.redirect('pier')).toBe(false);
  for (const name of ['Hill AA', 'West timber', 'East timber']) {
    expect(b.arrival).toBe(0);
    const pin = c.aims(d)[0];
    expect(pin.name).toBe(name);
    expect(c.suggestion(pin)).toBe('marine');
    expect(c.issue({ x: pin.x, y: pin.y, angle: 0, kind: 'marine' })).toBe(true);
    step(260);
  }
  expect(b.survivors).toHaveLength(6);
  expect(b.arrival).toBeGreaterThan(0);
  expect(c.cleared).toBe(false);
  step(150);
  const before = c.charges;
  expect(s.redirect('target')).toBe(true);
  expect(c.charges).toBe(before - 2);
  expect(b.passes.length).toBeGreaterThanOrEqual(3);
  // A boost splits one blade sweep into several physics calls. Formation
  // passes must still wait for a complete tick before advancing.
  const ages = b.passes.map(pass => pass.age);
  for (let i = 0; i < 3; i++) {
    stepWorld(t, d, fx, 1 / 180);
    expect(b.passes.map(pass => pass.age)).toEqual(ages.map(age => age + (i === 2 ? 1 : 0)));
  }
  list.step(0);
  s.left -= 1 / 60;
  step(255);
  expect(s.redirect('target')).toBe(false);
  expect(b.reinforcements).toBe(0);
  expect(c.cleared).toBe(true);
  expect(c.issue({ ...c.pad, kind: 'marine', winch: true, angle: 0 })).toBe(true);
  step(495);
  expect(c.captured).toBe(true);
  expect(list.ready).toBe(true);
  expect(b.medals).toBe(3);
  s.close(true, d);
  const start = d.y;
  s.ending(d, 4);
  expect(d.y).toBe(start);
  expect(s.ending(d, 9)).toBe(true);
  expect(d.y).toBeLessThan(start - 285);
  expect(b.medals).toBe(3);
}, 120000);
