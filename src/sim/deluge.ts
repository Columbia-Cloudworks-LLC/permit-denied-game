import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from '../fx/particles';
import { cellCenter, cellPresent, cellWorldBox } from '../structure/types';
import { DOZER } from '../game/constants';
import { heightAt } from '../world/elevation';
import { wetWall } from './saturation';
import { douse } from './hazards';

import { LocalGrid, PITCH } from './localGrid';
const stencil = new LocalGrid<WaterCell>();

// A shallow sheet sampled in world space. Each sample carries depth and
// horizontal momentum. Dry neighbours take no storage until water arrives.
export const CELL = 0.55,
  ROW = 65536,
  WATER_LIMIT = 4800;
const DT = 1 / 30,
  AREA = CELL * CELL;
const { max, min, round, abs, hypot, cos, sin } = Math;
export const waterKey = (x: number, y: number) => round(x / CELL) + ROW * round(y / CELL);
export type Outlet = {
  kind: 'tower' | 'reservoir' | 'tank' | 'pool' | 'hydrant';
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
  age: number;
  duration: number;
  volume: number;
  fall?: number;
  standpipe?: number;
};
export type WaterCell = {
  x: number;
  y: number;
  z: number;
  h: number;
  u: number;
  v: number;
  foam: number;
  wet: number;
  dh: number;
  du: number;
  dv: number;
};

export function spill(
  t: Town,
  kind: Outlet['kind'],
  x: number,
  y: number,
  r: number,
  dx: number,
  dy: number,
  depth = 1,
  fall = 0,
  standpipe?: number,
) {
  const w = (t.water ??= new Deluge());
  if (w.sources.length >= 16) return;
  const hydrant = kind === 'hydrant',
    tower = kind === 'tower' || kind === 'reservoir';
  const length = hypot(dx, dy) || 1;
  const volume = hydrant ? 10 : Math.PI * r * r * depth;
  // Two independent pressure fronts at a time. Reserve a short discharge
  // window for subsequent ruptures instead of clipping their volume.
  let delay = fall > 0.45 ? Math.sqrt((2 * fall) / 9.81) : 0;
  if (tower) {
    const free = [0, 0];
    for (const s of w.sources)
      if ((s.kind === 'tower' || s.kind === 'reservoir') && s.age < s.duration) {
        const i = free[0] <= free[1] ? 0 : 1;
        free[i] = max(free[i], s.duration - s.age + DT);
      }
    delay = max(delay, min(...free));
  }
  w.sources.push({
    x,
    y,
    kind,
    r,
    dx: dx / length,
    dy: dy / length,
    age: -delay,
    standpipe,
    fall,
    volume,
    duration: hydrant ? 9 : kind === 'tower' ? 0.54 : kind === 'reservoir' || kind === 'tank' ? 2.45 : 0.39,
  });
}

export class Deluge {
  readonly cells = new Map<number, WaterCell>();
  readonly sources: Outlet[] = [];
  private walls = new Set<number>();
  private accumulator = DT / 2;
  time = 0;
  putOut = 0;
  injected = 0;
  drained = 0;
  wake = 0;
  surge = 0;
  fork() {
    return Object.assign(new Deluge(), structuredClone({ ...this }));
  }
  at(x: number, y: number) {
    return this.cells.get(waterKey(x, y));
  }

  clear(t: Town, inside: (p: { x: number; y: number }) => boolean) {
    for (let i = this.sources.length - 1; i >= 0; i--) if (inside(this.sources[i]!)) this.sources.splice(i, 1);
    for (const [k, c] of this.cells)
      if (inside(c)) {
        this.drained += c.h * AREA;
        this.cells.delete(k);
      }
    if (!this.sources.length && !this.cells.size) t.water = undefined;
  }

