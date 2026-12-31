import type { CountyWorks } from '../game/countyWorks';
import type { MapObjectives } from '../game/objectives';
import type { ParticlePool } from '../fx/particles';
import type { Dozer } from '../vehicle/dozer';
import type { Building, WorldEvent } from '../structure/types';
import { cellPresent } from '../structure/types';
import { demolitionStatus } from '../game/campaignRun';
import { offset, range, centre, type Point } from '../game/worksSites';
import { NorthernRaid } from './northernRaid';
import {
  advanceForce,
  overwatch,
  canadianImpacts,
  groundLevel,
  slingPoint,
  type Escort,
  type Sling,
} from './jointSupport';
import { canadian, canadaPowers, powers, service, type Operation, type OrderKind } from '../game/raidPlan';
import { blast } from './blast';
import { SortieClock } from './sortieClock';
import { orderUnit } from '../vehicle/traffic';

export interface FireOrder extends Point {
  kind: OrderKind;
  angle: number;
  winch?: boolean;
  /** HUD tap orders have separate timers. Older replay files spend order points. */
  live?: boolean;
  follow?: boolean;
  partner?: Pick<FireOrder, 'x' | 'y' | 'angle' | 'kind'>;
}
export type Aim = Point & { name: string; kind?: string };
export type Burst = Point & { z: number; tick: number; radius: number; power: number };
export interface Sortie extends FireOrder {
  z: number;
  age: number;
  end: number;
  bursts: Burst[];
  stolen: boolean;
  interrupted: boolean;
  onFoot?: boolean;
  sling?: Sling;
}
export const cost = (kind: OrderKind) =>
  kind === 'aurora' ? 3 : kind === 'stealth' || kind === 'hornet' ? 2 : kind === 'veto' || kind === 'hook' ? 0 : 1;
const names: Record<string, string> = {
  radar: 'Scramble radar',
  hangar: 'Demolish',
  tower: 'Cut command',
  vault: 'Breach bunker',
  depot: 'Cut supplies',
};

export function raidObjectives(t: CountyWorks['town'], list: MapObjectives, op: Operation) {
  for (const [i, lot] of op.sites.entries()) {
    const b = t.buildings[i];
    list.operation(
      lot.label,
      names[lot.kind] + ' · ' + lot.label,
      () => {
        const state = demolitionStatus([b]);
        return {
          done: state.ready,
          detail: state.ready ? 'Down' : state.progress === 1 ? 'Settling' : Math.floor(state.progress * 100) + '%',
        };
      },
      b
    );
  }
  if (op.id > 4)
    list.operation(
      'Last signature',
      'Stop the marked Canadian vehicles with a recovery line, the blade or a field order.',
      () => {
        const post = t.countyWorks?.command?.post;
        return { done: !!post?.clear, detail: post?.counter ?? 'Stand by' };
      }
    );
  list.operation(
    'Raise the flag',
    'Lower the blade inside the striped transfer circle and hold until the flag rises.',
    () => {
      const unit = t.countyWorks?.command;
      return { done: !!unit?.captured, detail: unit?.cleared ? Math.floor(unit.flag * 100) + '%' : 'Locked' };
    }
  );
  list.optional(
    'Lights out · Knock down both gate towers for a blackout and an order.',
    { cash: 900 },
    () => !!t.countyWorks?.command?.gateDark
  );
  list.optional('Clean audit · Secure the post with the archives intact.', { cash: 2800 }, () => {
    const unit = t.countyWorks?.command;
    return !!unit?.captured && unit.safe;
  });
  list.optional(
    op.id > 4
      ? 'Joint operation · Use a linked order, a patrol hit, a herd or a Public Works breach.'
      : 'Joint operation · Use wildlife, a recovery line or a Public Works breach.',
    { cash: 1700 },
    () => !!t.countyWorks?.command?.joint
  );
}

