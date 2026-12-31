import { LocalGrid, PITCH } from '../sim/localGrid';
import { farms } from './farms/registry';
import { Container, Graphics } from 'pixi.js';
import { bulk } from '../sim/stores';
import { CELL, ROW, type Deluge, type Outlet, type WaterCell } from '../sim/deluge';
import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import { DOZER } from '../game/constants';
import { worldToScreen as iso } from '../world/iso';
import { cellCenter } from '../structure/types';
import { heightAt } from '../world/elevation';
import { daylight } from './lighting';
import { OverviewMesh } from './overviewMesh';
import { stroke, disc, type EffectPen } from './effectPen';
import { WaterSurface } from './waterSurface';

const { abs, min, max, sin, cos, sqrt, hypot, floor } = Math;
const sat = (a: number) => min(1, max(0, a));
const fract = (a: number) => a - floor(a);
const noise = (k: number) => fract(11513.21 * sin(k * 275.88));
type Paint = (x: number, y: number, r: number, run: (g: Graphics) => void, key?: string, age?: number) => void;
let nextOutlet = 0;
const outletIds = new WeakMap<Outlet, number>();
type Point = { x: number; y: number };
const white = 0xf4fcff,
  sky = 0xb6eef7,
  blue = 0x509fbd;
function drop(g: EffectPen, p: Point, q: Point, width: number, color: number, alpha: number) {
  stroke(g, p.x, p.y, q.x, q.y, width, color, alpha, true);
}

// A folded sheet with a breaking lip, then free droplets. Each azimuth
// has its own launch velocity. Detached tips keep their own arcs.
// Air entrained at the breaking edge casts a translucent blue veil.
// A short, dense core is followed by wider, lighter spray.
function sheet(m: WaterSurface, s: Outlet, z: number, low: boolean) {
  const t = s.age;
  const count = low ? 23 : s.volume < 20 ? 34 : 49;
  for (let i = 0; i < count; i++) {
    const k = s.x + 5.8 * i + s.y * 17.6;
    const a = i * 2.39996;
    const u = cos(a) + 0.41 * s.dx,
      v = sin(a) + 0.41 * s.dy;
    const speed = 2.33 + 3.6 * noise(k);
    const age = t - 0.19 * noise(k + 1);
    if (age <= 0) continue;
    const h = 0.56 + age * (8.4 + noise(k + 13) * 8.6 - 13.2 * age);
    const r = s.r * (0.41 + 0.31 * noise(k + 4)) + speed * age;
    const p = iso(s.x + u * r, s.y + v * r, z + max(0, h) * 0.56);
    const alpha = sat((1.38 - t) * 2.38) * sat(age * 19);
    if (h > 0) m.plume(p.x, p.y, t, k, 22 + noise(k) * 17, 13 + 9.6 * h, (u - v) * 0.36, alpha * 0.74);
    const q = iso(s.x + u * r, s.y + v * r, z + max(0.23, h) + age * 0.81);
    m.plume(
      q.x,
      q.y,
      t,
      k + 0.8,
      14 + 17 * age,
      12 + 18 * age,
      (u - v) * 0.28,
      alpha * 0.58 * sat(0.82 + h),
      2,
    );
  }
}

