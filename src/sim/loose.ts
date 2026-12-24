import { storeLoad } from '../world/storeLoads';
import { bulk, stockFor, seamFails, type LooseKind, type Inventory } from './stores';
import { windHeading } from '../fx/seasonWeather';
import { DOZER } from '../game/constants';
import { cellPresent, cellWorldBox, type Building } from '../structure/types';
import { siloCells, toppleSilo, siloPose, type SiloState } from '../structure/silos';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from '../world/elevation';
import type { Deluge } from './deluge';
import type { Town } from '../world/town';

/** Half-metre samples. Height * AREA is volume. Only touched ground allocates storage.
 * Keys use a stride wider than any county, including negative survey coordinates. */
export const SPACING = 0.5,
  AREA = SPACING ** 2,
  STRIDE = 65536;
export type { LooseKind } from './stores';
export interface LooseCell {
  ground?: number;
  charred?: boolean;
  fused?: boolean;
  soak?: number;
  // A pure cell only needs kind and height. A mixed cell stores the actual
  // contribution of each material, in the same height units as h.
  mix?: Map<LooseKind, number>;
  credit?: number;

  x: number;
  y: number;
  key: number;
  h: number;
  track: number;
  kind: LooseKind;
}
export interface Bank {
  x: number;
  y: number;
  key: number;
  revision: number;
  cells: Set<LooseCell>;
  walls: Building[];
  wallRevision: number;
}
export interface Jet {
  kind?: LooseKind;
  outlet?: { stock: Inventory; floor: number; released: number; stop?: number };
  fan?: boolean;
  wind?: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  reach: number;
  age: number;
  duration: number;
  volume: number;
  delivered: number;
  /** Only the contract's own stock can satisfy its push objective. */
  contract: boolean;
}
export const looseKey = (x: number, y: number) => Math.round(x / SPACING) + STRIDE * Math.round(y / SPACING);
const tile = (x: number, y: number) => Math.floor(x / 4) + STRIDE * Math.floor(y / 4);

const steps = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];
const offsets = steps.map(([x,y]) => x + y * STRIDE);
export const FLIGHT = 0.55,
  AVALANCHE_DELAY = 0.23;
export function flow(u: number) {
  return u <= 0 || u >= 1 ? 0 : Math.min(1, u * 7, (1 - u) * 3);
}
export function driftRange(s: Jet) {
  const m = bulk[s.kind ?? 'grain'];
  return m.shape === 'powder' ? Math.min(1.25, (0.48 * m.dust) / m.weight) * (s.fan ? 0.53 : 1) : 0;
}
export function throwDistance(s: Jet, u: number) {
  // A spreading avalanche starts inside the footprint. Its front
  // reaches the skirts only after the first wave has filled the centre.
  if (s.fan) return s.reach * (0.12 + 0.88 * Math.min(1, 2.25 * u)) * (1.14 - 0.29 * u);
  return s.reach * (0.34 + 0.66 * flow(u)) * (1.1 - 0.38 * u);
}
// Integral of the ramp, steady stream and taper in flow().
function fraction(u: number) {
  return u <= 0
    ? 0
    : u >= 1
      ? 1
      : (u < 1 / 7 ? 3.5 * u * u : u < 2 / 3 ? u - 1 / 14 : 1 - 1 / 14 - 1 / 6 - 1.5 * (1 - u) ** 2) /
        (1 - 1 / 14 - 1 / 6);
}
function grade(t: Town, x: number, y: number) {
  return t.network.grade ? heightAt(t.network.grade, x, y) : 0;
}

// Moving surface samples. Their volume stays in the bulk, like visible
// kernels in a jet. The bounded pool keeps even a town of stores cheap.
export function component(c: LooseCell, k: LooseKind) {
  return c.mix ? (c.mix.get(k) ?? 0) : c.kind === k ? c.h : 0;
}
export function property(c: LooseCell, attribute: 'drag' | 'slope' | 'moisture' | 'roll' | 'dust' | 'weight') {
  if (!c.mix || !c.h) return bulk[c.kind][attribute];
  let result = 0;
  for (const [kind, h] of c.mix) result += bulk[kind][attribute] * h;
  return result / c.h;
}
function dominant(c: LooseCell) {
  if (!c.mix) return;
  let largest = 0;
  for (const [k, h] of c.mix)
    if (h > largest) {
      largest = h;
      c.kind = k;
    }
  if (c.mix.size <= 1) c.mix = undefined;
}
interface Roller {
  kind: LooseKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  radius: number;
  rest: boolean;
}
// Each suspended parcel owns real stock in half-metre sample units. Keep
// constituents separate so husks can outrun stones in the very same cell.
export interface Cargo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  h: number;
  kind: LooseKind;
  credit: number;
  age: number;
  life: number;
  seed: number;
  charred?: boolean;
}
const CARGO_LIMIT = 2048;
function cohesion(c: LooseCell) {
  if (!c.soak) return 0;
  const shape = bulk[c.kind].shape;
  return c.soak * (shape === 'powder' ? 1.65 : shape === 'chip' ? 0.25 : 0.58);
}
function mobility(k: LooseKind) {
  const m = bulk[k];
  if (m.shape === 'powder') return k === 'sawdust' ? 1.24 : 0.16 / m.weight;
  if (m.shape === 'stone' && k !== 'buckwheat') return 0.18 / m.weight;
  if (m.shape === 'chip' || k === 'sunflower') return 1.85;
  return Math.min(1.65, (1 + 0.14 * m.roll) / (m.weight * (1 + 2 * m.moisture)));
}

