import { sightBlocked } from '../vehicle/traffic';
import { vehicleDefinition } from '../vehicle/definitions';
import type { Dozer } from '../vehicle/dozer';
import type { VehicleState } from '../vehicle/types';
import type { Town } from '../world/town';
import { range } from './worksSites';
import { clamp } from './math';

type Link = { vehicle: VehicleState; age: number; length: number; tension: number; overload: number };

/** The recovery winch pulls, never pushes. It has a finite drum and pays
 * reaction force into the tracks, so a heavy truck can drag the operator. */
export class RecoveryLine {
  link?: Link;
  target?: VehicleState;
  cooldown = 0;
  private scan = 0;

  constructor(private town: Town) {}

  private visible(d: Dozer, v: VehicleState) {
    if (
      d.deckId ||
      d.fall ||
      v.suspended ||
      v.layer ||
      v.afloat ||
      v.rail ||
      v.dropSpeed !== undefined ||
      Math.abs(v.elev - (d.elev ?? 0)) > 1.6 ||
      v.roadDemo
    )
      return false;
    return !sightBlocked(this.town, d.x, d.y, v.x, v.y);
  }

  private select(d: Dozer) {
    let best: VehicleState | undefined,
      cost = Infinity;
    for (const o of this.town.vehicles) {
      const gap = range(d, o);
      if (gap > 14 || gap < 0.8 || !this.visible(d, o)) continue;
      const a = Math.atan2(o.y - d.y, o.x - d.x) - d.heading;
      const unit = this.town.countyWorks?.detail;
      // During its warning the exposed rig is the operator's best target.
      const exposed = unit?.lead === o && (unit.lock || unit.tether > 0 || unit.charge);
      const score = gap + 4 * (1 - Math.cos(a)) - (exposed ? 24 : o.traffic?.role === 'police' ? 2 : 0);
      if (score < cost) {
        cost = score;
        best = o;
      }
    }
    return best;
  }

  release() {
    const v = this.link?.vehicle;
    this.link = undefined;
    this.cooldown = 2.5;
    this.target = undefined;
    return v;
  }

  hook(d: Dozer) {
    if (this.cooldown || this.link) return;
    const vehicle = this.select(d);
    if (!vehicle) return;
    this.link = { vehicle, age: 0, length: range(vehicle, d), tension: 0, overload: 0 };
    this.target = undefined;
    return vehicle;
  }

  step(d: Dozer, dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const link = this.link;
    if (!link) {
      if (!this.cooldown && (this.scan -= dt) <= 0) {
        this.scan = 0.1;
        this.target = this.select(d);
      }
      return;
    }
    const v = link.vehicle;
    link.age += dt;
    const gap = range(v, d);
    if (
      gap < 0.2 ||
      gap > 18 ||
      link.age > 7 ||
      link.overload > 0.42 ||
      !this.town.vehicles.includes(v) ||
      !this.visible(d, v)
    ) {
      this.release();
      return 'Released  •  Recovery line clear';
    }
    const mass = vehicleDefinition(v.definitionId).mass * v.scale;
    const dx = (d.x - v.x) / gap,
      dy = (d.y - v.y) / gap;
    link.length = Math.max(3.45, link.length - dt * 8);
    const stretch = gap - link.length;
    const separating = (d.vx - v.vx) * dx + (d.vy - v.vy) * dy;
    const pull = stretch > 0 ? clamp(stretch * 41 + separating * 5.5, 0, 88) : 0;
    link.tension = pull / 88;
    link.overload = stretch > 4 ? link.overload + dt : 0;
    if (!pull) return;
    v.sleeping = false;
    v.rest = 0;
    const accel = (dt * pull) / Math.max(1.5, mass);
    v.vx += dx * accel;
    v.vy += dy * accel;
    const moment = Math.cos(v.heading) * dy - Math.sin(v.heading) * dx;
    v.omega += clamp(moment * accel * 0.35, -dt * 3, dt * 3);
    d.vx -= (dx * dt * pull) / 14;
    d.vy -= (dy * dt * pull) / 14;
  }
}
