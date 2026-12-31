import { ARMOR } from '../vehicle/armor';
import type { Command, Sortie, Burst, FireOrder } from './command';
import type { VehicleState } from '../vehicle/types';
import type { Dozer } from '../vehicle/dozer';
import { createVehicle } from '../vehicle/runtime';
import { offset, range, type Point } from '../game/worksSites';
import { heightAt } from '../world/elevation';
import { roadSurfaceAt } from '../world/roads';
import type { CountyWorks } from '../game/countyWorks';

export type Escort = { v: VehicleState; target: Point; born: number; cover?: Point & { z: number; at: number } };
export type Sling = { source: Point & { z: number }; cargo?: VehicleState };
export function groundLevel(t: CountyWorks['town'], p: Point) {
  const n = t.network;
  return n.grade ? heightAt(n.grade, p.x, p.y) : roadSurfaceAt(n, p.x, p.y, 0).elev;
}
export function canadianImpacts(c: Command, o: FireOrder) {
  const bursts: Burst[] = [];
  const add = (shift: number, tick: number, radius: number, power: number, cross = false) => {
    const q = offset(o, o.angle + (cross ? Math.PI / 2 : 0), shift);
    bursts.push({ ...q, z: groundLevel(c.w.town, q), tick, radius, power });
  };
  if (o.kind === 'ice') {
    for (let i = -2; i <= 2; i++) add(i * 1.84, 96 + 7 * i, 2.82, 130);
  } else if (o.kind === 'leopard') {
    add(-1.45, 84, 4.45, 310);
    add(1.45, 109, 4.45, 320);
    add(0, 134, 5.8, 520);
  } else if (o.kind === 'hook') add(0, 137, 5.3, 425);
  else if (o.kind === 'hornet' || o.kind === 'aurora') {
    for (const cross of [false, true])
      for (let i = -6; i <= 6; i++) add(i * 2, 97 + i * 4 + (cross ? 17 : 0), 3.15, 115, cross);
    if (o.kind === 'aurora') {
      for (const side of [-1, 1]) add(side * 5, 144, 4.4, 300);
      add(0, 155, 6.5, 570);
      if (c.rank >= 5) {
        for (let i = -7; i <= 7; i++) add(i * 2, 110 + i * 4, 3.45, 140);
        add(0, 125, 3.7, 420);
        add(0, 174, 8.2, 690);
      }
    }
  }
  return bursts.sort((a, b) => a.tick - b.tick);
}
export function slingPoint(a: Sortie) {
  const q = a.sling!.source;
  const raw = Math.min(1, Math.max(0, (a.age - 30) / 82)),
    u = raw * raw * (3 - 2 * raw);
  const height = Math.min(1, a.age / 30, Math.max(0, (137 - a.age) / 25));
  return { x: q.x + (a.x - q.x) * u, y: q.y + (a.y - q.y) * u, z: q.z + (a.z - q.z) * u + height * 9.7 };
}