export class LooseField {
  readonly cargo: Cargo[] = [];
  private serial = 0;
  private dampCells = new Set<LooseCell>();
  readonly tubers: Roller[] = [];
  private nextTuber = 0;
  readonly cells = new Map<number, LooseCell>();
  readonly banks = new Map<number, Bank>();
  readonly sources: Jet[] = [];
  readonly opened = new Map<SiloState, Building>();
  readonly skimmed = new Set<number>();
  private awake = new Set<LooseCell>();
  // These caches live for one relaxation pass only. The next blade cut,
  // collapse or terrain edit always observes the new support geometry.
  private lastWake?: LooseCell;
  private settling = false;
  private washing = false;
  private occupancy = new Map<number, boolean>();
  private dirtied = new Set<number>();
  private tick = 0;
  private revision = -1;
  private sites = -1;
  private next = new Set<LooseCell>();
  lost = 0;
  /** Only the blade earns push credit. Rear contact loads the drivetrain separately. */
  displaced = 0;
  rearLoad = 0;
  bladeLoad = 0;
  readonly clouds: { x: number; y: number; z: number; age: number; kind: LooseKind; wind: number }[] = [];

  /** Copy active material without cloning cached wall painters. Rebind the nozzles to
   * the copied inventory so that two cuts still draw from exactly one bin. */
  fork(t: Town, cast: Map<Building, Building>) {
    const f = new LooseField();
    const { banks, opened, ...moving } = this;
    Object.assign(f, structuredClone(moving));
    for (const [key, bank] of banks) {
      const { x, y, revision } = bank;
      f.banks.set(key, {
        key,
        x,
        y,
        revision,
        wallRevision: -1,
        walls: f.near(t, x, y),
        cells: new Set(Array.from(bank.cells, (c) => f.cells.get(c.key)!)),
      });
    }
    for (const [s, b] of opened) {
      const clone = cast.get(b);
      const bin = clone?.silos?.[b.silos!.indexOf(s)];
      if (!clone || !bin) continue;
      f.opened.set(bin, clone);
      if (bin.stock)
        for (const [i, src] of this.sources.entries()) {
          if (src.outlet && src.outlet.stock === s.stock) f.sources[i]!.outlet!.stock = bin.stock;
        }
    }
    return f;
  }

  height(x: number, y: number) {
    return this.cells.get(looseKey(x, y))?.h ?? 0;
  }

  /** Continuous bed height between samples. Nearest-cell queries make
   * the chassis jump every half metre on the climb. */
  surface(x: number, y: number) {
    const ix = Math.floor(x / SPACING),
      iy = Math.floor(y / SPACING);
    const u = x / SPACING - ix,
      v = y / SPACING - iy,
      key = ix + iy * STRIDE;
    const row = (k: number) => (this.cells.get(k)?.h ?? 0) * (1 - u) + (this.cells.get(k + 1)?.h ?? 0) * u;
    return row(key) * (1 - v) + row(key + STRIDE) * v;
  }

  /** Six contact points under the two track belts. The chassis sinks a
   * little into loose material and bridges the small hollow between ruts. */
  support(d: Dozer) {
    const f = Math.cos(d.heading),
      s = Math.sin(d.heading);
    const at = (a: number, b: number) => this.surface(d.x + a * f - b * s, d.y + a * s + b * f);
    const fl = at(0.68, -0.62),
      fr = at(0.68, 0.62),
      ml = at(0, -0.62),
      mr = at(0, 0.62);
    const rl = at(-0.68, -0.62),
      rr = at(-0.68, 0.62);
    const pitch = (fl + fr - rl - rr) * 0.27,
      roll = (fr + mr + rr - fl - ml - rl) * 0.18;
    const k = Math.max(1, Math.hypot(pitch, roll) / 0.26);
    return { z: Math.min(1.38, (fl + fr + ml + mr + rl + rr) * 0.132), pitch: pitch / k, roll: roll / k };
  }

  private near(t: Town, x: number, y: number) {
    return t.buildings.filter(
      (w) => w.x < x + 5 && w.y < y + 5 && w.x + w.w * w.cellSize > x - 1 && w.y + w.d * w.cellSize > y - 1,
    );
  }

  private patch(t: Town, x: number, y: number) {
    const key = tile(x, y);
    let p = this.banks.get(key);
    if (!p) {
      const a = Math.floor(x / 4) * 4,
        b = Math.floor(y / 4) * 4;
      p = { key, x: a, y: b, cells: new Set(), revision: 0, walls: this.near(t, a, b), wallRevision: -1 };
      this.banks.set(key, p);
    }
    return p;
  }

  /** Test the actual standing ground-floor walls. Breaches open as cells fail. */
  private blocked(t: Town, x: number, y: number) {
    if (!this.settling && !this.washing) return this.solid(t, x, y);
    const key = looseKey(x, y);
    const known = this.occupancy.get(key);
    if (known !== undefined) return known;
    const blocked = this.solid(t, x, y);
    this.occupancy.set(key, blocked);
    return blocked;
  }

  private solid(t: Town, x: number, y: number) {
    if (x < t.minX || y < t.minY || x > t.maxX || y > t.maxY) return true;
    for (const b of this.patch(t, x, y).walls) {
      if (b.retired || b.fullyDown) continue;
      for (const s of b.silos ?? []) {
        if (s.phase !== 'standing') continue;
        const p = siloPose(b, s);
        if ((x - p.x) ** 2 + (y - p.y) ** 2 < p.radius ** 2) return true;
      }
      const ix = Math.floor((x - b.x) / b.cellSize),
        iy = Math.floor((y - b.y) / b.cellSize);
      for (let i = ix - 1; i <= ix + 1; i++)
        for (let j = iy - 1; j <= iy + 1; j++) {
          const c = b.grid[0]?.[i]?.[j];
          if (!c || c.silo || !cellPresent(c)) continue;
          const q = cellWorldBox(b, c);
          if (x >= q.x - 0.24 && x <= q.x + q.w + 0.24 && y >= q.y - 0.24 && y <= q.y + q.d + 0.24) return true;
        }
    }
    return false;
  }

  scorch(c: LooseCell, fused: boolean) {
    c.charred = true;
    c.fused = fused;
    this.change(c);
  }

