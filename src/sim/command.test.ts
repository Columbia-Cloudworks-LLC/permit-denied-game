import { Ignition } from '../render/ignition';
import { blast } from './blast';
import { addDebrisBody } from './debris';
import { douse, stepHazards } from './hazards';
import { LooseField, looseKey } from './loose';
import { Command, raidObjectives } from '../sim/command';
import { operations } from '../game/raidPlan';
import { buildPost } from '../world/raidPost';
import { createTown } from '../world/town';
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
import { describe, it, expect } from 'vitest';
import { CountyProgress } from '../game/countyProgress';
import { parseSessionFromSearch, startsAtTitle } from '../game/session';
function field(base: (typeof operations)[number]) {
  const t = createTown({ seed: 0xace200 + base.id, populate: (q) => buildPost(q, base) });
  t.campaignLevel = 'governors-mansion';
  t.traffic = createTraffic(t, { ...trafficConfigFor(t), civilians: 0 }, true);
  t.authority = createAuthority(t, authorityProfile(7, { challenge: true }));
  const list = new MapObjectives(
    t,
    new ArcadeRun(t, 'standard', undefined, 7),
    CAMPAIGN_LEVELS[6],
    undefined,
    undefined,
    undefined,
    true
  );
  raidObjectives(t, list, base);
  const w = new CountyWorks(t, 7, list, base.region);
  const c = (w.command = new Command(w, list, base.id, base, true));
  const s = w.mobilize(list, '', undefined, false, base.time);
  const d = createDozer(t.spawnX, t.spawnY, t.spawnHeading),
    fx = new ParticlePool();
  prepareWorld(t);

  const step = (n: number, blade = false) => {
    for (let i = 0; i < n; i++) {
      stepDozer(d, { throttle: 0, steer: 0, blade }, 1 / 60);
      stepWorld(t, d, fx, 1 / 60);
      list.step(0);
      s.left -= 1 / 60;
    }
  };
  return { t, list, w, c, s, d, step };
}
describe('Act II', () => {
  it('uses one contact for rubble, scars and IGNITION, without a second explosive fuse', () => {
    const { t, w, s, d } = field(operations[0]);
    const fx = new ParticlePool();
    const p = { x: 12, y: 14, z: 0 };
    const c = w.command!;
    const preview = c.impacts({...p, angle:0, kind:'stealth'});
    expect(preview.map(b => b.radius)).toEqual([2.4, 6.45]);
    expect(c.orders).toBe(0);
    expect(c.flights).toHaveLength(0);
    const shoot = (kind: 'stealth' | 'ice' | 'strafe', power: number) =>
      blast(w, p, 3, power, d, fx, [], { kind, angle: Math.PI / 2 });
    const sample = addDebrisBody(t, {x:p.x+1, y:p.y, w:.65, d:.75, material:'wood', layer:'remnant'});
    sample.sleeping = true;
    sample.sleepT = 2;
    w.ignitionImpacts = false;
    shoot('ice', 130);
    expect(sample.sleeping).toBe(true);
    w.ignitionImpacts = true;
    shoot('stealth', 640);
    expect(sample.sleeping).toBe(false);
    expect(sample.vx).toBeGreaterThan(0);
    expect(sample.vz).toBeGreaterThan(0);
    const h = t.hazards!;
    expect(h.burn.fronts.some(f => f.kind === 'breach' && f.dy === 1)).toBe(true);
    expect(h.burn.scars.length).toBe(1);
    expect(h.flash).toBeGreaterThan(0);
    shoot('ice', 130);
    expect(h.burn.fronts.at(-1)?.kind).toBe('steam');
    expect(h.burn.scars.length).toBe(1);
    shoot('strafe', 100);
    expect(h.burn.fronts.at(-1)?.kind).toBe('strafe');
    expect(h.burn.scars.at(-1)?.bearing).toBeCloseTo(Math.PI/2);
    expect(h.fuses).toHaveLength(0);
    t.countyWorks = w;
    s.close(true, d);
    const saved = JSON.stringify([h.burn, s.receipt()]);
    const fire = new Ignition(false);
    for (let i = 0; i < 120; i++) s.ending(d, 1 / 60);
    fire.draw(t, d, undefined, 1, -5000, -5000, 10000, 10000, true);
    expect(fire.active).toBe(true);
    expect(JSON.stringify([h.burn, s.receipt()])).toEqual(saved);
  }, 30000);
  it('follows one moving wreck, extinguishes it with water and keeps a soaked direct hit cold', () => {
    const { t, w, d } = field(operations[0]);
    const fx = new ParticlePool();
    const [v, other] = t.vehicles;
    const hit = (x: number) => blast(w, {x, y:14, z:0}, 2.5, 360, d, fx, [], {kind:'stealth', angle:0});
    Object.assign(v, {x:12,y:14,heading:0,elev:0});
    expect(hit(12).vehicles).toBe(1);
    expect(hit(12).vehicles).toBe(0);
    const burn = t.hazards!.burn;
    expect(burn.hot.filter(p => p.vehicle === v.id)).toHaveLength(1);
    v.x += 5;
    stepHazards(t,d,fx,[],1/60);
    expect(burn.hot.find(p=>p.vehicle===v.id)?.x).toBeCloseTo(v.x+.42);
    douse(t,v.x,v.y,2,fx);
    expect(burn.hot.some(p=>p.vehicle===v.id)).toBe(false);
    expect(burn.fronts.at(-1)?.kind).toBe('steam');
    const wet = t.loose = new LooseField();
    expect(wet.add(t,12,14,.22,'flour')).toBe(true);
    wet.cells.get(looseKey(12,14))!.soak = 1;
    Object.assign(other,{x:12,y:14,heading:0,elev:0});
    const scars = burn.scars.length;
    expect(hit(12).vehicles).toBe(1);
    expect(burn.hot.some(p => p.vehicle === other.id)).toBe(false);
    expect(burn.scars).toHaveLength(scars);
    expect(burn.fronts.at(-1)?.kind).toBe('steam');
  }, 30000);
  it('isolates deployment links from unrelated county, lab and job parameters', () => {
    expect(startsAtTitle('?raid=1')).toBe(false);
    expect(startsAtTitle('?raid=99')).toBe(true);
    const r = parseSessionFromSearch('?raid=3&region=US-DC&county=6&practice=1&level=county&job=brick');
    expect(r).toMatchObject({ raid: 3, practice: true, level: 'governors-mansion', kind: 'challenge' });
    expect(r.regionId).toBeUndefined();
    expect(r.job).toBeUndefined();
  });
  it('requires a District stamp, accepts old saves, keeps best medals, never skips and clears with the atlas', () => {
    let raw: string | null = null;
    const store = {
      getItem: () => raw,
      setItem: (_k: string, v: string) => {
        raw = v;
      },
    };
    const locked = new CountyProgress(store);
    expect(locked.clearance).toBe(0);
    expect(locked.recordRaid(1, 3)).toBe(false);
    raw = JSON.stringify({ cleared: ['US-DC#6'] });
    const p = new CountyProgress(store);
    expect(p.clearance).toBe(1);
    expect(p.recordRaid(2, 3)).toBe(false);
    expect(p.recordRaid(1, 3)).toBe(true);
    expect(p.recordRaid(1, 1)).toBe(true);
    expect(p.medals(1)).toBe(3);
    for (const id of [2, 3, 4]) expect(p.recordRaid(id, 2)).toBe(true);
    const fresh = new CountyProgress(store);
    expect(fresh.clearance).toBe(5);
    expect(fresh.totalCleared()).toBe(1);
    fresh.clearAll();
    expect(new CountyProgress(store).clearance).toBe(0);
  });
  it('keeps airspace closed until the radar goes down, and prevents repeat orders during a sortie', () => {
    const { c, w, step } = field(operations[1]);
    const run = { kind: 'strafe' as const, x: 40, y: 38, angle: 0 };
    expect(c.issue(run)).toBe(false);
    expect(c.issue({ ...run, kind: 'stealth' })).toBe(false);
    w.blackout = 8;
    expect(c.issue({ ...run, x: NaN })).toBe(false);
    expect(c.issue(run)).toBe(true);
    expect(c.issue(run)).toBe(false);
    expect(c.active?.bursts).toHaveLength(13);
    step(70);
    expect(c.score).toBe(0);
    expect(w.town.hazards?.burn.fronts.some(f => f.kind === 'strafe')).toBeFalsy();
    step(12);
    expect(w.town.hazards?.burn.fronts.filter(f => f.kind === 'strafe')).toHaveLength(1);
    step(228);
    expect(c.score).toBe(3);
    expect(c.charges).toBe(2);
  }, 30000);
  it('cuts radar once when both gate towers go down', () => {
    const { c, w, step } = field(operations[1]);
    expect(c.jammed).toBe(true);
    const before = c.charges;
    c.towers[0].broken = true;
    step(1);
    expect(c.jammed).toBe(true);
    c.towers[1].broken = true;
    step(2);
    expect(c.jammed).toBe(false);
    expect(w.blackout).toBeGreaterThan(17);
    expect(c.charges).toBe(before + 1);
    w.blackout = 0;
    step(2);
    expect(c.jammed).toBe(true);
    expect(c.charges).toBe(before + 1);
  }, 30000);
  it('returns one inbound order and uses the veto once, with real effects on dispatch', () => {
    const { c, s, w, step } = field(operations[3]);
    s.rounds.push(...[0, 1].map((i) => ({ x: i, y: 8, z: 0, label: 'Alert', age: 0, duration: 2, ours: false })));
    const o = { kind: 'veto' as const, x: 40, y: 38, angle: 0 };
    expect(c.issue(o)).toBe(true);
    expect(w.blackout).toBe(14);
    expect(c.stolen).toBe(1);
    expect(s.rounds).toHaveLength(0);
    expect(w.calls).toBe(4);
    step(158);
    expect(c.issue(o)).toBe(false);
  }, 30000);
  it('can earn every medal with a patrol stampede, a veto on the escort and all three strikes', () => {
    const { c, w, d, step } = field(operations[3]);
    const wild = w.wildlife!;
    step(6);
    const patrol = wild.patrol(wild.herds[0])!;
    expect(wild.launch({ herd: 0, x: patrol.x, y: patrol.y })).toBe(true);
    step(413);
    expect(wild.strikes).toBeGreaterThan(0);
    const lead = c.aims(d).find((q) => q.name === 'Lead armor')!;
    expect(c.issue({ ...lead, kind: 'veto', angle: 0 })).toBe(true);
    step(176);
    for (const kind of ['marine', 'strafe', 'stealth', 'stealth'] as const) {
      const pin = c.aims(d)[0];
      expect(c.suggestion(pin)).toBe(kind);
      expect(c.issue({ ...pin, kind, angle: 0 })).toBe(true);
      step(265);
    }
    expect(c.issue({ ...c.pad, angle: 0, kind: 'marine', winch: true })).toBe(true);
    for (let i = 0; i < 600 && !c.captured; i++) step(1, true);
    expect(c.medal).toBe(3);
    expect(c.orders).toBe(5);
    expect(c.receipt()).toContain('4 powers');
  }, 60000);
  it.each(operations)(
    'plays $name to transfer with the stock rig',
    (base) => {
      const { c, s, w, step, list, d } = field(base);
      expect(w.sites).toHaveLength(5);
      expect(s.column.units.length).toBeGreaterThanOrEqual(3);
      expect(w.wildlife?.herds.length).toBeGreaterThan(0);
      const reel = { ...c.pad, kind: 'marine' as const, angle: 0, winch: true };
      expect(c.issue(reel)).toBe(false);
      step(5);
      for (let i = 0; i < 6 && !c.transferReady; i++) {
        const pin = c.aims(d)[0],
          kind = c.suggestion(pin);
        expect(c.issue({ ...pin, kind, angle: 0 })).toBe(true);
        step(220);
        for (let j = 0; j < 60 && w.busy; j++) step(1);
      }
      expect(c.transferReady).toBe(true);
      expect(list.ready).toBe(false);
      expect(c.issue(reel)).toBe(true);
      step(4);
      expect(c.flag).toBe(0);
      for (let i = 0; i < 630 && !list.ready; i++) step(1, true);
      expect(list.ready).toBe(true);
      expect(c.medal).toBeGreaterThanOrEqual(1);
      expect(d.heat).toBeLessThan(100);
      expect(d.track).toBeLessThan(100);
    },
    60000
  );
});
