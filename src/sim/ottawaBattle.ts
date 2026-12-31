import { ARMOR } from '../vehicle/armor';
import type { CapitolSiege, Beacon, Target } from './capitolSiege';
import type { Command, Aim, Sortie, Burst } from './command';
import { blast } from './blast';
import { SortieClock } from './sortieClock';
import type { VehicleState } from '../vehicle/types';
import { createVehicle } from '../vehicle/runtime';
import { heightAt } from '../world/elevation';
import { spawnAsset } from '../world/catalog';
import { offset, centre, range, type Point } from '../game/worksSites';
import { wrapAngle } from '../game/math';
import { cellPresent, type WorldEvent, type Prop } from '../structure/types';
import type { ParticlePool } from '../fx/particles';
import type { Dozer } from '../vehicle/dozer';

type Side = 'east' | 'west';
type Spot = Point & { z: number };
type Platoon = {
  v: VehicleState;
  name: string;
  heavy: boolean;
  side: Side;
  friendly: boolean;
  next: number;
  aim: number;
  lost: boolean;
};
export type Battery = Spot & { p: Prop; name: string };
type Shot = { from: Spot; spot: Spot; age: number; duration: number; friendly: boolean; heavy: boolean };
const live = (m: Platoon) => !m.lost && m.v.status === 'operational';
const left = (x: number) => (x < 480 ? 'west' : 'east');
const ground = (v: VehicleState) => ({ x: v.x, y: v.y, z: v.elev });
export const fieldOrders: Record<Beacon, [string, string]> = {
  pier: ['Cut crossing', 'Drop one pier. Disable its battery and stop its reserve.'],
  grid: ['Return fire', 'Divert the next round to a battery, trap or gun. A red signal is free.'],
  radio: ['Open all locks', 'Trip the eight canal winches. Wash the ice off the approach and break snares.'],
  column: ['Armored advance', 'Concentrate surviving U.S. vehicles on one flank. Press again to switch sides.'],
  tail: ['Escort the dozer', 'Recall the escorts. Cool the engine and repair tracks once.'],
  target: ['All wings', 'Spend two orders for twin A-10 runs and a stealth drop on the Citadel.'],
};

/** The battle shares the Ottawa town, 60 Hz command clock and actual vehicles.
 * A broken fixture, a towed gun and a shot that hits an empty lane are distinct. */