  private change(c: LooseCell) {
    if (this.settling) {
      if (this.dirtied.has(c.key)) return;
      this.dirtied.add(c.key);
    }
    this.awake.add(c);
    const p = this.banks.get(tile(c.x, c.y))!;
    p.revision++;
    // Only patches sharing this edge/corner can see its border vertex.
    const dx = c.x === p.x ? -1 : c.x === p.x + 3.5 ? 1 : 0;
    const dy = c.y === p.y ? -STRIDE : c.y === p.y + 3.5 ? STRIDE : 0;
    if (dx) this.invalidate(p.key + dx);
    if (dy) this.invalidate(p.key + dy);
    if (dx && dy) this.invalidate(p.key + dx + dy);
  }

  private invalidate(key: number) {
    const bank = this.banks.get(key);
    if (bank) bank.revision++;
  }

  add(t: Town, x: number, y: number, h: number, kind: LooseKind, contract = false) {
    x = Math.round(x * 2) / 2;
    y = Math.round(y * 2) / 2;
    if (h <= 0 || this.blocked(t, x, y)) return false;
    const c = this.receive(t, x, y, kind);
    this.deposit(c, kind, h, contract ? h : 0);
    this.change(c);
    return true;
  }

  private receive(t: Town, x: number, y: number, kind: LooseKind) {
    const key = looseKey(x, y);
    let c = this.cells.get(key);
    if (!c) {
      c = { key, x, y, h: 0, kind, track: 0 };
      this.cells.set(key, c);
      this.patch(t, x, y).cells.add(c);
    }
    return c;
  }

  private deposit(c: LooseCell, k: LooseKind, h: number, credit: number) {
    if (!c.h) c.kind = k;
    else if (k !== c.kind && !c.mix) c.mix = new Map([[c.kind, c.h]]);
    if (c.mix) {
      const n = (c.mix.get(k) ?? 0) + h;
      c.mix.set(k, n);
      if (n > c.mix.get(c.kind)!) c.kind = k;
    }
    c.h += h;
    if (credit) c.credit = (c.credit ?? 0) + credit;
    c.track = Math.max(0, c.track - h * (k === 'grain' ? 1.45 : 3));
  }

  // During a slump, test the slope of each constituent. During a mechanical
  // cut, take a slice of the whole mixture. Never repaint a previous load.
  private move(t: Town, c: LooseCell, x: number, y: number, amount: number, drop?: number, span = 0) {
    const tx = Math.round(x * 2) / 2,
      ty = Math.round(y * 2) / 2;
    if (amount <= 0 || !c.h || (c.x === tx && c.y === ty) || this.blocked(t, tx, ty)) return false;
    if (tx !== c.x && ty !== c.y && (this.blocked(t, tx, c.y) || this.blocked(t, c.x, ty))) return false;
    const fraction = Math.min(1, amount / c.h);
    let dest: LooseCell | undefined;
    const total = c.h;
    const share = (k: LooseKind, h: number) => {
      let take = h * fraction;
      if (drop !== undefined) {
        const m = bulk[k],
          excess = drop - span * (c.fused ? 1.07 : m.slope * (1 + 0.36 * cohesion(c)));
        if (excess < 0.008) return;
        take = Math.min(
          h,
          (((excess * (0.32 + 0.085 * m.roll - 0.16 * m.moisture)) / (1 + cohesion(c))) * h) / total,
        );
        if (take < 0.0000001) return;
      }
      const credit = k === 'grain' && c.credit ? c.credit * (take / h) : 0;
      if (credit) c.credit = take === h ? 0 : c.credit! - credit;
      dest ??= this.receive(t, tx, ty, k);
      this.deposit(dest, k, take, credit);
      if (c.soak) this.damp(dest, ((dest.soak ?? 0) * (dest.h - take) + c.soak * take) / dest.h);
      if (c.charred && take > dest.h * 0.14) {
        dest.charred = true;
        if (c.fused) dest.fused = true;
      }
      if (c.mix) {
        if (take === h) c.mix.delete(k);
        else c.mix.set(k, h - take);
      }
      c.h -= take;
    };
    if (c.mix) {
      for (const [k, h] of c.mix) share(k, h);
      if (!dest) return false;
      c.h = 0;
      for (const h of c.mix.values()) c.h += h;
      dominant(c);
    } else share(c.kind, total);
    if (!dest) return false;
    this.change(dest);
    this.change(c);
    // Removing support can wake a bank that has slept for minutes.
    // Each source visits its eight neighbours in one uninterrupted sweep.
    // Any new receiver after that first wake is already woken by change().
    if (!this.settling || this.lastWake !== c) {
      for (const off of offsets) {
        const n = this.cells.get(c.key + off);
        if (n) this.awake.add(n);
      }
      if (this.settling) this.lastWake = c;
    }
    return true;
  }

  // Bounded tracers share the mass on the ground. Settled fines leave
  // a light coat on nearby wreckage, including moving wall sheets.
  private dust(t: Town, x: number, y: number, k: LooseKind) {
    if ((this.cells.get(looseKey(x, y))?.soak ?? 0) > 0.18 || (t.water?.at(x, y)?.wet ?? 0) > 0) return;
    if (bulk[k].dust < 0.24 || this.clouds.length >= 42) return;
    this.clouds.push({
      x,
      y,
      z: grade(t, x, y) + this.surface(x, y),
      kind: k,
      age: 0,
      wind: windHeading(t.seed),
    });
    for (const r of t.rubble)
      if (!r.powder && r.elev < 1.6 && (r.x - x) ** 2 + (r.y - y) ** 2 < 3.4) r.powder = bulk[k].glint;
  }

