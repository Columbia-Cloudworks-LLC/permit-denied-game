import { burstAt } from '../sim/ignition';
import { hazardsOf } from '../sim/fuse';
import { applyCellDamage } from '../structure/building';
import { cellPresent, cellWorldBox, type Building, type Prop, type WorldEvent } from '../structure/types';
import type { Command } from '../sim/command';
import type { ParticlePool } from '../fx/particles';
import { destroyProp } from '../sim/assets';
import { spill } from '../sim/deluge';
import { boxContact, vehicleBoxes, type VehicleBox } from '../vehicle/world';
import { vehicleDefinition } from '../vehicle/definitions';
import type { VehicleState } from '../vehicle/types';
import type { Dozer } from '../vehicle/dozer';
import type { Town } from '../world/town';
import { roadSurfaceAt } from '../world/roads';
import { centre, installStations, offset, range, type Point, type Station } from './worksSites';
import type { MapObjectives } from './objectives';
import { RecoveryLine } from './recoveryLine';
import { clamp } from './math';
import { CapitolSiege } from '../sim/capitolSiege';
import { Wildlife } from '../sim/wildlife';
import { CountyDetail } from '../sim/countyDetail';

export type Service = 'sweep' | 'flush' | 'trip';
export interface WorkOrder {
  site: number;
  service: Service;
  trim: number;
  onPatrol?: boolean;
}
type Source = {
  wildlife?: boolean;
  tow?: boolean;
  station?: Station;
  until: number;
  water: boolean;
  power: boolean;
  plow: boolean;
};
type Strike = Point & { b: Building; nx: number; ny: number; speed: number; source: Source };
type Jet = Point & { dx: number; dy: number; z: number; age: number; station?: Station; moved: Set<VehicleState> };
export const cross = (s: Station) => s.heading + (s.side * Math.PI) / 2;
export function blade(s: Station): VehicleBox {
  const v = s.plow;
  return {
    ...offset(v, v.heading, 2.46),
    w: 0.34,
    d: 3.3,
    heading: v.heading + s.side * 0.47 + s.trim * 0.44,
    z: v.elev,
    h: 0.86,
  };
}

function wake(v: VehicleState) {
  v.sleeping = false;
  v.rest = 0;
  v.skidding = true;
  v.parkingBrake = false;
  v.pivot = undefined;
  if (v.traffic?.braced) {
    v.traffic.braced = false;
    v.traffic.post = undefined;
    v.traffic.breached = true;
  }
}

/** The radio spends work orders. No order directly awards credit, clears a
 * barricade or damages a wall. Only contacts in the live town can do that. */
export class CountyWorks {
  /** Old input recordings still get the visuals, but keep their original contacts. */
  ignitionImpacts = true;
  trackedArmor = true;
  readonly sites: Station[];
  readonly wildlife?: Wildlife;
  siege?: CapitolSiege;
  command?: Command;
  mobilize(
    list: MapObjectives,
    region: string,
    place: string | undefined,
    rehearsal: boolean | 'full',
    seconds: number,
    allied = false
  ) {
    return (this.siege = new CapitolSiege(this, list, region, place, rehearsal, seconds, allied));
  }
  readonly detail?: CountyDetail;
  recovered = 0;
  private indirect = false;
  readonly line: RecoveryLine;
  repossession = false;
  readonly jets: Jet[] = [];
  private sources = new Map<VehicleState, Source>();
  private strikes = new Map<VehicleState, Strike>();
  private salvage = 0;
  private pending?: WorkOrder;
  active?: Station;
  time = 0;
  watch = 0;
  age = 0;
  blackout = 0;
  notices = 0;
  notice = '';
  breached = 0;
  cascade = false;
  intercepted = 0;
  calls: number;
  readonly allowance: number;
  cue?: 'dispatch' | 'alert' | 'clear';