export class OttawaBattle {
  readonly batteries: Battery[] = [];
  readonly units: Platoon[] = [];
  readonly shots: Shot[] = [];
  readonly order: Command;
  readonly tower;
  readonly cityJobs;
  readonly gun: Battery;
  readonly resurface: VehicleState;
  readonly passes: Sortie[] = [];
  readonly pad: Spot;
  private readonly lostBridges = [false, false];
  private reserves = [false, false];
  private firing = 8;
  private skid = 0;
  private snow = 0;
  salvo = 0;
  private readonly sortieClock = new SortieClock();
  private tick = 0;
  private signalled = false;
  private lastStand = false;
  private cover = 0;
  private repair = false;
  private actionLock = 0;
  private view?: Target;
  private monitor = 0;
  arrival = 0;
  shield = 2;
  river = 0;
  released = false;
  hits = 0;
  concentration: 'split' | Side | 'cover' = 'split';
  waves = 0;
  cooling = 0;
  reinforcements = 0;
  constructor(
    readonly s: CapitolSiege,
    order: Command
  ) {
    this.order = order;
    const t = s.w.town,
      list = s.list;
    this.tower = t.buildings.find((b) => b.name === 'Peace Tower');
    this.cityJobs = list.required.slice();
    this.pad = this.spot(462, 704);
    Object.assign(order.pad, this.pad);
    order.charges = order.rank >= 5 ? 9 : 7;
    this.batteries = [
      this.mount(553.4, 455, 'Alexandra AA'),
      this.mount(43.4, 584, 'West bank AA'),
      this.mount(477, 721, 'Hill AA'),
    ];
    this.gun = this.mount(485, 671, 'Citadel gun');
    // Set the approach along Wellington. Only these marked gates count for relief.
    s.gates.length = 0;
    for (const [x, y] of [
      [450, 724],
      [498, 722],
    ])
      s.gates.push({ ...this.spot(x, y), h: -Math.PI / 2, broken: false, paid: false });
    this.unit(447, 694, false, true, 'West Leopard');
    this.unit(502, 694, false, true, 'East Leopard');
    this.unit(509, 693, false, false, 'Scout');
    this.unit(440, 693, false, false, 'Scout');
    const ice = this.unit(518, 733, false, false, 'Ice crew', Math.PI, 'dot-dump-truck');
    this.resurface = ice.v;
    for (const [label, text, n, total] of [
      ['Air defenses', 'Silence the batteries with Marine charges or cut a crossing.', () => this.aa, 3],
      [
        'Timber line',
        'Smash both striped timber traps. A lowered blade, a wreck or a charge will do.',
        () => this.traps,
        2,
      ],
      [
        'Counterattack',
        'Break both Leopard anchors and knock out the Citadel gun. Direct your allies with B.',
        () => this.broken,
        3,
      ],
    ] as const)
      list.operation(label, text, () => ({ done: n() === total, detail: n() + '/' + total }));
    list.operation(
      'Bunker',
      'Reach the green marker on the Hill. Engage the F cable and hold the blade down to shelter.',
      () => ({ done: order.captured, detail: this.cleared ? Math.floor(order.flag * 100) + '%' : 'Locked' })
    );
    list.optional('Supply lines cut · Drop both piers or drain the eight locks.', { cash: 3500 }, () => this.isolated);
    list.optional(
      'Clock still running · Protect the Peace Tower until pickup.',
      { cash: 3000 },
      () => order.captured && this.preserved
    );
    list.optional(
      'Leave nobody behind · Keep both Abrams operational.',
      { cash: 2200 },
      () => order.captured && this.survivors.filter((m) => m.heavy).length >= 2
    );
    s.w.report('Ottawa  /  Destroy the anti-air batteries', 'dispatch');
  }
  private spot(x: number, y: number) {
    const g = this.s.w.town.network.grade;
    return { x, y, z: g ? heightAt(g, x, y) : 0 };
  }
  private mount(x: number, y: number, name: string) {
    const p = spawnAsset('transformer', x, y);
    const a = this.spot(x, y);
    p.x -= p.w / 2;
    p.y -= p.d / 2;
    p.elev = a.z;
    this.s.w.town.props.push(p);
    return { ...a, p, name };
  }
  private unit(
    x: number,
    y: number,
    friendly: boolean,
    heavy: boolean,
    name: string,
    h = friendly ? -Math.PI / 2 : Math.PI / 2,
    id = heavy ? 'guard-troop-truck' : 'guard-humvee'
  ) {
    const tracked = heavy && this.s.w.trackedArmor;
    const v = createVehicle(tracked ? ARMOR.id : id, x, y, h, friendly ? 1 : 3);
    v.elev = this.spot(x, y).z;
    v.scale = heavy && !tracked ? 1.05 : 1;
    v.parkingBrake = true;
    v.wreckAfterHits = heavy ? 4 : 2;
    this.s.w.town.vehicles.push(v);
    const u: Platoon = {
      v,
      friendly,
      name,
      heavy,
      side: left(x),
      aim: h,
      next: 1.5 + (this.units.length % 4) * 0.39,
      lost: false,
    };
    this.units.push(u);
    return u;
  }
  get survivors() {
    return this.units.filter((m) => m.friendly && live(m));
  }
  get aa() {
    return this.batteries.reduce((n, b) => n + Number(b.p.broken), 0);
  }
  get traps() {
    return this.s.gates.reduce((n, b) => n + Number(b.broken), 0);
  }
  get broken() {
    return Number(this.gun.p.broken) + Number(!live(this.units[0])) + Number(!live(this.units[1]));
  }
  get preserved() {
    return !!this.tower && !this.tower.retired && this.tower.cells.every((c) => cellPresent(c) && c.hp >= c.maxHp);
  }
  get isolated() {
    return this.lostBridges.every(Boolean) || this.s.w.town.ottawaLocks?.cleared === 8;
  }
  get medals() {
    return this.order.captured ? 1 + Number(this.preserved) + Number(this.isolated) : 0;
  }
  get bridges() {
    return this.lostBridges.filter(Boolean).length;
  }
  get cleared() {
    return this.arrival >= 5 && this.broken === 3 && this.cityJobs.every((j) => j.done);
  }
  get phase() {
    return !this.arrival ? 'Breach' : this.arrival < 5 ? 'U.S. relief' : this.cleared ? 'Shelter' : 'Crossfire';
  }
  get hint() {
    if (this.cleared) return this.order.winching ? 'Hold blade down' : 'Winch to shelter';
    if (!this.arrival) return this.aa < 3 ? 'Ground charges' : 'Break both traps';
    if (this.arrival < 5) return 'Convoy arriving';
    if (this.broken < 3) return 'Mark the guns';
    return 'Finish the city checklist';
  }
  aims(): Aim[] {
    const marks: Aim[] = [];
    for (const b of this.batteries) if (!b.p.broken) marks.push({ ...b, name: b.name, kind: 'aa' });
    this.s.gates.forEach((g, i) => {
      if (!g.broken) marks.push({ ...g, name: i ? 'East timber' : 'West timber', kind: 'trap' });
    });
    for (const m of this.units.slice(0, 2)) if (live(m)) marks.push({ ...ground(m.v), name: m.name, kind: 'hangar' });
    if (!this.gun.p.broken) marks.push({ ...this.gun, name: this.gun.name, kind: 'vault' });
    for (const p of this.s.piers) if (!p.broken) marks.push({ ...centre(p), name: 'Bridge pier' });
    if (this.resurface.status === 'operational') marks.push({ ...ground(this.resurface), name: 'Ice crew' });
    return marks;
  }
  get focus() {
    return this.monitor > 0 ? this.view : undefined;
  }
  private camera(p: Spot, label: string, time: number) {
    this.view = { ...p, label };
    this.monitor = time;
  }
  private available() {
    return this.s.intercept || this.s.charges > 0;
  }
  reject(k: Beacon) {
    if (this.s.end) return 'Battle ended';
    if (this.s.w.busy || this.actionLock > 0) return 'Live feed running';
    if (k === 'pier') return this.bridges === 2 ? 'Crossings severed' : !this.available() ? 'Await incoming fire' : '';
    if (k === 'radio') return this.released ? 'Sluices open' : !this.s.w.town.ottawaLocks ? 'No canal' : '';
    if (k === 'grid') return !this.aims().length ? 'No targets' : !this.available() ? 'Await incoming fire' : '';
    if (!this.arrival) return 'Clear batteries and traps';
    if (k === 'target') {
      if (this.order.rank < 5) return 'Capture Mount Appropriations';
      if (this.waves) return 'All wings committed';
      return this.order.charges < 2 ? 'Need two orders' : '';
    }
    if (!this.survivors.length) return 'Column lost';
    return '';
  }
  direct(k: Beacon) {
    if (!Object.hasOwn(fieldOrders, k) || this.reject(k)) return false;
    const s = this.s,
      w = s.w,
      t = w.town;
    this.actionLock = 0.4;
    if (k === 'pier' || k === 'grid') {
      const pier = s.piers.find((p) => !p.broken);
      const at = k === 'pier' && pier ? { ...centre(pier), name: 'River pier' } : this.aims()[0];
      if (!at) return false;
      const q = this.spot(at.x, at.y),
        shell = s.intercept;
      if (shell) {
        s.rounds.splice(s.rounds.indexOf(shell), 1);
        s.returned++;
      } else s.charges--;
      s.shots++;
      s.rounds.push({ ...q, label: at.name, age: 0, duration: 1.55, ours: true });
      this.camera(q, at.name, 2.85);
      w.watch = 2.85;
      s.cue = 'alarm';
      w.report(at.name + '  /  Battery diverted', 'dispatch');
    } else if (k === 'radio') {
      this.released = true;
      for (const chamber of t.ottawaLocks!.chambers) chamber.tripped = true;
      this.river = 6;
      this.camera(this.spot(595, 606), 'Rideau', 2.4);
      w.watch = 2.4;
      w.report('Rideau flood  /  Ice and lassos washed out', 'clear');
    } else if (k === 'target') {
      this.waves++;
      this.order.charges -= 2;
      this.pass(451, 694, 0);
      this.pass(501, 694, 0);
      this.pass(this.gun.x, this.gun.y, Math.PI / 2, true);
      const p = live(this.units[0]) ? this.units[0].v : live(this.units[1]) ? this.units[1].v : this.gun;
      this.camera(this.spot(p.x, p.y), 'All wings', 3.8);
      w.watch = 3.8;
      this.salvo = 3.8;
      w.report('All wings  /  Two strafes · One bunker drop', 'dispatch');
    } else {
      this.concentration = k === 'tail' ? 'cover' : this.concentration === 'west' ? 'east' : 'west';
      if (k === 'tail') this.cover = 8;
      const m = this.survivors.find((m) => m.side === this.concentration) ?? this.survivors[0];
      this.camera(ground(m.v), m.name, 2.3);
      w.watch = 2.3;
      w.report(
        k === 'tail' ? 'Escort  /  Pull back to the dozer' : this.concentration.toUpperCase() + '  /  Concentrate fire',
        'dispatch'
      );
    }
    return true;
  }
  private wingsReady = 0;
  get wingReload() {
    return Math.max(0, this.wingsReady - this.s.w.time);
  }
  /** Air superiority lets the player aim the full formation from the cab. */
  markedPass(x: number, y: number) {
    if (!this.arrival || this.order.rank < 5 || this.cleared || this.wingReload > 0) return false;
    this.wingsReady = this.s.w.time + 42;
    this.waves++;
    this.pass(x, y - 3, 0);
    this.pass(x, y + 3, 0);
    this.pass(x, y, Math.PI / 2, true);
    this.salvo = 3.8;
    return true;
  }
  private pass(x: number, y: number, angle: number, heavy = false) {
    const bursts: Burst[] = [];
    const add = (i: number, tick: number, radius: number, power: number) => {
      const q = offset({ x, y }, angle, i);
      bursts.push({ ...this.spot(q.x, q.y), tick, radius, power });
    };
    if (heavy) {
      add(0, 118, 2.4, 360);
      add(0, 147, 6.45, 640);
    } else for (let j = -6; j <= 6; j++) add(2 * j, 104 + j * 4, 3.08, 100);
    this.passes.push({
      ...this.spot(x, y),
      age: 0,
      kind: heavy ? 'stealth' : 'strafe',
      end: heavy ? 224 : 205,
      angle,
      stolen: false,
      interrupted: false,
      bursts,
    });
  }
  absorbs(p: Prop, power: number) {
    if (p !== this.gun.p || this.shield <= 0) return false;
    // The first impact cracks the casing. A second ground team, a direct
    // artillery round or the deep shock can finish the job.
    if (power >= 400) this.shield = 0;
    else if (this.tick >= this.cooling) {
      this.shield--;
      this.cooling = this.tick + 25;
      if (this.shield) this.s.w.report('Citadel cracked  /  Hit again or bring armor', 'alert');
    }
    return this.shield > 0;
  }
  private relief() {
    this.arrival = 1 / 60;
    const s = this.s;
    s.relieved = true;
    s.phase = 2;
    s.w.report('South line open  /  United States column arriving', 'clear');
    s.cue = 'rotor';
    // The gap in the middle is left open for the player's trip to the lawn.
    this.unit(449, 735, true, true, 'Abrams');
    this.unit(501, 739, true, true, 'Abrams');
    this.unit(441, 733, true, false, 'Marines');
    if (this.order.rank >= 2) this.unit(510, 734, true, false, 'Marines');
    if (this.order.rank >= 3) this.unit(502, 746, true, false, 'Engineer');
    if (this.order.rank >= 5) this.unit(434, 733, true, false, 'Reserve');
    if (this.order.rank >= 2) this.pass(488, 720, 0);
    this.order.charges = Math.min(9, this.order.charges + 3);
  }
  private move(m: Platoon, q: Point, halt: number) {
    const v = m.v,
      d = range(v, q),
      a = Math.atan2(q.y - v.y, q.x - v.x);
    v.sleeping = false;
    v.rest = 0;
    v.parkingBrake = false;
    const turn = wrapAngle(a - v.heading);
    v.control = {
      accel: 9,
      speed: d > halt ? (Math.abs(turn) > 1.45 ? 2.1 : Math.min(m.heavy ? 6.9 : 9.5, d - halt + 1)) : 0,
      steer: turn,
    };
  }
  private forces(d: Dozer, dt: number) {
    const w = this.s.w;
    const allies = this.survivors;
    const enemy = this.units.filter((m) => !m.friendly && live(m) && m.v !== this.resurface);
    for (const m of this.units) {
      const v = m.v;
      if (m.lost) continue;
      if (v.status !== 'operational' || w.carried(v) || v.pivot || v.bladeHold || w.line.link?.vehicle === v) {
        m.lost = true;
        v.control = undefined;
        if (!m.friendly && m.heavy) this.order.charges = Math.min(9, this.order.charges + 1);
        continue;
      }
      if (v === this.resurface) {
        if (v.x < 438) this.skid = 1;
        if (v.x > 516) this.skid = 0;
        this.move(m, { x: this.skid ? 520 : 432, y: 733 }, 0);
        if (!this.river && (this.snow -= dt) <= 0) {
          this.snow = 1.1;
          const q = offset(v, v.heading, -2.2);
          w.detail?.terrain.land({ ...q, z: v.elev, angle: v.heading, move: 'ice', width: 4, depth: 5.8 }, w.town);
        }
        continue;
      }
      const side = this.concentration === 'west' || this.concentration === 'east' ? this.concentration : m.side;
      const targets = m.friendly ? enemy : allies;
      let best: Platoon | undefined,
        dist = Infinity;
      for (const other of targets) {
        const score =
          range(v, other.v) + (m.friendly && other.side !== side ? 36 : 0) + (m.friendly && !other.heavy ? 20 : 0);
        if (score < dist) {
          dist = score;
          best = other;
        }
      }
      let aim: Point;
      if (!m.friendly) aim = best?.v ?? d;
      else if (!this.gun.p.broken && (!best || this.broken === 2)) aim = this.gun;
      else aim = best?.v ?? { x: m.side === 'west' ? 446 : 506, y: 679 };
      if (m.friendly && this.cover > 0)
        this.move(m, { x: d.x + (m.side === 'west' ? -6 : 6), y: d.y - (m.heavy ? 5 : 0) }, 3);
      else if (m.friendly || (!m.heavy && this.arrival)) this.move(m, aim, m.heavy ? 17 : 10);
      m.aim = Math.atan2(aim.y - v.y, aim.x - v.x);
      const r = range(aim, v);
      // The hull-down defenders can already hit a dozer that rushes the Hill.
      if (r > (m.heavy ? 32 : 19) || r < 4 || (m.next -= dt) > 0 || (!m.friendly && w.blackout)) continue;
      if ((!best && m.friendly && this.gun.p.broken) || (aim === d && this.cleared)) continue;
      m.next = m.heavy ? 3.5 : 2.8;
      const spot = this.spot(aim.x, aim.y);
      if (aim === d) {
        if (this.s.warning) continue;
        this.s.rounds.push({ ...spot, age: 0, duration: 2.8, ours: false, label: 'Counterattack' });
        this.s.cue = 'alarm';
      } else {
        this.shots.push({
          from: ground(v),
          spot,
          age: 0,
          duration: m.heavy ? 1.15 : 0.75,
          heavy: m.heavy,
          friendly: m.friendly,
        });
      }
    }
  }
  step(d: Dozer, dt: number, fx: ParticlePool, events: WorldEvent[]) {
    const s = this.s,
      w = s.w,
      t = w.town,
      a = t.authority!;
    let cash = 0;
    const ticks = this.sortieClock.advance(dt);
    this.tick += ticks;
    this.actionLock = Math.max(0, this.actionLock - dt);
    this.monitor -= dt;
    this.cover = Math.max(0, this.cover - dt);
    this.salvo = Math.max(0, this.salvo - dt);
    if (this.cover && !this.repair) {
      d.track = Math.max(0, d.track - 32);
      d.heat = Math.max(0, d.heat - 23);
      this.repair = true;
    }
    if (this.concentration === 'cover' && !this.cover) this.concentration = 'split';
    if (!this.released && t.ottawaLocks?.tripped === 8) {
      this.released = true;
      this.river = 6;
    }
    if (this.river > 0) {
      if (this.river === 6) {
        this.order.charges = Math.min(9, this.order.charges + 2);
        for (const m of this.units)
          if (live(m) && !m.friendly && !m.heavy) {
            m.v.parkingBrake = false;
            m.v.vx += m.side === 'west' ? -7 : 7;
            m.v.vy -= 4;
            m.v.omega += 1.6;
          }
      }
      this.river = Math.max(0, this.river - dt);
      for (const strip of w.detail?.terrain.live ?? []) if (strip.move === 'ice') strip.left = 0;
    }
    if (this.river || this.cover)
      for (const rider of a.mounted?.riders ?? []) {
        rider.cast = rider.tether = 0;
        rider.retreat = Math.max(rider.retreat, 0.02);
      }
    const hit = (q: Spot, r: number, power: number, pass?: Sortie) => {
      const hit = blast(w, q, r, power, d, fx, events, pass);
      cash += hit.cash;
      this.hits += hit.vehicles;
      s.cue = 'boom';
    };
    for (const [i, p] of s.piers.entries()) {
      if (this.lostBridges[i] || !p.broken) continue;
      this.lostBridges[i] = true;
      s.cut = true;
      const battery = this.batteries[i];
      if (!battery.p.broken) hit(battery, 3.5, 490);
      this.order.charges = Math.min(9, this.order.charges + 1);
      a.waveT += 9;
      if (i === 0 && s.column.front) hit(ground(s.column.front), 5, 400);
      this.order.resupply(3);
      w.report('Pier down  /  Route closed · Faster reload', 'clear');
    }
    if (!this.arrival && this.aa === 3 && this.traps === 2) this.relief();
    if (this.arrival) {
      this.arrival += dt;
      for (let i = 0; i < 2; i++)
        if (!this.reserves[i] && !this.lostBridges[i] && this.arrival > 4 + i * 2 && !this.isolated) {
          this.reserves[i] = true;
          this.reinforcements++;
          this.unit(i ? 432 : 526, 733, false, false, 'Reserve', i ? 0 : Math.PI);
          w.report('Canadian reserves  /  Crossing still open', 'alert');
        }
    }
    this.forces(d, dt);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i],
        last = shot.age;
      shot.age += dt;
      if (last < shot.duration && shot.age >= shot.duration)
        hit(shot.spot, shot.heavy ? 3.4 : 1.85, shot.heavy ? 265 : 100);
      if (shot.age > shot.duration + 1.1) this.shots.splice(i, 1);
    }
    for (let tick = 0; tick < ticks; tick++) {
      for (let i = this.passes.length - 1; i >= 0; i--) {
        const pass = this.passes[i];
        pass.age++;
        for (const b of pass.bursts) if (b.tick === pass.age) hit(b, b.radius, b.power, pass);
        if (pass.age >= pass.end) this.passes.splice(i, 1);
      }
    }
    if (this.aa > 0 && this.aa < 3 && !this.signalled) {
      this.signalled = true;
      w.report('Dispatch  /  Remaining batteries tracking you', 'alert');
    }
    s.phase = this.arrival ? (this.arrival >= 5 ? 3 : 2) : 1;
    s.silent = !!(w.wildlife?.strikes || w.detail?.turned || w.repossession || s.cut || a.level === 'offline');
    s.relays = this.aa;
    s.columnDown = this.broken >= 2;
    a.reliefT = s.left;
    s.locked = this.cleared;
    if (this.arrival && this.arrival < 5) s.hold = 5 - this.arrival;
    else s.hold = 0;
    if (s.locked) {
      a.spotterUp = false;
      a.relief = 'beaten';
      if (!this.lastStand) {
        this.lastStand = true;
        w.report('Shelter ready  /  Winch and hold blade', 'clear');
        if (!w.blackout && !this.isolated)
          for (const side of [-1, 1]) {
            s.rounds.push({
              ...this.spot(this.pad.x + side * 6, this.pad.y + 1),
              age: 0,
              duration: 4 + side * 0.4,
              label: 'Last volley',
              ours: false,
            });
          }
      }
    } else if (!w.blackout && !w.watch && !s.warning && !this.gun.p.broken && (this.firing -= dt) <= 0) {
      this.firing = s.silent ? 13 : 8;
      s.rounds.push({
        ...this.spot(d.x + d.vx * 0.45, d.y + d.vy * 0.45),
        duration: 3.1,
        age: 0,
        label: 'Citadel',
        ours: false,
      });
      w.report('Incoming  /  Intercept ready', 'alert');
      s.cue = 'alarm';
    }
    return cash;
  }
  receipt() {
    return (
      this.medals +
      '/3 medals · ' +
      this.bridges +
      '/2 piers · ' +
      this.survivors.length +
      ' U.S. vehicles standing · ' +
      this.hits +
      ' caught in crossfire · ' +
      (this.order.orders + this.s.shots + this.waves + Number(this.released)) +
      ' field actions' +
      (this.waves ? ' · All wings' : '')
    );
  }
}