  private pour(t: Town, s: Jet, dt: number) {
    s.age += dt;
    // Withdraw at the opening. Depositing only on arrival lets a second
    // breach drain the same bin without stealing anything already in flight.
    const o = s.outlet;
    if (o && o.stop === undefined) {
      const available = Math.max(0, o.stock.remaining - o.floor);
      const demand = Math.max(0, s.volume * fraction(s.age / s.duration) - o.released);
      const take = Math.min(available, demand);
      o.stock.remaining -= take;
      o.released += take;
      if (take >= available - 1e-10 || s.age >= s.duration) o.stop = s.age;
    }
    const u = (s.age - (s.fan ? AVALANCHE_DELAY : FLIGHT)) / s.duration;
    const mat = bulk[s.kind ?? 'grain'];
    const wind = (s.wind ??= windHeading(t.seed));
    // Fibre breaks loose in short plugs. Fines drift with the town wind.
    const sample = mat.moisture > 0.5 && u < 1 ? Math.floor(u * 23) / 23 : u;
    const target = Math.min(o?.released ?? s.volume, s.volume * fraction(sample));
    const volume = target - s.delivered;
    if (volume <= 0) return;
    const drift = wind - Math.atan2(s.dy, s.dx);
    const reach = throwDistance(s, u) + Math.cos(drift) * driftRange(s);
    for (let i = -1; i <= 1; i++) {
      const across =
        i * (0.36 + 0.34 * flow(u)) + 0.22 * Math.sin(this.tick * 2.4) + Math.sin(drift) * driftRange(s);
      const h = (volume * (i ? 0.24 : 0.52)) / AREA;
      // Trace from the seam out. A wall between the outlet and the
      // nominal landing point catches grain on its near side.
      const r = reach + 0.32 * Math.sin(this.tick * 1.3 + i);
      const n = Math.ceil(Math.hypot(r, across) / 0.32);
      let last = 0;
      for (let j = 1; j <= n; j++) {
        const x = s.x + ((s.dx * r - s.dy * across) * j) / n,
          y = s.y + ((s.dy * r + s.dx * across) * j) / n;
        if (this.blocked(t, Math.round(x * 2) / 2, Math.round(y * 2) / 2)) break;
        last = j / n;
      }
      const placed =
        last > 0 &&
        this.add(
          t,
          s.x + (s.dx * r - s.dy * across) * last,
          s.y + (s.dy * r + s.dx * across) * last,
          h,
          s.kind ?? 'grain',
          s.contract,
        );
      const x = s.x + (s.dx * r - s.dy * across) * last,
        y = s.y + (s.dy * r + s.dx * across) * last;
      if (placed && i === 0 && this.tick % (s.fan ? 12 : 4) === 0) this.dust(t, x, y, s.kind ?? 'grain');
      if (!placed) {
        // The first half-metre can round back into a curved bin wall.
        // Catch the spill beside its mouth before writing off any volume.
        if (
          !this.add(t, s.x, s.y, h, s.kind ?? 'grain', s.contract) &&
          !this.add(t, s.x + 0.42 * s.dx, s.y + 0.42 * s.dy, h, s.kind ?? 'grain', s.contract)
        )
          this.lost += h * AREA;
      } else if (
        s.kind &&
        bulk[s.kind].roll > 0 &&
        i === 0 &&
        volume > 0.015 &&
        (s.fan ? this.tick % 8 === 0 : this.tick % 2 === 0)
      ) {
        const a = this.tick * 2.4 + s.dx * 5,
          v = (2.6 + 1.45 * Math.sin(a * 5)) * bulk[s.kind].roll;
        this.tubers[this.nextTuber++ % 96] = {
          kind: s.kind,
          x,
          y,
          z: grade(t, x, y) + this.surface(x, y) + 0.18,
          vx: Math.cos(a) * v + s.dx * 1.2,
          vy: Math.sin(a) * v + s.dy * 1.2,
          vz: 1.65 + 0.9 * Math.cos(a * 4),
          angle: a,
          radius: (s.kind === 'potato' ? 1 : 0.57) * (0.125 + 0.038 * Math.sin(a * 8)),
          rest: false,
        };
      }
    }
    s.delivered = target;
  }

  private roll(t: Town, d: Dozer, dt: number) {
    const floor = (x: number, y: number) => grade(t, x, y) + this.surface(x, y);
    const fx = Math.cos(d.heading),
      fy = Math.sin(d.heading);
    for (const p of this.tubers) {
      const dx = p.x - d.x,
        dy = p.y - d.y;
      const a = dx * fx + dy * fy,
        b = dy * fx - dx * fy;
      const between =
        a > -1.3 &&
        a < (d.bladeDown ? DOZER.bladeReach + 0.18 : 1.12) &&
        Math.abs(b) < (a > 1.12 ? DOZER.bladeHalf : 1);
      const z = floor(p.x, p.y);
      if (between && !d.deckId && !d.fall && Math.hypot(d.vx, d.vy) > 0.2) {
        if (
          a < 1 &&
          Math.abs(Math.abs(b) - 0.62) < 0.22 &&
          (p.kind === 'woodPellet' || p.kind === 'feedPellet')
        ) {
          p.radius = 0.026;
          p.vx = p.vy = p.vz = 0;
          p.z = z;
          p.rest = true;
          continue;
        }
        const side = Math.sign(b || 1) * 2.3;
        p.vx = d.vx * 1.14 - fy * side;
        p.vy = d.vy * 1.14 + fx * side;
        p.vz = 1.25;
        p.rest = false;
      }
      const q = t.water?.at(p.x, p.y);
      if (q && p.z < z + q.h + 0.09 && q.h > 0.03 && q.u * q.u + q.v * q.v > 0.3) {
        const force = Math.min(1, dt * (2 + q.h * 28));
        p.vx += (q.u - p.vx) * force;
        p.vy += (q.v - p.vy) * force;
        p.rest = false;
      }
      if (p.rest && Math.abs(z - p.z) < 0.012) continue;
      p.rest = false;
      if (p.z <= z + 0.015 && p.vz <= 0) {
        p.vx += (floor(p.x - 0.2, p.y) - floor(p.x + 0.2, p.y)) * 16 * dt;
        p.vy += (floor(p.x, p.y - 0.2) - floor(p.x, p.y + 0.2)) * 16 * dt;
        const friction = Math.max(
          0,
          1 - (dt * (0.55 + 1.05 / Math.max(0.01, Math.hypot(p.vx, p.vy)))) / bulk[p.kind].roll,
        );
        p.vx *= friction;
        p.vy *= friction;
        p.rest = friction === 0;
      }
      const x = p.x + p.vx * dt,
        y = p.y + p.vy * dt;
      if (this.blocked(t, x, p.y)) p.vx *= -0.42;
      else p.x = x;
      if (this.blocked(t, p.x, y)) p.vy *= -0.42;
      else p.y = y;
      p.angle += Math.hypot(p.vx, p.vy) * dt * 4;
      p.vz -= 11 * dt;
      p.z += p.vz * dt;
      const base = floor(p.x, p.y);
      if (p.z <= base) {
        p.z = base;
        p.vz = p.vz < -1.15 ? -p.vz * 0.34 : 0;
      }
    }
  }

