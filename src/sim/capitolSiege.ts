import type { CountyWorks } from '../game/countyWorks';
import { centre, range, offset, type Point } from '../game/worksSites';
import type { MapObjectives } from '../game/objectives';
import type { Prop, WorldEvent } from '../structure/types';
import { OttawaBattle } from './ottawaBattle';
import { blast } from './blast';
import type { ParticlePool } from '../fx/particles';
import type { Dozer } from '../vehicle/dozer';
import type { VehicleState } from '../vehicle/types';
import { spawnAsset } from '../world/catalog';
import { heightAt } from '../world/elevation';
import { roadSurfaceAt } from '../world/roads';
import { orderUnit } from '../vehicle/traffic';
import { batteryRun } from './siegeSalvo';
import { Motorcade } from './motorcade';
import { OTTAWA_ID } from '../game/nationalCapital';

export type Beacon = 'column' | 'radio' | 'grid' | 'pier' | 'target' | 'tail';
export type Target = Point & { z: number; label: string; v?: VehicleState };
type Round = Target & { age: number; duration: number; ours: boolean };
export type SiegeCue = 'boom' | 'alarm' | 'rotor' | 'snap';
export type Closing = Point & { z: number; time: number; won: boolean; duration: number; north?: boolean };
type Gate = Point & { h: number; z: number; broken: boolean; paid: boolean };
const dcBeats = [
  'Subcommittee formed to define “bulldozer”. Quorum pending.',
  'Legal memo corrupt. Please resend as a PDF.',
  'Guard cleared. Motorcade closing ranks.',
  'Airlift approved. Heavy armor inbound.',
];
const northBeats = [
  'River approaches closed. The ice crew has a permit.',
  'Maple barriers down. Watch for black ice.',
  'Relief column on the move.',
  'Both sides are firing. Get clear of the rings!',
];
const stateBeats = [
  'Emergency session. Motion to move the motion.',
  'Filibuster in progress. Podiums in the street.',
  'Executive motorcade closing ranks.',
  'Guard transport cleared to land.',
];
const locate = (v: VehicleState, label: string): Target => ({ x: v.x, y: v.y, z: v.elev, v, label });
const fixture = (p: Prop, label: string): Target => ({ ...centre(p), z: p.elev, label });

export class CapitolSiege {
  readonly battle?: OttawaBattle;
  readonly canada: boolean;
  readonly ottawa: boolean;
  readonly dc: boolean;
  readonly column: Motorcade;
  readonly gates: Gate[] = [];
  readonly piers: Prop[] = [];
  readonly rounds: Round[] = [];
  readonly limit: number;
  readonly quota: number;
  private nextBattery = 15;
  private nextRelief = 1.16;
  private nextRotor = 0;
  private serviced = 0;
  private priorHits = 0;