  // Rasterise the actual bearing faces, including gaps from prior impacts.
  // A single post is narrower than the grid. Do not wall off the entire deck.
  private obstacles(t: Town) {
    this.walls.clear();
    // Leave enough headroom for the fastest front until the next wall sample.
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    const include = (x: number, y: number, pad: number) => {
      left = min(left, x - pad);
      right = max(right, x + pad);
      top = min(top, y - pad);
      bottom = max(bottom, y + pad);
    };
    for (const c of this.cells.values()) include(c.x, c.y, 4);
    for (const s of this.sources) include(s.x, s.y, 6 + s.r);
    // Two distant spills can bracket a whole city. In that case reject
    // the dry blocks between them before rasterising any bearing faces.
    type Bounds = { x: number; y: number; right: number; bottom: number };
    let fronts: Bounds[] | undefined;
    if (right - left > 48 || bottom - top > 48) {
      const blocks = new Map<number, Bounds>();
      const mark = (x: number, y: number, pad: number) => {
        const key = Math.floor(x / 16) + ROW * Math.floor(y / 16);
        const box = blocks.get(key);
        if (box) {
          box.x = min(box.x, x - pad);
          box.y = min(box.y, y - pad);
          box.right = max(box.right, x + pad);
          box.bottom = max(box.bottom, y + pad);
        } else {
          blocks.set(key, { x: x - pad, y: y - pad, right: x + pad, bottom: y + pad });
        }
      };
      for (const c of this.cells.values()) mark(c.x, c.y, 4);
      for (const s of this.sources) mark(s.x, s.y, 6 + s.r);
      fronts = [...blocks.values()];
    }
    for (const b of t.buildings) {
      if (b.x > right || b.y > bottom || b.x + b.w * b.cellSize < left || b.y + b.d * b.cellSize < top)
        continue;
      if (b.retired || b.fullyDown || b.elevatedTank || b.openDecks || b.canopy) continue;
      if (
        fronts &&
        !fronts.some(
          (r) =>
            b.x <= r.right && b.y <= r.bottom && b.x + b.w * b.cellSize >= r.x && b.y + b.d * b.cellSize >= r.y,
        )
      )
        continue;
      for (const c of b.cells) {
        if (c.floor || !cellPresent(c) || c.doorS || c.loadingS) continue;
        const q = cellWorldBox(b, c);
        for (let i = round(q.x / CELL); i <= round((q.x + q.w) / CELL); i++)
          for (let j = round(q.y / CELL); j <= round((q.y + q.d) / CELL); j++) this.walls.add(i + j * ROW);
      }
    }
  }
  private sample(t: Town, k: number, x: number, y: number) {
    let c = this.cells.get(k);
    if (c) return c;
    if (this.cells.size >= WATER_LIMIT || x < t.minX || y < t.minY || x > t.maxX || y > t.maxY) return;
    const z =
      (t.network.grade ? heightAt(t.network.grade, x, y) : 0) +
      min(2, t.pile.heightAt(x, y)) +
      (t.loose?.height(x, y) ?? 0);
    c = { x, y, z, h: 0, u: 0, v: 0, foam: 0, wet: 0, dh: 0, du: 0, dv: 0 };
    this.cells.set(k, c);
    return c;
  }
  private feed(t: Town, s: Outlet) {
    const jet = s.kind === 'hydrant',
      reservoir = s.kind === 'reservoir',
      tank = s.kind === 'tank' || reservoir,
      tower = s.kind === 'tower';
    // Integrated discharge keeps the finite reservoir independent of tick rate.
    // A torn outlet vents a coherent stream while the pressure falls.
    const f = (a: number) => 1 - (1 - min(1, max(0, a) / s.duration)) ** (tank ? 1.22 : jet ? 1.5 : 2);
    const volume = s.volume * (f(s.age + DT) - f(s.age));
    if (!volume) return;
    const pressure = 1 - max(0, s.age) / s.duration;
    const n = reservoir ? 32 : jet || tank ? 12 : tower ? 126 : 35;
    const reach = tank ? 1.52 * Math.sqrt(pressure) : jet ? 1.09 * pressure : 0;
    const samples: { c: WaterCell; u: number; v: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963 + s.age * 5.2,
        u = cos(a),
        v = sin(a);
      const radius = s.r * Math.sqrt((i + 0.5) / n) * (tank ? 0.68 : 1);
      const x = round((s.x + radius * u + s.dx * reach) / CELL) * CELL;
      const y = round((s.y + radius * v + s.dy * reach) / CELL) * CELL;
      const k = waterKey(x, y);
      if (this.walls.has(k)) continue;
      const c = this.sample(t, k, x, y);
      if (!c) continue;
      samples.push({ c, u, v });
    }
    // At a blind wall the low stream runs back down the face. Keep
    // the pressure and inventory on the supply side of the obstacle.
    if (!samples.length && tank) {
      const x = round(s.x / CELL) * CELL,
        y = round(s.y / CELL) * CELL;
      const key = waterKey(x, y);
      const c = !this.walls.has(key) && this.sample(t, key, x, y);
      if (c) samples.push({ c, u: -s.dx, v: -s.dy });
    }
    if (!samples.length) return;
    const bias = tower ? 0.44 : reservoir ? 0.98 : tank ? 1.29 : 0.57;
    const add = volume / (samples.length * AREA);
    for (const { c, u, v } of samples) {
      const ratio = add / (c.h + add);
      const speed = (tower ? 9.3 : reservoir ? 7.2 : jet ? 2.8 : tank ? 5.42 : 4.4) * (0.55 + 0.45 * pressure);
      c.u += (speed * (u + bias * s.dx) - c.u) * ratio;
      c.v += (speed * (v + bias * s.dy) - c.v) * ratio;
      c.h += add;
      c.foam = 1;
      this.injected += add * AREA;
    }
  }
  step(t: Town, d: Dozer, fx: ParticlePool, dt: number) {
    this.accumulator += dt;
    while (this.accumulator >= DT - 1e-9) {
      this.accumulator -= DT;
      this.flow(t, d, fx);
    }
    if (!this.sources.length && !this.cells.size) t.water = undefined;
  }
  private flow(t: Town, d: Dozer, fx: ParticlePool) {
    const refresh = round(this.time / DT) % 6 === 0;
    // Leave room for a new isolated release on a very wet map. Only
    // reclaim residual stains. Liquid and suspended cargo are never culled.
    if (refresh && this.cells.size > WATER_LIMIT - 240) {
      for (const [key, c] of this.cells) {
        if (!c.h && c.wet < 0.8) this.cells.delete(key);
        if (this.cells.size <= WATER_LIMIT - 480) break;
      }
    }
    if (refresh || this.sources.some((s) => s.age <= 0 && s.age > -DT)) this.obstacles(t);
    this.time += DT;
    this.surge = 0;
    for (let i = this.sources.length - 1; i >= 0; i--) {
      const s = this.sources[i]!;
      if (s.age + DT > 0 && s.age < s.duration) this.feed(t, s);
      s.age += DT;
      if (s.age < 0) continue;
      if (s.age > s.duration + (s.kind === 'tower' ? 2.35 : 1.28)) this.sources.splice(i, 1);
      else
        this.surge = max(
          this.surge,
          (s.kind === 'tower' ? 1 : s.kind === 'reservoir' ? 0.78 : s.kind === 'pool' ? 0.5 : 0.27) *
            min(1, (s.duration + 0.85 - s.age) / 0.95),
        );
    }
    const cells = this.cells;
    // Sample the disturbed bed in batches. Pressure cannot pull water up
    // an empty bank. A curb or a pile can divert a thin film.
    if (refresh)
      for (const c of cells.values()) {
        c.z =
          (t.network.grade ? heightAt(t.network.grade, c.x, c.y) : 0) +
          min(2, t.pile.heightAt(c.x, c.y)) +
          (t.loose?.height(c.x, c.y) ?? 0);
      }
    const fxDir = cos(d.heading),
      fyDir = sin(d.heading);
    this.wake = 0;
    const speed = hypot(d.vx, d.vy),
      grounded = !d.deckId && !d.fall;
    const front = d.vx * fxDir + d.vy * fyDir >= 0;
    // One pair of stencil operators per pass. Keep Map insertion order,
    // including dry neighbours that are first visited during transport.
    const local = stencil.prepare(cells, this.walls);
    const slots = stencil.values, mask = stencil.mask;
    let p: number;
    let k: number, c: WaterCell, u: number, v: number, ix: number, iy: number,
      stopX: boolean, stopY: boolean, surface: number, out: number;
    const delta = (h: number, surface: number, id: number, slot: number) => {
      if (local ? mask[slot] : this.walls.has(id)) return 0;
      const q = local ? slots[slot] : cells.get(id);
      return q ? max(-h, min(1, q.z + q.h - surface)) : -h;
    };
    const send = (a: number, b: number, part: number) => {
      const amount = c.h * part;
      if (amount < 0.00003) return;
      const to = k + a + b * ROW;
      const slot = p + a + b * PITCH;
      let q = local ? slots[slot] : cells.get(to);
      if (!q) {
        q = this.sample(t, to, c.x + a * CELL, c.y + b * CELL);
        // New samples enter this stencil immediately and retain their
        // original Map position. Their depth is zero until flux commits.
        if (local) slots[slot] = q;
      }
      if (
        !q ||
        (a === ix && stopX) ||
        (b === iy && stopY) ||
        (a && b && (local ? !!mask[slot] : this.walls.has(to))) ||
        (a === -ix && (local ? !!mask[p + a] : this.walls.has(k + a))) ||
        (b === -iy && (local ? !!mask[p + b * PITCH] : this.walls.has(k + b * ROW))) ||
        q.z > surface + 0.023 + (u * u + v * v) * 0.017
      )
        return;
      out += amount;
      c.dh -= amount;
      q.dh += amount;
      q.du += amount * u;
      q.dv += amount * v;
    };
    for (const entry of cells) {
      k = entry[0];
      c = entry[1];
      if (c.h < 0.001) continue;
      p = local ? stencil.index(k) : 0;
      surface = c.z + c.h;
      const drag = 1 - DT * (0.75 + min(3, 0.018 / c.h));
      u = c.u * drag + DT * 24 * (delta(c.h, surface, k - 1, p - 1) - delta(c.h, surface, k + 1, p + 1));
      v = c.v * drag + DT * 24 * (delta(c.h, surface, k - ROW, p - PITCH) - delta(c.h, surface, k + ROW, p + PITCH));
      const x = c.x - d.x,
        y = c.y - d.y;
      if (grounded && abs(x) < 3 && abs(y) < 3) {
        const across = y * fxDir - x * fyDir,
          forward = x * fxDir + y * fyDir;
        const blade =
          front &&
          d.bladeDown &&
          forward > 1.06 &&
          forward < DOZER.bladeReach + 0.57 &&
          abs(across) < DOZER.bladeHalf * (d.bladeWidthMul ?? 1) + 0.16;
        if (blade || (abs(forward) < 1.26 && abs(across) < 0.94)) {
          const rel = (d.vx - u) * fxDir + (d.vy - v) * fyDir;
          const out = across < 0 ? -1 : 1,
            lateral = out * abs(rel) * (blade ? 0.58 : 0.34);
          u += rel * fxDir * 0.77 - lateral * fyDir;
          v += rel * fyDir * 0.77 + lateral * fxDir;
          const wash = min(1, (speed + abs(rel)) * 0.16) * min(1, c.h * 13);
          c.foam = max(c.foam, wash);
          this.wake = max(this.wake, wash);
        }
      }
      // First-order upwind transport. Split diagonal travel bilinearly.
      // A blocked face keeps the volume on this side and reflects momentum.
      ix = u < 0 ? -1 : 1;
      iy = v < 0 ? -1 : 1;
      const ax = min(0.78, (abs(u) * DT) / CELL),
        ay = min(0.78, (abs(v) * DT) / CELL);
      stopX = (local ? !!mask[p + ix] : this.walls.has(k + ix));
      stopY = (local ? !!mask[p + iy * PITCH] : this.walls.has(k + iy * ROW));
      out = 0;
      // A purely axial high-speed stream has no transverse interpolation
      // error. Give the fast component a little lateral mixing too, or thin
      // straight fingers of water run far ahead along the two grid axes.
      const spreadX = min(0.115, ax * 0.31) * max(0, 1 - ay * 6);
      const spreadY = min(0.115, ay * 0.31) * max(0, 1 - ax * 6);
      const px = ax * (1 - ay),
        py = ay * (1 - ax);
      send(ix, 0, px * (1 - 2 * spreadX));
      send(0, iy, py * (1 - 2 * spreadY));
      send(ix, iy, ax * ay + px * spreadX + py * spreadY);
      if (spreadX) send(ix, -iy, px * spreadX);
      if (spreadY) send(-ix, iy, py * spreadY);
      if (stopX) u *= -0.38;
      if (stopY) v *= -0.38;
      c.du -= out * u;
      c.dv -= out * v;
      c.u = u;
      c.v = v;
    }
    for (const [k, c] of cells) {
      const total = c.h + c.dh;
      // dh includes both incoming and outgoing flux. du/dv store the
      // incoming momentum, less the momentum carried away by that sample.
      if (total > 0.00001) {
        c.u = (c.h * c.u + c.du) / total;
        c.v = (c.h * c.v + c.dv) / total;
        if (c.u * c.u + c.v * c.v > 144) {
          const damp = 12 / hypot(c.u, c.v);
          c.u *= damp;
          c.v *= damp;
        }
      }
      const incoming = max(0, c.dh);
      c.foam = min(1, c.foam * 0.927 + incoming * (0.16 + min(3, (c.u * c.u + c.v * c.v) * 0.097)));
      if (total > 0.008) c.wet = 1;
      else c.wet = max(0, c.wet - DT * 0.1);
      c.h = max(0, total - DT * (0.004 + 0.007 * min(1, total * 6)));
      if (c.h < 0.001) c.h = 0;
      this.drained += (total - c.h) * AREA;
      c.dh = c.du = c.dv = 0;
      if (!c.h && !c.wet) cells.delete(k);
    }
    for (const r of t.rubble) {
      if (r.mass > 2.8 || r.deckId || r.elev > 1.05) continue;
      const c = this.at(r.x, r.y);
      if (!c || c.h < 0.028 || hypot(c.u, c.v) < 0.38) continue;
      const pull =
        min(0.48, (c.h * 1.6) / max(0.44, r.mass)) * (r.material === 'wood' || r.skin === 'float' ? 1 : 0.27);
      r.vx += (c.u - r.vx) * pull;
      r.vy += (c.v - r.vy) * pull;
      r.sleeping = false;
      r.sleepT = 0;
    }
    t.loose?.wash(t, this, DT);
    this.quench(t, fx);
  }
  private quench(t: Town, fx: ParticlePool) {
    const h = t.hazards;
    if (!h) return;
    const deep = (x: number, y: number) => (this.at(x, y)?.h ?? 0) > 0.032;
    const cool = (x: number, y: number) => {
      this.putOut++;
      douse(t, x, y, 0.49, fx, true);
    };
    for (const f of [...h.fires]) {
      const c = f.cell,
        b = f.building;
      if (c.floor > 0) continue;
      const { x, y } = cellCenter(b, c);
      if (wetWall(t, b, c, true)) cool(x, y);
    }
    for (const p of [...h.pools]) {
      if (deep(p.x, p.y)) cool(p.x, p.y);
      else if (p.path) {
        const i = p.path.findIndex((q) => deep(q.x, q.y));
        if (i >= 0) p.path.splice(i);
      }
    }
    for (const a of [...h.burn.hot]) if (a.fuel !== 'wet' && a.z < 1.25 && deep(a.x, a.y)) cool(a.x, a.y);
  }
}
