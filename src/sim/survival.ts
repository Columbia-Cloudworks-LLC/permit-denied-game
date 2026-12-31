import { droneCount, type SurvivalKit } from '../game/career';
import { approach, clamp, wrapAngle } from '../game/math';
import { Rng } from '../game/rng';
import type { WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import type { VehicleState } from '../vehicle/types';
import type { Town } from '../world/town';
import { sightBlocked } from '../vehicle/traffic';

type Point = { x: number; y: number };
type Scrap = Point & { value: number; life: number };
export type Drone = Point & {
  cargo: number;
  target?: Scrap;
  heading: number;
  bank: number;
  pitch: number;
  altitude: number;
};
type Attack = Point & { source: VehicleState; delay: number; damage: number; hit?: boolean };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function streetBlocked(town: Town, v: VehicleState, dz: Dozer) {
  if (v.deckId !== dz.deckId || dz.fall) return true;
  return !v.deckId && sightBlocked(town, v.x, v.y, dz.x, dz.y);
}

// Arcade pressure per response tier. The warning stays at the original target:
// a moving player can avoid even an accurate shot.
export const FIRE: Record<string, { period: number; accuracy: number; damage: number }> = {
  'police-cruiser': { period: 3.6, accuracy: 0.43, damage: 6 },
  'state-interceptor': { period: 3.0, accuracy: 0.55, damage: 7 },
  'tactical-van': { period: 2.5, accuracy: 0.64, damage: 8 },
  'guard-humvee': { period: 2.0, accuracy: 0.76, damage: 9 },
  'guard-troop-truck': { period: 2.4, accuracy: 0.72, damage: 9 },
};
export const WARNING = 0.55;
const CRUISE_HEIGHT = 3.05;
const STOCK = { armor: 0, engine: 0, drone: 0, recovery: 0 };

export class Survival {
  readonly maxArmor: number;
  readonly maxEngine: number;
  armor: number;
  engine: number;
  readonly drones: Drone[];
  readonly scrap: Scrap[] = [];
  readonly attacks: Attack[] = [];
  readonly kit: SurvivalKit;
  private next = new WeakMap<VehicleState, number>();
  private salvaged = new WeakSet<VehicleState>();
  private rng: Rng;
  private breaches = 0;
  private spare = true;
  private ready = 0;
  time = 0;
  hit = 0;
  repair = 0;
  restored = 0;
  fired = false;
  restarted = false;

  constructor(seed: number, at: Point, kit = STOCK) {
    this.rng = new Rng(seed ^ 0xaacc59);
    this.kit = kit;
    this.armor = this.maxArmor = 100 + kit.armor * 10;
    this.engine = this.maxEngine = 100 + kit.engine * 10;
    const count = droneCount(kit.drone);
    this.drones = Array.from({ length: count }, (_, i) => {
      const angle = (i * 2 * Math.PI) / count;
      return {
        x: at.x + 2 * Math.cos(angle),
        y: at.y + 2 * Math.sin(angle),
        cargo: 0,
        heading: angle + Math.PI / 2,
        bank: 0,
        pitch: 0,
        altitude: CRUISE_HEIGHT,
      };
    });
  }

  damage(amount: number) {
    const loss = Math.round(amount * (1 - this.kit.armor * 0.02));
    this.engine = Math.max(0, this.engine - Math.max(0, loss - this.armor));
    this.armor = Math.max(0, this.armor - loss);
    this.hit = 0.22;
  }

  restart() {
    if (!this.spare || this.kit.engine < 10) return false;
    this.spare = false;
    this.restarted = true;
    this.engine = Math.max(this.engine, 40);
    return true;
  }

  private drop(at: Point, value: number) {
    if (this.scrap.length >= 48) {
      const oldest = this.scrap.findIndex((s) => !this.drones.some((d) => d.target === s));
      this.scrap.splice(oldest, 1);
    }
    this.scrap.push({ x: at.x, y: at.y, value, life: 22 });
  }

  private fly(d: Drone, i: number, dz: Dozer, dt: number) {
    const level = this.kit.drone;
    const reach = 14 + 2 * level;
    if (d.target && (distance(d.target, dz) > reach + 4 || d.target.life <= 0)) d.target = undefined;
    if (!d.target && !d.cargo && this.armor < this.maxArmor) {
      let best = 0;
      for (const s of this.scrap) {
        if (s.life <= 0 || distance(s, dz) > reach || this.drones.some((other) => other.target === s)) continue;
        const score = s.value / (2 + distance(s, d) + distance(s, dz));
        if (score > best) {
          best = score;
          d.target = s;
        }
      }
    }
    const angle = this.time * 1.15 + (i * 2 * Math.PI) / this.drones.length;
    const orbit = { x: dz.x + 2 * Math.cos(angle), y: dz.y + 2 * Math.sin(angle) };
    const goal = d.target ?? (d.cargo && this.armor < this.maxArmor ? dz : orbit);
    const speed = 13 * (1 + 0.1 * level) * (this.armor === 0 && level >= 4 ? 1.4 : 1);
    const move = Math.min(1, (Math.max(speed, Math.hypot(dz.vx, dz.vy) + 5) * dt) / Math.max(0.001, distance(goal, d)));
    const dx = goal.x - d.x,
      dy = goal.y - d.y;
    const turn = wrapAngle(Math.atan2(dy, dx) - d.heading);
    d.heading = wrapAngle(d.heading + clamp(turn, -dt * 6, dt * 6));
    d.bank = approach(d.bank, clamp(-turn * 0.48 - (goal === orbit ? 0.12 : 0), -0.38, 0.38), 2.8 * dt);
    d.pitch = approach(d.pitch, goal === orbit ? 0.065 : 0.24, 1.2 * dt);
    // Descend to collect scrap, then climb before hovering above the engine.
    const altitude = d.target ? 0.65 + Math.min(CRUISE_HEIGHT - 0.65, distance(d, goal) * 0.38) : CRUISE_HEIGHT;
    d.altitude = approach(d.altitude, altitude, 7 * dt);
    d.x += (goal.x - d.x) * move;
    d.y += (goal.y - d.y) * move;
    if (d.target && d.altitude < 0.92 && distance(d, d.target) < 0.45) {
      for (const s of this.scrap) {
        if (s.life <= 0 || (s !== d.target && (level < 3 || distance(s, d) > 1.8 || d.cargo >= 5 + level))) continue;
        d.cargo += Math.round(s.value * (1 + 0.05 * level));
        s.life = 0;
      }
      d.target = undefined;
    }
    if (d.cargo && d.altitude > 2.15 && distance(d, dz) < 0.8 && this.armor < this.maxArmor && this.engine > 0) {
      this.restored = Math.min(this.maxArmor - this.armor, d.cargo);
      this.armor += this.restored;
      d.cargo = level >= 5 ? Math.min(20, d.cargo - this.restored) : 0;
      this.repair = 0.65;
    }
  }

  step(town: Town, dz: Dozer, events: readonly WorldEvent[], dt: number) {
    this.time += dt;
    this.hit = Math.max(0, this.hit - dt);
    this.repair = Math.max(0, this.repair - dt);
    this.fired = this.restarted = false;
    for (let i = this.scrap.length - 1; i >= 0; i--) {
      if ((this.scrap[i].life -= dt) <= 0) this.scrap.splice(i, 1);
    }
    for (const e of events) {
      if (e.kind === 'breach' && ++this.breaches % 6 === 1)
        this.drop(e, e.material === 'metal' || e.material === 'concrete' ? 5 : 2);
      if (e.kind === 'machine-break') this.drop(e, 10);
      if (e.kind === 'cash' && e.demolitionBonus) this.drop(e, this.rng.chance(0.12) ? 30 : 10);
    }
    // Check after all contact/attachment substeps and before the tow pass. No
    // detached projectiles survive their source. Tracer tails last only 120 ms.
    for (let i = this.attacks.length - 1; i >= 0; i--) {
      const a = this.attacks[i];
      a.delay -= dt;
      if (a.source === town.countyWorks?.detail?.pinned || a.source === town.countyWorks?.detail?.lead || a.source.status !== 'operational' || !town.vehicles.includes(a.source) || a.delay < -0.12) {
        this.attacks.splice(i, 1);
      } else if (a.delay <= 0 && a.hit === undefined) {
        a.hit = distance(dz, a) < 1.45 && distance(dz, a.source) < 18 && !streetBlocked(town, a.source, dz);
        this.fired = true;
        if (a.hit) this.damage(a.damage);
      }
    }
    const pressure = Math.min(1, (town.authority?.overtime ?? 0) / 180);
    for (const v of town.vehicles) {
      if (v.traffic?.role !== 'police') continue;
      if (v.status === 'wreck' && !this.salvaged.has(v)) {
        this.salvaged.add(v);
        this.drop(v, 20);
      }
      const unit = town.countyWorks?.detail;
      if (town.countyWorks?.siege?.locked) continue;
      if (unit && (v === unit.lead || v === unit.pinned)) continue;
      const spec = FIRE[v.definitionId];
      if (!spec || v.status !== 'operational' || distance(dz, v) > 16) continue;
      if (!this.next.has(v)) this.next.set(v, this.time + this.rng.range(0.7, 1.8));
      if (this.time < this.ready || this.time < this.next.get(v)!) continue;
      this.next.set(v, this.time + 0.4);
      if (streetBlocked(town, v, dz)) continue;
      const angle = this.rng.next() * Math.PI * 2;
      const miss = this.rng.chance(spec.accuracy) ? 0.25 : 3.4;
      this.attacks.push({
        source: v,
        x: dz.x + Math.cos(angle) * miss,
        y: dz.y + Math.sin(angle) * miss,
        delay: WARNING,
        damage: spec.damage,
      });
      this.ready = this.time + 0.55 - pressure * 0.22;
      this.next.set(v, this.time + spec.period * (1 - pressure * 0.3));
    }
    this.drones.forEach((d, i) => this.fly(d, i, dz, dt));
  }
}
