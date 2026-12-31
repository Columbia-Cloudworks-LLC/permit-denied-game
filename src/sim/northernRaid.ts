import { ARMOR } from '../vehicle/armor';
import type { Command, Aim } from './command';
import type { Operation } from '../game/raidPlan';
import type { Dozer } from '../vehicle/dozer';
import { createVehicle } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { offset, range } from '../game/worksSites';

export type Defender = {
  v: VehicleState;
  role: 'ice' | 'armor' | 'relay' | 'chief';
  name: string;
  heading: number;
  down: boolean;
};

/** The Canadian post's last signature belongs to a vehicle. Removal by tow,
 * blade capture, impact or demolition all go through the same objective. */
export class NorthernRaid {
  readonly guards: Defender[] = [];
  private beat = 4.5;
  private lap = 0;
  private stripe = 0;
  private second = false;
  warning = 0;
  volley = 0;
  aircraft?: { x: number; y: number; angle: number; age: number };
  constructor(
    private c: Command,
    readonly base: Operation
  ) {
    if (base.id === 5) this.add('ice', 'Ice marshal', 87, 52, Math.PI);
    if (base.id === 6) {
      this.add('armor', 'Prairie One', 21, 65, 0);
      this.add('armor', 'Prairie Two', 92, 42, Math.PI);
    }
    if (base.id === 7) this.add('relay', 'Mobile radar', 21, 45, Math.PI / 2);
    if (base.id === 8) this.add('armor', 'Gatekeeper', 91, 69, Math.PI);
  }
  private add(role: Defender['role'], name: string, x: number, y: number, h: number) {
    const v = createVehicle(
      role === 'ice' ? 'dot-dump-truck' : role === 'relay' ? 'guard-humvee' :
        this.c.w.trackedArmor ? ARMOR.id : 'guard-troop-truck',
      x,
      y,
      h,
      2
    );
    v.scale = role === 'chief' ? (this.c.w.trackedArmor ? ARMOR.chiefScale : 1.34) : 1;
    v.wreckAfterHits = role === 'chief' ? 5 : 3;
    v.parkingBrake = true;
    this.c.w.town.vehicles.push(v);
    this.guards.push({ v, role, name, down: false, heading: h });
  }
  get total() {
    return this.base.id === 8 ? 2 : this.guards.length;
  }
  get down() {
    return this.guards.filter((g) => g.down).length;
  }
  get clear() {
    return this.down === this.total;
  }
  get counter() {
    return this.base.id === 8 && !this.second
      ? 'HQ in reserve'
      : this.clear
        ? 'Line broken'
        : this.down + '/' + this.total + ' stopped';
  }
  aims(): Aim[] {
    return this.guards
      .filter((u) => !u.down)
      .map(({ v, name, role }) => ({ x: v.x, y: v.y, name, kind: role === 'ice' ? 'skater' : 'guard' }));
  }
  step(d: Dozer, dt: number, ticks: number) {
    const c = this.c,
      w = c.w,
      s = w.siege!;
    if (this.aircraft) {
      this.aircraft.age += ticks;
      if (this.aircraft.age > 174) this.aircraft = undefined;
    }
    this.warning = Math.max(0, this.warning - dt);
    if (this.base.id === 8 && !this.second && c.score === c.lots.length) {
      this.second = true;
      this.add('chief', 'Big Maple', 56, 35, Math.PI / 2);
      this.beat = 1.5;
      w.report('Polar Night  /  Big Maple rolling out · F marks HQ', 'alert');
      s.cue = 'alarm';
    }
    for (const u of this.guards) {
      if (u.down) continue;
      const v = u.v;
      if (
        v.status !== 'operational' ||
        w.carried(v) ||
        w.line.link?.vehicle === v ||
        v.pivot ||
        v.bladeHold ||
        !w.town.vehicles.includes(v)
      ) {
        u.down = true;
        v.control = undefined;
        c.charges = Math.min(9, c.charges + 1);
        c.resupply(3);
        w.report(u.name + ' down  /  Faster reload', 'clear');
        continue;
      }
      u.heading = Math.atan2(d.y - v.y, d.x - v.x);
      if (u.role === 'chief') {
        // Big Maple advances down the runway until the driver cuts power,
        // targets HQ or brings the convoy to a stop at the transfer ring.
        const pinned = w.blackout > 0 || c.hold || v.y >= this.c.pad.y - 11 || c.flights.some((a) => range(a, v) < 7);
        v.parkingBrake = pinned;
        if (pinned) {
          v.control = undefined;
          v.vx *= 0.84;
          v.vy *= 0.84;
        } else {
          v.sleeping = false;
          v.rest = 0;
          const h = Math.atan2(this.c.pad.y - v.y, this.c.pad.x - v.x);
          v.control = { accel: 3.6, speed: 3.75, steer: Math.atan2(Math.sin(h - v.heading), Math.cos(h - v.heading)) };
        }
      }
      if (u.role === 'ice') {
        // Laps of the rink leave real slip strips. The marked driver
        // brakes for a targeted intervention, so the alarm is also an opening.
        if (v.x < 26) this.lap = 1;
        if (v.x > 86) this.lap = 0;
        const h = this.lap ? 0 : Math.PI;
        const pinned = c.flights.some((a) => range(a, v) < 6);
        v.parkingBrake = pinned;
        if (pinned) {
          v.control = undefined;
          v.vx *= 0.78;
          v.vy *= 0.78;
        } else {
          v.sleeping = false;
          v.rest = 0;
          v.control = {
            accel: 6,
            speed: c.score >= 2 ? 7 : 4,
            steer: Math.atan2(Math.sin(h - v.heading), Math.cos(h - v.heading)),
          };
        }
        if (!w.blackout && (this.stripe -= dt) <= 0) {
          this.stripe = 0.96;
          w.detail?.terrain.land(
            { ...offset(v, v.heading, -2), angle: v.heading, z: v.elev, move: 'ice', width: 4.3, depth: 6 },
            w.town
          );
        }
      }
    }
    if (this.clear || c.captured || w.blackout || c.hold || s.warning) return;
    if ((this.beat -= dt) > 0) return;
    const live = this.guards.filter((m) => !m.down && m.role !== 'ice');
    if (!live.length) return;
    const shooter = live[this.volley++ % live.length];
    const polar = shooter.role === 'chief',
      air = shooter.role === 'relay' && c.jammed;
    this.beat = polar ? 6 : air ? 8 : 10;
    this.warning = 3.4;
    // Counterfire brackets the rig. Moving out of its painted strip,
    // stealing a shot and Blackout are all viable answers.
    const angle = air ? 0 : d.heading + Math.PI / 2;
    const width = air ? 2 : polar ? 1 : 0;
    for (let i = -width; i <= width; i++) {
      const p = offset(d, angle, i * 6.7);
      s.rounds.push({ ...p, z: d.elev ?? 0, ours: false, age: 0, duration: 3.1 + i * 0.22, label: shooter.name });
    }
    if (air) this.aircraft = { x: d.x, y: d.y, angle, age: -58 };
    if (polar && w.town.authority) w.town.authority.waveT = 0;
    w.report(
      shooter.name + '  /  ' + (air ? 'Crosswind run' : polar ? 'Whiteout salvo' : 'Tank fire') + ' · F intercept',
      'alert'
    );
    s.cue = 'alarm';
  }
}