/** Fixed-step times keep live fire and old recorded orders deterministic. */
export const recharge: Record<OrderKind, number> = {
  marine: 8,
  strafe: 11,
  stealth: 17,
  veto: 34,
  ice: 7,
  leopard: 14,
  hornet: 16,
  hook: 32,
  aurora: 52,
};

export class Command {
  private readonly sortieClock = new SortieClock();
  private readonly clocks = new Map<OrderKind, number>();
  private readonly airborne: Sortie[] = [];
  remaining(k: OrderKind) {
    return Math.max(0, (this.clocks.get(k) ?? 0) - this.w.time);
  }
  resupply(n: number) {
    for (const [k, t] of this.clocks) this.clocks.set(k, t - n);
  }
  liveBlock(k: OrderKind) {
    if (this.w.siege?.end || this.captured || this.winching) return 'closed';
    if (!this.authorized(k)) return 'locked';
    if (this.remaining(k) > 0.00001) return 'cooling';
    if (this.battle && !this.battle.arrival && ['strafe', 'stealth', 'hook', 'hornet', 'aurora'].includes(k))
      return 'AA';
    if (this.jammed && (k === 'strafe' || k === 'hornet' || k === 'aurora')) return 'radar';
    return '';
  }
  private commitLive(o: FireOrder, stolen: boolean) {
    const prior = this.active;
    if (prior) this.airborne.push(prior);
    if (this.partner) this.airborne.push(this.partner);
    this.partner = undefined;
    const launch = (q: FireOrder, first: boolean) => {
      const flight = this.plan(q, first && stolen);
      flight.live = true;
      this.clocks.set(
        q.kind,
        this.w.time + recharge[q.kind] * (o.partner?.kind ? 0.8 : 1) * (first && stolen ? 0.8 : 1)
      );
      return flight;
    };
    this.active = launch(o, true);
    if (o.partner) {
      this.linked++;
      const wing = (this.partner = launch(o.partner, false));
      wing.age = -(this.active.bursts[0].tick + 9);
      this.active.end = Math.max(this.active.end, wing.end - wing.age);
    }
  }

