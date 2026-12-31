import type { CountyWorks } from '../game/countyWorks';
import type { VehicleState } from '../vehicle/types';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from '../fx/particles';
import { clamp, distToSegment, wrapAngle } from '../game/math';
import { type Station, range } from '../game/worksSites';
import { vehicleDefinition } from '../vehicle/definitions';
import { sightBlocked } from '../vehicle/traffic';
import { CaseFile, moves, type Tactic } from './countyRoster';
import { reserve, callReserve } from './countyReserve';
import { covers, HazardStrips, type Paint } from './countyStrips';

export type Lock = Paint & { left: number; duration: number; reinforced: boolean; regional: boolean };
const brake = { speed: 0, steer: 0, accel: 19 };

const eligible = (v: VehicleState) =>
  v.status === 'operational' && !v.layer && !v.rail && !v.afloat && v.dropSpeed === undefined;
const nearGround = (d: Dozer, z: number) => !d.deckId && !d.fall && Math.abs((d.elev ?? 0) - z) < 1.45;

/** A single physical unit owns the warning, the shot and any live cable.
 * Orders are only predictions. The simulation never follows an aim point
 * after lock or needs a camera, wall clock or random roll to resolve it. */
export class CountyDetail {
  readonly file: CaseFile;
  readonly terrain = new HazardStrips();
  private parked?: ReturnType<typeof reserve>;
  lead?: VehicleState;
  lock?: Lock;
  charge?: Lock;
  tether = 0;
  private pivot = 0;
  private reversing = 0;
  private ready = 0;
  private recovery = 0;
  private cadence = 0;
  private challenge: boolean;
  private volley = 0;
  private retired = false;

  private seized?: VehicleState;
  pin = 0;
  tag?: Station;
  tagTime = 0;
  disabled = 0;
  notices = 0;
  note = '';
  clockCost = 0;
  citations = 0;
  cleared = 0;
  turned = 0;
  beaten = 0;
  fired = 0;
  escaped = 0;
  firstCall = false;

  constructor(
    private w: CountyWorks,
    region: string,
    challenge: boolean
  ) {
    this.file = new CaseFile(w.tier, region);
    this.challenge = challenge;
    this.parked = reserve(w.town, w.sites, w.tier);
  }
  get standby() {
    return this.parked?.truck;
  }
  get down() {
    return this.retired;
  }
  get predicted() {
    return this.file.choose(this.volley);
  }
  get vulnerable() {
    return this.disabled > 0 || this.recovery > 0;
  }
  get pinned() {
    return this.seized;
  }
  get threat() {
    return this.lock?.move ?? this.charge?.move ?? (this.tether ? 'hook' : this.predicted);
  }
  get active() {
    return this.file.incidents > 0 || this.firstCall;
  }
  get tagLive() {
    return !!this.tag && this.tagTime <= 0;
  }
  get rank() {
    return this.file.rank;
  }
  private tell(message: string, ok = false) {
    this.note = message;
    this.notices = 2.65;
    this.w.cue = ok ? 'clear' : 'alert';
  }
  wildAlert(count: number) {
    if (this.retired) return;
    this.file.raise(count === 1 ? 2 : 3);
    if (!this.firstCall) this.ready = this.w.time + 6;
    this.activate();
  }

  stampede(v: VehicleState, credit: boolean) {
    if (v !== this.lead || this.retired) return;
    if (credit && (this.lock || this.charge || this.tether)) this.reward('Herd broke the line');
    else this.breakOff('Stampede • Detail scattered', 4.5);
  }