  constructor(
    readonly town: Town,
    readonly tier: number,
    list?: MapObjectives,
    region?: string,
    migration = true
  ) {
    this.line = new RecoveryLine(town);
    const addresses = list?.required.flatMap((q) => (q.target ? [{ target: q.target, label: q.short }] : [])) ?? [];
    this.sites = installStations(town, addresses, tier >= 5 ? 5 : 4);
    this.calls = this.allowance = list ? (tier >= 5 ? 3 : 2) : this.sites.length * 3;
    town.countyWorks = this;
    if (region !== undefined && town.authority && town.traffic) this.detail = new CountyDetail(this, region, !!list);
    if (region && migration && this.detail) {
      this.wildlife = new Wildlife(this, region, !!list);
      if (this.wildlife.herds.length && list) {
        list.optional(
          'Right of way · Drive wildlife through a county unit.',
          { cash: 850 },
          () => !!this.wildlife?.strikes
        );
        list.optional(
          'Through the wall · Send a vehicle through a building with a herd.',
          { seconds: 8 },
          () => !!this.wildlife?.walls
        );
      }
    }
    if (list)
      list.optional('Repossession · Tow a vehicle through a utility or wall.', { cash: 600 }, () => this.repossession);
    if (list && this.detail)
      list.optional(
        'Return to sender · Interrupt a warning with a tow or put another patrol in the way.',
        { cash: 750 },
        () => !!this.detail?.turned
      );
    if (list && this.sites.length) {
      list.optional('County Expense · Put a county load through a wall.', { cash: 900 }, () => this.breached > 0);
      list.optional(
        'Full service · Sweep through water, power and a wall in one shot.',
        { seconds: 12 },
        () => this.cascade
      );
    }
  }

  hook(d: Dozer) {
    if (this.line.link) {
      this.line.release();
      this.report('Line cut  •  Load free', 'dispatch');
      return true;
    }
    const v = this.line.hook(d);
    if (!v) {
      this.report(this.line.cooldown ? 'Winch cooling' : 'Face a vehicle within 14 m of the dozer.', 'alert');
      return false;
    }
    wake(v);
    this.detail?.observe('tow');
    this.report('Hook set  •  Turn to swing. Release to let it slide.', 'dispatch');
    return true;
  }

  toss(v: VehicleState, credit: boolean) {
    wake(v);
    const src = this.sources.get(v);
    if (src) src.wildlife ||= credit;
    else if (credit)
      this.sources.set(v, { wildlife: true, until: this.time + 1.65, water: false, power: false, plow: false });
  }

  carried(v: VehicleState) {
    return !!v.suspended || this.line.link?.vehicle === v || this.sources.has(v);
  }

