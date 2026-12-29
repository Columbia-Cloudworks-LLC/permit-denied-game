import { testCrossroads } from '../world/testCrossroads';
import { afterEach, describe, expect, it } from 'vitest';
import { authorityProfile, RELIEF_MAX_ACTIVE, RUN_SECONDS, type AuthorityContext } from '../game/authority';
import { CAMPAIGN_LEVELS } from '../game/campaign';
import { DOZER, SIM_DT } from '../game/constants';
import { ParticlePool } from '../fx/particles';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, policeActive, requestPolice, stepTraffic, trafficConfigFor } from '../vehicle/traffic';
import { stepVehicleWorld } from '../vehicle/world';
import { createTown, type Town } from '../world/town';
import { gradeTown } from '../world/grading';
import { traversalAt } from '../world/terrain';
import { heightAt } from '../world/elevation';
import { createAuthority, hqStatus, stepAuthority, towAuthorityWrecks } from './authority';
import { stepWorld } from './worldSim';

/** County `index` of a region, with dispatch running and no civilians to muddy the counts. */
function county(index: number, context: AuthorityContext = { challenge: true }) {
  const town = createTown({ district: 'd30', seed: 19, campaign: CAMPAIGN_LEVELS[index - 1]! });
  return dispatch(town, index, context);
}

// Collisions and dispatch rules need a fresh garrison and real exits.
// Keep placement, pursuit, convoy and seeded replay on generated counties.
function post(index: number, context: AuthorityContext = { challenge: true }) {
  return dispatch(testCrossroads(CAMPAIGN_LEVELS[index - 1]!), index, context);
}

function dispatch(town: Town, index: number, context: AuthorityContext) {
  town.traffic = createTraffic(town, { ...trafficConfigFor(town), civilians: 0 });
  town.vehicles = town.vehicles.filter(v => !v.traffic);
  town.authority = createAuthority(town, authorityProfile(index, context));
  const dozer = createDozer(town.minX + 1, town.minY + 1, 0);
  return { town, dozer, particles: new ParticlePool(), authority: town.authority };
}

function run(t: ReturnType<typeof county>, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
    stepWorld(t.town, t.dozer, t.particles, SIM_DT);
    each?.();
  }
}

// Exercise every director and traffic tick, including real queue admission.
// A new roadblock must be indexed by the world on its next tick. Keep the
// full world driver for pursuit, collisions, line movement and Guard convoys.
function runDispatch(t: ReturnType<typeof post>, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
    if (t.authority.propsAdded) {
      stepWorld(t.town, t.dozer, t.particles, SIM_DT);
    } else {
      stepAuthority(t.town, t.dozer, SIM_DT);
      stepTraffic(t.town, t.dozer, SIM_DT);
    }
    each?.();
  }
}

/** Flatten the Command HQ the way a finished collapse leaves it. */
function level(town: Town): void {
  const hq = town.authority!.hq!;
  for (const cell of hq.cells) cell.state = 'gone';
  hq.fullyDown = true;
}