function crown(g: Graphics, s: Outlet, low: boolean, soft: boolean) {
  const t = s.age,
    seed = s.x * 4.67 + s.y,
    N = low ? 61 : s.volume < 20 ? 84 : 129;
  const f = sat((1.18 - t) * 2.4);
  for (let j = 0; j < 2; j++) {
    let last: Point | undefined, foot: Point | undefined, edge: Point | undefined;
    for (let i = 0; i <= N; i++) {
      const a = ((i % N) * Math.PI * 2) / N,
        k = seed + (i % N) + j * 15.8;
      const vx = cos(a) + s.dx * 0.411,
        vy = sin(a) + s.dy * 0.411;
      const n = 0.5 + 0.5 * sin(7 * a + seed + j * 4.7) * cos(4 * a + 1.4 * t);
      const speed = 2.72 + 1.7 * n + 1.24 * j;
      const r = s.r * (0.47 + 0.17 * j) + speed * t;
      const z = max(0, 0.47 + t * (8.1 + 5.48 * n + noise(k) * 3.83 - 4 * j - 14.9 * t));
      const pos = (d: number, h: number) => iso(s.x + d * vx, s.y + d * vy, h);
      if (!soft) {
        const from = pos(r - 0.56 - 0.44 * n, 0.05),
          tip = pos(r + 0.21 * noise(k + 43), z);
        const lip = pos(r - 0.05, z * (0.49 + 0.39 * noise(k + 11)));
        if (last && foot && edge && f > 0 && z > 0.06) {
          g.poly([foot.x, foot.y, from.x, from.y, tip.x, tip.y, last.x, last.y]).fill({
            color: j ? blue : 0x68c5df,
            alpha: (0.32 + 0.26 * noise(k + 5)) * f,
          });
          g.poly([last.x, last.y, tip.x, tip.y, lip.x, lip.y, edge.x, edge.y]).fill({
            color: i % 4 ? sky : white,
            alpha: (0.56 + 0.26 * n) * f,
          });
          drop(g, last, tip, 0.66 + noise(k + 9) * 1.26, white, f * (0.49 + 0.46 * noise(k + 7)));
          if (noise(k + 7) > 0.75) drop(g, from, lip, 0.93, sky, 0.45 * f);
        }
        foot = from;
        last = tip;
        edge = lip;
      }
      for (let l = 0; l < (low ? 1 : 2); l++) {
        const b = k + 31.67 * l,
          dt = t - 0.14 * noise(b + 2);
        if (dt < 0) continue;
        const u = 1.06 + noise(b + 4.7) * 6.38,
          v = 4.1 + noise(b + 2.14) * 14.6 + 2 * n;
        const h = 0.73 + dt * (v - dt * 13.84);
        if (h < 0) continue;
        const at = (age: number) => pos(0.78 + age * u, 0.73 + age * (v - age * 13.84));
        drop(
          g,
          at(dt),
          at(dt - 0.009 - 0.014 * noise(b + 13)),
          0.56 + 1.58 * noise(b + 6),
          l ? white : sky,
          0.84 * sat(h * 2),
        );
      }
    }
  }
}

// The shallow rim lets go first beside the tear, then around the liner.
// Water from a collapsed roof tank falls in ropes before striking the ground.
function cascade(g: Graphics, s: Outlet, low: boolean) {
  const h = s.fall!,
    t = s.age + sqrt((2 * h) / 9.81);
  for (let i = 0; i < (low ? 9 : 21); i++) {
    const k = s.x + i * 27.5,
      a = t - noise(k) * 0.35;
    if (a < 0) continue;
    const p = (dt: number) => {
      const d = (noise(k + 4) - 0.5) * (0.57 + dt * 0.44);
      return iso(s.x + d * s.dy, s.y - d * s.dx, max(0, h - 4.905 * dt * dt));
    };
    if (4.905 * a * a < h) drop(g, p(a), p(max(0, a - 0.12)), 1.3 + noise(k) * 3, i % 3 ? sky : white, 0.64);
  }
}
// A low fan follows the sheared outlet. Its tip is the centre of the
// receiving patch in the solver, and retreats as the tank drains.
function vent(g: Graphics, s: Outlet, low: boolean) {
  const pressure = sqrt(sat(1 - s.age / s.duration));
  const reach = 1.52 * pressure;
  for (let i = 0; i < (low ? 7 : 15); i++) {
    const k = i * 2.41 + s.x * 3.91;
    const drift = (noise(k) - 0.5) * s.r;
    const a = fract(s.age * 3.7 + noise(k + 3));
    const pos = (u: number) => {
      const along = reach * u;
      const across = drift * (0.3 + u) + 0.065 * sin(k + u * 4 + s.age * 19);
      return iso(
        s.x + along * s.dx - across * s.dy,
        s.y + along * s.dy + across * s.dx,
        0.23 * (1 - u) + 4 * u * (1 - u) * pressure * (0.38 + 0.39 * noise(k + 8)),
      );
    };
    drop(
      g,
      pos(a),
      pos(max(0, a - 0.34)),
      (1.6 + 3.1 * noise(k + 4)) * pressure,
      i % 3 ? sky : white,
      0.8 * pressure,
    );
  }
}
function rim(m: WaterSurface, s: Outlet, z: number, low: boolean) {
  const scale = min(1, s.r * 0.77);
  const heading = Math.atan2(s.dy, s.dx);
  for (let i = 0; i < (low ? 11 : 23); i++) {
    const angle = i * 2.39996;
    const k = i + s.x - s.y;
    const t = s.age - 0.095 * (1 - cos(angle)) - 0.055 * noise(k);
    if (t < 0 || t > 0.78) continue;
    const a = heading + angle;
    const r = s.r * 0.78 + t * (2.2 + noise(k) * 1.21 + 1.17 * cos(angle)) * scale;
    const h = scale * max(0, 0.41 + t * (5.9 + 2.4 * noise(k + 2) - 12.7 * t));
    const p = iso(s.x + r * cos(a), s.y + r * sin(a), z + h * 0.57);
    m.plume(
      p.x,
      p.y,
      t * 1.71,
      k,
      (14 + 9 * t) * scale,
      7 + 12 * h,
      (cos(a) - sin(a)) * 0.47,
      sat(t * 14) * sat((0.78 - t) * 3.4) * (0.73 + 0.16 * cos(angle)),
      1.48,
    );
  }
}