  private settle(t: Town) {
    this.settling = true;
    const work = this.awake;
    this.awake = this.next;
    this.next = work;
    for (const c of work) {
      if (c.h < 0.0001) continue;
      const base = (c.ground ??= grade(t, c.x, c.y));
      for (let i = 0; i < 8; i++) {
        const step = steps[(i + this.tick) & 7];
        const a = step[0], b = step[1];
        const x = c.x + a * SPACING,
          y = c.y + b * SPACING;
        const n = this.cells.get(c.key + a + b * STRIDE);
        const level = n ? (n.ground ??= grade(t, x, y)) : grade(t, x, y);
        const drop = base + c.h - level - (n?.h ?? 0);
        const span = SPACING * (a && b ? 1.414 : 1);
        if (drop < (c.mix ? 0.35 : bulk[c.kind].slope) * span + 0.008) continue;
        this.move(t, c, x, y, c.h, drop, span);
        if (c.h <= 0) break;
      }
    }
    for (const c of work)
      if (!c.h) {
        this.cells.delete(c.key);
        this.banks.get(tile(c.x, c.y))!.cells.delete(c);
        this.awake.delete(c);
      }
    work.clear();
    this.lastWake = undefined;
    this.settling = false;
    this.occupancy.clear();
    this.dirtied.clear();
  }

  /** Grain above the undercarriage clearance meets the rear idlers,
   * hitch and engine guard. Let it slip around the two narrow shoulders.
   * A raised blade on the other end has no bearing on this contact. */
  private reverse(t: Town, d: Dozer, cut: LooseCell[], fx: number, fy: number, speed: number, dt: number) {
    const bed = this.support(d);
    let pressure = 0;
    cut.sort((a, b) => (a.x - b.x) * fx + (a.y - b.y) * fy);
    for (const c of cut) {
      const across = (c.y - d.y) * fx - (c.x - d.x) * fy;
      const edge = Math.abs(across);
      const travel = Math.max(0, -speed + d.yaw * across) * dt;
      const gap = edge > 0.4 ? 0.07 : edge < 0.18 ? 0.16 : 0.28;
      const clearance = Math.max(0, bed.z - bed.pitch * 1.05 + bed.roll * across) + gap;
      const depth = c.h - clearance;
      if (depth <= 0 || !travel) continue;
      pressure += depth * property(c, 'drag') * (1 + cohesion(c));
      const amount = depth * Math.min(0.56, travel * 4.8);
      const side = Math.sign(across) * SPACING;
      // Split the stream between the trailing ridge and the nearest side.
      // If the side is blocked, keep moving the full volume straight back.
      const x = c.x - fx * 0.54,
        y = c.y - fy * 0.54;
      const spill = amount * Math.min(0.92, edge * 1.25);
      const vented = spill > 0 && this.move(t, c, x - fy * side, y + fx * side, spill);
      this.move(t, c, x, y, vented ? amount - spill : amount);
    }
    this.rearLoad = Math.min(1, pressure * 0.34);
    // Oppose rearward travel only. Steering and the first forward pull stay free.
    const drag = speed * Math.expm1(-5.7 * this.rearLoad * (1 - (d.resistanceCut ?? 0)) * dt);
    d.vx += fx * drag;
    d.vy += fy * drag;
  }

  /** Breaking a support removes its collider. Keep the remaining column
   * of material solid to the hull until it runs down or the shell parts.
   * Project only the inward component so backing out never sticks. */
  private resistStock(d: Dozer) {
    for (const [s, b] of this.opened) {
      const stock = s.stock!;
      const depth = (s.definition.height * stock.remaining) / stock.capacity;
      if (b.retired || b.fullyDown || s.phase !== 'standing' || depth <= 0.4) {
        this.opened.delete(s);
        continue;
      }
      const p = siloPose(b, s),
        x = d.x - p.x,
        y = d.y - p.y,
        dist = Math.hypot(x, y);
      const penetration = p.radius + DOZER.radius * Math.min(1, depth / 1.2) - dist;
      if (penetration <= 0 || !dist) continue;
      const nx = x / dist,
        ny = y / dist;
      const inward = -(d.vx * nx + d.vy * ny);
      if (inward <= 0) continue;
      d.x += nx * Math.min(0.36, penetration);
      d.y += ny * Math.min(0.36, penetration);
      d.vx += nx * inward;
      d.vy += ny * inward;
    }
  }