// These tests are long synchronous simulations: yield between them so the worker can answer the runner.
afterEach(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

const units = (town: Town) => town.vehicles.filter(v => v.traffic?.role === 'police');

describe('command HQ placement', () => {
  it.each([3, 5, 7])('seats post-survey additions on the fitted site in county %i', index => {
    // Grade the real HQ and campaign landmark on clear, connected roads.
    // The garrison, convoy and replay cases below still use full counties.
    const town = testCrossroads(CAMPAIGN_LEVELS[index - 1]!);
    const slope = (x: number, y: number) => 8 + x * .04 + y * .015;
    const field = gradeTown(town, slope, slope);
    // Without a traffic controller the garrison never deploys, leaving
    // the vehicle elevation assertions below with no vehicles to inspect.
    town.traffic = createTraffic(town, { ...trafficConfigFor(town), civilians: 0 });
    const props = town.props.length, fleet = town.vehicles.length;
    const authority = createAuthority(town, authorityProfile(index));
    expect(town.props.length).toBeGreaterThan(props);
    if (index === 5) expect(authority.station).not.toBeNull();
    expect(authority.hq?.commandHq).toBe(true);
    if (index > 3) expect(town.vehicles.length).toBeGreaterThan(fleet);
    for (const p of town.props.slice(props)) {
      expect(p.elev).toBeCloseTo(heightAt(field, p.x + p.w / 2, p.y + p.d / 2));
    }
    for (const v of town.vehicles.slice(fleet)) {
      expect(v.elev).toBeCloseTo(heightAt(field, v.x, v.y));
    }
  });
});

describe('defensive lines', () => {
  const holders = (town: Town) => units(town).filter(v => v.traffic!.post);
  const boxOf = (b: Town['buildings'][number]) => ({ x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize });
  /** Put the dozer against a unit, driving at it. */
  const charge = (t: ReturnType<typeof county>, target: Town['vehicles'][number], speed: number, runUp = RUN_SECONDS) => {
    t.town.traffic!.runUp = runUp;
    // Meet the broadside squarely on any street bearing, at the unit's elevation.
    const angle = target.heading - Math.PI / 2;
    t.dozer.x = target.x - Math.cos(angle) * 1.5;
    t.dozer.y = target.y - Math.sin(angle) * 1.5;
    t.dozer.elev = target.elev;
    t.dozer.heading = angle;
    t.dozer.vx = speed * Math.cos(angle);
    t.dozer.vy = speed * Math.sin(angle);
    stepVehicleWorld(t.town, t.dozer, t.particles, [], SIM_DT);
  };

  it('parks no garrison below the tactical tier', () => {
    for (const index of [1, 3]) {
      const t = post(index);
      expect(t.authority.lines).toEqual([]);
      expect(units(t.town)).toEqual([]);
    }
  });

  it('parks tactical vans in two lines and Guard trucks in four, braced, round the HQ and the landmark', () => {
    for (const [index, lines, id] of [[5, 2, 'tactical-van'], [7, 4, 'guard-troop-truck']] as const) {
      const t = county(index);
      expect(t.authority.lines.length, `county ${index}`).toBeGreaterThanOrEqual(lines - 1);
      expect(t.authority.lines.length).toBeLessThanOrEqual(lines);
      const targets = new Set(t.authority.lines.map(line => line.target));
      expect(targets.has(t.authority.hq!)).toBe(true);
      expect([...targets].some(b => b.campaignLandmark)).toBe(true);
      const crew = holders(t.town);
      expect(crew.length).toBeGreaterThanOrEqual(lines);
      for (const v of crew) {
        expect(v.definitionId).toBe(id);
        expect(v.traffic!.braced).toBe(true);
        expect(v.traffic!.mode).toBe('hold');
        // On open ground, not inside anything.
        expect(t.town.buildings.some(b => { const box = boxOf(b); return v.x > box.x && v.x < box.x + box.w && v.y > box.y && v.y < box.y + box.d; }), `${id} in a building`).toBe(false);
      }
      // The garrison is not a wave: the cap is still free for dispatch.
      expect(policeActive(t.town)).toBe(0);
    }
  });

  it('stalls a slow dozer against a braced Guard truck and wears its tracks', () => {
    const t = post(7);
    const truck = holders(t.town)[0]!;
    const at = { x: truck.x, y: truck.y };
    charge(t, truck, DOZER.maxSpeed * 0.3);
    expect(truck.traffic!.braced).toBe(true);
    expect(truck.x).toBe(at.x);
    expect(truck.y).toBe(at.y);
    // Nothing left of its speed into the truck; a glancing dozer may still slide along the side.
    expect(Math.hypot(t.dozer.vx, t.dozer.vy)).toBeLessThan(DOZER.maxSpeed * 0.3 * 0.6);
    expect(t.town.traffic!.stalled).toBe(true);
    expect(t.town.traffic!.breaches).toBe(0);
    expect(truck.hits ?? 0).toBe(0);
    const track = t.dozer.track;
    for (let i = 0; i < 30; i++) {
      t.dozer.vx = DOZER.maxSpeed * 0.3;
      t.dozer.x = truck.x - 1.5;
      stepWorld(t.town, t.dozer, t.particles, SIM_DT);
    }
    expect(t.dozer.track).toBeGreaterThan(track);
    expect(truck.traffic!.braced).toBe(true);
    expect(t.authority.cues).toContain('line-held');
  });

  it('knocks the truck off the line when the dozer hits it flat out, and it regroups once the dozer has gone', () => {
    const t = post(7);
    const truck = holders(t.town)[0]!;
    charge(t, truck, DOZER.maxSpeed);
    expect(truck.traffic!.braced).toBe(false);
    expect(truck.traffic!.breached).toBe(true);
    expect(truck.traffic!.post).toBeUndefined();
    expect(t.town.traffic!.breaches).toBe(1);
    expect(Math.hypot(t.dozer.vx, t.dozer.vy)).toBeLessThan(DOZER.maxSpeed);
    expect(Math.hypot(t.dozer.vx, t.dozer.vy)).toBeGreaterThan(DOZER.maxSpeed * 0.4);
    t.dozer.x = t.town.minX + 1;
    t.dozer.y = t.town.minY + 1;
    t.dozer.vx = 0;
    run(t, 2.5);
    expect(t.authority.cues).toContain('line-breach');
    // With the dozer far off it is a blocker again: back to a slot, not hunting.
    expect(truck.traffic!.breached).toBe(false);
    expect(truck.traffic!.post).toBeDefined();
    expect(t.authority.lines.flatMap(line => line.slots).some(slot => slot.unit === truck.id)).toBe(true);
  });

  it('sends only Humvees in Guard waves and orders a troop truck for each open slot', () => {
    const t = post(7);
    const garrison = holders(t.town).length;
    run(t, 40);
    const hunting = units(t.town).filter(v => !v.traffic!.post);
    expect(hunting.length).toBeGreaterThan(1);
    expect(hunting.every(v => v.definitionId === 'guard-humvee')).toBe(true);
    // Lose a truck: dispatch orders one in, and nothing else.
    const lost = holders(t.town)[0]!;
    t.town.vehicles = t.town.vehicles.filter(v => v !== lost);
    run(t, 12);
    expect(holders(t.town).length + t.town.traffic!.ordered.length).toBe(garrison);
    expect(holders(t.town).every(v => v.definitionId === 'guard-troop-truck')).toBe(true);
    // With the FOB down nobody replaces the next one.
    level(t.town);
    run(t, 1);
    const next = holders(t.town)[0]!;
    t.town.vehicles = t.town.vehicles.filter(v => v !== next);
    run(t, 12);
    expect(holders(t.town).length).toBeLessThan(garrison);
    expect(t.town.traffic!.ordered).toEqual([]);
  });

  it('holds against a flat-out dozer that has no run-up behind it', () => {
    const t = post(7);
    const truck = holders(t.town)[0]!;
    charge(t, truck, DOZER.maxSpeed, 0);
    expect(truck.traffic!.braced).toBe(true);
    expect(t.town.traffic!.stalled).toBe(true);
    charge(t, truck, DOZER.maxSpeed, RUN_SECONDS);
    expect(truck.traffic!.breached).toBe(true);
  });

  it('builds the run-up at speed and loses it quickly when the dozer slows', () => {
    const t = post(7);
    t.authority.waveT = 999;
    run(t, 1, () => { t.dozer.x = t.town.minX + 30; t.dozer.vx = DOZER.maxSpeed; t.dozer.vy = 0; });
    expect(t.town.traffic!.runUp).toBeGreaterThan(RUN_SECONDS * 0.7);
    run(t, 0.5, () => { t.dozer.x = t.town.minX + 30; t.dozer.vx = 0; t.dozer.vy = 0; });
    expect(t.town.traffic!.runUp).toBe(0);
  });

  it('breaks a tactical van line at a speed a Guard truck shrugs off', () => {
    const speed = DOZER.maxSpeed * 0.75;
    const vans = post(5), trucks = post(7);
    const van = holders(vans.town)[0]!, truck = holders(trucks.town)[0]!;
    charge(vans, van, speed);
    charge(trucks, truck, speed);
    expect(van.traffic!.breached).toBe(true);
    expect(truck.traffic!.breached).toBe(false);
  });

  it('refills an open slot from the next wave while dispatch is up, and not once it is offline', () => {
    const t = post(7);
    const [line] = t.authority.lines;
    const lost = t.town.vehicles.find(v => v.id === line!.slots[0]!.unit)!;
    lost.status = 'wreck';
    t.town.traffic!.dispatch = [['guard-troop-truck', 1]];
    t.authority.waveT = 999;
    requestPolice(t.town.traffic!);
    run(t, 4);
    const filled = line!.slots[0]!.unit;
    expect(filled).not.toBe(0);
    expect(filled).not.toBe(lost.id);
    expect(t.town.vehicles.find(v => v.id === filled)!.traffic!.post).toBe(line!.slots[0]!.post);

    const off = post(7);
    const [gap] = off.authority.lines;
    off.town.vehicles.find(v => v.id === gap!.slots[0]!.unit)!.status = 'wreck';
    level(off.town);
    off.town.traffic!.dispatch = [['guard-troop-truck', 1]];
    requestPolice(off.town.traffic!);
    run(off, 4);
    expect(off.authority.lines.filter(l => l.target === off.authority.hq)).toEqual([]);
  });

  it('brings a line about to face the dozer when it comes in from an open side', () => {
    const t = county(5);
    const off = (x: number, y: number) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
    const centreOf = (b: Town['buildings'][number]) => { const box = boxOf(b); return { x: box.x + box.w / 2, y: box.y + box.d / 2 }; };
    const targets = [...new Set(t.authority.lines.map(line => line.target))];
    // A structure and a way in that none of its lines face, with map to stand on and that structure the nearer one.
    const reach = 18;
    let pick: { target: Town['buildings'][number]; bearing: number; x: number; y: number } | undefined, gap = 0.9;
    for (const target of targets) {
      const c = centreOf(target), mine = t.authority.lines.filter(line => line.target === target);
      for (let k = 0; k < 16; k++) {
        const bearing = (k / 16) * Math.PI * 2 - Math.PI, x = c.x + Math.cos(bearing) * reach, y = c.y + Math.sin(bearing) * reach;
        if (x < t.town.minX + 8 || y < t.town.minY + 8 || x > t.town.maxX - 8 || y > t.town.maxY - 8) continue;
        if (targets.some(other => other !== target && Math.hypot(x - centreOf(other).x, y - centreOf(other).y) < reach + 3)) continue;
        // The open side needs somewhere to reform, as well as a dry approach.
        const box = boxOf(target), r = Math.hypot(box.w, box.d) / 2 + 4.5;
        const free = [0, 2.5, 5, 8].some(extra => {
          const px = c.x + Math.cos(bearing) * (r + extra), py = c.y + Math.sin(bearing) * (r + extra);
          return traversalAt(t.town.surface, px, py) === 'open' && !t.town.buildings.some(b => {
            const a = boxOf(b);
            return px > a.x - 2 && px < a.x + a.w + 2 && py > a.y - 2 && py < a.y + a.d + 2;
          });
        });
        if (!free || traversalAt(t.town.surface, x, y) !== 'open') continue;
        const near = Math.min(...mine.map(line => off(line.bearing, bearing)));
        if (near > gap) { gap = near; pick = { target, bearing, x, y }; }
      }
    }
    expect(pick).toBeDefined();
    t.authority.waveT = 999;
    t.authority.reformT = 0;
    t.authority.shiftT = 999;
    run(t, 1.2, () => { t.dozer.x = pick!.x; t.dozer.y = pick!.y; t.dozer.vx = 0; t.dozer.vy = 0; });
    expect(t.authority.cues).toContain('line-moving');
    const facing = t.authority.lines.filter(line => line.target === pick!.target).map(line => off(line.bearing, pick!.bearing));
    expect(Math.min(...facing)).toBeLessThan(0.6);
    // Its crew are on the move to the new slots, not braced on the old ones.
    expect(holders(t.town).some(v => v.traffic!.mode !== 'hold' && !v.traffic!.braced)).toBe(true);
    // Give them time: they park, swing broadside and brace again.
    t.authority.reformT = 999;
    run(t, 24, () => { t.dozer.x = t.town.minX + 1; t.dozer.y = t.town.minY + 1; });
    const moved = t.authority.lines.find(line => line.target === pick!.target && off(line.bearing, pick!.bearing) < 0.6)!;
    const crew = moved.slots.map(slot => t.town.vehicles.find(v => v.id === slot.unit)).filter(v => !!v);
    expect(crew.length).toBeGreaterThan(0);
    for (const v of crew) {
      expect(Math.hypot(v!.x - v!.traffic!.post!.x, v!.y - v!.traffic!.post!.y), 'on its slot').toBeLessThan(3.4);
      expect(v!.traffic!.braced, 'braced again').toBe(true);
    }
  });

  it('stands the lines down to hunt once there is nothing left to guard', () => {
    const t = post(5);
    expect(holders(t.town).length).toBeGreaterThan(0);
    level(t.town);
    const landmark = t.town.buildings.find(b => b.campaignLandmark)!;
    for (const cell of landmark.cells) cell.state = 'gone';
    landmark.fullyDown = true;
    run(t, 1.5);
    expect(t.authority.lines).toEqual([]);
    expect(holders(t.town)).toEqual([]);
  });
});

describe('authority response director', () => {
  it('reports an untouched HQ as standing and a leveled one as down', () => {
    const t = post(1);
    expect(t.authority.hq).not.toBeNull();
    expect(hqStatus(t.authority.hq!)).toEqual({ progress: 0, down: false });
    level(t.town);
    expect(hqStatus(t.authority.hq!)).toEqual({ progress: 1, down: true });
  });

  it('sends waves while the HQ stands, never past the county\'s cap', () => {
    const t = post(2);
    const cap = t.authority.profile.maxActive;
    let most = 0;
    runDispatch(t, t.authority.profile.firstWave + t.authority.profile.waveInterval * 4, () => { most = Math.max(most, policeActive(t.town)); });
    expect(t.authority.waves).toBeGreaterThanOrEqual(2);
    expect(most).toBe(cap); // Every slot was admitted, without ever exceeding the cap.
    expect(t.authority.cues).toContain('wave');
    expect(t.authority.level).toBe('full-alert');
  });

  it('halts dispatch for good once a Sheriff Substation is leveled (Counties 1-2)', () => {
    const t = post(1);
    runDispatch(t, t.authority.profile.firstWave + 2);
    const before = t.authority.waves;
    expect(before).toBe(1);
    level(t.town);
    runDispatch(t, 1);
    expect(t.authority.level).toBe('offline');
    expect(t.authority.cues).toContain('offline');
    expect(t.town.traffic!.policeQueued).toBe(0);
    const fielded = units(t.town).length;
    expect(fielded).toBeGreaterThan(0);
    runDispatch(t, 120);
    expect(t.authority.waves).toBe(before);
    expect(units(t.town).length).toBe(fielded);
  });

  it('thins a State Patrol response to lone stragglers and stops the DOT roadblocks (Counties 3-4)', () => {
    const t = post(4);
    level(t.town);
    const props = t.town.props.length;
    let most = 0;
    runDispatch(t, 200, () => { most = Math.max(most, policeActive(t.town) + t.town.traffic!.policeQueued); });
    expect(t.authority.level).toBe('offline');
    expect(t.authority.waves).toBeGreaterThan(0);
    expect(most).toBe(1);
    expect(t.authority.cues).not.toContain('roadblock');
    expect(t.town.props.length).toBe(props);
    expect(t.authority.roadblocksLeft).toBe(t.authority.profile.roadblocks);
  });

  it('drops DOT roadblocks on the roads while the barracks stands', () => {
    const t = post(3);
    const props = t.town.props.length;
    runDispatch(t, 70);
    expect(t.authority.cues).toContain('roadblock');
    expect(policeActive(t.town)).toBe(t.authority.profile.maxActive);
    expect(t.town.props.length).toBeGreaterThan(props);
    expect(t.authority.roadblocksLeft).toBeLessThan(t.authority.profile.roadblocks);
    expect(t.authority.propsAdded).toBe(false);
  });

  it('degrades before it goes offline as the HQ comes apart', () => {
    const t = post(3);
    const cells = t.authority.hq!.cells;
    for (let i = 0; i < Math.ceil(cells.length * 0.5); i++) cells[i]!.state = 'gone';
    run(t, 0.5);
    expect(t.authority.level).toBe('degraded');
    expect(t.authority.cues).toEqual(expect.arrayContaining(['hq-hit', 'degraded']));
    expect(t.authority.cues).not.toContain('offline');
  });

  it('flies a spotter over a tactical county until its ground station is crushed', () => {
    const t = post(5);
    expect(t.authority.station).not.toBeNull();
    expect(t.authority.spotterUp).toBe(true);
    expect(t.authority.cues).toContain('spotter-up');
    t.authority.station!.broken = true;
    run(t, 0.1);
    expect(t.authority.spotterUp).toBe(false);
    expect(t.authority.cues).toContain('spotter-down');
    expect(post(2).authority.station).toBeNull();
  });

  it('files the relief bonus when the Guard FOB falls before the clock', () => {
    const t = post(7);
    expect(t.authority.relief).toBe('pending');
    run(t, 5);
    level(t.town);
    run(t, 1);
    expect(t.authority.relief).toBe('beaten');
    expect(t.authority.cues).toContain('relief-beaten');
    run(t, 5);
    expect(t.authority.relief).toBe('beaten');
  });

  it('locks the capitol down when the relief convoy arrives first', () => {
    const t = county(7);
    t.authority.reliefT = 1;
    let most = 0;
    run(t, 40, () => { most = Math.max(most, policeActive(t.town) + t.town.traffic!.policeQueued); });
    expect(t.authority.relief).toBe('arrived');
    expect(t.authority.cues).toContain('relief-arrived');
    expect(most).toBeGreaterThan(t.authority.profile.maxActive);
    expect(most).toBeLessThanOrEqual(RELIEF_MAX_ACTIVE);
  });

  it('runs the full Guard response in Sandbox with no relief clock', () => {
    const t = post(7, { challenge: false });
    expect(t.authority.relief).toBe('none');
    expect(t.authority.hq?.archetypeId).toBe('guard-fob');
    run(t, 30);
    expect(t.authority.waves).toBeGreaterThan(0);
    expect(t.authority.relief).toBe('none');
    expect(units(t.town).every(v => v.definitionId.startsWith('guard-'))).toBe(true);
  });

  it('replays the same response from the same seed', () => {
    const play = () => {
      const t = county(5);
      run(t, 45);
      return {
        waves: t.authority.waves, cues: [...t.authority.cues], props: t.town.props.length,
        units: units(t.town).map(v => [v.definitionId, Math.round(v.x * 1000), Math.round(v.y * 1000), v.status]),
      };
    };
    expect(play()).toEqual(play());
  });

  it('tows authority wrecks past the cap, but never one beside the dozer', () => {
    const t = post(1);
    run(t, t.authority.profile.firstWave + 3);
    const [unit] = units(t.town);
    expect(unit).toBeDefined();
    const wrecks = Array.from({ length: 14 }, (_, i) => ({ ...unit!, id: 9000 + i, status: 'wreck' as const, paid: true, pendingCash: 0, x: t.dozer.x + 60 + i, y: t.dozer.y + 60 }));
    wrecks[0]!.x = t.dozer.x + 2;
    wrecks[0]!.y = t.dozer.y;
    t.town.vehicles.push(...wrecks);
    expect(towAuthorityWrecks(t.town, t.dozer)).toBe(4);
    expect(t.town.vehicles).toContain(wrecks[0]);
    expect(towAuthorityWrecks(t.town, t.dozer)).toBe(0);
  });
});