function jet(g: Graphics, s: Outlet, low: boolean) {
  const t = s.age;
  for (let j = 0; j < (low ? 6 : 13); j++) {
    const k = s.x + j * 4.29;
    let previous: Point | undefined;
    for (let i = 0; i <= 24; i++) {
      const a = i / 24,
        dt = t - a * 1.02;
      const power = sqrt(sat(1 - dt / s.duration));
      if (dt < 0 || power === 0) {
        previous = undefined;
        continue;
      }
      const jitter = 0.25 * sin(dt * 25 + k) + 0.16 * cos(dt * 37 + k * 6);
      const spread = a * power * (j < 4 ? 0.36 : 1);
      const dx = (noise(k) * 2 - 1 + jitter) * spread,
        dy = (noise(k + 2) * 2 - 1 + jitter) * spread;
      const h = 4 * a * (1 - a) * (5.57 + noise(k + 7) + 0.43 * sin(t * 11 + k)) * power;
      const p = iso(s.x + dx + s.dx * a * power * power * 1.09, s.y + dy + s.dy * a * power * power * 1.09, h);
      if (previous && a < 0.48 && a < t)
        drop(
          g,
          previous,
          p,
          (j < 4 ? 4.2 : 1.52) * (1 - 0.78 * a) * power,
          j % 3 ? white : blue,
          0.45 + 0.33 * noise(k),
        );
      previous = p;
    }
  }
  // The core breaks into droplets near the apex, carried away by the jet.
  for (let i = 0; i < (low ? 46 : 137); i++) {
    const k = i + s.x;
    const a = 0.32 + 0.68 * fract(t * 1.42 + noise(k + 1));
    if (t < a) continue;
    const power = sqrt(sat(1 - (t - a) / s.duration));
    if (!power) continue;
    const angle = noise(k) * 6.28;
    const radial = (0.34 + noise(k + 4) * 1.12) * power;
    const point = (u: number) =>
      iso(
        s.x + u * (cos(angle) * radial + s.dx * power * power * 1.09),
        s.y + u * (sin(angle) * radial + s.dy * power * power * 1.09),
        4 * u * (1 - u) * (4.7 + 2.24 * noise(k + 6)) * power,
      );
    drop(g, point(a), point(a - 0.015), 0.54 + noise(k + 4) * 1.13, i % 3 ? white : sky, 0.81 * power);
  }
}

