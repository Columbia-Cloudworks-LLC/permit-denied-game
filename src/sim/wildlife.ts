import type { CountyWorks } from '../game/countyWorks';
import { offset, range, centre, type Point } from '../game/worksSites';
import { clamp, wrapAngle } from '../game/math';
import type { VehicleState } from '../vehicle/types';
import { vehicleDefinition } from '../vehicle/definitions';
import { countVehicleHit } from '../vehicle/runtime';
import type { Prop, WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from '../fx/particles';
import { destroyProp } from './assets';
import { bearing, crossing, habitat, localHerds, species, ground, type Species, type Habitat } from './habitat';
import type { EncounterField } from './encounterField';

export type Flare = Point & { herd: number };
export type Cause = 'flare' | 'engine' | 'siren' | 'blade' | 'crash' | 'herd' | 'warden' | 'water';
type Trail = Point & { z: number; angle: number; life: number };
export type Beast = Point & {
  id: number;
  z: number;
  heading: number;
  stride: number;
  speed: number;
  lane: number;
  delay: number;
  passed: boolean;
  goal: Point;
  home: Point & { z: number };
  hop?: Point;
  strideLeft: number;
};
export type StampedeBlow = Point & {
  z: number;
  time: number;
  heading: number;
  id: number;
  push: number;
  wreck: boolean;
};
type Drive = {
  cause: Cause;
  origin: Point;
  target: Point;
  angle: number;
  source: Point;
  warning: number;
  age: number;
  duration: number;
  hit: Map<VehicleState, number>;
  // Snapshot the impact before the struck vehicle starts spinning.
  // Visuals read these records, while hit remains the collision ledger.
  blows: StampedeBlow[];
  driver: boolean;
};
const live = (v: VehicleState) => !v.layer && !v.rail && !v.afloat && v.dropSpeed === undefined;
const atLevel = (d: Dozer, z: number) => !d.deckId && !d.fall && Math.abs((d.elev ?? 0) - z) < 1.25;
const unit = (v: VehicleState) => v.traffic?.role === 'police' && v.status === 'operational';
const title = (g: Herd) => species[g.kind].name;
const bull = (k: Species) => k === 'bison' || k === 'moose' || k === 'boar' || k === 'gator';
export const byDriver = (c: Cause) => c === 'flare' || c === 'blade' || c === 'engine' || c === 'water';

export class Herd {
  readonly animals: Beast[] = [];
  drive?: Drive;
  rest = 0;
  returning = false;
  shield = 0;
  readonly tracks: Trail[] = [];
  readonly center = { x: 0, y: 0, z: 0 };
  get leader() {
    return this.animals[0];
  }
  get state() {
    return this.drive
      ? this.drive.age < 0
        ? this.drive.cause === 'warden'
          ? 'Hazed'
          : 'Alert'
        : 'Running'
      : this.shield
        ? 'Braced'
        : this.rest
          ? 'Settling'
          : this.kind === 'gator'
            ? 'Lurking'
            : 'Grazing';
  }
  constructor(
    readonly kind: Species,
    readonly field: EncounterField,
    readonly anchor: Point,
    places: ReturnType<typeof ground>[],
    angle: number
  ) {
    for (const [id, p] of places.entries()) {
      const h =
        angle +
        (kind === 'muskox'
          ? ((p.x - places[0].x) * Math.sin(angle) - (p.y - places[0].y) * Math.cos(angle)) * 0.11
          : Math.sin(id * 12.1) * 0.8);
      this.animals.push({
        ...p,
        id,
        heading: h,
        stride: id * 1.57,
        speed: 0,
        lane: 0,
        delay: 0,
        goal: p,
        home: p,
        passed: false,
        strideLeft: 0,
      });
    }
    this.locate();
  }
  locate() {
    let x = 0,
      y = 0,
      z = 0;
    for (const p of this.animals) {
      x += p.x;
      y += p.y;
      z += p.z;
    }
    const n = this.animals.length;
    Object.assign(this.center, { x: x / n, y: y / n, z: z / n });
  }
  point(q: Point) {
    const i = this.field.cell(q.x, q.y);
    return this.field.reachable(i);
  }
}

export class Wildlife {
  readonly herds: Herd[] = [];
  readonly map: Habitat;
  private nearby: Prop[] = [];
  flares: number;
  launches = 0;
  runs = 0;
  strikes = 0;
  wrecks = 0;
  flattened = 0;
  walls = 0;
  crossfire = 0;
  saves = 0;
  turns = 0;
  private watchUntil = 0;
  watched?: Herd;
  private scan = 0;
  private hoof = 0;
  private hazing = 0;
  private driverSafe = 0;
  private salvage = 0;
  sound?: 'break' | 'hooves' | 'flare' | 'hiss';
  constructor(
    readonly works: CountyWorks,
    readonly region: string,
    challenge: boolean
  ) {
    this.flares = challenge ? 3 : 12;
    const t = works.town;
    this.map = habitat(t);
    const initial = works.detail?.standby ?? { x: t.spawnX, y: t.spawnY };
    const sites = works.sites;
    const types = localHerds(region);
    const add = (at: Point, kind: Species) => {
      const plot = crossing(t, this.map, at, kind, this.herds[0]?.center);
      if (plot) this.herds.push(new Herd(kind, plot.field, plot.anchor, plot.places, plot.angle));
    };
    add(initial, types[0]);
    const second = sites.find((s) => range(initial, s) > 35) ?? sites.at(-1);
    if (second) add(second, types[1]);
  }
  get watching() {
    return this.works.time < this.watchUntil ? this.watched : undefined;
  }
  get wardens() {
    const a = this.works.detail;
    return !!(this.launches && a?.lead && !a.down && !a.disabled && !this.works.blackout && a.rank >= 2);
  }
  patrol(g: Herd) {
    const a = this.works.detail;
    const first = a?.lead ?? a?.standby;
    if (first && live(first) && first.status === 'operational' && g.point(first)) return first;
    let best: VehicleState | undefined;
    for (const v of this.works.town.vehicles)
      if (unit(v) && live(v) && g.point(v) && (!best || range(v, g.center) < range(best, g.center))) best = v;
    return best;
  }
  fixture(g: Herd) {
    const sites = this.works.sites;
    const options = sites.flatMap((s) => (s.water.broken ? [] : [centre(s.water)])).filter((q) => g.point(q));
    return options.sort((a, b) => range(g.center, a) - range(g.center, b))[0];
  }
  can(g: Herd, q: Point) {
    return Number.isFinite(q.x) && Number.isFinite(q.y) && range(g.center, q) > 2.2 && g.point(q);
  }
  launch(o: Flare) {
    const g = this.herds[o.herd],
      w = this.works;
    if (!g || !Number.isInteger(o.herd) || !this.flares || !this.can(g, o)) return false;
    const prior = g.drive,
      pivot = prior && prior.age >= 0;
    if (w.busy && (!pivot || this.watching !== g)) return false;
    if (!this.break(g, 'flare', o)) return false;
    this.flares--;
    this.launches++;
    if (pivot) this.turns++;
    if (prior?.cause === 'warden') this.saves++;
    w.detail?.wildAlert(this.launches);
    this.hazing = w.time + 9;
    this.watched = g;
    this.watchUntil = w.time + Math.min(6.8, g.drive!.duration + g.drive!.warning - 0.3);
    w.watch = this.watchUntil - w.time;
    return true;
  }

  private break(g: Herd, cause: Cause, aim: Point, source?: Point) {
    const origin = { ...g.center },
      angle = bearing(origin, aim);
    const f = g.field;
    f.route(this.works.town, aim.x, aim.y);
    if (f.target < 0) return false;
    const target = ground(f, f.target);
    const pivot = cause === 'flare' && g.drive && g.drive.age >= 0;
    const warning = pivot
      ? 0.68
      : cause === 'flare'
        ? 1.45
        : cause === 'warden'
          ? 2.6
          : cause === 'siren'
            ? 1.28
            : cause === 'blade'
              ? 0.45
              : 0.85;
    const info = species[g.kind];
    const duration = Math.min(8, range(origin, target) / info.speed + 2.55);
    g.drive = {
      origin,
      target,
      source: source ?? offset(origin, angle, -4),
      angle,
      age: -warning,
      warning,
      duration,
      cause,
      hit: new Map(),
      blows: [],
      driver: false,
    };
    g.rest = 0;
    g.returning = false;
    g.shield = 0;
    const rank = g.animals.slice().sort((a, b) => (a.y - b.y) * Math.cos(angle) - (a.x - b.x) * Math.sin(angle));
    const width = g.kind === 'caribou' ? 10 : g.kind === 'deer' ? 8 : g.kind === 'boar' ? 4 : 6;
    for (const [i, p] of rank.entries()) {
      p.lane = p.id === 0 ? 0 : ((i + 0.5) / rank.length - 0.5) * width;
      p.delay = p.id === 0 ? 0 : (i % 4) * 0.083 + 0.07 + (p.id % 3) * 0.072;
      p.goal = offset(target, angle + Math.PI / 2, p.lane);
      if (!g.point(p.goal)) p.goal = target;
      p.speed = 0;
      p.hop = undefined;
      p.passed = false;
    }
    if (!pivot) this.runs++;
    if (cause === 'flare' || cause === 'warden' || cause === 'blade' || cause === 'engine' || cause === 'siren') {
      this.works.report(
        cause === 'warden'
          ? 'Warden horn  •  Press H to redirect ' + title(g).toLowerCase()
          : cause === 'flare'
            ? title(g) + (pivot ? '  •  Turning back' : '  •  Flare inbound')
            : title(g) + ' breaking  •  Lower the blade',
        cause === 'flare' ? 'dispatch' : 'alert'
      );
      this.sound = g.kind === 'gator' ? 'hiss' : 'break';
    }
    return true;
  }
  private alarm(g: Herd, cause: Cause, at: Point, charge = false) {
    const a = bearing(g.center, at) + (charge ? 0 : Math.PI);
    this.break(g, cause, charge ? at : offset(g.center, a, 18), { x: at.x, y: at.y });
  }
  private listen(g: Herd, d: Dozer, events: WorldEvent[], scan: boolean) {
    const w = this.works,
      close = range(g.center, d),
      near = atLevel(d, g.center.z);
    if (near && d.bladeLanded && close < 12) {
      this.alarm(g, 'blade', d);
      return;
    }
    for (const j of w.jets)
      if (j.age < 0.18 && range(j, g.center) < (g.kind === 'gator' ? 21 : 13) && Math.abs(j.z - g.center.z) < 1.5) {
        // A pressure surge drives hoofed animals away but draws the gators
        // out through the drains. The water main itself is a usable lure.
        this.alarm(g, 'water', j, g.kind === 'gator');
        return;
      }
    for (const e of events) {
      if (
        (e.kind === 'blast' || e.kind === 'fireball' || e.kind === 'collapse' || (e.kind === 'crush' && e.mag > 1.3)) &&
        range(e, g.center) < (e.kind === 'crush' ? 9 : 16)
      ) {
        this.alarm(g, 'crash', e);
        return;
      }
    }
    if (!scan) return;
    for (const other of this.herds)
      if (other !== g && other.drive && other.drive.age > 0 && range(other.center, g.center) < 9) {
        this.alarm(g, 'herd', other.center);
        return;
      }
    const a = w.detail;
    if (
      this.wardens &&
      this.hazing <= w.time &&
      a?.lead &&
      g.point(d) &&
      near &&
      close < 26 &&
      close > 5 &&
      range(a.lead, g.center) < 23 &&
      !w.busy
    ) {
      this.hazing = w.time + 23;
      this.alarm(g, 'warden', d, true);
      return;
    }
    const speed = Math.hypot(d.vx, d.vy);
    if (near && g.kind === 'gator' && g.animals.some((p) => range(p, d) < 5.6)) {
      this.alarm(g, 'engine', d, true);
      return;
    }
    if (near && close < (g.kind === 'gator' ? 6 : 8) && speed > 1.2) {
      if (g.kind === 'muskox' && speed < 4) {
        g.shield = 1;
        return;
      }
      this.alarm(g, 'engine', d, bull(g.kind));
      return;
    }
    for (const v of w.town.vehicles) {
      if (
        Math.abs(v.x - g.center.x) > 10 ||
        !live(v) ||
        Math.abs(v.elev - g.center.z) > 1.2 ||
        Math.hypot(v.vx, v.vy) < 3
      )
        continue;
      const police = unit(v) || !!w.siege?.column.member(v);
      if (range(v, g.center) < (police ? 9 : 4.6)) {
        this.alarm(g, police ? 'siren' : 'crash', v, bull(g.kind) || g.kind === 'muskox');
        return;
      }
    }
  }

  // Each animal keeps its lane until it passes the mark. A blocked runner uses
  // the shared flood field to find a way around, then spreads back out.
  private move(g: Herd, p: Beast, run: Drive, dt: number) {
    const f = g.field,
      info = species[g.kind];
    const at = f.cell(p.x, p.y);
    let dest = p.hop ?? p.goal;
    if (p.hop && range(p, p.hop) < 0.23) {
      p.hop = undefined;
      dest = p.goal;
    }
    if (
      !p.passed &&
      ((p.x - run.target.x) * Math.cos(run.angle) + (p.y - run.target.y) * Math.sin(run.angle) > 0 ||
        range(p, p.goal) < 0.55)
    ) {
      p.passed = true;
      p.goal = dest = offset(p.goal, run.angle + p.lane * 0.032, g.kind === 'gator' ? 5 : 13);
    }
    const a = bearing(p, dest);
    p.heading += clamp(wrapAngle(a - p.heading), -dt * 11, dt * 11);
    const elapsed = run.age - p.delay;
    if (elapsed <= 0) return;
    const pace = info.speed * (1 - (p.id % 4) * 0.042);
    p.speed = Math.min(p.speed + dt * 20, pace, Math.max(0, run.duration - run.age) * 10);
    const gap = range(p, dest);
    const dist = Math.min(gap, dt * p.speed);
    let q = offset(p, a, dist);
    let cell = f.cell(q.x, q.y);
    const free = (q: Point, i: number) =>
      f.canStep(at, i) && f.canStep(at, f.cell(q.x, p.y)) && f.canStep(at, f.cell(p.x, q.y));
    if (!free(q, cell) || dist < 0.001) {
      if (!p.passed) {
        const next = f.next(at);
        if (next !== at) {
          p.hop = ground(f, next);
          q = offset(p, bearing(p, p.hop), dist);
          cell = f.cell(q.x, q.y);
        }
      }
      if (!free(q, cell) || dist < 0.001) {
        p.speed = 0;
        return;
      }
    }
    p.x = q.x;
    p.y = q.y;
    p.z = f.height(cell);
    p.stride += dist * (g.kind === 'gator' ? 3 : 1.65);
    p.strideLeft -= dist;
    if (p.strideLeft <= 0) {
      p.strideLeft = 2.2;
      if (g.tracks.length < 70) g.tracks.push({ x: p.x, y: p.y, z: p.z, angle: p.heading, life: 1.3 });
    }
  }
  // After a crossing, re-form the original line at walking pace. The field
  // provides a shared detour through narrow alleys. No teleport on a reset.
  private regroup(g: Herd, dt: number) {
    const f = g.field;
    let walking = false;
    for (const p of g.animals) {
      p.speed = 0;
      if (range(p, p.home) < 0.12) continue;
      const at = f.cell(p.x, p.y);
      if (p.hop && range(p, p.hop) < 0.11) p.hop = undefined;
      const toward = p.hop ?? p.home;
      let a = bearing(p, toward);
      const step = dt * (1.35 + (p.id % 3) * 0.24);
      let q = offset(p, a, step),
        next = f.cell(q.x, q.y);
      const legal = () => f.canStep(at, next) && f.canStep(at, f.cell(q.x, p.y)) && f.canStep(at, f.cell(p.x, q.y));
      if (!legal()) {
        const hop = f.next(at);
        if (hop === at) continue;
        p.hop = ground(f, hop);
        a = bearing(p, p.hop);
        q = offset(p, a, step);
        next = f.cell(q.x, q.y);
        if (!legal()) continue;
      }
      if (this.works.town.vehicles.some((v) => Math.abs(v.x - q.x) < 1.3 && live(v) && range(v, q) < 1.3)) continue;
      p.heading += clamp(wrapAngle(a - p.heading), -dt * 6, dt * 6);
      p.x = q.x;
      p.y = q.y;
      p.z = f.height(next);
      p.speed = step / dt;
      p.stride += step * 3.1;
      walking = true;
    }
    g.returning = walking;
    g.locate();
  }
  private driver(g: Herd, p: Beast, d: Dozer, run?: Drive) {
    if (!atLevel(d, p.z) || range(p, d) > 2.05 || run?.driver) return;
    const x = p.x - d.x,
      y = p.y - d.y;
    const f = x * Math.cos(d.heading) + y * Math.sin(d.heading);
    const side = y * Math.cos(d.heading) - x * Math.sin(d.heading);
    if (f < -1.55 || Math.abs(side) > 1.36) return;
    const slow = Math.hypot(d.vx, d.vy) < 4;
    if (!run && g.kind === 'muskox' && slow) {
      if (!g.shield) this.works.report('Horns locked  •  Back away or use a flare', 'alert');
      g.shield = 1.15;
      const a = bearing(d, p),
        dx = Math.cos(a),
        dy = Math.sin(a);
      const v = Math.max(0, d.vx * dx + d.vy * dy);
      d.vx -= v * dx;
      d.vy -= v * dy;
      return;
    }
    if (!run) {
      this.alarm(g, 'engine', d, bull(g.kind));
      run = g.drive;
    }
    if (!run) return;
    run.driver = true;
    if (this.driverSafe > 0) return;
    this.driverSafe = 0.9;
    const k = g.kind;
    if (d.bladeDown && f > 0) {
      d.vx *= 0.75;
      d.vy *= 0.75;
      this.works.report('Blade held  •  Herd deflected', 'clear');
      return;
    }
    const heat = k === 'moose' ? 15 : k === 'gator' ? 0 : k === 'bison' ? 11 : 6;
    const track = k === 'moose' ? 10 : k === 'gator' ? 22 : k === 'boar' ? 15 : 8;
    d.heat = Math.min(100, d.heat + heat);
    d.track = Math.min(100, d.track + track);
    const kick = species[k].force * 0.35;
    d.vx = d.vx * 0.55 - kick * x;
    d.vy = d.vy * 0.55 - kick * y;
    if (k === 'gator') {
      d.vx *= 0.15;
      d.vy *= 0.15;
    }
    this.works.report(title(g) + '  •  +' + track + ' track' + (heat ? '  /  +' + heat + ' heat' : ''), 'alert');
  }
  private impact(g: Herd, p: Beast, run: Drive, fx: ParticlePool, events: WorldEvent[]) {
    const w = this.works,
      k = g.kind;
    const dx = Math.cos(p.heading),
      dy = Math.sin(p.heading);
    const x = p.x + dx * 0.6,
      y = p.y + dy * 0.6;
    for (const b of this.map.brush.query(x - 0.7, y - 0.7, 1.4, 1.4, this.nearby)) {
      if (
        b.broken ||
        Math.abs(b.elev - p.z) > 1.25 ||
        x < b.x - 0.65 ||
        x > b.x + b.w + 0.65 ||
        y < b.y - 0.65 ||
        y > b.y + b.d + 0.65
      )
        continue;
      this.flattened++;
      this.salvage += destroyProp(w.town, b, fx, events, x - dx, y - dy);
    }
    w.detail?.terrain.trample(p, p.z);
    for (const v of w.town.vehicles) {
      if (!live(v) || v.bladeHold || Math.abs(v.elev - p.z) > 1.3 || Math.abs(v.x - x) > 8 || Math.abs(v.y - y) > 8)
        continue;
      const prev = run.hit.get(v);
      if (prev !== undefined && (run.age - prev < 0.27 || v.status === 'wreck')) continue;
      const spec = vehicleDefinition(v.definitionId);
      const c = Math.cos(v.heading),
        s = Math.sin(v.heading),
        u = x - v.x,
        t = y - v.y;
      const normal = t * c - u * s,
        along = u * c + t * s;
      if (Math.abs(normal) > spec.width * v.scale * 0.5 + 0.45 || Math.abs(along) > spec.length * v.scale * 0.5 + 0.45)
        continue;
      const first = prev === undefined;
      run.hit.set(v, run.age);
      const shove = species[k].force * clamp(2.6 / spec.mass, 0.27, 1.25) * (first ? 1 : 0.68);
      const push = Math.max(0, Math.min(shove, 17 - v.vx * dx - v.vy * dy));
      const police = unit(v) || !!w.siege?.column.member(v);
      const credit = byDriver(run.cause);
      if (first && police) {
        if (credit) this.strikes++;
        else this.crossfire++;
        w.detail?.stampede(v, credit);
        w.report(
          title(g) +
            '  •  ' +
            (credit ? 'Patrol hit' : 'Friendly fire') +
            (this.strikes === 1 && credit && w.allowance <= 3 ? '  /  +$850' : ''),
          'clear'
        );
      }
      const singleHit = spec.mass > 4.5 || (k === 'deer' && spec.mass >= 3.5) || k === 'gator';
      if (!singleHit || first) {
        if (countVehicleHit(v) && police) this.wrecks++;
      }
      v.vx += dx * push;
      v.vy += dy * push;
      v.omega = clamp(v.omega + (normal > 0 ? 1 : -1) * (k === 'gator' ? 3.5 : shove * 0.18), -4, 4);
      w.toss(v, credit);
      run.blows.push({ x, y, z: p.z, time: run.age, heading: p.heading, id: p.id, push, wreck: v.status === 'wreck' });
      fx.sparks(x, y, 0.75, dx, dy, 1.6);
      events.push({ kind: 'crush', x, y, z: p.z + 0.5, mag: 1.25, dirX: dx, dirY: dy, material: 'metal' });
    }
  }
  step(d: Dozer, dt: number, fx: ParticlePool, events: WorldEvent[]) {
    this.driverSafe = Math.max(0, this.driverSafe - dt);
    this.hoof -= dt;
    const scan = (this.scan -= dt) <= 0;
    if (scan) this.scan = 0.15;
    this.salvage = 0;
    for (const g of this.herds) {
      g.shield = Math.max(0, g.shield - dt);
      g.rest = Math.max(0, g.rest - dt);
      for (let i = g.tracks.length - 1; i >= 0; i--) if ((g.tracks[i].life -= dt) <= 0) g.tracks.splice(i, 1);
      if (!g.drive && !g.rest) this.listen(g, d, events, scan);
      const run = g.drive;
      if (!run) {
        if (g.returning && !g.shield) this.regroup(g, dt);
        if (!g.rest && range(d, g.center) < 12) for (const p of g.animals) this.driver(g, p, d, g.drive);
        continue;
      }
      const close = range(d, g.center) < 30 || this.watching === g;
      if ((run.age += dt) >= run.duration) {
        for (const p of g.animals) {
          p.speed = 0;
          p.hop = undefined;
        }
        g.returning = true;
        g.field.route(this.works.town, g.leader.home.x, g.leader.home.y);
        g.rest = 5;
        g.drive = undefined;
        continue;
      }
      if (run.age >= 0 && run.age < dt && close) {
        if (run.cause === 'flare') this.works.report(title(g) + '  •  ' + g.animals.length + ' crossing', 'dispatch');
        this.sound = run.cause === 'flare' ? 'flare' : g.kind === 'gator' ? 'hiss' : 'break';
        fx.radialDust(run.source.x, run.source.y, 0.84, 9);
      }
      for (const p of g.animals) {
        this.move(g, p, run, dt);
        this.driver(g, p, d, run);
        if (p.speed > 2.3) this.impact(g, p, run, fx, events);
      }
      g.locate();
      if (close && this.hoof <= 0 && g.animals.some((p) => p.speed > 2)) {
        this.hoof = 0.13 + 0.044 * Math.sin(run.age * 10);
        this.sound = g.kind === 'gator' ? 'hiss' : 'hooves';
        fx.radialDust(g.leader.x, g.leader.y, 0.36, 3);
      }
    }
    return this.salvage;
  }
}