  private drive(t: Town, d: Dozer, dt: number) {
    const fx = Math.cos(d.heading),
      fy = Math.sin(d.heading),
      speed = d.vx * fx + d.vy * fy;
    if (Math.abs(speed) < 0.04) return;
    const half = DOZER.bladeHalf * (d.bladeWidthMul ?? 1);
    const cut: LooseCell[] = [];
    let load = 0;
    const ix = Math.round(d.x * 2),
      iy = Math.round(d.y * 2);
    for (let i = ix - 6; i <= ix + 6; i++)
      for (let j = iy - 6; j <= iy + 6; j++) {
        const c = this.cells.get(i + j * STRIDE);
        if (!c || c.h <= 0) continue;
        const x = c.x - d.x,
          y = c.y - d.y,
          along = x * fx + y * fy,
          across = y * fx - x * fy;
        if (Math.abs(along) < 1 && Math.abs(Math.abs(across) - 0.62) < 0.255) {
          load += c.h * 0.18 * property(c, 'drag') * (1 + cohesion(c));
          if (c.track < 0.96) {
            const amount = c.h * (0.22 + 0.27 * property(c, 'moisture') + 0.2 * (c.soak ?? 0)) * (1 - c.track);
            c.track = 1;
            const side = Math.sign(across) * 0.53;
            this.move(t, c, c.x - fy * side, c.y + fx * side, amount);
            this.change(c);
          }
        }
        if (speed < 0 && Math.abs(across) < DOZER.width * 0.5 + 0.13) {
          const rear = Math.abs(across) < 0.18 ? 1.28 : DOZER.length * 0.5 - 0.08;
          if (-along > rear - 0.26 && -along < rear + 0.42) cut.push(c);
        }
        if (
          d.bladeDown &&
          speed > 0 &&
          Math.abs(across) < half + 0.18 &&
          along > DOZER.bladeReach - 0.28 &&
          along < DOZER.bladeReach + 0.47
        )
          cut.push(c);
      }
    if (speed < 0 && cut.length) {
      this.reverse(t, d, cut, fx, fy, speed, dt);
      cut.length = 0;
    }
    let ploughed = 0;
    // Process the leading edge first so one parcel moves at most once per sweep.
    cut.sort((a, b) => (b.x - a.x) * fx + (b.y - a.y) * fy);
    for (const c of cut) {
      const across = (c.y - d.y) * fx - (c.x - d.x) * fy;
      const amount = Math.max(0, c.h - 0.018) * Math.min(0.66, speed * dt * 4.3);
      const side = Math.sign(across) * (Math.abs(across) > half * 0.64 || c.h > 1.1 ? 0.5 : 0);
      const x = c.x + fx * 0.55 - fy * side,
        y = c.y + fy * 0.55 + fx * side;
      const before = c.credit ?? 0,
        resistance = property(c, 'drag') * (c.fused ? 1.8 : 1 + cohesion(c));
      if (!this.move(t, c, x, y, amount)) continue;
      // A full blade rolls the top forward instead of making a vertical
      // column. Move through the near cell so a wall interrupts the roll.
      const front = this.cells.get(looseKey(x, y))!;
      if (front.h > 0.42)
        this.move(
          t,
          front,
          front.x + fx * 0.55,
          front.y + fy * 0.55,
          Math.min(amount * 0.53, (front.h - 0.42) * 0.45),
        );
      ploughed += amount;
      if (!this.clouds.length || this.tick % 6 === 0) this.dust(t, x, y, front.kind);
      load += amount * resistance;
      this.displaced += amount * AREA;
      if ((c.credit ?? 0) < before && t.exhibit?.kind === 'grain') t.exhibit.pushed = true;
    }
    this.bladeLoad = Math.min(1, this.bladeLoad + ploughed * 0.43);
    const drag = 1 - Math.min(1.9, load * 0.34) * dt;
    d.vx *= drag;
    d.vy *= drag;
  }

  private damp(c: LooseCell, amount: number) {
    if ((c.soak ?? 0) >= amount) return;
    c.soak = amount;
    this.dampCells.add(c);
    this.banks.get(tile(c.x, c.y))!.revision++;
  }

  /** Dry exposed banks in batches. A drying clump can slump again. */
  private dry(t: Town) {
    for (const c of this.dampCells) {
      if (!c.h || this.cells.get(c.key) !== c) {
        this.dampCells.delete(c);
        continue;
      }
      if ((t.water?.at(c.x, c.y)?.h ?? 0) > 0.004) continue;
      const rate =
        t.weather.kind === 'downpour'
          ? 0.004
          : t.weather.kind === 'rain'
            ? 0.009
            : t.season === 'summer'
              ? 0.055
              : 0.036;
      c.soak = Math.max(0, (c.soak ?? 0) - rate);
      if (!c.soak) this.dampCells.delete(c);
      this.change(c);
    }
  }

  /** One update per water step. Lift a limited slice, move it with the local
   * current, then return it to the ordinary blade/avalanche field. */
  wash(t: Town, w: Deluge, dt: number) {
    // Both lift and drift test only snapped half-metre samples. Discard
    // them before the next impact can change the walls or the dozer moves.
    this.washing = true;
    const phase = Math.round(w.time / dt);
    for (const c of this.cells.values()) {
      if (c.h < 0.001 || c.fused) continue;
      const q = w.at(c.x, c.y);
      if (!q || q.h < 0.009) continue;
      this.damp(c, 1);
      if (c.h < 0.009 || (Math.round(c.x * 2) + Math.round(c.y * 2) + phase) & 1) continue;
      const speed = Math.hypot(q.u, q.v);
      if (speed < 0.58 || this.cargo.length >= CARGO_LIMIT) continue;
      // Water can press against an impassable boundary for several seconds.
      // Leave stranded stock on the bank until a current points away.
      const aheadX = c.x + Math.round(q.u / speed) * SPACING;
      const aheadY = c.y + Math.round(q.v / speed) * SPACING;
      if (this.blocked(t, aheadX, aheadY)) continue;
      const lift = (k: LooseKind, h: number) => {
        const m = mobility(k),
          cut = 1.3 / m;
        if (speed <= cut + 0.2 || q.h * (speed - cut) < 0.073 / m || this.cargo.length >= CARGO_LIMIT) return;
        const take = Math.min(
          h * 0.76,
          (Math.min(0.46 * q.h, 0.035 * (speed - cut) * m * Math.min(1, q.h * 10)) * h) / total,
        );
        if (take < 0.004) return;
        const credit = k === 'grain' ? ((c.credit ?? 0) * take) / h : 0;
        if (credit) c.credit! -= credit;
        const seed = this.serial++,
          drift = 0.08 * Math.sin(seed);
        this.cargo.push({
          kind: k,
          h: take,
          x: c.x,
          y: c.y,
          vx: q.u - q.v * drift,
          vy: q.v + q.u * drift,
          credit,
          life: (0.65 + 0.14 * Math.sin(289 * seed) + 0.13 * Math.cos(3.17 * seed)) * m,
          age: 0,
          seed,
          charred: c.charred,
        });
        c.mix?.set(k, h - take);
        c.h -= take;
      };
      const total = c.h;
      if (c.mix) for (const [k, h] of c.mix) lift(k, h);
      else lift(c.kind, total);
      if (total === c.h) continue;
      dominant(c);
      this.change(c);
      for (const [dx, dy] of steps) {
        const n = this.cells.get(c.key + dx + dy * STRIDE);
        if (n) this.awake.add(n);
      }
      // Suspended solids take momentum from the sheet. A deep bank can
      // redirect the next pulse once the water solver resamples its bed.
      const drag = 1 - (0.12 * (total - c.h)) / q.h;
      q.u *= drag;
      q.v *= drag;
    }
    this.drift(t, w, dt);
    this.washing = false;
    this.occupancy.clear();
  }