  active?: Sortie;
  partner?: Sortie;
  readonly post?: NorthernRaid;
  readonly escorts: Escort[] = [];
  linked = 0;
  lifted = false;
  aurora = false;
  get hold() {
    return this.holdFire > 0;
  }
  get flights() {
    const pair = this.active ? (this.partner ? [this.active, this.partner] : [this.active]) : [];
    return this.airborne.length ? this.airborne.concat(pair) : pair;
  }
  get feed() {
    return this.partner && this.partner.age >= 32 ? this.partner : this.active;
  }
  get combined() {
    return this.rank > 0 && this.canada > 0;
  }
  get full() {
    return this.rank === 5 && this.canada === 5;
  }
  get strength() {
    return this.post ? this.score + this.post.down : this.score;
  }
  get targets() {
    return this.lots.length + (this.post?.total ?? 0);
  }
  readonly lots: Building[];
  readonly towers: import('../structure/types').Prop[];
  gateDark = false;
  readonly pad: Point;
  charges: number;
  hits = 0;
  stolen = 0;
  orders = 0;
  vetoed = false;
  flag = 0;
  winching = false;
  alert = 0;
  private rewarded = 0;
  private last?: OrderKind;
  private holdFire = 0;
  private recycled = 0;
  private ordersByType = new Set<OrderKind>();
  private handover = false;
  constructor(
    readonly w: CountyWorks,
    readonly list: MapObjectives | undefined,
    readonly rank: number,
    readonly base?: Operation,
    readonly practice = false,
    readonly canada = 0
  ) {
    this.towers = base ? w.town.props.filter((p) => p.raidTower) : [];
    this.lots = base ? w.town.buildings.slice(0, base.sites.length) : [];
    this.pad = { x: base?.pad[0] ?? w.town.spawnX, y: base?.pad[1] ?? w.town.spawnY };
    this.charges = Math.min(
      9,
      (base ? [3, 3, 5, 7, 6, 7, 8, 9][base.id - 1] : 2) +
        Number(rank >= 5) +
        Number(canada >= 5) +
        (this.combined ? 2 : 0)
    );
    if (base && base.id > 4) this.post = new NorthernRaid(this, base);
    if (base && this.jammed) w.report(this.canada ? 'Radar live  ·  Icebreaker' : 'Radar live  ·  Marines', 'dispatch');
  }
  get battle() {
    return this.w.siege?.battle;
  }
  get cleared() {
    if (this.battle) return this.battle.cleared;
    if (!this.base || (this.post && !this.post.clear)) return false;
    for (let i = 0; i < this.lots.length; i++) if (!this.list!.required[i].done) return false;
    return true;
  }
  get captured() {
    return this.flag >= 1;
  }
  get safe() {
    return !this.base || this.w.town.buildings[this.lots.length].cells.every((c) => cellPresent(c) && c.hp >= c.maxHp);
  }
  get joint() {
    return !!(
      this.linked ||
      this.w.breached ||
      this.w.repossession ||
      this.w.wildlife?.strikes ||
      this.w.detail?.turned
    );
  }
  get medal() {
    return this.captured ? 1 + Number(this.safe) + Number(this.joint) : 0;
  }
  get score() {
    return this.lots.reduce((n, _, i) => n + Number(this.list!.required[i].done), 0);
  }
  get jammed() {
    return (
      this.base?.sites[0].kind === 'radar' && !this.list?.required[0].done && !this.w.blackout && this.holdFire <= 0
    );
  }
  get incoming() {
    return this.w.siege?.intercept;
  }
  get canVeto() {
    return this.rank >= 4 && !this.vetoed;
  }
  get extraction() {
    return this.cleared && !this.captured;
  }
  get transferReady() {
    if (this.battle) return this.battle.cleared;
    if (!this.base) return false;
    if (this.cleared) return true;
    if (this.post) return false;
    for (const b of this.lots) if (!b.retired && b.cells.some(cellPresent)) return false;
    return true;
  }
  get hint() {
    if (this.extraction && this.battle) return this.battle.hint + '  ' + Math.round(this.flag * 100) + '%';
    if (this.extraction)
      return (
        (this.winching ? 'Winch active · Hold blade' : 'Winch to flag · Hold blade') +
        '  ' +
        Math.round(this.flag * 100) +
        '%'
      );
    if (this.battle && !this.incoming) return this.battle.hint;
    if (this.incoming) return 'Intercept ready';
    if (this.jammed) return this.canada ? 'Radar live  /  Send Icebreaker' : 'Radar live  /  Marines or cut power';
    if (this.post && this.score === this.lots.length && !this.post.clear)
      return 'Target · ' + (this.post.aims()[0]?.name ?? this.post.counter);
    return this.list?.next?.short ?? 'Field command';
  }
  // Priority pins are conveniences. A free map point and a rotated line can be
  // anywhere inside the actual playable bounds. The saved action carries both.
  aims(d: Point): Aim[] {
    const pins: Aim[] = this.battle?.aims() ?? [];
    if (this.base) {
      this.base.sites.forEach((s, i) => {
        if (!this.list!.required[i].done && this.lots[i].cells.some(cellPresent)) pins.push({ ...s, name: s.label });
      });
      if (this.post) pins.push(...this.post.aims());
      const wing = pins.filter((q) => q.kind === 'hangar');
      if (this.base.id === 7 && wing.length > 1) {
        const center = this.base.sites[2];
        pins.splice(pins.indexOf(wing[0]), 0, {
          x: center.x,
          y: center.y,
          name: 'Crossing ×' + wing.length,
          kind: 'hangar',
        });
      } else if (wing.length > 1)
        pins.splice(pins.indexOf(wing[0]), 0, {
          x: (wing[0].x + wing[wing.length - 1].x) / 2,
          y: wing[0].y,
          name: 'Flight line ×' + wing.length,
          kind: 'hangar',
        });
    } else if (this.list) {
      for (const task of this.list.required) {
        if (task.done) continue;
        const b = task.parts?.find((p) => !p.done)?.building ?? task.target;
        if (b && !b.retired) pins.push({ ...centre(b), name: task.short });
      }
    }
    for (const [i, tower] of this.towers.entries())
      if (!tower.broken) pins.push({ ...centre(tower), name: (i ? 'East' : 'West') + ' searchlight' });
    const w = this.w;
    const candidates = [w.siege?.column.front, w.detail?.lead, w.detail?.standby];
    candidates.forEach((v, i) => {
      if (v && v.status === 'operational') pins.push({ x: v.x, y: v.y, name: ['Lead armor', 'Patrol', 'Radio'][i] });
    });
    const hq = w.town.authority?.hq;
    if (hq && !hq.retired && hq.cells.some(cellPresent) && !pins.some((a) => range(a, centre(hq)) < 1))
      pins.push({ ...centre(hq), name: 'Command HQ' });
    for (const s of w.sites) if (!s.power.broken) pins.push({ ...centre(s.power), name: 'Power ' + s.number });
    pins.push({ ...offset(d, (d as Dozer).heading ?? 0, 10), name: 'Ahead of blade' });
    return pins;
  }
  suggestion(pin: Aim): OrderKind {
    if (this.battle && !this.battle.arrival) return 'marine';
    if (this.canada && (this.post || !this.rank)) {
      if (this.canada >= 3 && pin.kind === 'hangar' && !this.jammed && this.charges >= 2) return 'hornet';
      if (this.canada >= 2 && (pin.kind === 'guard' || pin.kind === 'vault')) return 'leopard';
      return 'ice';
    }
    return pin.kind === 'vault' && this.rank >= 3 && this.charges >= 2
      ? 'stealth'
      : pin.kind === 'hangar' && this.rank >= 2 && !this.jammed
        ? 'strafe'
        : 'marine';
  }
  authorized(kind: OrderKind) {
    const north = canadian(kind),
      i = (north ? canadaPowers : powers).indexOf(kind);
    return i >= 0 && i < (north ? this.canada : this.rank);
  }
  private locked(kind: OrderKind) {
    if (!this.authorized(kind)) return 'Not commissioned';
    if (kind === 'veto' && this.vetoed) return 'Veto already signed';
    if (kind === 'hook' && this.lifted) return 'Chinook committed';
    if (kind === 'aurora' && this.aurora) return 'Northern Lights committed';
    if (this.battle && !this.battle.arrival && ['strafe', 'stealth', 'hook', 'hornet', 'aurora'].includes(kind))
      return 'Airspace closed · Clear AA and traps';
    if (this.jammed && (kind === 'strafe' || kind === 'hornet' || kind === 'aurora'))
      return 'Radar live · Cut power or send ground units';
    return '';
  }
  price(kind: OrderKind, other?: OrderKind) {
    const discount = Number(!!other && cost(kind) > 0 && cost(other) > 0);
    return Math.max(0, cost(kind) + (other ? cost(other) : 0) - discount - Number(!!this.incoming));
  }
  reject(kind: OrderKind, other?: OrderKind) {
    if (this.active || this.w.busy) return 'Wait for the live feed';
    if (this.w.siege?.end) return 'Raid closed';
    if (other !== undefined && (!other || canadian(kind) === canadian(other)))
      return 'Link one order from each country';
    return (
      this.locked(kind) ||
      (other && this.locked(other)) ||
      (this.charges < this.price(kind, other) ? 'Need more orders' : '')
    );
  }
  standDown() {
    const w = this.w;
    if (this.battle) {
      const shots = this.battle.shots;
      for (let i = shots.length - 1; i >= 0; i--)
        if (!shots[i].friendly && shots[i].age < shots[i].duration) shots.splice(i, 1);
    }
    if (this.post) this.post.aircraft = undefined;
    if (w.siege) w.siege.rounds.splice(0, w.siege.rounds.length, ...w.siege.rounds.filter((r) => r.ours));
  }
  private level(p: Point) {
    return groundLevel(this.w.town, p);
  }
  issue(o: FireOrder) {
    const { w } = this,
      t = w.town;
    if (o?.winch) {
      if (
        o.partner ||
        (!this.base && !this.battle) ||
        !this.transferReady ||
        this.captured ||
        w.siege?.end ||
        this.winching
      )
        return false;
      this.winching = true;
      w.watch = 0;
      w.line.release();
      w.report('Cable attached  /  Hold the blade down', 'dispatch');
      return true;
    }
    const valid = (q: FireOrder) =>
      [q.x, q.y, q.angle].every(Number.isFinite) && q.x >= t.minX && q.x <= t.maxX && q.y >= t.minY && q.y <= t.maxY;
    const pair = o?.partner;
    if (!o || !valid(o) || (pair && (!valid(pair) || !pair.kind))) return false;
    if (o.live) {
      if (this.liveBlock(o.kind) || (pair && (canadian(o.kind) === canadian(pair.kind) || this.liveBlock(pair.kind))))
        return false;
    } else {
      if (this.reject(o.kind, pair?.kind)) return false;
      this.charges -= this.price(o.kind, pair?.kind);
    }
    const incoming = w.siege?.intercept;
    const stolen = !!incoming;
    if (incoming && w.siege) {
      w.siege.rounds.splice(w.siege.rounds.indexOf(incoming), 1);
      w.siege.returned++;
      this.stolen++;
    }
    if (o.live) {
      this.commitLive(o, stolen);
      if (o.follow) w.watch = this.active!.end / 60;
      w.cue = 'dispatch';
      if (stolen) w.report('Intercept  ·  Faster reload', 'clear');
      return true;
    }
    const primary = (this.active = this.plan(o, stolen));
    if (pair) {
      this.linked++;
      const other = (this.partner = this.plan(pair, false));
      // A cut to the second feed after the first impact, even across a large city.
      other.age = -(primary.bursts[0].tick + 9);
      primary.end = Math.max(primary.end, other.end - other.age);
    }
    w.watch = primary.end / 60;
    w.report(
      pair
        ? 'Joint command  /  ' + service[o.kind] + ' + ' + service[pair.kind]
        : service[o.kind] +
            (stolen
              ? '  /  Stolen signal'
              : primary.interrupted && this.base
                ? '  /  Guard alerted'
                : '  /  Clear the marks'),
      'dispatch'
    );
    return true;
  }
  /** Read-only geometry shared by the aiming sight and the real impact schedule. */
  impacts(o: FireOrder): Burst[] {
    if (canadian(o.kind)) return canadianImpacts(this, o);
    const bursts: Burst[] = [];
    const add = (shift: number, tick: number, radius: number, power: number) => {
      const q = offset(o, o.angle, shift);
      bursts.push({ ...q, z: this.level(q), tick, radius, power });
    };
    if (o.kind === 'marine') {
      for (let i = -1; i <= 1; i++) add(i * 1.8, 160 + i * 7, 2.67, 115);
    } else if (o.kind === 'strafe') {
      for (let i = -6; i <= 6; i++) add(i * 2, 104 + i * 4, 3.08, 100);
    } else if (o.kind === 'stealth') {
      add(0, 118, 2.4, 360);
      add(0, 147, 6.45, 640);
    } else add(0, 72, 4.6, 125);
    return bursts;
  }

