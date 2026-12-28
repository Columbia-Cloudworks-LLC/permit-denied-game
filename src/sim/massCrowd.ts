import { mixSeed, Rng } from '../game/rng';
import type { footpaths } from '../world/footpaths';
import type { Town } from '../world/town';
import type { obstacles, TrafficConfig } from '../vehicle/traffic';
import { EncounterField, FIELD_SIDE as N, FIELD_STEP } from './encounterField';
import type { LegendRun } from './legends';
import type { Encounter } from './encounters';

type Traffic = ReturnType<typeof obstacles>;
const rallySize = 2500,
  maxWalkers = 420,
  maxLeaders = 38;
const capacity = rallySize + maxWalkers;
const cells = N * N;
const empty = -1;
const adjacent = [-N - 1, -N, -N + 1, -1, 0, 1, N - 1, N, N + 1];
const floats = () => new Float32Array(capacity);
const square = (x: number, y: number) => x * x + y * y;

export const enum Condition {
  Civilian,
  Exposed,
  Undead,
  Gone,
}

// All positions stay in the arrival neighborhood. Cells double as a cheap
// spatial index. The existing shambler vanguard occupies reserved slots at
// the end of the index, but keeps its own movement and artwork.
export class MassCrowd {
  readonly centerX: number;
  readonly centerY: number;
  readonly radius = N * FIELD_STEP * 0.5 + 1;
  low = 0;
  high = 0;
  readonly x = new Float32Array(capacity + maxLeaders);
  readonly y = new Float32Array(capacity + maxLeaders);
  readonly z = floats();
  readonly vx = floats();
  readonly vy = floats();
  readonly stride = floats();
  readonly outfit = new Uint32Array(capacity);
  readonly condition = new Uint8Array(capacity + maxLeaders);
  readonly sign = new Uint8Array(capacity);
  readonly panic = floats();
  readonly lift = floats();
  readonly toss = floats();
  readonly incubation = floats();
  private readonly homeX = floats();
  private readonly homeY = floats();
  private readonly alarmX = floats();
  private readonly alarmY = floats();
  private readonly delay = floats();
  private readonly rise = floats();
  private readonly heads = new Int16Array(cells);
  private readonly next = new Int16Array(capacity + maxLeaders);
  private readonly tile = new Uint16Array(capacity);
  private readonly field: EncounterField;
  private outbreak?: Encounter;
  private tick = 0;
  time = 0;
  count = 0;
  infected = 0;
  load = 0;
  readonly stats = { exposures: 0, transfers: 0, scatter: 0, deflections: 0 };

  static create(
    town: Town,
    paths: ReturnType<typeof footpaths>,
    config: TrafficConfig,
    event?: Encounter,
    legend?: LegendRun,
  ) {
    if (!config.civilians) return;
    // There is no alternate outbreak roll. No live Halloween event means
    // no infection, even at maximum density.
    const outbreak = town.season === 'autumn' && event?.kind === 'zombie' ? event : undefined;
    if (!config.maximumOccupancy && !outbreak) return;
    return new MassCrowd(town, paths, config.maximumOccupancy ? rallySize : 240, outbreak, legend);
  }

  private constructor(
    town: Town,
    paths: ReturnType<typeof footpaths>,
    limit: number,
    outbreak?: Encounter,
    legend?: LegendRun,
  ) {
    this.centerX = town.spawnX;
    this.centerY = town.spawnY;
    this.outbreak = outbreak;
    this.heads.fill(empty);
    const f = (this.field = outbreak?.field ?? new EncounterField(town, paths.clear, 0.27));
    const rng = new Rng(mixSeed(town.seed ^ 0x7819fc));
    const dx = Math.cos(town.spawnHeading),
      dy = Math.sin(town.spawnHeading);
    const score = new Float32Array(cells),
      sites: number[] = [];
    // Exclude parked vehicles once, not once per candidate site per car.
    const blocked = new Uint8Array(cells);
    for (const car of town.vehicles) {
      const at = f.cell(car.x, car.y);
      if (!at) continue;
      for (let v = -3; v <= 3; v++)
        for (let u = -3; u <= 3; u++) {
          const j = at + u + v * N;
          if (j > 0 && j < cells && square(f.x(j) - car.x, f.y(j) - car.y) < 4) blocked[j] = 1;
        }
    }
    for (const p of outbreak?.members ?? []) blocked[f.cell(p.x, p.y)] = 1;
    for (let i = 0; i < cells; i++) {
      if (!f.reachable(i)) continue;
      this.low = Math.min(this.low, f.height(i));
      this.high = Math.max(this.high, f.height(i));
      if (blocked[i] || legend?.reserves(f.x(i), f.y(i))) continue;
      const x = f.x(i) - town.spawnX,
        y = f.y(i) - town.spawnY;
      if (square(x, y) < 5.8 ** 2) continue;
      score[i] = square(x * dx + y * dy - 12, (x * dy - y * dx) * 1.18) + rng.next() * 22;
      sites.push(i);
    }
    sites.sort((a, b) => score[a] - score[b]);
    for (const k of sites) {
      const i = this.count++;
      this.x[i] = this.homeX[i] = f.x(k) + rng.range(-0.255, 0.255);
      this.y[i] = this.homeY[i] = f.y(k) + rng.range(-0.255, 0.255);
      this.z[i] = f.height(k);
      this.tile[i] = k;
      this.stride[i] = rng.next();
      this.outfit[i] = mixSeed(town.seed + i);
      this.sign[i] = limit === rallySize && rng.chance(0.105) ? rng.int(1, 4) : 0;
      if (this.count === limit) break;
    }
  }