  private activeBeacon?: Round;
  private path?: Target[];
  salvos = 0;
  returned = 0;
  private gap = 0;
  phase = 0;
  left = 0;
  charges = 2;
  shots = 0;
  casualties = 0;
  crossfire = 0;
  relays = 0;
  silent = false;
  cut = false;
  columnDown = false;
  relieved = false;
  hold = 0;
  locked = false;
  cue?: SiegeCue;
  end?: Closing;
  get drill() {
    return this.rehearsal === true;
  }
  get grid() {
    return this.relays >= this.quota;
  }
  get count() {
    return Number(this.silent) + Number(this.grid) + Number(this.columnDown);
  }
  get headline() {
    return this.dc
      ? 'District of Columbia'
      : this.ottawa
        ? 'Parliament Hill'
        : this.canada
          ? 'Legislature'
          : 'State Capitol';
  }
  get beat() {
    if (this.locked) return 'Chain of command severed. Finish the checklist.';
    if (this.hold > 0) return this.canada ? 'Relief crossfire  /  Keep moving' : 'Motorcade pileup  /  Clear the road';
    return (this.dc ? dcBeats : this.canada ? northBeats : stateBeats)[this.phase];
  }
  get warning() {
    return this.rounds.find((r) => !r.ours && r.age < r.duration);
  }
  get focus(): Target | undefined {
    const end = this.activeBeacon,
      path = this.path;
    if (!path || !end || path.length < 2) return end;
    const u = Math.min(path.length - 1, Math.max(0, (end.age - 2.25) / 0.73));
    const i = Math.floor(u),
      a = path[i],
      b = path[i + 1] ?? a;
    const t = (u - i) ** 2 * (3 - 2 * (u - i));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, label: a.label };
  }
  get coordinated() {
    return this.locked && !this.intercept && this.salvos > 0;
  }
  get radio() {
    return this.column.radio ?? this.w.detail?.lead;
  }
  get hint() {
    if (this.hold > 0) return 'Stay clear  /  ' + Math.ceil(this.hold) + 's';
    if (!this.silent && this.w.wildlife?.flares && !this.grid) return 'Stampede the radio truck';
    if (!this.grid && this.w.calls) return 'Sweep a live feeder  ' + this.relays + '/' + this.quota;
    if (!this.columnDown) return 'Divert fire onto ' + (this.canada ? 'armor' : 'the pilot');
    if (!this.silent) return 'Target Roadrunner';
    if (!this.grid) return 'Target feeder';
    return this.charges ? 'Turn fire on city targets' : 'Complete the city checklist';
  }

  constructor(
    readonly w: CountyWorks,
    readonly list: MapObjectives,
    region: string,
    place: string | undefined,
    readonly rehearsal: boolean | 'full',
    seconds: number,
    readonly allied = false
  ) {
    this.ottawa = place === OTTAWA_ID;
    this.canada = this.ottawa || region.startsWith('CA-');
    this.dc = region === 'US-DC';
    if (allied) this.charges++;
    this.left = this.limit =
      w.command?.base?.time ?? (this.dc ? 300 : this.drill ? 90 : Math.max(seconds + 60, this.ottawa ? 360 : 210));
    // Congress will not extend the federal deadline. Convert time bonuses
    // into escrow here, so the task list and the settled award agree.
    if (this.dc)
      for (const task of list.extras)
        if (task.seconds) {
          task.cash = task.seconds * 100;
          delete task.seconds;
        }
    this.quota = Math.min(w.sites.length, this.canada && !this.drill ? 2 : 1);
    this.column = new Motorcade(w, this.canada, this.ottawa);
    const t = w.town;
    const a = t.authority!;
    // One mobilization clock, even on maps that normally run a separate Guard timer.
    a.relief = 'pending';
    a.reliefT = this.limit;
    if (this.ottawa) {
      if (allied) w.report('District cleared  /  Federal battery attached', 'dispatch');
      // Both truss crossings on the Ottawa survey carry authored water art,
      // not a droppable road mesh. Lose a pier and the reinforcement route closes.
      for (const [x, y] of [
        [550, 465],
        [40, 574],
      ]) {
        const p = spawnAsset('bridge-pier', x, y);
        p.x = x + 3.4 - p.w / 2;
        p.y = y - p.d / 2;
        p.elev = t.network.grade ? heightAt(t.network.grade, x, y) : 0.16;
        this.piers.push(p);
        t.props.push(p);
        this.gates.push({ x, y: x === 550 ? y - 14 : y + 7, z: p.elev, h: -Math.PI / 2, broken: false, paid: false });
      }
    }
    // Two local lines protect the approach even on a procedurally generated estate.
    const start = { x: t.spawnX, y: t.spawnY };
    const f = this.column.front;
    if (f) {
      const q = offset(f, f.heading, 6.6);
      if (range(q, start) > 7 && roadSurfaceAt(t.network, q.x, q.y, 0).on)
        this.gates.push({ ...q, z: f.elev, h: f.heading, broken: false, paid: false });
    }
    for (const p of t.traffic?.samples ?? []) {
      const r = range(p, start);
      if (
        r < 12 ||
        r > 28 ||
        this.gates.some((q) => range(q, p) < 14) ||
        w.sites.some((s) => range(s, p) < 13) ||
        t.vehicles.some((v) => range(v, p) < 5)
      )
        continue;
      const road = roadSurfaceAt(t.network, p.x, p.y, 0);
      if (!road.on) continue;
      this.gates.push({
        x: p.x,
        y: p.y,
        z: t.network.grade ? heightAt(t.network.grade, p.x, p.y) : road.elev,
        h: Math.atan2(start.y - p.y, start.x - p.x),
        broken: false,
        paid: false,
      });
      if (this.gates.length >= (this.ottawa ? 5 : 3)) break;
    }
    this.columnDown = !f;
    this.silent = !this.radio;
    if (this.ottawa && w.command?.rank && !this.rehearsal) {
      this.limit = this.left = Math.max(360, seconds + 120);
      this.quota = 3;
      this.battle = new OttawaBattle(this, w.command);
      return;
    }
    if (w.command?.base) return;
    list.front(
      this.canada ? 'Break the cordon' : 'Cut command',
      () => this.locked,
      () => (this.locked ? 'Cleared' : this.hold > 0 ? 'Hold ' + Math.ceil(this.hold) + 's' : this.count + '/3')
    );
    list.optional(
      'Crossfire · Turn a county shell against three vehicles.',
      { cash: 1800 },
      () => this.casualties >= 3
    );
    if (this.ottawa) list.optional('Sever the crossing · Drop a reinforcement pier.', { cash: 1200 }, () => this.cut);
  }

  target(key: Beacon): Target | undefined {
    const { w, column } = this;
    if (key === 'column' && !this.columnDown && column.front)
      return locate(column.front, this.canada ? 'Leopard' : 'Route car');
    if (key === 'tail') {
      const rear = column.units.find((e, i) => i > 0 && !e.lost);
      if (rear) return locate(rear.v, rear.role);
    }
    if (key === 'radio' && !this.silent && this.radio) return locate(this.radio, 'Roadrunner');
    if (key === 'grid') {
      const s = w.sites.find((s) => !s.power.broken);
      if (s) return fixture(s.power, (this.canada ? 'AA ' : 'Grid ') + s.number);
    }
    if (key === 'pier') {
      const p = this.piers.find((p) => !p.broken);
      if (p && !this.cut) return fixture(p, 'Bridge pier');
    }
    if (key === 'target') {
      const run = batteryRun(this.list, this.coordinated);
      if (run.length) return { ...run[0], label: run[0].label + (run.length > 1 ? ' ×' + run.length : '') };
    }
  }
  // A live targeting ping briefly exposes the channel even if every
  // relay is intact. Redirect that exact round, without spending a call.
  get intercept() {
    return this.rounds.find((r) => !r.ours && r.duration - r.age > 0.2);
  }
  get connected() {
    return !!this.intercept || this.silent || this.grid || this.cut || !!this.w.blackout;
  }
  private readyAt = 0;
  get reload() {
    return Math.max(0, this.readyAt - this.w.time);
  }
  redirect(key: Beacon, mark?: Point) {
    if (mark) {
      const { x, y } = mark,
        t = this.w.town,
        shot = this.intercept;
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < t.minX ||
        y < t.minY ||
        x > t.maxX ||
        y > t.maxY ||
        this.end ||
        (!this.battle && !this.connected) ||
        this.w.command?.base ||
        (key !== 'target' && !(key === 'column' && this.battle)) ||
        (key === 'target' && !shot && this.reload > 0)
      )
        return false;
      if (key === 'column') return this.battle!.markedPass(x, y);
      const z = t.network.grade ? heightAt(t.network.grade, x, y) : roadSurfaceAt(t.network, x, y, 0).elev;
      if (shot) {
        this.rounds.splice(this.rounds.indexOf(shot), 1);
        this.returned++;
      }
      this.rounds.push({ x, y, z, label: 'Battery', ours: true, age: 0, duration: 1.85 });
      this.readyAt = this.w.time + (shot ? 7 : 14);
      this.shots++;
      this.cue = 'alarm';
      return true;
    }
    if (this.battle) return this.battle.direct(key);
    const q = this.target(key);
    const inbound = this.intercept;
    if (!q || this.end || !this.connected || this.w.busy || (!this.charges && !inbound)) return false;
    this.shots++;
    this.path = undefined;
    if (inbound) {
      this.returned++;
      // Travel time restarts on a new trajectory. Remove the old vehicle
      // lock when the diversion is a static target.
      this.activeBeacon = Object.assign(inbound, { v: undefined }, q, { age: 0, duration: 2.15, ours: true });
    } else {
      this.charges--;
      const path = key === 'target' && this.coordinated ? batteryRun(this.list, true) : [q];
      if (path.length > 1) {
        this.path = path;
        this.salvos--;
      }
      for (let i = 0; i < path.length; i++) {
        this.activeBeacon = { ...path[i], age: 0, duration: 2.15 + 0.73 * i, ours: true };
        this.rounds.push(this.activeBeacon);
      }
    }
    this.w.watch = this.activeBeacon!.duration + 2.5;
    this.w.report(q.label + (inbound ? '  /  Returned fire' : ' marked  /  Clear the gold ring'), 'dispatch');
    return true;
  }
  private volley(q: Target, duration: number) {
    this.rounds.push({ ...q, duration, age: 0, ours: false });
    this.cue = 'alarm';
  }
  private impact(r: Round, d: Dozer, fx: ParticlePool, events: WorldEvent[]) {
    const hit = blast(this.w, r, r.ours ? 6.45 : 4.5, r.ours ? 490 : 225, d, fx, events);
    this.casualties += hit.vehicles;
    this.cue = 'boom';
    return hit.cash;
  }

  private obstacles(d: Dozer, dt: number, fx: ParticlePool) {
    if (!this.canada && !this.phase) return;
    const { w } = this;
    for (const g of this.gates) {
      if (g.paid) continue;
      const x = Math.cos(g.h),
        y = Math.sin(g.h);
      const near = (p: Point) =>
        Math.abs((p.x - g.x) * x + (p.y - g.y) * y) < 2.1 && Math.abs((p.x - g.x) * y - (p.y - g.y) * x) < 4;
      if (!g.broken && near(d) && !d.fall && Math.abs((d.elev ?? 0) - g.z) < 1.6) {
        if (d.bladeDown && Math.hypot(d.vx, d.vy) > 1.6) g.broken = true;
        else {
          const drag = Math.exp(-dt * (this.canada ? 13 : 7));
          d.vx *= drag;
          d.vy *= drag;
          d.track += dt * 4;
          if (this.gap <= 0) {
            w.report('Lower the blade to clear the barricade', 'alert');
            this.gap = 2;
          }
        }
      }
      if (!g.broken)
        for (const v of w.town.vehicles) {
          if (Math.abs(v.elev - g.z) < 1.5 && near(v) && Math.hypot(v.vx, v.vy) > 3.5) {
            if (w.carried(v) || v.skidding || v.status === 'wreck') g.broken = true;
            else {
              v.vx *= 0.93;
              v.vy *= 0.93;
            }
          }
        }
      if (g.broken) {
        g.paid = true;
        fx.radialDust(g.x, g.y, g.z + 0.5, 10);
        this.charges = Math.min(5, this.charges + 1);
        w.report('Barrier splintered  /  +1 diversion', 'clear');
      }
    }
  }

  private advanceFront(d: Dozer, dt: number) {
    const { w, column } = this,
      t = w.town,
      a = t.authority!;
    const was = this.count;
    const radio = this.radio;
    const hits = w.wildlife?.strikes ?? 0;
    if (
      !this.silent &&
      (!radio ||
        radio.status !== 'operational' ||
        !t.vehicles.includes(radio) ||
        w.line.link?.vehicle === radio ||
        w.carried(radio) ||
        a.level === 'offline' ||
        hits > this.priorHits ||
        w.detail?.turned ||
        w.detail?.beaten ||
        w.repossession ||
        w.intercepted)
    ) {
      this.silent = true;
      a.waveT += 10;
      w.report('Roadrunner silent  /  Escort scrambled', 'clear');
    }
    this.priorHits = hits;
    if (
      !this.cut &&
      (this.piers.some((p) => p.broken) || t.roadBridges?.some((b) => b.spans.some((s) => s.phase !== 'up')))
    ) {
      this.cut = true;
      a.waveT += 35;
      a.roadblocksLeft = 0;
      w.report('Crossing lost  /  Reinforcements cut', 'clear');
    }
    let power = 0,
      combos = 0;
    for (const s of w.sites) {
      if (s.power.broken) power++;
      if (s.dark && s.soaked && s.breaches) combos++;
    }
    const earned =
      combos +
      Number(w.repossession) +
      Number(!!w.detail?.turned) +
      Number(!!w.wildlife?.walls) +
      Math.floor((t.ottawaLocks?.cleared ?? 0) / 4);
    if (earned > this.serviced) {
      this.charges = Math.min(5, this.charges + earned - this.serviced);
      this.serviced = earned;
    }
    this.relays = power;
    // Physically severing a reinforcement link bypasses one upstream feeder.
    if (this.cut || a.level === 'offline') this.relays++;
    this.relays = Math.min(this.quota, this.relays);
    this.columnDown ||= !!column.broken || (!!column.front && !t.vehicles.includes(column.front));
    const progress = 1 - this.left / this.limit;
    const timetable = progress >= 0.75 ? 3 : progress >= 0.5 ? 2 : progress >= 0.25 ? 1 : 0;
    const phase = Math.max(timetable, this.count);
    if (phase > this.phase) {
      this.phase = phase;
      if (phase >= 1 && this.canada) {
        for (const g of this.gates)
          if (!g.broken) w.detail?.terrain.land({ ...g, move: 'ice', angle: g.h, width: 6, depth: 8 }, t);
      }
      if (this.count === was) w.report(this.beat, 'alert');
      this.cue = 'alarm';
    }
    if (this.count === 3 && !this.relieved) {
      this.relieved = true;
      this.hold = this.canada ? (this.cut ? 5 : 9) : 2.4;
      if (this.canada && !this.cut && a.level !== 'offline') {
        a.relief = 'arrived';
        a.waveT = 0;
        // The first vehicles arrive over the relief route even during a blackout.
        if (t.traffic) {
          orderUnit(t.traffic, 'guard-humvee');
          orderUnit(t.traffic, 'guard-troop-truck');
        }
      }
      w.watch = Math.min(w.watch, this.canada ? 1.14 : 2.4);
      w.report(this.canada ? 'Relief on the river  /  Dodge the red rings' : 'Executive order rescinded', 'alert');
    }
    if (this.hold > 0) {
      if (this.canada && (this.nextRelief -= dt) <= 0 && this.hold > 2.1) {
        this.nextRelief = 2.3;
        this.volley({ x: d.x, y: d.y, z: d.elev ?? 0, label: 'Relief' }, 2.05);
        const victim = t.vehicles.find(
          (v) => v.status === 'operational' && v.traffic?.role === 'police' && range(v, d) < 32
        );
        const q = victim
          ? locate(victim, 'Crossfire')
          : { ...offset(d, d.heading + 1.7, 7), z: d.elev ?? 0, label: 'Crossfire' };
        this.volley(q, 1.52);
        this.crossfire++;
      }
      this.hold = Math.max(0, this.hold - dt);
      if (!this.hold) {
        this.locked = true;
        a.relief = 'beaten';
        a.spotterUp = false;
        // Combine a utility breach with another faction or the recovery
        // line to earn a second rolling barrage. Each still costs a diversion.
        const combined = (w.cascade || w.breached > 0) && !!(w.wildlife?.strikes || w.repossession || w.detail?.turned);
        this.salvos = 1 + Number(combined) + Number(this.allied);
        this.charges = Math.min(5, this.charges + 1);
        if (t.traffic) {
          t.traffic.policeQueued = 0;
          t.traffic.ordered.length = 0;
        }
        w.report('Command cut  /  City battery online', 'clear');
      }
    }
    if (a.relief === 'pending') a.reliefT = this.left;
  }
  step(d: Dozer, dt: number, fx: ParticlePool, events: WorldEvent[]) {
    const { w } = this;
    let cash = 0;
    this.gap -= dt;
    this.obstacles(d, dt, fx);
    this.column.step(dt, this.phase, this.silent, this.relieved);
    const raid = w.command?.base;
    if (this.battle) cash += this.battle.step(d, dt, fx, events);
    else if (raid) {
      const a = w.town.authority!;
      this.phase = Math.max(this.phase, Math.min(3, Math.floor(4 * (1 - this.left / this.limit))), w.command!.alert);
      this.silent ||= a.level === 'offline' || !!w.wildlife?.strikes || !!w.repossession || !!w.detail?.turned;
      this.columnDown ||= !!this.column.broken;
      this.relays = Number(a.level === 'offline' || !!w.blackout);
      this.locked = w.command!.cleared;
      if (this.locked) {
        a.relief = 'beaten';
        a.spotterUp = false;
      } else a.reliefT = this.left;
    } else this.advanceFront(d, dt);
    if (
      !this.battle &&
      !this.locked &&
      !this.relieved &&
      !w.blackout &&
      !w.watch &&
      !this.grid &&
      (this.nextBattery -= dt) <= 0
    ) {
      this.nextBattery = this.phase === 3 ? 6.5 : this.phase > 0 ? 10 : 16;
      this.volley({ x: d.x + d.vx * 0.35, y: d.y + d.vy * 0.35, z: d.elev ?? 0, label: 'Battery' }, 2.75);
      w.report(raid ? 'Return fire  /  Signal exposed' : 'Incoming  /  Return fire', 'alert');
    }
    for (let i = this.rounds.length - 1; i >= 0; i--) {
      const r = this.rounds[i];
      const before = r.age;
      r.age += dt;
      if (r.v && before < r.duration - 0.14) {
        r.x = r.v.x;
        r.y = r.v.y;
        r.z = r.v.elev;
      }
      if (before < r.duration && r.age >= r.duration) cash += this.impact(r, d, fx, events);
      if (r.age > r.duration + 2.45) {
        if (this.activeBeacon === r) {
          this.activeBeacon = undefined;
          this.path = undefined;
        }
        this.rounds.splice(i, 1);
      }
    }
    if (this.phase === 3 && !this.locked && (this.nextRotor -= dt) <= 0) {
      this.nextRotor = 0.48 + this.left / this.limit;
      this.cue ??= 'rotor';
    }
    return cash;
  }
  close(won: boolean, d: Dozer) {
    this.end = {
      x: d.x,
      y: d.y,
      z: d.elev ?? 0,
      won,
      time: 0,
      north: !!this.battle,
      duration: won ? (this.battle ? 12.4 : 8.6) : 6.5,
    };
    this.w.watch = 0;
    if (!won && this.w.town.authority) this.w.town.authority.relief = 'arrived';
    this.w.line.release();
    this.rounds.length = 0;
    d.vx = d.vy = 0;
    this.nextRotor = 0;
  }
  /** Freeze the paid world at the exact verdict tick. Only the camera, rig,
   * and rescue motion advance. Debris in this shot cannot change a settlement. */
  ending(d: Dozer, dt: number) {
    const e = this.end!;
    const last = e.time,
      t = (e.time = Math.min(e.duration, e.time + dt));
    if (e.won) {
      const f = Math.max(0, t - 4.95);
      d.x = e.x - (e.north ? 0.95 : 1.85) * f * f;
      d.y = e.y - (e.north ? 5.5 : 1.85) * f * f;
      d.elev = e.z + Math.min(15, f * 5.2);
    }
    if ((this.nextRotor -= dt) <= 0) {
      this.nextRotor = 0.33;
      this.cue = 'rotor';
    }
    for (const beat of [1.1, 1.8, 2.36, 2.66, 3.1, 3.52, 4.1, 4.95]) {
      if (last < beat && t >= beat) this.cue = beat === 4.95 && e.won ? 'snap' : 'boom';
    }
    return t >= e.duration;
  }
  receipt() {
    if (this.battle) return this.battle.receipt();
    if (this.w.command?.base) return this.w.command.receipt();
    return (
      (this.rehearsal ? 'Rehearsal · No career credit' : 'Capitol siege') +
      ' · ' +
      this.count +
      '/3 defenses · ' +
      (this.returned ? this.returned + ' returned · ' : '') +
      this.shots +
      (this.shots === 1 ? ' diversion · ' : ' diversions · ') +
      this.casualties +
      (this.casualties === 1 ? ' vehicle caught' : ' vehicles caught') +
      (this.cut ? ' · Crossing cut' : '') +
      (this.locked ? ' · Command severed' : '')
    );
  }
}
