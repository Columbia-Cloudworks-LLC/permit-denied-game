import { PARTICLE_CAP } from "../game/constants";
import { Rng } from "../game/rng";
import type { Particle, ParticleKind } from "../structure/types";

export class ParticlePool {
  ownerAt?: (x: number, y: number) => string | undefined;
  readonly items: Particle[] = [];
  private readonly rng = new Rng(0x51f00d);

  constructor() {
    for (let i = 0; i < PARTICLE_CAP; i++) {
      this.items.push({
        alive: false,
        kind: "dust",
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        rot: 0,
        spin: 0,
        settled: false,
      });
    }
  }

  clear(): void {
    for (const p of this.items) p.alive = false;
  }

  reseed(seed = 0x51f00d): void {
    this.rng.reset(seed);
    this.clear();
  }

  spawn(
    kind: ParticleKind,
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    up = 3.2,
    owner?: string,
    tint?: number,
  ): void {
    let n = 0;
    for (const p of this.items) {
      if (n >= count) return;
      if (p.alive && !p.settled) continue;
      this.launch(p, kind, x, y, z, speed, up, owner, tint);
      n++;
    }
  }

  /** Sparks off a scraping edge, thrown with velocity (vx, vy) plus a little scatter. */
  sparks(x: number, y: number, vx: number, vy: number, count: number, scatter: number): void {
    let n = 0;
    for (const p of this.items) {
      if (n >= count) return;
      if (p.alive && !p.settled) continue;
      this.launch(p, "spark", x, y, 0.06, scatter, 2.2);
      p.vx += vx;
      p.vy += vy;
      n++;
    }
  }

  private launch(p: Particle, kind: ParticleKind, x: number, y: number, z: number, speed: number, up: number, owner?: string, tint?: number): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const sp = this.rng.range(0.2, 1) * speed;
    p.yardOwner = owner ?? this.ownerAt?.(x, y);
    p.alive = true;
    p.kind = kind;
    p.x = x + this.rng.range(-0.15, 0.15);
    p.y = y + this.rng.range(-0.15, 0.15);
    p.z = Math.max(0.05, z + this.rng.range(-0.2, 0.4));
    p.vx = Math.cos(ang) * sp;
    p.vy = Math.sin(ang) * sp;
    p.vz = this.rng.range(0.4, 1) * up;
    p.maxLife = particleLife(kind, this.rng);
    p.life = p.maxLife;
    p.size = particleSize(kind, this.rng);
    p.rot = this.rng.range(0, Math.PI * 2);
    p.spin = this.rng.range(-8, 8);
    p.settled = false;
    p.tint = tint;
  }

  cropFrags(x: number, y: number, z: number, count: number, tint: number, owner?: string): void {
    this.spawn("crop", x, y, z, count, 1.35, 2.1, owner, tint);
  }

  radialDust(x: number, y: number, radius: number, count: number, owner?: string): void {
    let n = 0;
    for (const p of this.items) {
      if (n >= count) break;
      if (p.alive && !p.settled) continue;
      const a = this.rng.range(0, Math.PI * 2), speed = this.rng.range(3, 7);
      Object.assign(p, { alive: true, settled: false, kind: 'dust', yardOwner: owner ?? this.ownerAt?.(x, y),
        x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, z: this.rng.range(.3, 1.5),
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: 2.2,
        life: 1.1, maxLife: 1.1, size: this.rng.range(.5, 1.1), rot: a, spin: .3, tint: undefined });
      n++;
    }
  }

  burst(kind: ParticleKind, x: number, y: number, z: number, mag: number, owner?: string): void {
    const chunks = kind === "dust" || kind === "crop" ? 0 : Math.min(18, 4 + Math.floor(mag * 3));
    const dust = Math.min(22, 6 + Math.floor(mag * 4));
    if (chunks) this.spawn(kind, x, y, z, chunks, 2.4 + mag, 4 + mag, owner);
    this.spawn("dust", x, y, z, dust, 1.6 + mag * 0.6, 1.8, owner, DUST_TINT[kind]);
  }

  collapseCloud(x: number, y: number, z: number, dx: number, dy: number, kind?: ParticleKind): void {
    this.spawn("dust", x, y, z, 28, 3.4, 2.2, undefined, kind && DUST_TINT[kind]);
    for (const p of this.items) {
      if (!p.alive || p.kind !== "dust") continue;
      if (Math.hypot(p.x - x, p.y - y) > 0.8) continue;
      p.vx += dx * 2.8;
      p.vy += dy * 2.8;
    }
  }

  /** Pressurised refrigerant letting go: a tight white jet that billows and rises. */
  refrigerantPuff(x: number, y: number, z: number, mag: number): void {
    this.spawn("steam", x, y, z, Math.min(16, 6 + Math.floor(mag * 6)), 1.5 + mag, 2.6 + mag * 1.4);
  }

  /** Greasy kitchen exhaust: a slow dark plume that hangs over the roof. */
  sootPlume(x: number, y: number, z: number, mag: number): void {
    this.spawn("soot", x, y, z, Math.min(14, 5 + Math.floor(mag * 6)), 0.9 + mag * 0.5, 1.6 + mag);
  }

  /** Open flame: a few buoyant tongues that rise and gutter out. */
  flames(x: number, y: number, z: number, count: number, spread = 0.5): void {
    this.spawn("flame", x, y, z, count, spread, 1.4);
  }

  /** Sheet metal thrown high: big tumbling plates that sail up and clatter back down. */
  sheets(x: number, y: number, z: number, count: number, up: number): void {
    let n = 0;
    for (const p of this.items) {
      if (n >= count) return;
      if (p.alive && !p.settled) continue;
      this.launch(p, "metal", x, y, z, 3.2, up);
      p.size = this.rng.range(2, 3.4);
      p.maxLife = p.life = this.rng.range(2.6, 3.4);
      n++;
    }
  }

  /** A rolling cloud in a colour of its own: grain dust, say. */
  cloud(x: number, y: number, z: number, count: number, speed: number, tint: number): void {
    this.spawn("steam", x, y, z, count, speed, 2.4, undefined, tint);
  }

  /** A live conductor shorting: a brief crackle of blue-white sparks. */
  arcSparks(x: number, y: number, z: number, mag: number): void {
    this.spawn("arc", x, y, z, Math.min(14, 6 + Math.floor(mag * 6)), 3 + mag * 2, 3.4);
  }

  step(dt: number): void {
    for (const p of this.items) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      if (!p.settled) flyParticle(p, dt);
    }
  }
}