function wake(g: Graphics, d: Dozer, w: Deluge, low: boolean) {
  const u = cos(d.heading),
    v = sin(d.heading);
  const forward = d.vx * u + d.vy * v >= 0;
  const blade = forward && d.bladeDown;
  const reach = blade ? DOZER.bladeReach : forward ? 1.2 : -1.24;
  const width = blade ? DOZER.bladeHalf * (d.bladeWidthMul ?? 1) : 0.91;
  for (const side of [-1, 1]) {
    for (let i = 0; i < (low ? 9 : 31); i++) {
      const k = i * 7.489 + side * 43;
      const t = fract(w.time * (2.2 + 0.67 * noise(k)) + noise(k + 8));
      const a = side * width * (0.63 + 0.39 * noise(k + 7));
      const x = d.x + u * reach - v * a,
        y = d.y + v * reach + u * a;
      const h = w.at(x, y)?.h ?? 0;
      if (h < 0.004) continue;
      const power = w.wake * sat(31 * h);
      const at = (t: number) => {
        const b = reach * (1 - t * 0.54) + t * (noise(k + 31) - 0.5);
        const c = a + side * t * power * (0.87 + noise(k + 11));
        return iso(
          d.x + u * b - v * c,
          d.y + v * b + u * c,
          0.08 + min(0.75, h) + power * t * (1 - t) * (2 + noise(k + 5) * 5),
        );
      };
      drop(
        g,
        at(t),
        at(t + 0.09),
        0.96 + noise(k + 19) * 1.54,
        i % 3 ? white : sky,
        sat(1.63 - 1.67 * t) * power,
      );
    }
  }
}

// These are samples of the actual transported stock, below the spray.
// A subdued trail makes a raft of husks read differently from a rolling pea.
function drift(g: EffectPen, t: Town, w: Deluge, low: boolean, compact: boolean) {
  const f = t.loose;
  if (!f) return;
  const skip = Math.max(low ? 3 : 1, Math.ceil(f.cargo.length / (low ? 220 : compact ? 340 : 940)));
  for (const p of f.cargo) {
    if (p.seed % skip) continue;
    const q = w.at(p.x, p.y);
    if (!q || q.h < 0.004) continue;
    const m = bulk[p.kind];
    const a = p.seed * 3.19;
    const h = (t.network.grade ? heightAt(t.network.grade, p.x, p.y) : 0) + f.surface(p.x, p.y) + q.h;
    const pt = iso(p.x, p.y, h + 0.034 + 0.028 * sin(a + p.age * 14));
    const alpha = sat(p.age * 10) * (0.97 - 0.46 * q.foam);
    const color = p.charred ? 0x504032 : m.ridge;
    if (m.shape === 'powder') {
      disc(g, pt.x, pt.y, 5, 2.2, color, 0.33 * alpha);
      continue;
    }
    if (m.shape === 'chip' || m.shape === 'husk') {
      const end = iso(p.x - p.vx * 0.026, p.y - p.vy * 0.026, h + 0.025);
      drop(g, pt, end, m.shape === 'chip' ? 2.25 : 1.45, color, alpha);
      disc(g, pt.x, pt.y, 1.1, 0.7, m.glint, alpha);
      continue;
    }
    const r = (m.shape === 'tuber' ? 2.6 : m.shape === 'grain' ? 0.92 : 1.31) + 0.26 * sin(a * 7);
    disc(g, pt.x, pt.y + 0.45, r * 1.24, r * 0.79, 0x30251d, 0.57 * alpha);
    disc(g, pt.x, pt.y - 0.32, r, r * 0.77, color, alpha);
    if (!low && p.seed % 2) disc(g, pt.x - 0.18, pt.y - 0.64, r * 0.59, r * 0.4, m.glint, alpha);
  }
}

type View = { left: number; top: number; w: number; h: number; zoom?: number };
function sameLight(a: Map<WaterCell, number>, b: Map<WaterCell, number>) {
  if (a.size !== b.size) return false;
  for (const [c, value] of a) if (b.get(c) !== value) return false;
  return true;
}