  get contagious() {
    return !!this.outbreak?.members.length && this.outbreak.age >= 0.6 && this.outbreak.age < 46;
  }

  get fade() {
    return this.outbreak?.alpha ?? 1;
  }

  readonly nearHorde = (x: number, y: number) => {
    if (!this.infected) return false;
    for (let i = 0; i < this.count; i++)
      if (this.condition[i] === Condition.Undead && square(x - this.x[i], y - this.y[i]) < 18 ** 2)
        return true;
    return false;
  };

  private warn(i: number, x: number, y: number, duration: number, delay: number) {
    if (this.condition[i] !== Condition.Civilian || this.delay[i] > 0 || this.panic[i] > duration - 0.45)
      return;
    if (!this.panic[i]) this.stats.scatter++;
    this.alarmX[i] = x;
    this.alarmY[i] = y;
    this.delay[i] = delay;
    this.panic[i] = duration;
  }

  // A collapse starts a wave at the impact point. Distant rows take
  // longer to react, even if the entire crowd is outside the camera.
  alarm(x: number, y: number, radius: number) {
    const center = this.field.cell(x, y);
    // Short-range alarms (hooves and stampedes) can occur several times per
    // tick. The index is one integration step old, so include a ring of slack.
    if (this.tick && center && radius <= 7) {
      const n = Math.ceil(radius / FIELD_STEP) + 1;
      const cx = center % N,
        cy = Math.floor(center / N);
      for (let row = Math.max(1, cy - n); row <= Math.min(N - 2, cy + n); row++)
        for (let col = Math.max(1, cx - n); col <= Math.min(N - 2, cx + n); col++)
          for (let i = this.heads[row * N + col]; i >= 0; i = this.next[i])
            if (i < this.count) this.warnInside(i, x, y, radius);
      return;
    }
    for (let i = 0; i < this.count; i++) this.warnInside(i, x, y, radius);
  }

  private warnInside(i: number, x: number, y: number, radius: number) {
    const r2 = square(x - this.x[i], y - this.y[i]);
    if (r2 < radius * radius) this.warn(i, x, y, 3.5, Math.sqrt(r2) * 0.061);
  }

  private expose(i: number) {
    this.condition[i] = Condition.Exposed;
    this.incubation[i] = 0.42 + (this.outfit[i] & 7) * 0.032;
    this.panic[i] = this.delay[i] = 0;
    this.stats.exposures++;
  }

  // Contact requires a walkable edge, including both sides of a diagonal.
  // People across thin walls, grade breaks and rubble cannot infect one another.
  private connected(a: number, b: number) {
    const f = this.field;
    if (!f.canStep(a, b)) return false;
    const d = Math.abs(a - b);
    if (d === 0 || d === 1 || d === N) return true;
    const side = a + (b % N > a % N ? 1 : -1);
    return f.canStep(a, side) && f.canStep(a, b + a - side);
  }

  exposeWalker(x: number, y: number) {
    if (!this.contagious || this.count >= capacity) return false;
    x = Math.fround(x);
    y = Math.fround(y);
    const k = this.field.cell(x, y);
    if (!k || !this.field.reachable(k)) return false;
    for (const off of adjacent) {
      const b = k + off;
      for (let j = this.heads[b]; j >= 0; j = this.next[j]) {
        if (
          this.condition[j] !== Condition.Undead ||
          square(x - this.x[j], y - this.y[j]) > 0.86 ** 2 ||
          !this.connected(k, b)
        )
          continue;
        const i = this.count++;
        this.tile[i] = k;
        this.x[i] = x;
        this.y[i] = y;
        this.z[i] = this.field.height(k);
        this.outfit[i] = mixSeed(i);
        this.expose(i);
        this.stats.transfers++;
        return true;
      }
    }
    return false;
  }