export function advanceForce(c: Command, a: Sortie, d: Dozer) {
  const w = c.w,
    t = w.town;
  const age = a.age;
  if (age < 0) return;
  if (a.kind === 'ice' || a.kind === 'aurora') {
    if (age >= 36 && age <= 128 && (age - 36) % 18 === 0) {
      const p = offset(a, a.angle, (age - 92) * 0.225),
        z = groundLevel(t, p);
      w.detail?.terrain.land({ ...p, z, angle: a.angle, move: 'ice', width: 5.5, depth: 6.8 }, t);
      for (const v of t.vehicles) {
        if (v.rail || v.afloat || range(v, p) > 4.4 || Math.abs(v.elev - z) > 2) continue;
        w.toss(v, true);
        v.parkingBrake = false;
        v.vx += Math.cos(a.angle) * 11;
        v.vy += Math.sin(a.angle) * 11;
        v.omega += Math.sin(v.x) * 1.85;
      }
    }
  }
  if (a.kind === 'leopard' || a.kind === 'aurora') {
    if (age === 1) {
      for (const k of [-1, 1]) {
        const rally = offset(a, a.angle, 13.5 * k);
        const inside = (q: Point) => q.x >= t.minX+2 && q.y >= t.minY+2 && q.x <= t.maxX-2 && q.y <= t.maxY-2;
        if (!inside(rally)) continue;
        // Keep both escorts off the plow lane. A safe flank must clear the
        // driver, parked vehicles, and intact buildings before touching down.
        const q = !w.trackedArmor ? rally :
          (a.kind === 'aurora' ? [5,-5,7.5,-7.5] : [0,3.75,-3.75,6,-6])
            .map(side => offset(rally, a.angle+Math.PI/2, side*k))
            .find(p => inside(p) && range(p, d) >= 3.65 &&
              !t.vehicles.some(v => range(v,p)<3.55) &&
              !t.buildings.some(b => !b.fullyDown &&
                p.x > b.x-1.85 && p.x < b.x+b.w*b.cellSize+1.85 &&
                p.y > b.y-1.85 && p.y < b.y+b.d*b.cellSize+1.85));
        if (!q) continue;
        const v = createVehicle(w.trackedArmor ? ARMOR.id : 'guard-troop-truck', q.x, q.y, a.angle + (k === 1 ? Math.PI : 0), 1);
        v.elev = groundLevel(t, q);
        v.parkingBrake = true;
        v.scale = w.trackedArmor ? 1 : 1.03;
        v.wreckAfterHits = 4;
        t.vehicles.push(v);
        c.escorts.push({ v, target: a, born: w.time });
      }
    }
    if (a.kind === 'aurora' && age === 18) {
      w.blackout = Math.max(w.blackout, 9);
      c.standDown();
    }
  }
  if (a.kind === 'hook') {
    if (age === 1) {
      const candidates = t.vehicles.filter(
        (v) =>
          !v.suspended && v.dropSpeed === undefined && !v.afloat && !v.rail && !v.layer && !v.pivot &&
          !v.bladeHold && w.line.link?.vehicle !== v && range(v, d) < 16
      );
      const cargo = candidates.sort(
        (a, b) => Number(b.status === 'wreck') - Number(a.status === 'wreck') || range(a, d) - range(b, d)
      )[0];
      const source = cargo ? { x: cargo.x, y: cargo.y, z: cargo.elev } : { x: d.x, y: d.y, z: d.elev ?? 0 };
      a.sling = { source, cargo };
      if (cargo) {
        w.toss(cargo, true);
        cargo.suspended = true;
        cargo.control = undefined;
        cargo.parkingBrake = false;
      }
      d.track = Math.max(0, d.track - 32);
      d.heat = Math.max(0, d.heat - 35);
      w.calls++;
      w.recovered++;
      c.charges = Math.min(9, c.charges + 2);
      if(a.live)c.resupply(4);
      w.report(
        cargo ? 'Chinook  /  Vehicle on the hook · Reload boost' : 'Chinook  /  Salvage crate · Reload boost',
        'clear'
      );
    }
    const cargo = a.sling?.cargo;
    if (cargo && age <= 137) {
      const q = slingPoint(a);
      cargo.x = q.x;
      cargo.y = q.y;
      cargo.elev = q.z;
      cargo.vx = cargo.vy = cargo.omega = 0;
      cargo.heading += 0.019;
      if (age === 137) {
        // Restore contact before the delivery burst is resolved on this tick.
        delete cargo.suspended;
        w.toss(cargo, true);
      }
    }
  }
}

// After their volley, the surviving tanks hold the actual ground where they
// landed. Each has one defensive shot. Leave a full intercept window for F.
export function overwatch(c: Command) {
  const w = c.w,
    s = w.siege;
  for (const e of c.escorts) {
    const v = e.v;
    if (e.cover || w.time - e.born < 3 || v.status !== 'operational' || w.carried(v) || !w.town.vehicles.includes(v))
      continue;
    const close = (age: number, duration: number, q: Point) =>
      duration > age && duration - age < 0.55 && range(q, v) < 24;
    const round = s?.rounds.find((r) => !r.ours && close(r.age, r.duration, r));
    const cross = s?.battle?.shots.find((r) => !r.friendly && close(r.age, r.duration, r.spot));
    let target: Point & { z: number };
    if (round && s) {
      s.rounds.splice(s.rounds.indexOf(round), 1);
      target = { x: round.x, y: round.y, z: round.z + 5 };
    } else if (cross && s?.battle) {
      s.battle.shots.splice(s.battle.shots.indexOf(cross), 1);
      target = { ...cross.spot, z: cross.spot.z + 3.5 };
    } else {
      const patrol = w.detail?.lead;
      if (
        !patrol ||
        patrol.status !== 'operational' ||
        w.carried(patrol) ||
        range(patrol, v) > 15 ||
        Math.abs(patrol.elev - v.elev) > 2.5
      )
        continue;
      const h = Math.atan2(patrol.y - v.y, patrol.x - v.x);
      target = { x: patrol.x, y: patrol.y, z: patrol.elev + 1 };
      w.toss(patrol, true);
      patrol.parkingBrake = false;
      patrol.vx += Math.cos(h) * 13;
      patrol.vy += Math.sin(h) * 13;
      patrol.omega += 1.8;
    }
    e.cover = { ...target, at: w.time };
    if (s) s.cue = 'snap';
    w.report('Leopard  /  ' + (round || cross ? 'Shell intercepted' : 'Patrol driven off'), 'clear');
  }
}
