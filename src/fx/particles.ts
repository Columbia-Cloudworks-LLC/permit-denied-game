import { preserveEffects } from './fidelity';
import { WallHits } from './wallHits';
import { PARTICLE_CAP } from "../game/constants";
import { Rng } from "../game/rng";
import type { Particle, ParticleKind } from "../structure/types";

const EJECTA_CAP = 160;

// Only large, growable pools need a live index. New allocations visit slots
// in ascending order up to the allocator cursor. Merge that prefix with the
// previous survivors before stepping, without moving particles or changing
// tie order. The step compacts the survivors in place as it visits them.
class LiveSlots {
  slots = new Uint32Array(0);
  count = 0;
  private length = 0;

  begin(length: number, prefix: number) {
    const {slots,count} = this;
    const dense = length !== this.length || prefix + count >= length * .75;
    this.length = length;
    this.count = 0;
    if (slots.length < length) this.slots = new Uint32Array(Math.max(length,slots.length*2));
    if (dense) return length;
    let tail = 0;
    while (tail < count && slots[tail] < prefix) tail++;
    if (prefix !== tail) slots.copyWithin(prefix,tail,count);
    for (let i=0; i<prefix; i++) slots[i] = i;
    return prefix + count - tail;
  }

  sparse(length: number, cursor: number) {
    // Effects emitted after step() must also be seen on the very next draw.
    return !cursor && this.length === length && this.count < length*.75 ? this : undefined;
  }
}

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
      const p = this.takeEjecta();
      p.kind = dust ? "dust" : kind;
      p.plume = dust;
      p.x = x - dy * side * .6; p.y = y + dx * side * .6; p.z = low ? .14 : z;
      p.vx = (dx * along - dy * side) * speed;
      p.vy = (dy * along + dx * side) * speed;
      p.vz = low ? .44 : rng.range(1.6, dust ? 4 : 7) * force;
      p.life = p.maxLife = life;
      p.size = rng.range(.65, 1.15) * (dust ? force : .36);
      p.rot = rng.range(0, 6.28); p.spin = rng.range(-8, 8); p.tint = DUST_TINT[kind];
    }
  }

  /** Local cosmetic fragments share the bounded ejecta pool and its independent RNG. */
  scatter(x:number, y:number, z:number, shape:NonNullable<Particle['shape']>, count:number,
          speed:number, lift:number, colors:number[]):void {
    const rng=this.spray;
    for(let i=0;i<count;i++){
      const angle=rng.range(0,Math.PI*2), v=speed*rng.range(.35,1);
      const life=shape==='drop'?1.1:2.2;
      const p = this.takeEjecta();
      p.kind = shape === 'ticket' ? 'crop' : 'wood';
      p.shape = shape; p.paper = shape === 'ticket';
      p.x = x; p.y = y; p.z = z;
      p.vx = v*Math.cos(angle); p.vy = v*Math.sin(angle); p.vz = lift*rng.range(.5,1);
      p.rot = angle; p.spin = rng.range(-9,9); p.size = .32;
      p.life = p.maxLife = life; p.tint = colors[i%colors.length]!;
    }
  }

  papers(x: number, y: number, z: number): void {
    const rng = this.spray;
    for (let i=0; i<7; i++) {
      const life = rng.range(1.8,3.1);
      const p = this.takeEjecta();
      p.kind = 'crop'; p.paper = true;
      p.x = x; p.y = y; p.z = z; p.life = p.maxLife = life;
      p.vx = rng.range(-3,3); p.vy = rng.range(-3,3); p.vz = rng.range(1.5,4);
      p.size = .4; p.rot = i; p.spin = rng.range(-5,5); p.tint = 0xfff6d9;
    }
  }

  reserve(count: number): void {
    while (this.items.length < count) {
      this.items.push(this.freshSlot());
    }
  }

  // Allocate spare objects during level setup, outside the first hit.
  // They don't enter either slot list until needed. This preserves the
  // indices used for stable painter ties and the original scan lengths.
  private readonly spares: Particle[] = [];

  burstReserve = 0;

  prepareBursts(groundCells: number): void {
    if (!this.preserve) return;
    // Dense towns can release several plumes per breached ground cell.
    // Bound only the idle reserve. Larger bursts continue growing on demand.
    this.burstReserve = Math.min(81920, groundCells * 60);
    const target = this.burstReserve - this.items.length;
    while (this.spares.length < target) this.spares.push(this.emptySlot());
  }

  private freshSlot() {
    return this.spares.pop() ?? this.emptySlot();
  }

  private emptySlot(): Particle {
    // Give pooled coordinates floating-point storage before the burst.
    // Keep the same inactive defaults, including for on-demand growth.
    const slot: Particle = {
      alive: false, kind: "dust", settled: false, x: NaN, y: NaN, z: NaN,
      shape: undefined, paper: undefined, plume: undefined,
      yardOwner: undefined, wreckSource: undefined, tint: undefined,
      vx: NaN, vy: NaN, vz: NaN, life: NaN, maxLife: NaN, size: NaN, rot: NaN, spin: NaN,
    };
    slot.x = slot.y = slot.z = slot.vx = slot.vy = slot.vz = slot.life = slot.rot = slot.spin = 0;
    slot.maxLife = slot.size = 1;
    return slot;
  }

  private nextSlot = 0;
  private ordinary?: LiveSlots;
  private spraySlots?: LiveSlots;

  get liveItems() { return this.ordinary?.sparse(this.items.length,this.nextSlot); }
  get liveEjecta() { return this.spraySlots?.sparse(this.ejecta.length,this.cursor); }
  requested = 0;
  launched = 0;
  emitted = 0;

  constructor(readonly preserve = preserveEffects) {
    this.reserve(PARTICLE_CAP);
  }

  // Never recycle a live chip in strict mode, including a settled chip.
  private take(): Particle | undefined {
    let i = this.nextSlot;
    while (i < this.items.length) {
      const p = this.items[i++]!;
      if (p.alive && (this.preserve || !p.settled)) continue;
      this.nextSlot = i;
      this.launched++;
      return p;
    }
    if (!this.preserve) { this.nextSlot = i; return; }
    this.reserve(i + 1);
    this.nextSlot = i + 1;
    this.launched++;
    return this.items[i];
  }

  private takeEjecta(): Particle {
    this.emitted++;
    if (this.preserve) while (this.ejecta[this.cursor]?.alive) this.cursor++;
    const i = this.cursor++;
    if (!this.preserve && this.cursor === EJECTA_CAP) this.cursor = 0;
    const p = this.ejecta[i] ??= this.freshSlot();
    p.alive = true;
    p.settled = false;
    p.shape = p.paper = p.plume = p.yardOwner = p.wreckSource = undefined;
    return p;
  }

  clear(): void {
    this.burstReserve = 0;
    this.requested = this.launched = this.emitted = this.nextSlot = 0;
    this.wallHits.recent.length = 0;
    this.ejecta.length = this.cursor = 0;
    this.ordinary = this.spraySlots = undefined;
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
    this.requested += count;
    for (let n = 0; n < count; n++) {
      const p = this.take();
      if (!p) return;
      this.launch(p, kind, x, y, z, speed, up, owner, tint);
      p.size *= size;
      p.life = p.maxLife *= linger;
      p.wreckSource = source;
    }
  }

  /** Sparks off a scraping edge, thrown with velocity (vx, vy) plus a little scatter. */
  sparks(x: number, y: number, vx: number, vy: number, count: number, scatter: number): void {
    this.requested += count;
    for (let n = 0; n < count; n++) {
      const p = this.take();
      if (!p) return;
      this.launch(p, "spark", x, y, 0.06, scatter, 2.2);
      p.vx += vx;
      p.vy += vy;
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
    this.requested += count;
    for (let n = 0; n < count; n++) {
      const p = this.take();
      if (!p) return;
      const a = this.rng.range(0, Math.PI * 2), speed = this.rng.range(3, 7);
      const dx = Math.cos(a), dy = Math.sin(a);
      p.alive = true; p.settled = false; p.kind = 'dust';
      p.wreckSource = p.shape = p.tint = undefined;
      p.yardOwner = owner ?? this.ownerAt?.(x, y);
      p.x = x + dx * radius; p.y = y + dy * radius; p.z = this.rng.range(.3, 1.5);
      p.vx = dx * speed; p.vy = dy * speed; p.vz = 2.2;
      p.life = p.maxLife = 1.1; p.size = this.rng.range(.5, 1.1); p.rot = a; p.spin = .3;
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
      if (Math.abs(p.x - x) > .8 || Math.abs(p.y - y) > .8 ||
          Math.hypot(p.x - x, p.y - y) > .8) continue;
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
    this.requested += count;
    for (let n = 0; n < count; n++) {
      const p = this.take();
      if (!p) return;
      this.launch(p, "metal", x, y, z, 3.2, up);
      p.shape = 'sheet';
      p.size = this.rng.range(2, 3.4);
      p.maxLife = p.life = this.rng.range(2.6, 3.4);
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
    const spray = this.preserve && this.ejecta.length >= 2048 ? this.spraySlots ??= new LiveSlots() : undefined;
    const ordinary = this.preserve && this.items.length >= 2048 ? this.ordinary ??= new LiveSlots() : undefined;
    const sprays = spray?.begin(this.ejecta.length,this.cursor) ?? this.ejecta.length;
    const total = ordinary?.begin(this.items.length,this.nextSlot) ?? this.items.length;
    this.nextSlot = 0;
    if (this.preserve) this.cursor = 0;
    const windX = .55 * Math.cos(this.wind), windY = .55 * Math.sin(this.wind);
    for (let n=0; n<sprays; n++) {
      const i = sprays === this.ejecta.length ? n : spray!.slots[n];
      const p = this.ejecta[i];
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
      if (spray && p.alive) spray.slots[spray.count++] = i;
    }
    for (let n=0; n<total; n++) {
      const i = total === this.items.length ? n : ordinary!.slots[n];
      const p = this.items[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      if (!p.settled) flyParticle(p, dt);
      if (ordinary && p.alive) ordinary.slots[ordinary.count++] = i;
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