  receipt() {
    const count = this.sites.filter((s) => s.phase !== 'ready').length;
    const calls = this.allowance + this.recovered - this.calls;
    if (!this.wildlife?.runs && !count && !calls && !this.breached && !this.repossession && !this.detail?.active)
      return;
    const qty = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's');
    const items = [qty(calls, 'radio order'), qty(this.breached, 'wall section')];
    if (this.wildlife?.runs) {
      const wild = this.wildlife;
      items.push(qty(wild.runs, 'wildlife crossing'), qty(wild.strikes, 'patrol hit'), wild.wrecks + ' wrecked');
      if (wild.saves) items.push(wild.saves + ' warden reversals');
      if (wild.turns) items.push(wild.turns + ' herd turns');
      if (wild.walls) items.push('Through the wall');
    }
    if (this.cascade) items.push('Full service');
    if (this.intercepted) items.push(this.intercepted + ' patrol intercepts');
    if (this.repossession) items.push('Repossession');
    if (this.detail?.active) {
      items.push('Peak alert ' + this.detail.file.peak + '/4');
      if (this.detail.turned) items.push(this.detail.turned + (this.detail.turned === 1 ? ' reversal' : ' reversals'));
      if (this.detail.citations)
        items.push(this.detail.citations + (this.detail.citations === 1 ? ' citation' : ' citations'));
    }
    return 'Public Works · ' + items.join(' · ');
  }

  get busy() {
    return !!this.pending || this.watch > 0;
  }
  available(s: Station, service: Service) {
    return service === 'sweep'
      ? s.phase === 'ready' && s.plow.status === 'operational'
      : service === 'flush'
        ? !s.water.broken && !s.armed
        : service === 'trip' && !s.power.broken;
  }

  order(o: WorkOrder) {
    const s = this.sites[o.site];
    if (
      !s ||
      !Number.isInteger(o.site) ||
      ![-1, 0, 1].includes(o.trim) ||
      !this.available(s, o.service) ||
      this.busy ||
      this.calls <= 0
    )
      return false;
    this.pending = { ...o };
    this.calls--;
    return true;
  }

  report(text: string, cue: 'dispatch' | 'alert' | 'clear') {
    this.notice = text;
    this.notices = 4;
    this.cue = cue;
  }

  private start(o: WorkOrder, particles: ParticlePool, events: WorldEvent[]) {
    const s = (this.active = this.sites[o.site]);
    this.age = 0;
    this.watch = o.service === 'sweep' ? 5.5 : 3.5;
    if (!this.available(s, o.service)) {
      this.calls++;
      this.report('Equipment lost. Order refunded.', 'alert');
      return;
    }
    if (o.service === 'sweep') {
      this.detail?.observe('sweep');
      s.phase = 'warning';
      s.trim = o.trim;
      this.report('No. ' + s.number + '  •  Stand clear of the blade.', 'dispatch');
    } else if (o.service === 'flush' && o.onPatrol) {
      this.detail?.observe('flush');
      s.armed = true;
      this.watch = 0;
      this.report('Pressure switch set  •  Lead a patrol across the blue stripe.', 'dispatch');
    } else {
      const p = o.service === 'flush' ? s.water : s.power;
      this.salvage += destroyProp(this.town, p, particles, events, s.x, s.y);
    }
  }

  /** Called by ordinary prop destruction too. Off-site hydrants take the
   * direction of the impact. A marked main has a fixed outlet and accumulator. */
  rupture(prop: Prop, nx: number, ny: number, grid: boolean) {
    const s = this.sites.find((q) => q.power === prop || q.water === prop);
    const { x, y } = centre(prop);
    if (!this.indirect && !s?.armed && s) this.detail?.observe(grid ? 'trip' : 'flush');
    if (!grid) this.detail?.terrain.wash(x, y, prop.elev);
    if (grid) {
      if (s) s.dark = true;
      const a = this.town.authority;
      const linked = s || (a?.hq && range(centre(a.hq), { x, y }) <= 26);
      if (linked && a && a.level !== 'offline') {
        this.blackout = Math.max(this.blackout, 12);
        this.report('Grid down  •  Waves and roadblocks on hold', 'alert');
      }
      return;
    }
    const dx = s ? Math.cos(cross(s)) : nx,
      dy = s ? Math.sin(cross(s)) : ny;
    if (s) {
      s.soaked = true;
      s.armed = false;
      spill(this.town, 'tank', x, y, 1.85, dx, dy, 1.3);
      this.report('Main open  •  Pressure surge', 'dispatch');
    }
    if (this.jets.length < 16 && Math.hypot(dx, dy) > 0.5)
      this.jets.push({ x, y, z: prop.elev, dx, dy, station: s, age: 0, moved: new Set() });
  }

  /** Only a moving hull can shear a fitting. A broken fitting leaves
   * the collision hash immediately, even in the middle of a substep. */
  shear(v: VehicleState, p: Prop, impulse: number, particles: ParticlePool, events: WorldEvent[]) {
    const src = this.sources.get(v);
    if ((!src && !(v.bladeHold || v.skidding)) || impulse < 2.4) return false;
    const power = p.assetId === 'transformer',
      water = p.assetId === 'fire-hydrant';
    if (
      !water &&
      !power &&
      !(
        src &&
        impulse > 5 &&
        /^(barricade|traffic-barrel|fence|mailbox|light|trash-can|cone|sign|parking-meter)$/.test(p.assetId)
      )
    )
      return false;
    this.indirect = !!src;
    this.salvage += destroyProp(this.town, p, particles, events, v.x, v.y);
    this.indirect = false;
    if (src) {
      if (src.tow && (power || water)) this.repossession = true;
      src.water ||= water;
      src.power ||= power;
    }
    v.vx *= 0.94;
    v.vy *= 0.94;
    return true;
  }

  /** A second car inherits the remaining time on the original blow.
   * Passing momentum along a pileup must never renew that time. */
  relay(a: VehicleState, b: VehicleState) {
    const from = this.sources.get(a),
      other = this.sources.get(b);
    if (!!from === !!other) return;
    const v = from ? b : a;
    if (v.afloat || v.rail || v.bladeHold || Math.hypot(v.vx, v.vy) < 3) return;
    this.sources.set(v, { ...(from ?? other)! });
    wake(v);
  }

  strike(v: VehicleState, b: Building, x: number, y: number, nx: number, ny: number, speed: number) {
    const source = this.sources.get(v);
    if (!source || v.bladeHold || speed < 2.4 || (this.strikes.get(v)?.speed ?? 0) >= speed) return;
    this.strikes.set(v, { b, x, y, nx, ny, speed, source: { ...source } });
  }

  private hit(v: VehicleState, hit: Strike, particles: ParticlePool, events: WorldEvent[]) {
    const { b, x, y, nx, ny, source } = hit;
    const energy = hit.speed * clamp(Math.sqrt(vehicleDefinition(v.definitionId).mass / 2), 0.7, 1.45);
    const radius = clamp(energy * 0.37, 1.55, 6.4);
    let broken = 0;
    for (const c of b.cells) {
      if (c.floor !== 0 || !cellPresent(c)) continue;
      const q = cellWorldBox(b, c);
      const gap = Math.hypot(q.x + q.w / 2 - x, q.y + q.d / 2 - y);
      if (gap > radius) continue;
      const force = (energy + 1) * 17 * (1 - (0.8 * gap) / radius);
      this.salvage += applyCellDamage(b, c, force, nx, ny, particles, events);
      if (!cellPresent(c)) broken++;
    }
    burstAt(hazardsOf(this.town), source.water ? 'steam' : 'impact', x, y, 0.55, radius * 0.68, nx, ny);
    particles.radialDust(x, y, 1.5, 16);
    events.push({ kind: 'impact', x, y, z: b.elev + 0.5, mag: 2, dirX: nx, dirY: ny, material: 'metal' });
    if (!broken) return;
    if (source.wildlife && this.wildlife) this.wildlife.walls += broken;
    if (source.tow) this.repossession = true;
    if (source.station) source.station.breaches += broken;
    this.breached += broken;
    this.detail?.breach(source.plow ? source.station : undefined);
    const chain = source.water && source.power && source.plow;
    this.cascade ||= chain;
    this.report((chain ? 'Full service' : 'County Expense') + '  •  ' + broken + ' wall sections down', 'clear');
  }

  private pump(jet: Jet, d: Dozer, dt: number) {
    const { dx, dy, station } = jet;
    const strength = (x: number, y: number, z: number) => {
      if (Math.abs(z - jet.z) > 1.55) return 0;
      const f = (x - jet.x) * dx + (y - jet.y) * dy;
      const side = Math.abs((x - jet.x) * dy - (y - jet.y) * dx);
      return f < (station ? -6.2 : -1.7) || f > (station ? 8 : 5) || side > 1.15 + Math.max(0, f) * 0.18
        ? 0
        : clamp(1 - Math.max(0, f) * 0.09, 0.24, 1);
    };
    if (!d.fall && !d.deckId) {
      const push = strength(d.x, d.y, d.elev ?? 0) * dt * (station ? 9 : 4);
      d.vx += dx * push;
      d.vy += dy * push;
    }
    for (const v of this.town.vehicles) {
      if (v.suspended || jet.moved.has(v) || v.layer || v.rail || v.afloat || v.bladeHold || v.dropSpeed !== undefined) continue;
      const factor = strength(v.x, v.y, v.elev);
      if (!factor) continue;
      jet.moved.add(v);
      const boost = factor * (station ? 16 : 9) * clamp(2 / vehicleDefinition(v.definitionId).mass, 0.28, 1.18);
      const push = Math.max(0, Math.min(boost, 27 - v.vx * dx - v.vy * dy));
      if (!push) continue;
      v.vx += dx * push;
      v.vy += dy * push;
      wake(v);
      const prev = this.sources.get(v);
      if (prev) prev.water = true;
      else this.sources.set(v, { station, until: this.time + 1.55, water: true, power: false, plow: false });
    }
    jet.age += dt;
  }

  private drive(s: Station, events: WorldEvent[]) {
    const v = s.plow;
    const halt = (result: Station['phase'], why: string) => {
      v.control = undefined;
      s.phase = result;
      this.report(why, 'alert');
    };
    if (v.suspended || v.status !== 'operational' || v.dropSpeed !== undefined || !roadSurfaceAt(this.town.network, v.x, v.y, 0).on) {
      halt('stalled', 'No. ' + s.number + '  •  Out of service');
      return;
    }
    if (this.age < 1) return;
    if (s.phase === 'warning') {
      s.phase = 'rolling';
      this.cue = 'alert';
    }
    v.control = { speed: 5.4, steer: 0, accel: 9 };
    v.sleeping = false;
    const wing = blade(s);
    const fwd = v.vx * Math.cos(v.heading) + v.vy * Math.sin(v.heading);
    if (fwd > 1.25)
      for (const o of this.town.vehicles) {
        if (o === v || o.suspended || o.layer || o.afloat || o.rail || o.bladeHold || range(o, wing) > 6) continue;
        if (!vehicleBoxes(o).some((box) => !o.parts[box.part!]!.detached && boxContact(wing, box))) continue;
        const a = v.heading + (s.side * Math.PI) / 2 + s.trim * 0.44;
        const boot = o === s.load ? (this.detail?.unseal(s, s.trim) ?? 1) : 1;
        const speed =
          boot * Math.min(22, 4.3 * fwd) * clamp(Math.sqrt(2 / vehicleDefinition(o.definitionId).mass), 0.44, 1.12);
        o.vx = Math.cos(a) * speed;
        o.vy = Math.sin(a) * speed;
        o.omega = -1.4 * s.side;
        wake(o);
        this.sources.set(o, { station: s, until: this.time + 1.65, water: false, power: false, plow: true });
        s.phase = 'swept';
        v.control = undefined;
        events.push({ kind: 'crush', x: o.x, y: o.y, z: o.elev + 0.35, mag: 1.6, material: 'metal' });
        this.report(o === s.load ? 'Sweep complete  •  Load loose' : 'Sweep intercepted  •  Wrong vehicle', 'dispatch');
        return;
      }
    const passed = (v.x - s.x) * Math.cos(s.heading) + (v.y - s.y) * Math.sin(s.heading);
    if (this.age >= 4.2 || passed > 1)
      halt(
        passed > 1 ? 'missed' : 'stalled',
        passed > 1 ? 'Empty pass  •  Load moved' : 'Lane blocked  •  Awaiting parts'
      );
  }

  step(d: Dozer, dt: number, particles: ParticlePool, events: WorldEvent[]) {
    this.time += dt;
    this.age += dt;
    this.watch = Math.max(0, this.watch - dt);
    this.blackout = Math.max(0, this.blackout - dt);
    this.notices = Math.max(0, this.notices - dt);
    const release = this.line.step(d, dt);
    if (release) this.report(release, 'dispatch');
    const tow = this.line.link?.vehicle;
    if (tow && !tow.bladeHold && Math.hypot(tow.vx, tow.vy) > 2.3) {
      tow.skidding = true;
      if (!this.sources.has(tow))
        this.sources.set(tow, { tow: true, until: this.time + 1.4, water: false, power: false, plow: false });
    }
    // A local order costs no radio call. A nose strike or a passing
    // vehicle must not start the machine. The blade has to reach its rear.
    for (const s of this.sites) {
      if (s.armed) {
        const a = cross(s),
          x = Math.cos(a),
          y = Math.sin(a);
        const intercepted = this.town.vehicles.some((v) => {
          if (
            v.traffic?.role !== 'police' ||
            v.status !== 'operational' ||
            v.suspended || v.layer ||
            Math.abs(v.elev - s.water.elev) > 1.4
          )
            return false;
          const dx = v.x - s.x,
            dy = v.y - s.y;
          const along = dx * x + dy * y;
          return along >= -4.8 && along < 1.2 && Math.abs(dx * y - dy * x) < 1.4;
        });
        if (intercepted) {
          this.salvage += destroyProp(this.town, s.water, particles, events, s.x, s.y);
          this.report('Unit on the stripe  •  Main released', 'alert');
          this.intercepted++;
        }
      }
      const v = s.plow;
      if (
        !this.busy &&
        d.bladeDown &&
        v.bladeHold &&
        this.available(s, 'sweep') &&
        (d.x - v.x) * Math.cos(v.heading) + (d.y - v.y) * Math.sin(v.heading) < -1
      ) {
        this.start({ service: 'sweep', site: this.sites.indexOf(s), trim: 0 }, particles, events);
      }
    }
    const pending = this.pending;
    this.pending = undefined;
    if (pending) this.start(pending, particles, events);
    const active = this.active;
    if (active?.phase === 'warning' || active?.phase === 'rolling') this.drive(active, events);
    for (let i = this.jets.length - 1; i >= 0; i--) {
      const jet = this.jets[i];
      this.pump(jet, d, dt);
      if (jet.age > 1.8) this.jets.splice(i, 1);
    }
    for (const [v, hit] of this.strikes) {
      if (!v.bladeHold) this.hit(v, hit, particles, events);
      this.sources.delete(v);
    }
    this.strikes.clear();
    for (const [v, src] of this.sources) {
      if (v.bladeHold || src.until <= this.time || Math.hypot(v.vx, v.vy) < 1.1) this.sources.delete(v);
    }
    this.salvage += this.wildlife?.step(d, dt, particles, events) ?? 0;
    this.detail?.step(d, dt, particles);
    this.salvage += this.command?.step(d,dt,particles,events) ?? 0;
    this.salvage += this.siege?.step(d, dt, particles, events) ?? 0;
    const cash = this.salvage;
    this.salvage = 0;
    return cash;
  }
}
