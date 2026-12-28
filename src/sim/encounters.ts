import { mixSeed, Rng } from '../game/rng';
import { regionById } from '../world/regions';
import { heightAt } from '../world/elevation';
import type { footpaths } from '../world/footpaths';
import type { Town } from '../world/town';
import type { obstacles } from '../vehicle/traffic';
import type { WorldEvent } from '../structure/types';
import { EncounterField } from './encounterField';

type Traffic = ReturnType<typeof obstacles>;
type Site = Pick<Town, 'seed' | 'season' | 'regionId'>;
export type Species = 'zombie' | 'moose' | 'raccoon';

// Map deployments have their own recorded seed. Direct links and older
// recordings fall back to the town seed. Never roll again during a run.
export function encounterFor(site: Site, mapSeed = site.seed): Species | undefined {
  const roll = mixSeed(site.seed ^ Math.imul(mapSeed, 0x9e3779b1) ^ 0x10c7beef);
  if (site.season === 'autumn' && (roll & 63) === 0) return 'zombie';
  if ((roll & 192) === 0 && regionById(site.regionId)?.country === 'CA') return 'moose';
  if ((roll & 1792) === 0) return 'raccoon';
}

export interface Creature {
  id: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vy: number;
  pace: number;
  stride: number;
  phase: number;
  turn: number;
  stagger: number;
  scale: number;
}

const ground = (town: Town, x: number, y: number) =>
  town.network.grade ? heightAt(town.network.grade, x, y) : 0;
const sq = (x: number, y: number) => x * x + y * y;
const clamp = (x: number, limit: number) => Math.max(-limit, Math.min(limit, x));

// A finite encounter shares a flow field and a single noise/flight decision.
// Individuals have different gaits, push apart and steer around moving cars.
export class Encounter {
  readonly members: Creature[] = [];
  readonly field: EncounterField;
  private readonly rng: Rng;
  private goalX = 0;
  private goalY = 0;
  private decision = 0;
  private routeTime = 0;
  private panic = 0;
  private sound = 0;
  private soundX = 0;
  private soundY = 0;
  private readonly spacing: number;
  age = 0;
  alpha = 1;

  static create(town: Town, paths: ReturnType<typeof footpaths>, mapSeed?: number) {
    const kind = encounterFor(town, mapSeed);
    if (!kind) return;
    const encounter = new Encounter(town, paths, kind);
    if (encounter.members.length >= (kind === 'zombie' ? 15 : 2)) return encounter;
  }

  private constructor(
    town: Town,
    paths: ReturnType<typeof footpaths>,
    readonly kind: Species,
  ) {
    const rng = (this.rng = new Rng(mixSeed(town.seed ^ 0xe171fe)));
    const moose = kind === 'moose',
      undead = kind === 'zombie';
    this.spacing = moose ? 1.88 : undead ? 0.84 : 0.74;
    this.field = new EncounterField(town, paths.clear, moose ? 0.58 : 0.28);
    const spots = this.field.formation(
      town,
      paths.clear,
      moose ? 4 : undead ? 38 : 7,
      moose ? 1.95 : undead ? 0.99 : 0.86,
      !undead,
    );
    for (const [id, tile] of spots.entries()) {
      const x = this.field.x(tile) + rng.range(-0.09, 0.09),
        y = this.field.y(tile) + rng.range(-0.09, 0.09);
      const heading = undead
        ? Math.atan2(town.spawnY - y, town.spawnX - x)
        : town.spawnHeading + rng.range(-0.7, 0.7);
      this.members.push({
        id,
        x,
        y,
        z: ground(town, x, y),
        vx: 0,
        vy: 0,
        heading,
        pace: rng.range(0.85, 1.14),
        stride: rng.next(),
        phase: rng.next() * 6.28,
        turn: rng.range(-1, 1),
        stagger: 0,
        scale: moose ? (id === 0 ? 1.07 : id === 3 ? 0.76 : 0.94) : rng.range(0.86, 1.1),
      });
    }
    this.goalX = this.members[0]?.x ?? 0;
    this.goalY = this.members[0]?.y ?? 0;
    this.decision = 3.6;
    if (undead) this.alpha = 0;
  }

  get running() {
    return this.panic > 0;
  }
  react(events: readonly WorldEvent[], nearbyHorde?: (x: number, y: number) => boolean) {
    for (const e of events) {
      if (e.kind !== 'collapse' && e.kind !== 'blast' && e.kind !== 'fireball') continue;
      if (!this.members.some((p) => sq(p.x - e.x, p.y - e.y) < 18 ** 2) && !nearbyHorde?.(e.x, e.y)) continue;
      this.soundX = e.x;
      this.soundY = e.y;
      this.sound = 3.2;
      this.routeTime = 0;
      break;
    }
  }