  private index() {
    this.heads.fill(empty);
    for (let i = 0; i < this.count; i++) {
      if (this.condition[i] === Condition.Gone) continue;
      const k = this.tile[i];
      this.next[i] = this.heads[k];
      this.heads[k] = i;
    }
    if (!this.outbreak) return;
    let i = capacity;
    for (const p of this.outbreak.members) {
      const k = this.field.cell(p.x, p.y);
      if (!k) continue;
      this.x[i] = p.x;
      this.y[i] = p.y;
      this.condition[i] = Condition.Undead;
      this.next[i] = this.heads[k];
      this.heads[k] = i++;
    }
  }

  private traffic(traffic: Traffic) {
    const f = this.field;
    // Visit only occupied cells around physical vehicles. A moving dozer
    // also has a forecast box in the traffic snapshot. It cannot hit anyone.
    let pressure = 0;
    for (const car of traffic.all) {
      if (car.deck || car.prop || (car.dozer && car !== traffic.dozer)) continue;
      const driver = car === traffic.dozer;
      const center = f.cell(car.x, car.y);
      if (!center) continue;
      const radius = driver
        ? Math.max(5.4, Math.min(9, 4 + car.speed * 0.48))
        : car.hl + (car.speed > 1 ? 2.2 : 0.6);
      const n = Math.ceil(radius / FIELD_STEP);
      const c = Math.cos(car.heading),
        s = Math.sin(car.heading);
      const first = Math.max(1, (center % N) - n),
        last = Math.min(N - 2, (center % N) + n);
      const low = Math.max(1, Math.floor(center / N) - n),
        high = Math.min(N - 2, Math.floor(center / N) + n);
      for (let row = low; row <= high; row++)
        for (let col = first; col <= last; col++) {
          for (let i = this.heads[row * N + col]; i >= 0; i = this.next[i]) {
            const dx = this.x[i] - car.x,
              dy = this.y[i] - car.y;
            const a = c * dx + s * dy,
              b = c * dy - s * dx;
            if (
              driver &&
              this.condition[i] === Condition.Undead &&
              Math.abs(a) < car.hl + 1.15 &&
              Math.abs(b) < car.hw + 1.05 &&
              !this.lift[i]
            )
              pressure++;
            if (i >= capacity) continue;
            if ((driver || car.speed > 1) && square(dx, dy) < radius * radius)
              this.warn(i, car.x, car.y, driver ? 2.55 : 1.65, 0.035 + (this.outfit[i] & 7) * 0.019);
            if (Math.abs(a) > car.hl + 0.23 || Math.abs(b) > car.hw + 0.21 || this.lift[i]) continue;
            const dir = b < 0 ? -1 : 1,
              side = dir * Math.min(10, 3.6 + car.speed * 0.68);
            const ahead = (a < 0 ? -1 : 1) * Math.min(4, car.speed * 0.32);
            this.vx[i] = c * ahead - s * side;
            this.vy[i] = s * ahead + c * side;
            if (car.speed > 1.35) {
              this.rise[i] = Math.min(5.5, 2.3 + 0.28 * car.speed);
              this.lift[i] = 0.01;
              if (this.sign[i]) this.toss[i] = 0.81;
              this.stats.deflections++;
            }
          }
        }
    }
    this.load = Math.min(1, Math.max(0, (pressure - 3) / 12)) * this.fade;
  }

  private steer(i: number, dt: number, spread: boolean) {
    const f = this.field,
      k = this.tile[i],
      x = this.x[i],
      y = this.y[i];
    const undead = this.condition[i] === Condition.Undead;
    let ux = 0,
      uy = 0;
    // One lookup per neighboring tile, regardless of crowd size.
    for (const off of adjacent) {
      const b = k + off;
      for (let j = this.heads[b]; j >= 0; j = this.next[j]) {
        if (i === j) continue;
        const dx = x - this.x[j],
          dy = y - this.y[j],
          r2 = dx * dx + dy * dy;
        if (
          !undead &&
          spread &&
          this.condition[j] === Condition.Undead &&
          r2 < 1.32 ** 2 &&
          this.connected(k, b)
        ) {
          if (r2 < 0.86 ** 2) {
            this.expose(i);
            this.vx[i] *= 0.25;
            this.vy[i] *= 0.25;
            return;
          }
          this.warn(i, this.x[j], this.y[j], 1.8, 0.3 + ((this.outfit[i] >>> 9) & 7) * 0.046);
        }
        if (r2 > 0.59 ** 2) continue;
        const repel = 5.5 * (0.59 / Math.max(0.02, Math.sqrt(r2)) - 1);
        ux += dx * repel;
        uy += dy * repel;
      }
    }
    const variant = this.outfit[i] & 15;
    if (undead) {
      const j = f.next(k);
      if (j !== k) {
        const dx = f.x(j) - x,
          dy = f.y(j) - y;
        const pace = (1.08 + 0.023 * variant) / Math.max(0.18, Math.sqrt(dx * dx + dy * dy));
        ux += dx * pace;
        uy += dy * pace;
      }
    } else if (this.panic[i] > 0 && !this.delay[i]) {
      const dx = x - this.alarmX[i],
        dy = y - this.alarmY[i];
      const speed = (3.8 + 0.08 * variant) / Math.max(0.1, Math.sqrt(dx * dx + dy * dy));
      const fan = (variant - 7.5) * 0.06;
      ux += (dx - dy * fan) * speed;
      uy += (dy + dx * fan) * speed;
    } else {
      const phase = this.time * 0.87 + variant;
      const dx = this.homeX[i] - x + 0.17 * Math.sin(phase),
        dy = this.homeY[i] - y + 0.14 * Math.cos(phase);
      const pace = 1.4 / Math.max(1, Math.sqrt(dx * dx + dy * dy));
      ux += dx * pace;
      uy += dy * pace;
    }
    const ease = Math.min(1, dt * 10);
    this.vx[i] += (ux - this.vx[i]) * ease;
    this.vy[i] += (uy - this.vy[i]) * ease;
  }

