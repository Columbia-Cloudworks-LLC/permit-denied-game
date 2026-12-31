import { overwatch } from './jointSupport';
import { vehicleDefinition } from '../vehicle/definitions';
import { ARMOR } from '../vehicle/armor';
import { vehicleBoxes, stepVehicleWorld } from '../vehicle/world';
import { submitWorks } from '../render/worksStreet';
import { depthKey } from '../world/iso';
import { Command, raidObjectives } from '../sim/command';
import { canadianPosts as operations } from '../game/raidPlan';
import { buildPost } from '../world/raidPost';
import { createTown } from '../world/town';
import { MapObjectives } from '../game/objectives';
import { CAMPAIGN_LEVELS } from '../game/campaign';
import { ArcadeRun } from '../game/arcade';
import { createAuthority } from '../sim/authority';
import { authorityProfile } from '../game/authority';
import { createTraffic, obstacles, trafficConfigFor } from '../vehicle/traffic';
import { CountyWorks } from '../game/countyWorks';
import { ParticlePool } from '../fx/particles';
import { stepWorld, prepareWorld } from '../sim/worldSim';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { describe, it, expect, vi } from 'vitest';
import { CountyProgress } from '../game/countyProgress';
import { parseSessionFromSearch, startsAtTitle } from '../game/session';
function field(base: (typeof operations)[number], usa = 0, north = base.id - 4) {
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
  const c = (w.command = new Command(w, list, usa, base, true, north));
  const s = w.mobilize(list, base.region, undefined, false, base.time);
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

describe('Canadian command', () => {
  it('recharges on the simulation clock and resolves overlapping live attacks', () => {
    const { c, w, step } = field(operations[3], 4, 5);
    const a = { kind: 'marine' as const, x: 31, y: 44, angle: 0, live: true };
    const initial = c.charges;
    expect(c.issue(a)).toBe(true);
    expect(c.issue(a)).toBe(false);
    expect(c.issue({ ...a, kind: 'ice', y: 48 })).toBe(true);
    expect(c.flights).toHaveLength(2);
    expect(c.charges).toBe(initial);
    expect(c.remaining('marine')).toBe(8);
    step(300);
    expect(c.flights).toHaveLength(0);
    expect(c.remaining('marine')).toBeCloseTo(3, 2);
    w.time += 3;
    expect(c.issue(a)).toBe(true);
  });
  it('keeps linked launches and ice impacts on the same tick across split blade sweeps', () => {
    const { c, d, w } = field(operations[0], 5, 5);
    const fx = new ParticlePool();
    const primary = { kind: 'ice' as const, x: 38, y: 70, angle: 0 };
    expect(c.issue({ ...primary, partner: { kind: 'marine', x: 75, y: 68, angle: 0 } })).toBe(true);
    const [lead, wing] = c.flights;
    const delay = wing.age;
    // Disable the defending ice truck so only this order lays a fresh strip.
    w.blackout = 10;
    const paint = vi.spyOn(w.detail!.terrain, 'land');
    const sweep = (parts: number) => c.step(d, 1 / 60 / parts, fx, []);
    for (let tick = 1; tick <= lead.end; tick++) {
      const parts = [6, 2, 3, 1][tick % 4];
      for (let i = 1; i < parts; i++) {
        sweep(parts);
        expect(lead.age).toBe(tick - 1);
        if (tick === 36) expect(paint).not.toHaveBeenCalled();
      }
      sweep(parts);
      expect(lead.age).toBe(tick);
      expect(wing.age).toBe(delay + tick);
      if (tick === 36) {
        expect(paint).toHaveBeenCalledTimes(1);
        expect(paint.mock.calls[0][0].move).toBe('ice');
      }
    }
    expect(c.flights).toHaveLength(0);
  });
  it('migrates both Ottawa career stamps, rejects skipped raids and preserves US medals', () => {
    let raw = JSON.stringify({ cleared: ['US-DC#6'], expedition: 2, raids: [3, 2, 2, 1] });
    const store = {
      getItem: () => raw,
      setItem: (_k: string, v: string) => {
        raw = v;
      },
    };
    const p = new CountyProgress(store);
    expect(p.canadaRank).toBe(1);
    expect(p.clearance).toBe(5);
    expect(p.recordRaid(6, 3)).toBe(false);
    for (let i = 5; i <= 8; i++) {
      expect(startsAtTitle('?raid=' + i)).toBe(false);
      expect(parseSessionFromSearch('?raid=' + i + '&joint=1')).toMatchObject({ raid: i, practice: true });
      expect(p.recordRaid(i, 3)).toBe(true);
      expect(p.recordRaid(i, 1)).toBe(true);
    }
    const q = new CountyProgress(store);
    expect(q.canadaRank).toBe(5);
    expect(q.medals(8)).toBe(3);
    expect(q.medals(2)).toBe(2);
    q.clearAll();
    expect(new CountyProgress(store).canadaRank).toBe(0);
    raw = JSON.stringify({ ottawa: true, northern: [1, 0, 3, 3] });
    expect(new CountyProgress(store).canadaRank).toBe(2);
    expect(new CountyProgress(store).clearance).toBe(0);
    expect(startsAtTitle('?raid=9')).toBe(true);
  });
  it.each(operations)(
    'secures $name with Canadian forces alone',
    (base) => {
      const { c, s, list, d, w, step } = field(base);
      expect(c.reject('marine')).toBeTruthy();
      expect(c.post).toBeTruthy();
      expect(w.detail).toBeTruthy();
      expect(c.issue({ ...c.pad, kind: 'ice', angle: 0, winch: true })).toBe(false);
      step(6);
      const log: string[] = [];
      for (let i = 0; i < 10 && !c.transferReady; i++) {
        const pin = c.aims(d)[0],
          kind = c.suggestion(pin);
        log.push(
          pin.name + ' ' + kind + ' ' + c.charges + ' ' + c.score + ' ' + c.post!.counter + ' ' + d.track.toFixed(1)
        );
        expect(c.issue({ ...pin, kind, angle: 0 }), log.join(' / ')).toBe(true);
        step(244);
      }
      expect(c.transferReady, log.join(' / ')).toBe(true);
      expect(c.post!.clear).toBe(true);
      expect(c.issue({ ...c.pad, kind: 'ice', angle: 0, winch: true })).toBe(true);
      for (let i = 0; i < 650 && !list.ready; i++) step(1, true);
      expect(list.ready, log.join(' / ')).toBe(true);
      expect(c.captured).toBe(true);
      expect(d.track).toBeLessThan(100);
      expect(s.left).toBeGreaterThan(0);
    },
    90000
  );
  it('quotes both marks atomically and launches the second feed at a different point', () => {
    const { c, step, w } = field(operations[0], 5, 5);
    const first = { kind: 'ice' as const, x: 38, y: 70, angle: 0 };
    const other = { kind: 'marine' as const, x: 75, y: 68, angle: 0 };
    const before = c.charges;
    expect(c.issue({ ...first, partner: first })).toBe(false);
    expect(c.issue({ ...first, partner: { ...other, x: NaN } })).toBe(false);
    expect(c.charges).toBe(before);
    expect(c.issue({ ...first, partner: other })).toBe(true);
    expect(c.charges).toBe(before - 1);
    expect(c.flights).toHaveLength(2);
    step(125);
    expect(c.feed?.kind).toBe('marine');
    expect(w.detail?.terrain.live.some((p) => p.move === 'ice')).toBe(true);
    step(236);
    expect(c.score).toBeGreaterThanOrEqual(2);
    expect(c.linked).toBe(1);
    expect(c.joint).toBe(true);
    expect(c.active).toBeUndefined();
  }, 60000);
  it('fits one tracked body to the contact shape until the wreck leaves the town', () => {
    const {s, w, d} = field(operations[3], 5, 5);
    const v = s.column.units[0].v;
    const def = vehicleDefinition(v.definitionId);
    expect(v.definitionId).toBe(ARMOR.id);
    expect(def.drive.steering).toBe('tracks');
    expect(def.parts.filter(p=>p.role==='track')).toHaveLength(2);
    const boxes=vehicleBoxes(v);
    expect(Math.max(...boxes.map(b=>b.w))).toBeCloseTo(ARMOR.length);
    expect(Math.max(...boxes.map(b=>b.z+b.h))-v.elev).toBeCloseTo(ARMOR.height);
    const body = () => {
      const depths:number[]=[];
      submitWorks(w,d,c=>{ if (c.replaces===v) depths.push(c.depth); },()=>true);
      expect(depths).toEqual([depthKey(v.x,v.y,v.elev)]);
    };
    body();
    s.column.units[0].lost=true;
    body();
    s.close(true,d);
    body();
    // Wrecks keep their scorched turret and still replace the traffic body.
    v.status='wreck';
    body();
    const index = w.town.vehicles.indexOf(v);
    expect(index).toBeGreaterThanOrEqual(0);
    w.town.vehicles.splice(index, 1);
    const painted:unknown[]=[];
    submitWorks(w,d,c=>{if(c.replaces===v)painted.push(c)},()=>true);
    expect(painted).toHaveLength(0);
  });
  it.each([false,true])('keeps old truck contacts on legacy recordings and leaves new drivers clear (tracks %s)', tracked => {
    const { c, w, step, d } = field(operations[0], 5, 5);
    w.trackedArmor=tracked;
    expect(c.issue({ x:d.x, y:d.y-13.5, kind:'leopard', angle:Math.PI/2 })).toBe(true);
    step(1);
    expect(c.escorts.length).toBeGreaterThan(0);
    expect(c.escorts.every(({v})=>v.definitionId === (tracked?ARMOR.id:'guard-troop-truck'))).toBe(true);
    if (tracked) expect(c.escorts.every(({v})=>Math.hypot(v.x-d.x,v.y-d.y)>3)).toBe(true);
  });
  it('keeps one defensive shot per surviving tank and leaves the player time to intercept', () => {
    const { c, w, step, s } = field(operations[0], 5, 5);
    expect(c.issue({ x: 50, y: 50, kind: 'leopard', angle: 0 })).toBe(true);
    step(2);
    const [left, right] = c.escorts;
    w.time += 4;
    const round = { x: left.v.x, y: left.v.y, z: left.v.elev, ours: false, label: 'Test', age: 0, duration: 3 };
    s.rounds.push(round);
    overwatch(c);
    expect(s.rounds).toContain(round);
    round.age = 2.5;
    overwatch(c);
    expect(left.cover).toBeTruthy();
    expect(right.cover).toBeUndefined();
    expect(s.rounds).not.toContain(round);
    s.rounds.push(round);
    overwatch(c);
    expect(s.rounds).toContain(round);
  }, 60000);
  it('drops a real vehicle, repairs the dozer and spends the once-only mass order', () => {
    const street = createTown({ seed: 727, populate: town => town });
    const { c, w, t, step, d } = field(operations[0], 5, 5);
    step(4);
    const v = t.vehicles[0];
    v.x = d.x + 6;
    v.y = d.y;
    d.track = 55;
    expect(c.issue({ x: 75, y: 32, kind: 'hook', angle: 0 })).toBe(true);
    step(81);
    const cargo = c.active!.sling!.cargo!;
    expect(cargo.suspended).toBe(true);
    expect(d.track).toBeLessThan(40);
    // Exercise the vehicle pass in isolation, before the next sling update can
    // hide a snap to the road. The chassis still belongs to the visible fleet.
    expect(t.vehicles.includes(cargo)).toBe(true);
    const under = createDozer(cargo.x, cargo.y, 0);
    const pose = [cargo.x, cargo.y, cargo.elev, cargo.heading];
    street.vehicles.push(cargo);
    stepVehicleWorld(street, under, new ParticlePool(), [], 1 / 60);
    expect([cargo.x, cargo.y, cargo.elev, cargo.heading]).toEqual(pose);
    expect([under.x, under.y, under.vx, under.vy]).toEqual([pose[0], pose[1], 0, 0]);
    const blocksTraffic = () => obstacles(t, d, t.traffic!).all.some(o => o.key === 'v' + cargo.id);
    expect(blocksTraffic()).toBe(false);
    step(55);
    expect(cargo.suspended).toBe(true);
    step(1);
    expect(cargo.suspended).toBeUndefined();
    expect(blocksTraffic()).toBe(true);
    step(114);
    expect(c.reject('hook')).toBeTruthy();
    expect(c.issue({ x: 38, y: 70, kind: 'aurora', angle: 0 })).toBe(true);
    expect(c.active!.bursts.length).toBeGreaterThan(40);
    step(62);
    expect(w.blackout).toBeGreaterThan(0);
    expect(c.escorts).toHaveLength(2);
    step(210);
    expect(c.reject('aurora')).toBeTruthy();
  }, 60000);
});