  private plan(town: Town, traffic: Traffic) {
    const d = traffic.dozer;
    if (this.kind === 'zombie') {
      this.goalX = this.sound > 0 ? this.soundX : d.x;
      this.goalY = this.sound > 0 ? this.soundY : d.y;
    } else {
      let x = 0,
        y = 0;
      for (const p of this.members) {
        x += p.x;
        y += p.y;
      }
      x /= this.members.length;
      y /= this.members.length;
      let tx = this.soundX,
        ty = this.soundY;
      let danger = this.sound > 0;
      if (!d.deck && this.members.some((p) => sq(p.x - d.x, p.y - d.y) < (d.speed > 1 ? 7.1 : 4.6) ** 2)) {
        danger = true;
        tx = d.x;
        ty = d.y;
      }
      if (danger) {
        const distance = Math.max(0.1, Math.hypot(x - tx, y - ty));
        this.goalX = x + ((x - tx) * 15) / distance;
        this.goalY = y + ((y - ty) * 15) / distance;
        this.panic = 2.8;
        this.decision = 3.6;
      } else if (this.decision <= 0) {
        const angle = this.rng.range(0, 6.28);
        this.goalX = x + Math.cos(angle) * 6;
        this.goalY = y + Math.sin(angle) * 6;
        this.decision = this.rng.range(8, 13);
      }
    }
    this.field.route(town, this.goalX, this.goalY);
  }

  step(town: Town, traffic: Traffic, dt: number) {
    this.age += dt;
    const zombie = this.kind === 'zombie',
      moose = this.kind === 'moose';
    if (zombie) {
      this.alpha = Math.max(0, Math.min(1, this.age * 1.4, (48 - this.age) / 2));
      if (this.age >= 48) {
        this.members.length = 0;
        return;
      }
    }
    this.sound = Math.max(0, this.sound - dt);
    this.panic = Math.max(0, this.panic - dt);
    this.decision -= dt;
    this.routeTime -= dt;
    if (this.routeTime <= 0) {
      this.plan(town, traffic);
      this.routeTime = 0.2;
    }
    const f = this.field;
    const run = this.running;
    const pace = zombie ? 1.18 : run ? (moose ? 5.75 : 4.25) : moose ? 0.65 : 0.8;
    for (const p of this.members) {
      p.stagger = Math.max(0, p.stagger - dt);
      const i = f.cell(p.x, p.y),
        j = f.next(i);
      const dx = f.x(j) - p.x,
        dy = f.y(j) - p.y;
      // Rest in a loose cluster instead of piling onto the same destination.
      const rest = !zombie && !run && sq(p.x - this.goalX, p.y - this.goalY) < (moose ? 3 : 1.65) ** 2;
      const drag = zombie ? 0.95 + 0.18 * Math.sin(p.stride * 6.28) : 1;
      const v = rest || j === i ? 0 : (pace * p.pace * drag) / Math.max(0.1, Math.hypot(dx, dy));
      let vx = dx * v,
        vy = dy * v;
      for (const q of this.members) {
        if (p === q) continue;
        const u = p.x - q.x,
          w = p.y - q.y,
          l2 = sq(u, w);
        if (l2 >= this.spacing ** 2) continue;
        const pressure = (this.spacing / Math.max(0.03, Math.sqrt(l2)) - 1) * 5;
        vx += u * pressure;
        vy += w * pressure;
      }
      // Deflect sideways at the blade and at bumpers. Keep this one-way:
      // animal and horde contacts never move a car or award demolition cash.
      for (const car of traffic.all) {
        // Traffic also reserves a future dozer position. Only the real
        // machine can push a creature or knock a shambler off balance.
        if (car.deck || car.prop || (car.dozer && car !== traffic.dozer) || sq(car.x - p.x, car.y - p.y) > 25)
          continue;
        const c = Math.cos(car.heading),
          s = Math.sin(car.heading);
        const x = p.x - car.x,
          y = p.y - car.y;
        const a = c * x + s * y,
          b = c * y - s * x;
        const width = car.hw + (moose ? 1 : 0.58),
          length = car.hl + (moose ? 1.3 : 0.7);
        if (Math.abs(a) >= length || Math.abs(b) >= width) continue;
        const shove = Math.min(10, 3 + car.speed) * (b === 0 ? p.turn : Math.sign(b));
        const outward = clamp(a, 1) * (length - Math.abs(a)) * 2.5;
        vx += c * outward - s * shove;
        vy += s * outward + c * shove;
        if (car.speed > 1 && zombie) p.stagger = 0.48;
        if (!zombie && car.speed > 1 && !car.dozer && !run) {
          this.sound = 0.5;
          this.soundX = car.x;
          this.soundY = car.y;
        }
      }
      const ease = Math.min(1, dt * (run || p.stagger ? 12 : 6));
      p.vx += (vx - p.vx) * ease;
      p.vy += (vy - p.vy) * ease;
      const x = p.x + p.vx * dt,
        y = p.y + p.vy * dt;
      if (!f.canStep(i, f.cell(x, p.y))) p.vx = 0;
      if (!f.canStep(i, f.cell(p.x, y))) p.vy = 0;
      if (!f.canStep(i, f.cell(x, y)) && p.vx && p.vy) p.vy = 0;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed < 0.04) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = ground(town, p.x, p.y);
      const turn = Math.atan2(p.vy, p.vx) - p.heading;
      p.heading += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), dt * (run ? 7 : 4));
      p.stride =
        (p.stride + (dt * speed) / (moose ? (run ? 3 : 1.45) : zombie ? 0.93 : run ? 1.16 : 0.64)) % 1;
    }
  }
}