export class WaterPass {
  private uploaded?: { water: Deluge; time: number; count: number; sun: number; view?: View };
  private previousHeat = new Map<WaterCell, number>();
  private previousFlash = new Map<WaterCell, number>();
  private drift: EffectPen;
  readonly ground = new Container();
  readonly air = new Container();
  private mist?: WaterSurface;
  private surface?: WaterSurface;
  private fallback = new Graphics();
  private quads = new Set<number>();
  private patch = new LocalGrid<WaterCell>();
  private order = new Uint16Array(PITCH * PITCH);
  private heat = new Map<WaterCell, number>();
  private flash = new Map<WaterCell, number>();
  constructor(gl: boolean) {
    this.drift = gl ? new OverviewMesh() : new Graphics();
    if (this.drift instanceof OverviewMesh) {
      const stream = this.drift;
      this.air.addChild(stream.mesh);
      this.air.once('destroyed', () => stream.destroy());
    } else this.air.addChild(this.drift);
    if (gl) {
      this.mist = new WaterSurface(512);
      this.air.addChild(this.mist.mesh);
      this.surface = new WaterSurface();
      this.ground.addChild(this.surface.mesh);
    } else this.ground.addChild(this.fallback);
  }
  // A flood advances at 30 Hz. Keep the sheet between solver steps, even
  // while cargo, mist, sources and the dozer are drawing at display rate.
  // A changing reflection or a camera leaving the guard band forces upload.
  private sheet(w: Deluge, t: Town, view?: View) {
    const { time, cells } = w;
    const { quads } = this;
    this.heat.clear();
    this.flash.clear();
    const fire = t.hazards;
    if (fire) {
      for (const p of fire.pools) this.reflection(w, this.heat, p, 0.86 + 0.21 * sin(time * 15 + p.x));
      for (const p of fire.burn.hot) if (p.fuel !== 'wet') this.reflection(w, this.heat, p, 0.78);
      for (const p of fire.fires) this.reflection(w, this.heat, cellCenter(p.building, p.cell), 0.63);
    }
    for (const v of t.vehicles)
      if (v.traffic?.role === 'police' && v.status === 'operational')
        this.reflection(w, this.flash, v, sin(time * 18) * 1.4);
    const sun = daylight().direct;
    const last = this.uploaded, old = last?.view;
    if (this.surface && last?.water === w && last.time === time && last.count === cells.size &&
      last.sun === sun && (!old || (view && view.left >= old.left-32 && view.top >= old.top-32 &&
        view.left + view.w <= old.left + old.w+32 && view.top + view.h <= old.top + old.h+32)) &&
      sameLight(this.heat, this.previousHeat) && sameLight(this.flash, this.previousFlash)) return;
    quads.clear();
    const { patch, order } = this;
    const local = patch.prepare(cells);
    let count = 0;
    const mark = (p: number) => {
      if (!patch.mask[p]) {
        order[count++] = p;
        patch.mask[p] = 1;
      }
    };
    // Distant spills continue to interact. Build only the on-screen mesh
    // plus one apron for interpolation, wakes and the rising edge.
    for (const [k, c] of cells) {
      if (view) {
        const p = iso(c.x, c.y, c.z);
        if (
          p.x < view.left - 112 ||
          p.y < view.top - 122 ||
          p.x > view.left + view.w + 112 ||
          p.y > view.top + view.h + 122
        )
          continue;
      }
      if (local) {
        const p = patch.index(k);
        mark(p);
        mark(p-1);
        mark(p-PITCH);
        mark(p-PITCH-1);
        continue;
      }
      quads.add(k);
      quads.add(k - 1);
      quads.add(k - ROW);
      quads.add(k - ROW - 1);
    }
    if (!this.surface) this.fallback.clear();
    const nodes = new Array<WaterCell | undefined>(4);
    // Keep the exact first-visit order, including the unlit outer apron.
    const cursor = local ? undefined : quads.values();
    const length = local ? count : quads.size;
    for (let i = 0; i < length; i++) {
      const k = local ? order[i] : cursor!.next().value!;
      const a = (nodes[0] = local ? patch.values[k] : cells.get(k)),
        b = (nodes[1] = local ? patch.values[k+1] : cells.get(k + 1)),
        c = (nodes[2] = local ? patch.values[k+PITCH] : cells.get(k + ROW)),
        e = (nodes[3] = local ? patch.values[k+PITCH+1] : cells.get(k + ROW + 1));
      const center = (a ?? b ?? c ?? e)!;
      const x = (a ?? c)?.x ?? center.x - CELL,
        y = (a ?? b)?.y ?? center.y - CELL;
      if (this.surface) this.surface.add(x, y, center.z, time, sun, nodes, this.heat, this.flash);
      else {
        let h = 0,
          f = 0,
          wet = 0;
        for (const q of nodes)
          if (q) {
            h += q.h;
            f += q.foam;
            wet += q.wet;
          }
        const path = [0, 1, 3, 2].map((i) =>
          iso(x + CELL * (i % 2), y + CELL * floor(i / 2), nodes[i]?.z ?? center.z),
        );
        this.fallback
          .poly(path)
          .fill({ color: f > 2 ? sky : h > 0.08 ? 0x3682a0 : 0x233e47, alpha: min(0.81, h * 4 + 0.084 * wet) });
      }
    }
    this.surface?.submit();
    if (this.surface) {
      this.uploaded = { water: w, time, count: cells.size, sun, view: view && {...view} };
      [this.previousHeat, this.heat] = [this.heat, this.previousHeat];
      [this.previousFlash, this.flash] = [this.flash, this.previousFlash];
    }
  }