  private drift(t: Town, w: Deluge | undefined, dt: number) {
    const snap = (x: number) => Math.round(2 * x) * 0.5;
    const bed = (x: number, y: number) =>
      grade(t, x, y) + this.height(x, y) + Math.min(2, t.pile.heightAt(x, y));
    let keep = 0;
    for (const p of this.cargo) {
      p.age += dt;
      const q = w?.at(p.x, p.y);
      const afloat = q && q.h > 0.005;
      if (afloat) {
        p.vx = 0.766 * p.vx + 0.21 * q.u;
        p.vy = 0.766 * p.vy + 0.21 * q.v;
        const x = p.x + p.vx * dt,
          y = p.y + p.vy * dt;
        const a = snap(x),
          b = snap(y),
          c = snap(p.x),
          d = snap(p.y);
        const crossed = a !== c || b !== d;
        // Never tunnel through the corner of an intact bin or warehouse.
        const stopped =
          crossed &&
          (this.blocked(t, a, b) ||
            (a !== c && b !== d && (this.blocked(t, a, d) || this.blocked(t, c, b))) ||
            bed(a, b) > bed(c, d) + q.h + 0.105 + 0.009 * (p.vx * p.vx + p.vy * p.vy));
        if (!stopped && x >= t.minX && x <= t.maxX && y >= t.minY && y <= t.maxY) {
          p.x = x;
          p.y = y;
          if (p.age < p.life && p.vx * p.vx + p.vy * p.vy > 0.42) {
            this.cargo[keep++] = p;
            continue;
          }
        }
      }
      const dest = this.receive(t, snap(p.x), snap(p.y), p.kind);
      this.deposit(dest, p.kind, p.h, p.credit);
      this.damp(dest, 1);
      if (p.charred && p.h > dest.h * 0.14) dest.charred = true;
      this.change(dest);
    }
    this.cargo.length = keep;
  }

  clearArea(x: number, y: number, w: number, h: number) {
    const inside = (p: { x: number; y: number }) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
    for (let i = this.sources.length - 1; i >= 0; i--) if (inside(this.sources[i])) this.sources.splice(i, 1);
    for (let i = this.tubers.length - 1; i >= 0; i--) if (inside(this.tubers[i])) this.tubers.splice(i, 1);
    this.nextTuber = this.tubers.length;
    for (let i = this.cargo.length - 1; i >= 0; i--) if (inside(this.cargo[i])) this.cargo.splice(i, 1);
    for (let i = this.clouds.length - 1; i >= 0; i--) if (inside(this.clouds[i])) this.clouds.splice(i, 1);
    for (const [s, b] of this.opened) if (inside(siloPose(b, s))) this.opened.delete(s);
    for (const c of this.cells.values())
      if (inside(c)) {
        this.change(c);
        this.banks.get(tile(c.x, c.y))!.cells.delete(c);
        this.cells.delete(c.key);
        this.awake.delete(c);
        this.skimmed.delete(c.key);
        this.dampCells.delete(c);
      }
  }

  step(t: Town, d: Dozer, dt: number) {
    this.tick++;
    if (this.cargo.length && !t.water) this.drift(t, undefined, dt);
    if (this.dampCells.size && this.tick % 60 === 0) this.dry(t);
    // A static bank can be held up by a wall long after it last moved.
    // Recheck only nearby supports, also after a site replacement.
    const changed = this.sites !== t.siteRevision;
    if (changed || this.tick % 12 === 0) {
      this.sites = t.siteRevision;
      for (const p of this.banks.values()) {
        if (changed) p.walls = this.near(t, p.x, p.y);
        if (!p.cells.size || (!changed && !p.walls.length)) continue;
        const revision = p.walls.reduce((sum, b) => sum + b.visualRevision, 0);
        if (changed || revision !== p.wallRevision) {
          p.wallRevision = revision;
          for (const c of p.cells) this.awake.add(c);
        }
      }
    }
    if (this.revision !== (t.network.grade?.revision ?? 0)) {
      this.revision = t.network.grade?.revision ?? 0;
      for (const c of this.cells.values()) {
        c.ground = undefined;
        this.change(c);
      }
    }
    for (let i = this.sources.length - 1; i >= 0; i--) {
      const s = this.sources[i];
      this.pour(t, s, dt);
      if (s.delivered >= s.volume || (s.outlet?.stop !== undefined && s.delivered >= s.outlet.released))
        this.sources.splice(i, 1);
    }
    this.rearLoad = 0;
    this.bladeLoad = Math.max(0, this.bladeLoad - dt * 3.7);
    if (!d.bladeDown || d.deckId || d.fall) this.bladeLoad = 0;
    for (let i = this.clouds.length - 1; i >= 0; i--)
      if ((this.clouds[i].age += dt) > 1.38) this.clouds.splice(i, 1);
    if (!d.deckId && !d.fall && this.opened.size) this.resistStock(d);
    if (!d.deckId && !d.fall && this.cells.size) this.drive(t, d, dt);
    if (this.awake.size && this.tick % 2 === 0) this.settle(t);
    if (this.tubers.length) this.roll(t, d, dt);
  }
}