  private plan(o: FireOrder, stolen: boolean): Sortie {
    const { w } = this,
      t = w.town;
    this.orders++;
    this.ordersByType.add(o.kind);
    const bursts = this.impacts(o);
    const repeated = this.last === o.kind && !w.blackout && !w.siege?.silent && this.holdFire <= 0;
    this.last = o.kind;
    if (o.kind === 'aurora') this.aurora = true;
    if (o.kind === 'hook') this.lifted = true;
    if (o.kind === 'veto') {
      this.vetoed = true;
      this.holdFire = 14;
      w.blackout = Math.max(w.blackout, 14);
      w.calls++;
      w.recovered++;
      this.charges = Math.min(9, this.charges + 1);
      const a = t.authority;
      if (a) {
        a.waveT += 14;
        a.roadblocksLeft = 0;
      }
      if (t.traffic) {
        t.traffic.policeQueued = 0;
        t.traffic.ordered.length = 0;
      }
      this.standDown();
    }
    if (this.base) {
      this.alert = Math.min(3, this.alert + (o.kind === 'stealth' || repeated ? 2 : 1));
      if (o.kind === 'veto') this.alert = 0;
      if (repeated && t.traffic) orderUnit(t.traffic, 'guard-humvee');
    }
    const end = bursts[bursts.length - 1].tick + 77;
    return {
      x: o.x,
      y: o.y,
      angle: o.angle,
      kind: o.kind,
      z: this.level(o),
      age: 0,
      bursts,
      end,
      stolen,
      interrupted: repeated,
      onFoot: o.kind === 'marine' && !!this.battle && !this.battle.arrival,
    };
  }
  get focus() {
    const a = this.feed;
    if (!a) return;
    if (a.sling && a.age < 130) return slingPoint(a);
    if (a.kind === 'ice') return offset(a, a.angle, Math.max(-9, Math.min(10, (a.age - 92) * 0.225)));
    return a.kind === 'strafe' ? offset(a, a.angle, Math.max(-8, Math.min(8, (a.age - 104) * 0.23))) : a;
  }
  step(d: Dozer, dt: number, fx: ParticlePool, events: WorldEvent[]) {
    const w = this.w,
      a = this.active;
    let cash = 0;
    this.holdFire = Math.max(0, this.holdFire - dt);
    const ticks = this.sortieClock.advance(dt);
    this.post?.step(d, dt, ticks);
    if (this.escorts.length) overwatch(this);
    for (let tick = 0; tick < ticks; tick++) {
      for (const a of this.flights) {
        a.age++;
        if (a.age < 0) continue;
        if (canadian(a.kind)) advanceForce(this, a, d);
        if (a.kind === 'hook' && a.age === 9 && w.siege) w.siege.cue = 'rotor';
        if (a.age === 8 && !a.onFoot && a.kind === 'marine' && w.siege) w.siege.cue = 'rotor';
        for (const b of a.bursts)
          if (a.age === b.tick) {
            const hit = blast(w, b, b.radius, b.power, d, fx, events, a);
            cash += hit.cash;
            this.hits += hit.vehicles;
            if (w.siege) w.siege.cue = 'boom';
            else if (b === a.bursts[0]) w.cue = 'alert';
          }
      }
      for (let i = this.airborne.length - 1; i >= 0; i--) {
        const flight = this.airborne[i];
        if (flight.age >= flight.end) this.airborne.splice(i, 1);
      }
      if (a && a.age >= a.end) {
        this.active = undefined;
        this.partner = undefined;
        if (!a.live || a.follow) w.watch = 0;
      }
    }
    const credit =
      Number(w.breached > 0) +
      Number(w.cascade) +
      Number(!!w.wildlife?.strikes) +
      Number(w.repossession) +
      Number(!!w.detail?.turned);
    if (credit > this.rewarded) {
      this.charges = Math.min(9, this.charges + credit - this.rewarded);
      this.resupply(3 * (credit - this.rewarded));
      this.rewarded = credit;
      w.report('Joint operation  /  Faster reload', 'clear');
    }
    if (!this.base && !this.battle) return cash;
    if (!this.gateDark && this.towers.length === 2 && this.towers.every((p) => p.broken)) {
      this.gateDark = true;
      w.blackout = Math.max(18, w.blackout);
      this.charges = Math.min(9, this.charges + 1);
      this.resupply(3);
      w.report('Lights out  /  Radar blind 18s · Faster reload', 'clear');
    }
    const siege = w.siege!;
    // Salvaged barricades and stopped escorts fund another combined attack.
    let wrecks = Math.floor(siege.column.lost / 2);
    for (const g of siege.gates) if (g.paid) wrecks++;
    if (wrecks > this.recycled) {
      this.charges = Math.min(9, this.charges + wrecks - this.recycled);
      this.resupply(3 * (wrecks - this.recycled));
      this.recycled = wrecks;
    }
    if (this.cleared && !this.handover) {
      this.handover = true;
      w.report(
        this.battle ? 'Shelter  /  Blade down on the Hill' : 'Raise the flag  /  Blade down on the striped pad',
        'clear'
      );
      if (this.base?.id === 4 && this.holdFire <= 0 && !w.blackout) {
        for (const dir of [-1, 0, 1])
          siege.rounds.push({
            ...offset(this.pad, 0, dir * 5.5),
            age: 0,
            duration: 4.2 + dir * 0.55,
            label: 'Last stand',
            ours: false,
            z: 0,
          });
      }
    }
    if (this.winching && !this.captured && !d.fall) {
      const dist = range(d, this.pad);
      // The cable steers the tracks into the pull and sheds cars that
      // wedge across the blade. Buildings and unbroken scenery still block it.
      if (dist > 1.1) {
        const error = Math.atan2(this.pad.y - d.y, this.pad.x - d.x) - d.heading;
        d.heading += Math.max(-0.075, Math.min(0.075, Math.atan2(Math.sin(error), Math.cos(error))));
      }
      for (const v of w.town.vehicles) {
        if (v.rail || v.afloat || range(d, v) > 5.6) continue;
        const side = (v.x - d.x) * (this.pad.y - d.y) - (v.y - d.y) * (this.pad.x - d.x) > 0 ? 1 : -1;
        const dx = dist > 1 ? (this.pad.y - d.y) / dist : 1,
          dy = dist > 1 ? (d.x - this.pad.x) / dist : 0;
        if ((v.vx * dx + v.vy * dy) * side < 4) {
          w.toss(v, false);
          v.parkingBrake = false;
          v.vx += dx * side * 7;
          v.vy += dy * side * 7;
          v.omega += side;
        }
      }
      const force = Math.min(1, dt * 14);
      const speed = Math.min(9, dist * 2.5) / Math.max(0.01, dist);
      d.vx += ((this.pad.x - d.x) * speed - d.vx) * force;
      d.vy += ((this.pad.y - d.y) * speed - d.vy) * force;
      d.lastImpact = 0;
    }
    if (this.cleared && !this.captured) {
      const on = range(d, this.pad) < 4.75 && d.bladeDown && !d.fall;
      this.flag = Math.min(1, Math.max(0, this.flag + dt * (on ? (this.battle ? 0.52 : 0.74) : -0.19)));
      if (this.captured)
        w.report(
          this.battle ? 'Shelter sealed  /  Recovery inbound' : 'Transfer complete  /  All units stand down',
          'clear'
        );
    }
    return cash;
  }
  receipt() {
    const saved = this.escorts.filter((e) => e.cover).length;
    const count = this.ordersByType.size;
    return (
      (this.base
        ? (this.post ? 'Act IV · ' : 'Act II · ') + this.base.call + ' · ' + this.medal + '/3 medals · '
        : '') +
      this.orders +
      (this.orders === 1 ? ' call · ' : ' calls · ') +
      count +
      (count === 1 ? ' power · ' : ' powers · ') +
      this.hits +
      (this.hits === 1 ? ' vehicle caught' : ' vehicles caught') +
      (saved ? ' · ' + saved + ' assists' : '') +
      (this.linked ? ' · ' + this.linked + ' linked' : '') +
      (this.aurora ? ' · Northern Lights' : '') +
      (this.stolen ? ' · ' + this.stolen + ' intercepted' : '') +
      (this.base ? (this.safe ? ' · Archives safe' : ' · Archives damaged') : '')
    );
  }
}