  private reflection(w: Deluge, map: Map<WaterCell, number>, p: Point, power: number) {
    // Reflect towards the camera in a narrow band, widening with distance.
    for (let i = -4; i <= 10; i++)
      for (let j = -4; j <= 10; j++) {
        const forward = (i + j) * CELL,
          across = abs(i - j) * CELL;
        if (forward < -1.26 || forward > 9 || across > 1.8 + forward * 0.19) continue;
        const c = w.at(p.x + i * CELL, p.y + j * CELL);
        if (c && c.h > 0.002) {
          const a = power * sat(1 - abs(forward - 1) * 0.129) * sat(1 - across / (1.8 + 0.19 * forward));
          map.set(c, max(-1.44, min(1.44, (map.get(c) ?? 0) + a)));
        }
      }
  }
  draw(
    t: Town,
    d: Dozer,
    enabled: boolean,
    paint: Paint,
    view?: View,
  ) {
    const w = t.water;
    this.air.visible = this.ground.visible = !!w && enabled;
    if (!w || !enabled) return;
    const low = t.weatherDetail !== 'on';
    if (this.drift instanceof OverviewMesh) this.drift.beginFaces();
    else this.drift.clear();
    drift(this.drift, t, w, low, (view?.zoom ?? 2) < 1.55);
    if (this.drift instanceof OverviewMesh) this.drift.endFaces();
    const { time } = w;
    this.sheet(w, t, view);

    for (const s of w.sources) {
      const z = t.network.grade ? heightAt(t.network.grade, s.x, s.y) : 0;
      const mist = this.mist;
      if (s.standpipe !== undefined && s.age < 0)
        paint(s.x, s.y, 4, (g) => farms?.dropStandpipe(g, s, t.look === 'winter'));
      else if (s.kind === 'pool' && s.fall && s.fall > 0.45 && s.age < 0.4)
        paint(s.x, s.y, 4, (g) => cascade(g, s, low));
      if (s.age < 0) continue;
      if ((s.kind === 'pool' || s.kind === 'tank') && mist && s.age < 1.04) rim(mist, s, z, low);
      if ((s.kind === 'tank' || s.kind === 'reservoir') && s.age < s.duration) {
        paint(s.x, s.y, 3, (g) => vent(g, s, low));
        if (s.kind === 'reservoir' && mist) {
          const f = sqrt(1 - s.age / s.duration);
          const lip = iso(s.x + s.dx * 1.52 * f, s.y + s.dy * 1.52 * f, z + 0.36 * f);
          mist.plume(lip.x, lip.y, s.age * 3.5, s.y, 34 * f, 21 * f, (s.dx - s.dy) * 0.28, 0.84 * f, 1.5);
          if (s.age < 1.04) rim(mist, s, z, low);
        }
      }
      if (s.kind === 'tower' && s.age < 1.67) {
        if (mist) sheet(mist, s, z, low);
        // Droplet positions depend on the outlet's own 30 Hz clock. Keep
        // its exact depth while other particles fly past between updates.
        let id = outletIds.get(s);
        if (id === undefined) outletIds.set(s, id = nextOutlet++);
        paint(s.x, s.y, 12, (g) => crown(g, s, low, !!mist), 'crown:'+id+':'+Number(low), s.age);
      }
      if (s.kind === 'hydrant' && mist && s.age < s.duration) {
        const f = sqrt(1 - s.age / s.duration) * sat(s.age * 2.45);
        const p = iso(s.x + s.dx * f * f * 0.5, s.y + s.dy * f * f * 0.5, z + f * 5.89);
        mist.plume(p.x, p.y, s.age * 2, s.x, 26 * f, 29 * f, 0.18, 0.85, 2.4);
        const stem = iso(s.x + s.dx * f * f * 0.24, s.y + s.dy * f * f * 0.24, z + f * 3.1);
        mist.plume(stem.x, stem.y, s.age * 3.6, s.y, 12 * f, 52 * f, (s.dx - s.dy) * 0.13, 0.97, 0.82);
        const splash = iso(s.x + s.dx * f * f, s.y + s.dy * f * f, z + 0.12);
        mist.plume(splash.x, splash.y, s.age * 3, s.y, 29 * f, 9 * f, 0.2, 0.69, 1.2);
      }
      if (s.kind === 'hydrant') paint(s.x, s.y, 3, (g) => jet(g, s, low));
    }
    if (t.countyWorks && t.weatherDetail !== 'off' && w.cells.size) trafficWake(w,t,low,paint,view);
    if (w.wake > 0.055 && hypot(d.vx, d.vy) > 0.23) {
      paint(d.x + 0.91, d.y + 0.91, 5, (g) => wake(g, d, w, low));
      if (this.mist) {
        const u = cos(d.heading),
          v = sin(d.heading);
        const lead = d.vx * u + d.vy * v >= 0;
        const reach = lead ? (d.bladeDown ? DOZER.bladeReach : 1.2) : -1.23;
        for (const j of [-1, 0, 1]) {
          const x = d.x + u * reach - j * v,
            y = d.y + v * reach + j * u;
          const c = w.at(x, y);
          if (!c) continue;
          const p = iso(x, y, c.z + 0.27 + min(0.65, c.h));
          this.mist.plume(
            p.x,
            p.y,
            time * 2,
            47 + j,
            28,
            (j ? 20 : 14) * w.wake,
            -j * 0.51,
            sat(c.h * 15) * w.wake * 0.84,
            1,
          );
        }
      }
    }
    this.mist?.submit();
  }
}

