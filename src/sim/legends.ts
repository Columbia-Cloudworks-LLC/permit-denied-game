import { legendFor, legendJobs, type Legend } from '../game/legendJobs';
import { mixSeed } from '../game/rng';
import type { WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import type { TrafficConfig } from '../vehicle/traffic';
import type { footpaths } from '../world/footpaths';
import { heightAt } from '../world/elevation';
import type { Town } from '../world/town';
import { EncounterField, FIELD_SIDE } from './encounterField';

type Point = { x: number; y: number };
export interface Animal extends Point {
  id: number;
  z: number;
  heading: number;
  stride: number;
  speed: number;
  scale: number;
  lift: number;
  arrived: boolean;
}
const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const cap = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const alarm = (e: WorldEvent) =>
  e.kind === 'collapse' || e.kind === 'blast' || e.kind === 'fireball' || e.kind === 'breach';
const ground = (t: Town, p: Point) => (t.network.grade ? heightAt(t.network.grade, p.x, p.y) : 0);

// Field orders are a Sandbox choice. Ambient sightings are seed-stable, never
// change the contract or score, and yield to the pre-existing encounter roll.
export class LegendRun {
  readonly animals: Animal[] = [];
  readonly field: EncounterField;
  readonly origin: Point;
  readonly course: number;
  readonly marks: Point[] = [];
  readonly job: (typeof legendJobs)[Legend];
  readonly region: string;
  age = 0;
  hint = '';
  progress = 0;
  phase = 0;
  remaining = 60;
  result: 'open' | 'paid' | 'expired' | 'spotted' = 'open';
  after = 0;
  flash = 0;
  gold?: Animal;
  startled = 0;
  private hold = 0;
  private beat = 0;
  private paid = 0;
  private readonly start: Point;

  static create(town: Town, paths: ReturnType<typeof footpaths>, config: TrafficConfig, mapSeed = town.seed) {
    if (!config.civilians) return;
    const kind = legendFor(town.regionId);
    if (!kind) return;
    const roll = mixSeed(town.seed ^ Math.imul(mapSeed, 0x715431d5) ^ 0x716e23b7);
    if (!config.legends && roll % (kind === 'moth' || kind === 'bigfoot' ? 32 : 8) !== 0) return;
    const run = new LegendRun(town, paths, kind, !!config.legends);
    return run.ready ? run : undefined;
  }

  private ready = false;
  private constructor(
    town: Town,
    paths: ReturnType<typeof footpaths>,
    readonly kind: Legend,
    readonly contract: boolean,
  ) {
    this.job = legendJobs[kind];
    this.region = town.regionId!;
    this.origin = { x: town.spawnX, y: town.spawnY };
    this.course = town.spawnHeading;
    const f = (this.field = new EncounterField(town, paths.clear, kind === 'bison' ? 0.47 : 0.32));
    this.start = this.origin;
    if (kind === 'moth') {
      this.ready = town.buildings.length > 0;
      this.hint = 'Breach a wall to draw out the visitor';
      return;
    }
    if (f.target < 0) return;
    // Follow a real walkable corridor. A bend in the street also bends the
    // trail, so the second footprint and the corral cannot be inside a wall.
    const sx = Math.cos(this.course),
      sy = Math.sin(this.course);
    const point = (at: number) => ({ x: f.x(at), y: f.y(at) });
    const along = (v: number, w = 0) => ({
      x: town.spawnX + sx * v - sy * w,
      y: town.spawnY + sy * v + sx * w,
    });
    const route = (end: Point) => {
      f.route(town, end.x, end.y);
      let cell = f.cell(town.spawnX, town.spawnY);
      if (!f.reachable(cell)) cell = spawn;
      const trail: Point[] = [point(cell)];
      for (let i = 0; i < 42 && cell !== f.target; i++) {
        const next = f.next(cell);
        if (next === cell) break;
        trail.push(point(next));
        cell = next;
      }
      return trail;
    };
    const spawn = f.target;
    const length = kind === 'bison' ? 19 : kind === 'bigfoot' ? 18 : 12;
    let trail = route(along(length));
    if (dist(this.origin, trail.at(-1)!) < length * 0.76 || trail.length > length * 2.1) {
      let best = -Infinity,
        end = spawn;
      f.route(town, town.spawnX, town.spawnY);
      for (let i = 0; i < FIELD_SIDE * FIELD_SIDE; i++) {
        if (!f.reachable(i)) continue;
        const p = point(i),
          r = dist(p, this.origin);
        const score =
          Math.min(r, length) * 2 - Math.abs(r - length) + Math.cos(angle(this.origin, p) - this.course) * 4;
        if (score > best) {
          best = score;
          end = i;
        }
      }
      trail = route(point(end));
    }
    if (trail.length < 7) return;
    const at = (v: number) => trail[Math.round((trail.length - 1) * v)];
    const finish = at(1);
    const spawnAt = (p: Point, size: number, heading = this.course) => {
      const animal = this.add(p, size, ground(town, p), heading);
      if (town.vehicles.some((v) => dist(v, p) < 1.66)) {
        for (let k = 0; k < trail.length; k++) {
          const q = trail[trail.length - 1 - k];
          if (!town.vehicles.some((v) => dist(v, q) < 1.66)) {
            animal.x = q.x;
            animal.y = q.y;
            animal.z = ground(town, q);
            break;
          }
        }
      }
    };
    this.start = finish;
    if (kind === 'bison') {
      let spots = f.formation(town, paths.clear, 7, 1.61, true);
      // A dead end can put the pen down a side street. If the original
      // approach cannot fit a playable herd, follow that street instead.
      if (spots.length < 5)
        spots = f.formation(town, paths.clear, 7, 1.61, true, angle(this.origin, at(0.55)));
      if (spots.length < 5) return;
      for (const i of spots)
        this.add(point(i), this.animals.length % 3 === 2 ? 0.81 : 1, f.height(i), angle(point(i), finish));
      this.marks.push(finish);
      this.hint = 'Drive behind the herd toward the gold pen';
    } else if (kind === 'goose') {
      // A short single-file crossing. Find a clear bank on each side.
      const bank = (side: number) => {
        f.route(town, finish.x - sy * side, finish.y + sx * side);
        return point(f.target);
      };
      const near = bank(-3.75),
        far = bank(3.75);
      if (dist(near, far) < 3) {
        this.start = at(0.58);
        this.marks.push(finish);
      } else {
        this.start = near;
        this.marks.push(far);
      }
      const heading = angle(this.start, this.marks[0]);
      for (let i = 0; i < 6; i++) {
        const p = {
          x: this.start.x + sx * ((i % 3) - 1) * 0.68,
          y: this.start.y + sy * ((i % 3) - 1) * 0.68,
        };
        if (i >= 3) {
          p.x -= Math.cos(heading) * 0.78;
          p.y -= Math.sin(heading) * 0.78;
        }
        const tile = f.cell(p.x, p.y);
        this.add(f.reachable(tile) ? p : this.start, i === 0 ? 1.1 : 0.7, ground(town, p), heading);
      }
      this.marks.push(at(0.48));
      this.hint = 'Stop in the gold ring with the blade up';
    } else if (kind === 'gator') {
      spawnAt(finish, 1, angle(finish, this.origin));
      this.marks.push(this.origin);
      this.hint = 'Get close enough to wake the gator';
    } else {
      this.marks.push(at(0.33), at(0.63));
      this.hint = 'Drive over both sets of giant tracks';
    }
    this.ready = true;
  }

  private add(p: Point, scale: number, z: number, heading: number) {
    const id = this.animals.length;
    const a = { x: p.x, y: p.y, z, heading, id, stride: id * 0.73, speed: 0, scale, lift: 0, arrived: false };
    this.animals.push(a);
    return a;
  }
  // Rally homes stay clear of the job's starting animals and objectives.
  // The ring, trail and crossing remain legible even at maximum density.
  reserves(x: number, y: number) {
    if (!this.contract || this.kind === 'moth') return false;
    const close = (p: Point, r: number) => (x - p.x) ** 2 + (y - p.y) ** 2 < r * r;
    if (this.animals.some((a) => close(a, this.kind === 'bison' ? 1.8 : 1.3))) return true;
    if (this.kind === 'bison') return close(this.marks[0], 3.75);
    if (this.kind === 'bigfoot') return close(this.start, 2.5) || this.marks.some((p) => close(p, 1.65));
    if (this.kind === 'goose' && close(this.marks[1], 2.75)) return true;
    const end = this.marks[0],
      u = end.x - this.start.x,
      v = end.y - this.start.y;
    const k = cap(((x - this.start.x) * u + (y - this.start.y) * v) / Math.max(0.01, u * u + v * v), 0, 1);
    return (x - this.start.x - u * k) ** 2 + (y - this.start.y - v * k) ** 2 < 2.15 ** 2;
  }

  get visible() {
    return this.result === 'open' || this.after < 7;
  }
  get active() {
    return this.result === 'open';
  }
  get spooks() {
    return (
      this.visible &&
      (this.kind === 'bison' || this.kind === 'bigfoot' || this.kind === 'gator') &&
      this.animals.some((p) => p.speed > 2)
    );
  }
  get marker() {
    if (!this.active) return;
    switch (this.kind) {
      case 'goose':
        return this.marks[1];
      case 'gator':
        return this.phase ? this.origin : this.animals[0];
      case 'bison':
        return this.marks[0];
      case 'bigfoot':
        return this.marks[this.phase] ?? this.animals[0];
      case 'moth':
        return this.animals[0];
    }
  }
  get alpha() {
    return this.active ? 1 : cap(7 - this.after, 0, 1);
  }

  // Arrival and timeout are terminal. Cash is returned only on the transition.
  private finish() {
    this.progress = 1;
    this.result = this.contract ? 'paid' : 'spotted';
    this.flash = 0.52;
    this.paid = this.contract ? this.job.reward : 0;
  }
  private walk(town: Town, p: Animal, toward: Point, speed: number, dt: number) {
    const f = this.field,
      i = f.cell(p.x, p.y),
      j = f.next(i);
    const x = j === i ? toward.x : f.x(j),
      y = j === i ? toward.y : f.y(j);
    let u = x - p.x,
      v = y - p.y;
    const step = Math.min(1 / dt, speed / Math.max(0.02, Math.hypot(u, v)));
    u *= step;
    v *= step;
    if (this.kind === 'bison' || this.kind === 'goose') {
      const gap = this.kind === 'goose' ? 0.52 : 1.44;
      for (const q of this.animals) {
        if (q === p) continue;
        const d = dist(p, q);
        if (d < gap) {
          const w = (gap / Math.max(d, 0.025) - 1) * 5;
          u += (p.x - q.x) * w;
          v += (p.y - q.y) * w;
        }
      }
    }
    const nx = p.x + u * dt,
      ny = p.y + v * dt;
    if (!f.canStep(i, f.cell(nx, p.y))) u = 0;
    if (!f.canStep(i, f.cell(p.x, ny))) v = 0;
    if (u && v && !f.canStep(i, f.cell(nx, ny))) v = 0;
    p.x += u * dt;
    p.y += v * dt;
    p.z = ground(town, p);
    p.speed = Math.hypot(u, v);
    if (p.speed > 0.05) {
      const turn = Math.atan2(v, u) - p.heading;
      p.heading += cap(Math.atan2(Math.sin(turn), Math.cos(turn)), -dt * 6, dt * 6);
      p.stride += dt * p.speed * (this.kind === 'goose' ? 8.5 : 3.4);
    }
  }

  private settle(town: Town, p: Animal, end: Point, dt: number) {
    const herd = this.kind === 'bison';
    if (dist(p, end) > (herd ? 1.64 : 0.56)) this.walk(town, p, end, herd ? 2.8 : 1.6, dt);
    else p.speed = 0;
  }

  step(town: Town, d: Dozer, events: readonly WorldEvent[], dt: number) {
    this.paid = 0;
    this.age += dt;
    this.flash = Math.max(0, this.flash - dt);
    const speed = Math.hypot(d.vx, d.vy);
    const still = speed < 0.55 && !d.bladeDown && !d.deckId;
    if (!this.active) {
      this.after += dt;
      if (!this.visible) return 0;
      if (this.result === 'expired') {
        for (const p of this.animals) p.speed = 0;
        return 0;
      }
      if (this.kind === 'bison') {
        for (const p of this.animals) this.settle(town, p, this.marks[0], dt);
      }
      if (this.kind === 'goose') {
        for (const p of this.animals) if (p !== this.gold) this.settle(town, p, this.marks[0], dt);
        if (!this.gold && this.after >= 4) this.hint = 'The whole family made it across';
        // A patient driver gets a second visitor, never another payout.
        if (!this.gold && this.after < 4) {
          this.hold = still && dist(d, this.marks[1]) < 3.9 ? this.hold + dt : 0;
          if (this.hold > 1.8) {
            this.gold = this.add(
              this.start,
              1.26,
              ground(town, this.start),
              angle(this.start, this.marks[0]),
            );
            this.gold.lift = 1.5;
            this.hint = 'Secret sighting · The Golden Goose';
            this.flash = 0.42;
          }
        }
        if (this.gold) {
          const p = this.gold;
          if (dist(p, this.marks[0]) > 1.14) this.walk(town, p, this.marks[0], 3.3, dt);
          else p.speed = 0;
          p.lift = Math.max(0, p.lift - dt * 0.6);
        }
      }
      if (this.kind === 'bigfoot' && this.animals[0]) {
        const p = this.animals[0];
        const dir = angle(d, p);
        this.walk(town, p, { x: p.x + Math.cos(dir) * 6, y: p.y + Math.sin(dir) * 6 }, 5.5, dt);
      }
      if (this.kind === 'moth' && this.animals[0]) {
        const p = this.animals[0];
        p.lift += dt * 3.2;
        p.x += dt * 2.8;
        p.y -= dt * 2.5;
      }
      return 0;
    }
    if ((this.remaining -= dt) < 1e-8) {
      this.remaining = 0;
      this.result = 'expired';
      this.hint = this.contract ? 'Time is up · Restart the county to retry' : 'The trail has gone cold';
      return 0;
    }
    this.beat -= dt;
    const pulse = this.beat <= 0;
    if (pulse) this.beat = 0.18;
    const f = this.field;
    const shock = events.find((e) => alarm(e) && this.animals.some((p) => dist(p, e) < 15));
    this.startled = shock ? 1.4 : Math.max(0, this.startled - dt);
    switch (this.kind) {
      case 'bison': {
        const end = this.marks[0],
          goal = 5;
        if (pulse) f.route(town, end.x, end.y);
        let inside = 0;
        for (const p of this.animals) {
          if (!p.arrived && dist(p, end) < 3.25) p.arrived = true;
          if (p.arrived) {
            inside++;
            this.settle(town, p, end, dt);
            continue;
          }
          const gap = dist(p, d);
          const pressure = gap < 9.3 && !d.deckId && dist(d, end) > dist(p, end) - 0.9;
          const pace = this.startled ? 6.4 : pressure ? cap(7.5 - gap * 0.55, 2.4, 6.2) : 0;
          if (pace) this.walk(town, p, end, pace, dt);
          else p.speed = 0;
        }
        this.progress = inside / goal;
        this.hint = inside + ' / ' + goal + ' in the pen · Drive behind the herd';
        if (inside >= goal) {
          this.hint = 'The herd is inside the corral';
          this.finish();
        }
        break;
      }
      case 'goose': {
        const far = this.marks[0],
          near = this.marks[1];
        const stopped =
          !this.startled &&
          (this.contract ? dist(d, near) <= 3.5 && still : speed < 3.5 || dist(d, near) > 5);
        if (pulse) f.route(town, far.x, far.y);
        this.hold = stopped ? this.hold + dt : 0;
        let crossed = 0;
        for (const p of this.animals) {
          if (!p.arrived && dist(p, far) < 1.43) p.arrived = true;
          if (p.arrived) {
            this.settle(town, p, far, dt);
            crossed++;
            continue;
          }
          if (this.hold > 0.18 + p.id * 0.25) this.walk(town, p, far, 1.81, dt);
          else p.speed = 0;
        }
        this.progress = crossed / this.animals.length;
        this.hint = stopped
          ? crossed + ' / 6 across · Keep the blade up'
          : 'Stop in the gold ring with the blade up';
        if (crossed === 6) {
          this.hold = 0;
          this.hint = 'Family across · Wait for the straggler';
          this.finish();
        }
        break;
      }
      case 'gator': {
        const p = this.animals[0],
          range = dist(d, p);
        if (!this.phase && (range < 6.8 || shock) && !d.deckId) {
          this.phase = 1;
          this.flash = 0.3;
        }
        if (!this.phase) break;
        if (pulse) f.route(town, d.x, d.y);
        this.hold += dt;
        this.hint = 'Reverse past the blue pen to lure it in';
        if (this.hold > 0.45 && range > 1.67 && !d.deckId) this.walk(town, p, d, range > 6 ? 4.6 : 3.15, dt);
        else p.speed = 0;
        this.progress = cap(1 - dist(p, this.origin) / Math.max(1, dist(this.start, this.origin)), 0.1, 1);
        if (dist(p, this.origin) < 3.15) {
          p.speed = 0;
          this.hint = 'Gator secured · All toes accounted for';
          this.finish();
        }
        break;
      }
      case 'bigfoot': {
        if (this.phase < 2) {
          if (!d.deckId && dist(d, this.marks[this.phase]) < 2.65) {
            this.phase++;
            this.progress = this.phase * 0.25;
            this.flash = 0.25;
            if (this.phase === 2) this.add(this.start, 1, ground(town, this.start), angle(this.start, d));
          }
          break;
        }
        const p = this.animals[0],
          range = dist(d, p);
        const retreat = range < 4.3 || this.startled > 0;
        if (retreat) {
          const a = angle(d, p);
          const escape = { x: p.x + Math.cos(a) * 8, y: p.y + Math.sin(a) * 8 };
          if (pulse) f.route(town, escape.x, escape.y);
          this.walk(town, p, escape, 5.1, dt);
        } else {
          p.speed = 0;
          p.heading = angle(p, d);
        }
        const watching = !retreat && range < 12.5 && still;
        this.hold = watching ? this.hold + dt : 0;
        this.hint = retreat
          ? 'Too close · Give it room'
          : range >= 12.5
            ? 'Move closer to Bigfoot'
            : 'Stop with the blade up for a clear photo';
        this.progress = 0.5 + Math.min(0.5, this.hold / 3.2);
        if (this.hold >= 1.6) {
          const a = angle(d, p);
          f.route(town, p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 13);
          this.hint = 'Bigfoot on film · Print filed at county hall';
          this.finish();
        }
        break;
      }
      case 'moth': {
        if (!this.animals.length) {
          const e = events.find((ev) => alarm(ev) && dist(ev, d) < 25);
          if (!e) break;
          const p = this.add(e, 1, ground(town, e), angle(e, d));
          p.lift = 4.3;
          this.phase = 1;
          this.flash = 0.4;
          this.progress = 0.25;
        }
        const p = this.animals[0];
        this.hold += dt;
        // Circle the source first. A stationary lowered blade guides it in.
        const signal = d.bladeDown && speed < 0.8 && !d.deckId;
        const a = this.hold * 1.9;
        const radius = signal && this.hold > 2 ? 0 : 4.4;
        const goal = { x: d.x + Math.cos(a) * radius, y: d.y + Math.sin(a) * radius };
        const w = angle(p, goal),
          v = Math.min(7, dist(p, goal) * 3.8);
        p.x += Math.cos(w) * v * dt;
        p.y += Math.sin(w) * v * dt;
        p.z = ground(town, p);
        p.heading = w;
        p.lift += dt * 3 * ((radius ? 3.1 + 0.47 * Math.sin(a) : 1.8) - p.lift);
        this.progress = radius ? 0.25 : 0.25 + cap(1 - dist(p, d) / 5, 0, 1) * 0.75;
        this.hint = 'Stop and hold the blade down to signal';
        if (!radius && dist(d, p) < 0.32) {
          this.hint = 'Mothman answered the signal';
          this.finish();
        }
      }
    }
    return this.paid;
  }
}