  observe(kind: Tactic) {
    if (this.retired) return;
    this.file.observe(kind);
    this.volley = 0;
    // A new report changes the next plan, never a warning already painted.
    if (!this.firstCall) this.ready = this.w.time + (kind === 'sweep' ? 5.7 : kind === 'tow' ? 1 : 3.7);
    else this.ready = Math.min(this.ready, this.w.time + 1.4);
    this.activate();
  }
  breach(source?: Station) {
    if (this.retired) return;
    this.file.raise(1.5);
    if (!source || this.tag) return;
    this.tag = this.w.sites.find((s) => s !== source && this.w.available(s, 'sweep') && range(s.load, s) < 1.4);
    this.tagTime = 5;
  }
  /** A signed impound is tied to a particular axle. You can steal another
   * load, pull this one loose or shear the clamp with an angled wing. */
  unseal(s: Station, trim: number) {
    if (this.tag !== s) return 1;
    if (!this.tagLive) {
      this.tag = undefined;
      return 1;
    }
    const caught = this.tagLive && trim === 0 && range(s.load, s) < 1.45;
    this.tag = undefined;
    this.tell(caught ? 'Boot held • Square throw weakened' : 'Boot sheared • Load free', !caught);
    return caught ? 0.05 : 1;
  }
  private activate() {
    if (this.firstCall || this.retired) return;
    this.firstCall = true;
    const standby = this.parked;
    this.parked = undefined;
    if (!standby || !eligible(standby.truck) || !this.w.town.vehicles.includes(standby.truck)) return;
    this.lead = standby.truck;
    callReserve(this.lead, standby.lane, this.w.tier);
  }
  /** Used by traffic before integrating, leaving collisions, rams and
   * tow ownership with the normal vehicle solver. */
  control(v: VehicleState, d: Dozer) {
    if (v === this.seized && this.pin > 0) {
      v.control = brake;
      return true;
    }
    if (v !== this.lead) return false;
    const dash = this.charge;
    if (dash) {
      const heading = wrapAngle(dash.angle - v.heading);
      v.control = { steer: clamp(heading, -0.6, 0.6), speed: 16, accel: 17 };
      return true;
    }
    if (
      this.lock ||
      this.tether > 0 ||
      this.vulnerable ||
      (!this.fired && this.w.time < this.ready && (this.ready - this.w.time > 1.5 || range(v, d) < 11))
    ) {
      v.control = brake;
      return true;
    }
    // Keep a firing lane instead of spending the last two hits of a
    // light specialist on a head-on ram before its local follow-up.
    if (this.fired && range(v, d) < 10 && nearGround(d, v.elev) && !sightBlocked(this.w.town, v.x, v.y, d.x, d.y)) {
      if (range(v, d) < 5) {
        const front = (d.x - v.x) * Math.cos(v.heading) + (d.y - v.y) * Math.sin(v.heading);
        v.control = { speed: front > 0 ? -3 : 3, steer: 0, accel: 10 };
      } else v.control = brake;
      return true;
    }
    return false;
  }
  /** At lockdown unposted patrols close the far side. They keep their
   * existing routes, traction, unit cap and line-of-sight rules. */
  flank(v: VehicleState, d: Dozer) {
    if (
      !this.lead ||
      v === this.lead ||
      this.w.blackout ||
      this.rank < 3 ||
      this.w.town.authority?.level !== 'full-alert'
    )
      return 0;
    if (this.file.focus === 'tow') return Math.PI;
    const side = (this.lead.x - d.x) * -Math.sin(d.heading) + (this.lead.y - d.y) * Math.cos(d.heading);
    return side >= 0 ? -1.85 : 1.85;
  }
  private safe() {
    this.lock = undefined;
    this.charge = undefined;
    this.tether = 0;
    this.pivot = 0;
    this.reversing = 0;
  }
  private breakOff(message: string, seconds = 3.6) {
    this.safe();
    this.escaped++;
    this.disabled = seconds;
    this.ready = this.w.time + seconds + 1.6;
    this.tell(message, true);
  }
  private reward(message: string) {
    if (this.turned++ === 0 && this.w.allowance <= 3) {
      this.w.calls++;
      this.w.recovered++;
    }
    this.breakOff(message + (this.turned === 1 && this.w.recovered ? ' • +1 order' : ''), 4);
  }
  private jam(v: VehicleState) {
    this.pin = 4.2;
    this.seized = v;
    this.reward('County unit caught');
  }
  private updateTag(dt: number) {
    const s = this.tag;
    if (!s) return;
    if (
      this.w.line.link?.vehicle === s.load ||
      range(s.load, s) > 1.45 ||
      !eligible(s.plow) ||
      !['ready', 'warning', 'rolling'].includes(s.phase)
    ) {
      this.tag = undefined;
      this.tell('Impound cleared', true);
    } else if (this.tagTime > 0 && !this.w.blackout) {
      this.tagTime = Math.max(0, this.tagTime - dt);
      if (!this.tagTime) this.tell('No. ' + s.number + ' booted • Use an angled sweep');
    }
  }
  private search(d: Dozer) {
    // Replacements come from an actual, unassigned patrol. A fallen HQ
    // cancels this desk even in counties where ordinary waves continue.
    let distance = 42;
    for (const v of this.w.town.vehicles) {
      if (!eligible(v) || v.traffic?.role !== 'police' || v.traffic.post || this.w.carried(v) || this.seized === v)
        continue;
      const gap = range(d, v);
      if (gap < distance) {
        distance = gap;
        this.lead = v;
      }
    }
    if (this.lead) {
      this.ready = this.w.time + 1.75;
      this.tell('Patrol takes the case');
    }
  }
  private aim(v: VehicleState, d: Dozer) {
    const rank = this.rank,
      tier = this.w.tier;
    let move = this.predicted;
    const regional = !this.file.focus || this.volley % 3 === 1;
    const extra = !!this.file.focus && this.file.scores[this.file.focus] > 2.7;
    const reinforced = extra || rank >= 3 || tier === 7;
    const prediction = rank >= 2 ? 0.88 : 0.55;
    let x = d.x + clamp(d.vx * prediction, -5, 5),
      y = d.y + clamp(d.vy * prediction, -5, 5);
    if (sightBlocked(this.w.town, v.x, v.y, x, y)) {
      x = d.x;
      y = d.y;
    }
    let angle = Math.atan2(y - v.y, x - v.x);
    // Commit a rush only if the actual truck can make the turn.
    if (move === 'rush') {
      if (Math.abs(wrapAngle(angle - v.heading)) > 1.05 || range(v, d) < 5) move = 'signs';
      else {
        angle = v.heading + clamp(wrapAngle(angle - v.heading), -0.46, 0.46);
      }
    }
    const row = move === 'signs' || move === 'cones',
      precision = move === 'camera' || move === 'hook';
    const duration = Math.max(1.27, 2.35 - 0.085 * tier - 0.125 * rank) + (move === 'rush' ? 0.25 : 0);
    const width = (row ? 8 : precision ? 3.4 : 7) + (reinforced ? 1.45 : 0);
    const depth = row ? 1.75 : precision ? width : 3.5;
    this.lock = { x, y, angle, z: d.elev ?? 0, move, width, depth, duration, left: duration, regional, reinforced };
    this.volley++;
    this.w.cue = 'alert';
  }
  private blocker(v: VehicleState, p: Paint) {
    let hit: VehicleState | undefined,
      nearest = range(v, p);
    for (const car of this.w.town.vehicles) {
      if (car === v || car.layer || car.afloat || car.rail || Math.abs(car.elev - p.z) > 1.5) continue;
      const dist = range(car, v);
      if (dist > nearest + 0.35 || dist < 1) continue;
      if (
        distToSegment(car.x, car.y, v.x, v.y, p.x, p.y) >
        0.5 + (vehicleDefinition(car.definitionId).width * car.scale) / 2
      )
        continue;
      if (!hit || dist < nearest) {
        hit = car;
        nearest = dist;
      }
    }
    return hit;
  }
  private execute(p: Lock, v: VehicleState, d: Dozer, fx: ParticlePool) {
    this.lock = undefined;
    this.fired++;
    const a = this.w.town.authority!;
    this.ready =
      this.w.time + Math.max(3.45, 7.9 - this.w.tier * 0.36 - this.rank * 0.56) * (a.level === 'degraded' ? 1.6 : 1);
    this.recovery = 1.25;
    if (p.move === 'rush') {
      this.charge = p;
      p.left = p.duration = 1.55;
      this.tell('Run committed • Sidestep');
      return;
    }
    if (range(v, p) > 27 || sightBlocked(this.w.town, v.x, v.y, p.x, p.y)) {
      this.breakOff('Lost the shot • In cover', 1.7);
      return;
    }
    const direct = p.move === 'hook' || p.move === 'camera';
    const hit = this.blocker(v, p);
    if (hit && (direct || this.w.carried(hit) || hit.traffic?.role === 'police')) {
      fx.sparks(hit.x, hit.y, 1, 1, 6, 1.7);
      if (hit.traffic?.role === 'police' || this.w.carried(hit)) this.jam(hit);
      else this.breakOff('Load took the hit', 1.7);
      return;
    }
    if (!direct) {
      this.terrain.land(p, this.w.town);
      fx.radialDust(p.x, p.y, 0.6, 10);
      this.tell(moves[p.move].tip);
      return;
    }
    if (!nearGround(d, p.z) || !covers(p, d) || sightBlocked(this.w.town, v.x, v.y, d.x, d.y)) {
      this.breakOff('Clean miss', 1.65);
      return;
    }
    if (p.move === 'camera') {
      this.citations++;
      if (this.challenge) this.clockCost += 3;
      d.heat = Math.min(100, d.heat + 10);
      this.tell(this.challenge ? 'Citation • −3 seconds' : 'Citation • Radiator hot');
    } else {
      this.tether = p.reinforced ? 4.2 : 3.4;
      this.pivot = this.reversing = 0;
      this.tell('Cable on • Pivot or reverse blade down');
    }
  }