/** Dust takes the colour of what broke: pink mortar, grey cement, pale sawdust, rust, glass frost. */
export const DUST_TINT: Partial<Record<ParticleKind, number>> = { brick: 0xb88f7c, concrete: 0xb2aea2, wood: 0xcdab74, metal: 0x8f8880, glass: 0xdfe9ec };

function particleLife(kind: ParticleKind, rng: Rng): number {
  if (kind === "spark") return rng.range(0.16, 0.38);
  if (kind === "arc") return rng.range(0.08, 0.24);
  if (kind === "steam") return rng.range(0.5, 1.1);
  if (kind === "soot") return rng.range(0.9, 1.8);
  if (kind === "flame") return rng.range(0.3, 0.62);
  return kind === "dust" || kind === "crop" ? rng.range(0.28, 0.7) : rng.range(0.9, 2.4);
}

function particleSize(kind: ParticleKind, rng: Rng): number {
  if (kind === "dust") return rng.range(0.18, 0.45);
  if (kind === "steam" || kind === "soot") return rng.range(0.22, 0.5);
  if (kind === "flame") return rng.range(0.2, 0.46);
  return kind === "crop" ? rng.range(0.06, 0.14) : rng.range(0.08, 0.22);
}

/** Light dust and crop chaff float and settle on first touch; heavy chips bounce until slow. */
const floats = (p: Particle) => p.kind === "dust" || p.kind === "crop";

/** Steam and soot are buoyant: they slow, lift and fade in the air and never settle. */
export const isVapor = (kind: ParticleKind): kind is "steam" | "soot" => kind === "steam" || kind === "soot";

/** How fast each buoyant kind settles into its rise. */
const RISE: Partial<Record<ParticleKind, number>> = { steam: 1.5, soot: 0.9, flame: 2.6 };

function flyVapor(p: Particle, dt: number): void {
  const drag = 1 - 2.6 * dt;
  p.vx *= drag;
  p.vy *= drag;
  p.vz += ((RISE[p.kind] ?? 0.9) - p.vz) * Math.min(1, 3 * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z = Math.max(0.05, p.z + p.vz * dt);
}

function flyParticle(p: Particle, dt: number): void {
  if (isVapor(p.kind) || p.kind === "flame") {
    flyVapor(p, dt);
    return;
  }
  p.vx *= 1 - 1.4 * dt;
  p.vy *= 1 - 1.4 * dt;
  p.vz -= (floats(p) ? 4.5 : 18) * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  p.rot += p.spin * dt;
  if (p.z > 0) return;
  p.z = 0;
  // Sparks wink out on the pavement instead of settling into chips.
  if (p.kind === "spark" || p.kind === "arc") {
    p.life = Math.min(p.life, 0.05);
    return;
  }
  p.vz *= -0.28;
  p.vx *= 0.55;
  p.vy *= 0.55;
  if (!floats(p) && Math.abs(p.vz) >= 1.1) return;
  p.settled = true;
  p.vz = 0;
  p.vx = 0;
  p.vy = 0;
  if (floats(p)) p.life = Math.min(p.life, 0.35);
}

export function debrisKind(material: string): ParticleKind {
  if (material === "wood") return "wood";
  if (material === "brick") return "brick";
  if (material === "metal") return "metal";
  if (material === "glass") return "glass";
  return "concrete";
}