  step(town: Town, traffic: Traffic, dt: number) {
    this.tick++;
    this.time += dt;
    const f = this.field,
      d = traffic.dozer;
    const active = !!this.outbreak?.members.length;
    if (!active && this.tick % 12 === 1) f.route(town, town.spawnX, town.spawnY);
    const spread = this.contagious;
    // Complete all incubations before testing any contacts. Neither slot
    // order nor render frame rate can advance a second generation in a tick.
    if (this.outbreak) {
      for (let i = 0; i < this.count; i++) {
        const state = this.condition[i];
        if (state === Condition.Civilian || state === Condition.Gone) continue;
        if (!active) this.condition[i] = Condition.Gone;
        else if (state === Condition.Exposed && (this.incubation[i] -= dt) <= 0) {
          this.condition[i] = Condition.Undead;
          this.infected++;
          this.sign[i] = 0;
        }
      }
      if (!active) {
        this.infected = 0;
        this.condition.fill(Condition.Gone, capacity);
        this.outbreak = undefined;
      }
    }
    this.index();
    this.traffic(traffic);
    for (let i = 0; i < this.count; i++) {
      if (this.condition[i] === Condition.Gone) continue;
      if (this.toss[i] && (this.toss[i] = Math.max(0, this.toss[i] - dt)) === 0) this.sign[i] = 0;
      if (this.delay[i]) this.delay[i] = Math.max(0, this.delay[i] - dt);
      else if (this.panic[i]) this.panic[i] = Math.max(0, this.panic[i] - dt);
      const x = this.x[i],
        y = this.y[i],
        k = this.tile[i];
      if (this.lift[i]) {
        this.rise[i] -= 18 * dt;
        this.lift[i] = Math.max(0, this.lift[i] + dt * this.rise[i]);
        if (!this.lift[i]) {
          this.vx[i] *= 0.28;
          this.vy[i] *= 0.28;
        }
      } else if (this.condition[i] === Condition.Exposed) {
        this.vx[i] *= 0.85;
        this.vy[i] *= 0.85;
      } else {
        // Perception is staggered at 60 / 15 / 5 Hz, based solely on
        // simulation distance and urgency. Always integrate at the fixed step.
        const r2 = square(x - d.x, y - d.y);
        const period = r2 < 6 ** 2 ? 1 : active || this.panic[i] || r2 < 16 ** 2 ? 4 : 12;
        if ((i + this.tick) % period === 0) this.steer(i, dt * period, spread);
      }
      // Check the exact Float32 values that the pool will retain. Near
      // the last open cell, rounding *after* validation can cross its edge.
      let u = Math.fround(x + dt * this.vx[i]),
        v = Math.fround(y + dt * this.vy[i]);
      let next = f.cell(u, v);
      if (next !== k && !this.connected(k, next)) {
        if (f.canStep(k, f.cell(u, y))) {
          v = y;
          this.vy[i] = 0;
        } else {
          u = x;
          this.vx[i] = 0;
          if (!f.canStep(k, f.cell(x, v))) {
            v = y;
            this.vy[i] = 0;
          }
        }
        next = f.cell(u, v);
      }
      this.x[i] = u;
      this.y[i] = v;
      this.tile[i] = next;
      this.z[i] = f.height(next);
      this.stride[i] = (this.stride[i] + dt * Math.sqrt(square(this.vx[i], this.vy[i]))) % 1;
    }
  }
}