  private pull(v: VehicleState, d: Dozer, dt: number) {
    const dist = range(v, d);
    this.tether -= dt;
    this.pivot += d.yaw * dt;
    this.reversing = d.bladeDown && (d.throttle ?? 0) < 0 ? this.reversing + dt : 0;
    if (
      this.tether <= 0 ||
      Math.abs(this.pivot) > 0.85 ||
      this.reversing > 0.25 ||
      dist > 20 ||
      dist < 1 ||
      sightBlocked(this.w.town, v.x, v.y, d.x, d.y)
    ) {
      this.breakOff('Cable snapped');
      return;
    }
    const f = (dt * 4) / dist;
    d.vx += (v.x - d.x) * f;
    d.vy += (v.y - d.y) * f;
    d.track = Math.min(100, d.track + dt * 18);
  }
  step(d: Dozer, dt: number, fx: ParticlePool) {
    const w = this.w,
      town = w.town,
      a = town.authority;
    this.file.age(dt);
    this.notices = Math.max(0, this.notices - dt);
    this.disabled = Math.max(0, this.disabled - dt);
    this.recovery = Math.max(0, this.recovery - dt);
    this.pin = Math.max(0, this.pin - dt);
    if (!this.pin) this.seized = undefined;
    if (this.terrain.step(town, d, dt, fx, this.lead)) {
      this.cleared++;
      this.tell('Lane reopened', true);
    }
    if (!a || this.retired) return;
    if (a.level === 'offline' || w.siege?.locked) {
      this.retired = true;
      this.safe();
      this.lead = undefined;
      this.tag = undefined;
      this.parked = undefined;
      if (this.active) this.tell('HQ down • Case dismissed', true);
      return;
    }
    this.updateTag(dt);
    if (!this.firstCall && w.time > a.profile.firstWave + 5 && !w.blackout) {
      this.ready = w.time + 1.6;
      this.file.raise(1);
      this.activate();
    }
    if (!this.firstCall) return;
    const v = this.lead;
    if (!v) {
      if (!w.blackout && w.time >= this.ready && (this.cadence -= dt) <= 0) {
        this.cadence = 0.85;
        this.search(d);
      }
      return;
    }
    if (!eligible(v) || v.traffic?.post || !town.vehicles.includes(v)) {
      if (v.status !== 'operational') {
        this.beaten++;
        this.tell('Detail wrecked', true);
      }
      this.safe();
      this.lead = undefined;
      this.ready = w.time + (a.level === 'degraded' ? 19 : 10);
      return;
    }
    if (w.carried(v) || v.bladeHold) {
      if (!this.disabled && (this.lock || this.tether > 0 || this.charge)) {
        if (w.carried(v)) this.reward('Equipment seized');
        else this.breakOff('Rig interrupted');
      }
      return;
    }
    if (this.disabled) return;
    if (this.charge) {
      if ((this.charge.left -= dt) <= 0 || v.traffic?.ramContact || v.traffic?.dozerContact) {
        this.charge = undefined;
        this.recovery = 2.4;
      }
      return;
    }
    if (this.tether > 0) {
      if (nearGround(d, v.elev)) this.pull(v, d, dt);
      else this.breakOff('Cable lost');
      return;
    }
    if (this.lock) {
      if ((this.lock.left -= dt) <= 0) this.execute(this.lock, v, d, fx);
      return;
    }
    if (w.time < this.ready || this.recovery || w.watch > 0 || !nearGround(d, v.elev)) return;
    if ((this.cadence -= dt) > 0) return;
    this.cadence = 0.18;
    const dist = range(v, d);
    if (dist > 2.4 && dist < (a.spotterUp ? 25 : 20) && !sightBlocked(town, v.x, v.y, d.x, d.y)) this.aim(v, d);
  }
}