// The same solved water depth used by a dozer wake gates each end of
// every streak. A truck on a bridge or the far side of a curb stays dry.
function trafficWake(w:Deluge,town:Town,low:boolean,paint:Paint,view?:View) {
  let remaining = low ? 4 : 9;
  for (const v of town.vehicles) {
    if (!remaining) break;
    if (v.deckId || v.vx*v.vx+v.vy*v.vy<.64) continue;
    const cell=w.at(v.x,v.y);
    if (!cell || cell.h<.027 || abs(v.elev-cell.z) > min(1.45,cell.h+.38)) continue;
    if (view) {
      const p=iso(v.x,v.y,v.elev);
      if (p.x<view.left-96 || p.x>view.left+view.w+96 || p.y<view.top-89 || p.y>view.top+view.h+89) continue;
    }
    const speed=hypot(v.vx,v.vy), ux=v.vx/speed,uy=v.vy/speed;
    const power=sat(speed*.26)*sat(cell.h*9);
    const half=min(1.12,.79*v.scale);
    remaining--;
    paint(v.x-.02,v.y-.02,5,g=>{
      for (const side of [-1,1]) {
        let last:Point|undefined;
        for(let i=0;i<7;i++) {
          const f=i/6;
          const width=side*(.71*half+f*1.31*power);
          const run=.82-f*(2.56+power*1.74);
          const x=v.x+ux*run-uy*width, y=v.y+uy*run+ux*width;
          const q=w.at(x,y);
          if (!q || q.h<.016 || abs(q.z-cell.z)>.34) { last=undefined; continue; }
          const h=q.z+min(.98,.82*q.h)+.03;
          const p=iso(x,y,h+.09*sin(f*18-w.time*8));
          if (last) {
            drop(g,last,p,3.1+2*f,blue,(1-f*.8)*power*.54);
            drop(g,last,p,1.6,white,power*(1-f*.84));
          }
          if (i<4 && !low) {
            const phase=fract(w.time*2.4+noise(i+side*8));
            const crown=iso(x-uy*side*.58*phase,y+ux*side*.58*phase,h+phase*(1-phase)*2.4*power);
            drop(g,crown,{x:crown.x+side*2.2,y:crown.y-1.4},1.94,white,power*(1-phase));
          }
          last=p;
        }
      }
    });
  }
}
