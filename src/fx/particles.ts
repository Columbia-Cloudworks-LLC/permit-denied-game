import { WallHits } from './wallHits';
import { PARTICLE_CAP } from "../game/constants";
import { Rng } from "../game/rng";
import type { Particle, ParticleKind } from "../structure/types";

const EJECTA_CAP = 160;

export class ParticlePool {
  ownerAt?: (x: number, y: number) => string | undefined;
  readonly items: Particle[] = [];
  readonly wallHits = new WallHits();
  private readonly rng = new Rng(0x51f00d);

  // Cosmetic ejecta never take slots from sparks or chips that deposit physical mass.
  readonly ejecta: Particle[] = [];
  private readonly spray = new Rng(71);
  private cursor = 0;
  wet = false;
  wind = 0;

  plume(kind: ParticleKind, x: number, y: number, z: number, dx: number, dy: number, force: number, count: number, vent = false): void {
    const rng = this.spray;
    const powder = kind === "metal" || kind === "glass" ? .18 : kind === "wood" ? .65 : 1;
    const clouds = Math.ceil(count * powder * (this.wet ? .35 : 1));
    for (let i = 0; i < clouds + count; i++) {
      const dust = i < clouds, low = dust && i % 2 === 0;
      const side = (i % 4 < 2 ? 1 : -1) * rng.range(.12, 1.25);
      const along = vent ? rng.range(.6,1.7) : rng.range(-1.25, 1.15);
      const speed = force * (dust ? 2.7 : 4);
      const life = dust ? (low ? rng.range(.8, 1.6) : rng.range(2.1, 4.3)) : rng.range(.65, 1.5);
      const p: Particle = {
        kind: dust ? "dust" : kind, plume: dust, alive: true, settled: false,
        x: x - dy * side * .6, y: y + dx * side * .6, z: low ? .14 : z,
        vx: (dx * along - dy * side) * speed, vy: (dy * along + dx * side) * speed,
        vz: low ? .44 : rng.range(1.6, dust ? 4 : 7) * force,
        life, maxLife: life, size: rng.range(.65, 1.15) * (dust ? force : .36),
        rot: rng.range(0, 6.28), spin: rng.range(-8, 8), tint: DUST_TINT[kind],
      };
      this.ejecta[this.cursor] = p;
      this.cursor = (this.cursor + 1) % EJECTA_CAP;
    }
  }

  /** Local cosmetic fragments share the bounded ejecta pool and its independent RNG. */
  scatter(x:number, y:number, z:number, shape:NonNullable<Particle['shape']>, count:number,
          speed:number, lift:number, colors:number[]):void {
    const rng=this.spray;
    for(let i=0;i<count;i++){
      const angle=rng.range(0,Math.PI*2), v=speed*rng.range(.35,1);
      const life=shape==='drop'?1.1:2.2;
      this.ejecta[this.cursor]={
        alive:true, settled:false, kind:shape==='ticket'?'crop':'wood', shape, paper:shape==='ticket',
        x,y,z, vx:v*Math.cos(angle), vy:v*Math.sin(angle), vz:lift*rng.range(.5,1),
        rot:angle, spin:rng.range(-9,9), size:.32, life,maxLife:life,tint:colors[i%colors.length]!,
      };
      this.cursor=(this.cursor+1)%EJECTA_CAP;
    }
  }

  papers(x: number, y: number, z: number): void {
    const rng = this.spray;
    for (let i=0; i<7; i++) {
      const life = rng.range(1.8,3.1);
      this.ejecta[this.cursor] = {
        alive:true, kind:"crop", paper:true, settled:false, x,y,z, life,maxLife:life,
        vx:rng.range(-3,3), vy:rng.range(-3,3), vz:rng.range(1.5,4),
        size:.4, rot:i, spin:rng.range(-5,5), tint:0xfff6d9,
      };
      this.cursor = (this.cursor+1)% EJECTA_CAP;
    }
  }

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
    this.wallHits.recent.length = 0;
    this.ejecta.length = this.cursor = 0;
    this.wet = false;
    this.wind = 0;
    for (const p of this.items) p.alive = false;
  }

  reseed(seed = 0x51f00d): void {
    this.rng.reset(seed);
    this.spray.reset(seed);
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
    size = 1,
    linger = 1,
    source?: Particle['wreckSource'],
  ): void {
    let n = 0;
    for (const p of this.items) {
      if (n >= count) return;
      if (p.alive && !p.settled) continue;
      this.launch(p, kind, x, y, z, speed, up, owner, tint);
      p.size *= size;
      p.life = p.maxLife *= linger;
      p.wreckSource = source;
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
    p.wreckSource = undefined;
    p.shape = undefined;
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
      Object.assign(p, { alive: true, settled: false, wreckSource: undefined, kind: 'dust', shape: undefined, yardOwner: owner ?? this.ownerAt?.(x, y),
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
    const length = Math.hypot(dx,dy);
    this.plume(kind ?? "concrete", x, y, z, length ? dx/length : 1, length ? dy/length : 0, .85, 5);
    this.spawn("dust", x, y, z, 16, 3.4, 2.2, undefined, kind && DUST_TINT[kind]);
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
      p.shape = 'sheet';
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
    this.wallHits.step(dt);
    const windX = .55 * Math.cos(this.wind), windY = .55 * Math.sin(this.wind);
    for (const p of this.ejecta) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) p.alive = false;
      else if (p.plume) {
        const drag = Math.min(1, 2.3 * dt);
        p.vx += (windX - p.vx) * drag;
        p.vy += (windY - p.vy) * drag;
        p.vz += ((p.maxLife < 2 ? -.15 : p.life < 1.5 ? -.6 : .32) - p.vz) * drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z = Math.max(.08, p.z + p.vz * dt);
      } else if (!p.settled) {
        if (p.paper) {
          p.vx += (windX + Math.sin(p.rot)*2) * dt;
          p.vy += (windY + Math.cos(p.rot)*2) * dt;
          p.vz = Math.max(-.76,p.vz);
        }
        flyParticle(p, dt);
      }
    }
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
  if (p.shape === 'drop') { p.alive=false; return; }
  p.vz *= p.shape === 'ball' ? -.76 : -.28;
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