/** The lip height is measured from this bin's floor, independently of the
 * lot elevation. For a straight-sided cylinder volume is linear in depth. */
export function rupture(
  t: Town,
  b: Building,
  s: SiloState,
  dx: number,
  dy: number,
  contract: boolean,
  lip = contract ? 4.3 : 2.6,
  side = false,
) {
  if (s.stock?.drained || s.phase === 'gone') return;
  const p = siloPose(b, s),
    h = s.definition.height;
  // Preserve the Reserve's 78 m³ first cut, including the regular flight time.
  const capacity = contract ? 78 / (0.93 - 4.3 / h) : Math.PI * p.radius ** 2 * h * 0.74;
  const stock = (s.stock ??= stockFor(
    t,
    p.x,
    p.y,
    capacity,
    s === b.silos?.[0],
    contract,
    s.definition.contents ?? (b.archetypeId === 'blast-furnace-works' ? 'limestone' : undefined),
  ));
  const angle = Math.atan2(dy, dx),
    z = Math.max(0, Math.min(h, lip));
  if (
    s.phase === 'standing' &&
    stock.holes.some((a) => Math.abs(a.z - z) < 0.01 && Math.cos(angle - a.angle) > 0.999)
  )
    return;
  s.tear ??= angle;
  const field = (t.loose ??= new LooseField());
  b.visualRevision++;
  // A loaded seam may unzip below a newly failed side. An ordinary
  // structural collapse also empties the heel, in the direction of fall.
  if (
    side &&
    (seamFails(t, p.x, p.y, angle, stock) ||
      (s.definition.diameter === 3 && s.phase === 'falling' && stock.remaining > stock.capacity * 0.26))
  ) {
    s.burst = true;
    if (s.phase === 'standing') toppleSilo(b, s, siloCells(b, s));
  }
  if (s.phase === 'falling') {
    const left = stock.remaining;
    stock.remaining = 0;
    stock.drained = true;
    field.opened.delete(s);
    if (!left) return;
    const count = s.burst ? 9 : 3;
    for (let i = 0; i < count; i++) {
      const a = angle + (s.burst ? (i * Math.PI) / 4 : (i - 1) * 0.82);
      const nx = Math.cos(a),
        ny = Math.sin(a),
        heel = s.burst && i === 8;
      const r = heel ? 0 : p.radius * (s.burst ? 0.42 : 0.73);
      field.sources.push({
        kind: stock.kind,
        fan: true,
        x: p.x + nx * r,
        y: p.y + ny * r,
        z: b.elev + Math.min(3.8, 1 + ((h * left) / stock.capacity) * 0.58),
        dx: nx,
        dy: ny,
        age: 0,
        duration: s.burst ? 1.62 : 2.18,
        volume: left * (s.burst ? (heel ? 0.2 : 0.1) : 1 / 3),
        reach: heel ? 0.44 : s.burst ? p.radius + 1.4 + 0.43 * Math.sin(i * 7) : 2.85,
        delivered: 0,
        contract,
      });
    }
    return;
  }
  stock.holes.push({ angle, z });
  field.opened.set(s, b);
  const floor = (stock.capacity * z) / h;
  const volume = stock.remaining - floor;
  if (volume <= 1e-8) return;
  const nx = Math.cos(angle),
    ny = Math.sin(angle);
  field.sources.push({
    kind: stock.kind,
    outlet: { stock, floor, released: 0 },
    x: p.x + nx * (p.radius + 0.12),
    y: p.y + ny * (p.radius + 0.12),
    z: b.elev + z + 0.24,
    dx: nx,
    dy: ny,
    age: 0,
    duration: contract && lip === 4.3 ? 5.7 : 1.1 + Math.min(5, volume / 23),
    volume,
    reach: contract && lip === 4.3 ? 4.85 : 1.55 + Math.min(2.55, Math.sqrt(volume) * 0.23),
    delivered: 0,
    contract,
  });
}

// A flat store empties once, through its first ground-floor wall failure.
export function openStore(t: Town, b: Building, x: number, y: number) {
  if (b.storeOpened) return;
  const cargo = storeLoad(t.regionId, b.archetypeId);
  if (!cargo) return;
  b.storeOpened = true;
  // Emit outward from the broken face. A ray from the building centre
  // can aim back through a neighbouring wall near a corner.
  const w = b.w * b.cellSize,
    depth = b.d * b.cellSize;
  const u = x - b.x - w * 0.5,
    v = y - b.y - depth * 0.5;
  const eastWest = w * 0.5 - Math.abs(u) < depth * 0.5 - Math.abs(v);
  const a = eastWest ? (u > 0 ? 0 : Math.PI) : Math.sign(v) * Math.PI * 0.5;
  if (eastWest) x = b.x + (u > 0 ? w + 0.32 : -0.32);
  else y = b.y + (v > 0 ? depth + 0.32 : -0.32);
  const stock = stockFor(t, b.x, b.y, cargo[1], true, false, cargo[0]);
  const field = (t.loose ??= new LooseField());
  for (const offset of [-0.59, 0, 0.59])
    field.sources.push({
      kind: stock.kind,
      x,
      y,
      z: b.elev + 2.35,
      dx: Math.cos(a + offset),
      dy: Math.sin(a + offset),
      age: 0,
      duration: 3.6,
      volume: stock.initial / 3,
      reach: 4.1,
      delivered: 0,
      contract: false,
    });
}
