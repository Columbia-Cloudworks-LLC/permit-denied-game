import { Graphics } from "pixi.js";
import { windHeading } from "../fx/seasonWeather";
import { ISO_H, ISO_W, ISO_Z } from "../game/constants";
import { mixSeed } from "../game/rng";
import type { Building, Prop, RooftopFixture } from "../structure/types";
import { depthKey, worldToScreen } from "../world/iso";
import { SURFACE_ID, type SurfaceGrid } from "../world/terrain";
import type { Town } from "../world/town";
import { daylight } from "./lighting";
import type { RenderFrame } from "./renderFrame";
import { eachFan, hasFans } from "./rooftopDraw";

interface Box { x: number; y: number; w: number; d: number }
interface Camera { viewW: number; viewH: number; camX: number; camY: number; zoom: number }
interface Wind { x: number; y: number; strength: number }

/** Kept on the prepared host command, including through a static-cache hit.
 * No independent building traversal, roof projection or visibility decision. */
export type ActivityHost = Prop | { b: Building; fixture?: RooftopFixture; z: number };

interface Command {
  activity?: ActivityHost;
  cull?: Box;
  paintAlpha?: number;
  depth: number;
  mobile?: boolean;
  chunk?: string;
  run: (g: Graphics) => void;
}

interface Flock {
  b: Building;
  fixture: RooftopFixture;
  revision: number;
  seen: boolean;
  x: number;
  y: number;
  z: number;
  depth: number;
  lift: number;
  start: number;
  axisX: boolean;
  heading: number;
}

function inView(camera: Camera, x: number, y: number, z: number, radius: number): boolean {
  const { zoom, viewW, viewH, camX, camY } = camera;
  return Math.abs((x - y) * ISO_W * zoom - camX) < viewW / 2 + radius * zoom &&
    Math.abs(((x + y) * ISO_H - z * ISO_Z) * zoom - camY) < viewH / 2 + radius * zoom;
}

export function breeze(town: Town, time: number): Wind {
  const heading = windHeading(town.seed);
  const storm = town.weather.condition === "storm" || town.weather.kind === "dust";
  const gust = .17 * Math.sin(time * 1.36 + heading) + .1 * Math.sin(time * 3.07);
  const strength = (storm ? 1.2 : town.look === "autumn" ? .96 : .73) + gust;
  return { x: Math.cos(heading), y: Math.sin(heading), strength };
}

function fans(g: Graphics, box: Box, f: RooftopFixture, z: number, t: number, alpha: number): void {
  // Adjacent rotors share a motor speed but drift slightly out of phase.
  const speed = 3.8 + (f.seed % 27) * .09;
  let rotor = 0;
  eachFan(f, (u, v, ru, rv, h) => {
    const phase = (f.seed & 255) + rotor * 1.84 + t * speed * (1 + .035 * Math.sin(rotor * 2 + f.seed));
    rotor++;
    const c = worldToScreen(box.x + u * box.w, box.y + v * box.d, z + h + .019);
    // Project the swept tips onto the horizontal fan guard. Leave its hub uncovered.
    const rx = ru * box.w, ry = rv * box.d;
    for (let i = 0; i < 3; i++) {
      const a = phase + i * Math.PI * 2 / 3, x = Math.cos(a), y = Math.sin(a);
      const dx = (rx * x - ry * y) * ISO_W, dy = (rx * x + ry * y) * ISO_H;
      const tx = (-rx * y - ry * x) * ISO_W, ty = (-rx * y + ry * x) * ISO_H;
      g.moveTo(c.x + .21 * dx, c.y + .21 * dy)
        .lineTo(c.x + .79 * dx - .27 * tx, c.y + .79 * dy - .27 * ty)
        .lineTo(c.x + .84 * dx + .35 * tx, c.y + .84 * dy + .35 * ty)
        .lineTo(c.x + .22 * dx + .14 * tx, c.y + .22 * dy + .14 * ty).closePath();
    }
  });
  g.fill({ color: 0xb4c1bd, alpha: alpha * .75 });
}

/** Signal pennants, pegged to the mast just below its red cap. */
function pennant(g: Graphics, x: number, y: number, z: number, t: number, wind: Wind, alpha: number): void {
  const base = worldToScreen(x, y, z + 2.17);
  const length = .85 + .38 * wind.strength;
  const dx = (wind.x - wind.y) * ISO_W * length, dy = (wind.x + wind.y) * ISO_H * length;
  let px = base.x, py = base.y, h = 8.2;
  for (let i = 1; i <= 5; i++) {
    const q = i / 5, wave = q * Math.sin(t * 6.8 - q * 6.4);
    const nx = base.x + q * dx + wave * 3.1;
    const ny = base.y + q * dy + wave * 2.7 * wind.strength + q * (3.7 - wind.strength * 3.2);
    const next = 8.2 * (1 - q);
    g.poly([px, py, nx, ny, nx, ny + next, px, py + h])
      .fill({ color: i === 2 ? 0xffefce : wave > 0 ? 0xf05a34 : 0xc33d2a, alpha });
    px = nx; py = ny; h = next;
  }
}

function steam(g: Graphics, x: number, y: number, z: number, t: number, wind: Wind, cold: boolean, alpha: number): void {
  for (let i = 0; i < 5; i++) {
    const life = (t * .38 + i * .2) % 1;
    const drift = life * life * wind.strength * 2.75;
    const p = worldToScreen(x + wind.x * drift, y + wind.y * drift, z + life * (cold ? 3.8 : 2.7));
    const r = 2.7 + life * 10;
    g.ellipse(p.x + Math.sin(i * 4 + life * 6) * life * 3, p.y, r, r * .73)
      .fill({ color: 0xfff8ec, alpha: alpha * Math.sin(Math.PI * life) * (cold ? .35 : .23) });
  }
}

/** Three jets sweep away from the house. Droplets keep the heading the head
 * had at launch, giving the spray a curved tail during direction changes. */
function sprinkler(g: Graphics, bed: Prop, b: Building, t: number, wind: Wind): void {
  const along = bed.w >= bed.d;
  const cx = bed.x + bed.w / 2, cy = bed.y + bed.d / 2;
  const sign = along ? Math.sign(cy - b.y - b.d * b.cellSize / 2) : Math.sign(cx - b.x - b.w * b.cellSize / 2);
  const x = cx + (along ? 0 : sign * bed.w * .48), y = cy + (along ? sign * bed.d * .48 : 0);
  const foot = worldToScreen(x, y, bed.elev + .16);
  g.ellipse(foot.x, foot.y, 2.6, 1.5).fill(0x264d46);
  for (let jet = -1; jet <= 1; jet++) {
    let px = foot.x, py = foot.y;
    for (let i = 0; i < 10; i++) {
      const q = (i + (t * 17 + 2 + jet * 1.2) % 1) * .1;
      // The nozzle turns before the water already in flight. Gusts carry
      // the fine end of each jet farther than the solid stream at the head.
      const swing = Math.sin((t - q * .56) * 2) * .78 + jet * .23;
      const drift = q * q * .27 * wind.strength;
      const r = q * (1.96 - Math.abs(jet) * .4);
      const out = sign * r * Math.cos(swing), side = r * Math.sin(swing);
      const p = worldToScreen(x + (along ? side : out) + wind.x * drift,
        y + (along ? out : side) + wind.y * drift, bed.elev + .16 * (1 - q) + q * (1 - q) * (4.6 - Math.abs(jet)));
      const dash = i < 4 ? 1 : .42;
      g.moveTo(p.x, p.y).lineTo(p.x + dash * (px - p.x), p.y + dash * (py - p.y));
      px = p.x; py = p.y;
    }
  }
  g.stroke({ color: 0xd3f6ff, alpha: .83, width: 1.18, cap: "round" });
}

function birds(g: Graphics, flock: Flock, t: number, x: number, y: number, z: number): void {
  const age = Math.max(0, t - flock.lift);
  const alpha = Math.min(1, (t - flock.start) * 3, (7 - age) * 1.6);
  for (let i = 0; i < 4; i++) {
    const q = (i - 1.5) * .39, flight = Math.max(0, age - i * .075);
    const spread = q * (1 + flight * .74);
    const lag = Math.min(age, i * .075) * 3;
    const c = worldToScreen(x + (flock.axisX ? spread : 0) - lag * Math.cos(flock.heading),
      y + (flock.axisX ? 0 : spread) - lag * Math.sin(flock.heading),
      z + Math.min(1, flight) * Math.sin(i * 4) * .61);
    const u = c.x + .88 * Math.sin(t * 2 + i);
    const v = c.y + Math.min(1, flight * 3) * Math.sin(i * 5 + t * 3) * 4.5;
    g.ellipse(u, v - 1.6, 2.7, 1.88).fill({ color: 0x394456, alpha });
    if (flight <= 0) {
      const side = flock.heading > 0 ? -1 : 1;
      const head = v - 3.1 + Math.max(0, Math.sin(t * 3 + i * 2)) ** 6;
      g.circle(u + side * 1.51, head, 1.36).fill({ color: 0xb0b7bc, alpha });
      g.moveTo(u + side * 2.6, head).lineTo(u + side * 3.8, head + .4)
        .stroke({ color: 0xffb36e, width: .82, alpha });
      continue;
    }
    const beat = Math.sin(flight * 17 + i * .6), tip = 5.8 - 1.32 * beat * beat;
    g.moveTo(u - tip, v - 2 + 5 * beat).lineTo(u - 3, v - 3 + 2 * beat).lineTo(u, v - 1.2)
      .lineTo(u + 3, v - 3 + 2 * beat).lineTo(u + tip, v - 2 + 5 * beat)
      .stroke({ color: 0x242f40, width: 1.74, alpha, join: "round" });
    g.ellipse(u, v - 1, 2.12, .99).fill({ color: 0xfff1d5, alpha });
  }
}

// A small twin jet in plan view. Shadow crosses the ground beneath all bodies.
const AIRLINER = [
  [5, 0], [4.4, .32], [1.2, .37], [-.59, 4.6], [-1.04, 4.6], [-.33, .35],
  [-3.45, .21], [-4.25, 1.65], [-4.65, 1.65], [-4.35, 0], [-4.65, -1.65],
  [-4.25, -1.65], [-3.45, -.21], [-.33, -.35], [-1.04, -4.6], [-.59, -4.6],
  [1.2, -.37], [4.4, -.32],
];

function aircraft(g: Graphics, town: Town, camera: Camera, time: number, stress: boolean): boolean {
  const sun = daylight();
  if (sun.direct < .55) return false;
  const period = stress ? 12 : 68, gap = stress ? 5 : 18 + town.seed % 13;
  const elapsed = (time + period - gap + period / 2) % period - period / 2;
  const shift = Math.floor((time + period - gap + period / 2) / period);
  // A fixed flight path through the spawn district. No camera-relative offsets.
  const heading = -.35 + (town.seed % 7) * .065 + shift * 1.7;
  const dx = Math.cos(heading), dy = Math.sin(heading);
  const x = town.spawnX + dx * elapsed * 26, y = town.spawnY + dy * elapsed * 26;
  if (!inView(camera, x, y, 0, 170)) return false;
  const pts: number[] = [];
  for (const [forward, side] of AIRLINER) {
    const p = worldToScreen(x + dx * forward - dy * side, y + dy * forward + dx * side);
    pts.push(p.x, p.y);
  }
  g.poly(pts).fill({ color: sun.shade, alpha: sun.opacity * .49 });
  return true;
}

interface Ripple { x: number; y: number; phase: number }

/** One seeded candidate per tile, with a full ring of wet neighbours. */
function rippleSites(grid: SurfaceGrid, seed: number): Ripple[] {
  const sites: Ripple[] = [];
  const { surface, cols, rows, cell } = grid;
  const water = SURFACE_ID.water;
  for (let j = 1; j + 7 < rows; j += 8) for (let i = 1; i + 7 < cols; i += 8) {
    const k = mixSeed(seed ^ (i + j * cols));
    const u = i + k % 7, v = j + (k >>> 6) % 7, at = u + v * cols;
    if (surface[at] !== water) continue;
    let clear = true;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (surface[at + a + b * cols] !== water) clear = false;
    }
    if (clear) sites.push({ x: grid.ox + (u + .5) * cell, y: grid.oy + (v + .5) * cell, phase: (k >>> 12) % 143 / 10 });
  }
  return sites;
}

const EMPTY = { fans: 0, flags: 0, steam: 0, sprinklers: 0, flocks: 0, aircraft: 0, ripples: 0 };

/** Render-only, driven by a single clock. Existing FX batches own the moving
 * graphics except the water, which must paint beneath roads and bridge decks. */
export class AmbientActivity {
  mode: "off" | "normal" | "stress" = "normal";
  readonly water = new Graphics();
  readonly counts = { ...EMPTY };
  private town?: Town;
  private time = 0;
  private readonly homes = new Map<string, Building>();
  private sites: Ripple[] = [];
  private stamp = -1;
  private readonly flocks: Flock[] = [];

  reset(): void {
    this.time = 0;
    this.town = undefined;
    this.stamp = -1;
    this.sites.length = 0;
    this.homes.clear();
    this.flocks.length = 0;
    this.water.clear();
    Object.assign(this.counts, EMPTY);
  }

  draw(frame: RenderFrame, camera: Camera, cmds: Command[], ground: Graphics): void {
    const { town, view } = frame;
    if (this.town !== town) {
      this.reset();
      this.town = town;
      for (const b of town.buildings) if (b.lotId) this.homes.set(b.lotId, b);
    }
    this.time += Math.max(0, frame.dt);
    const t = this.time;
    const counts = this.counts;
    if (counts.ripples) this.water.clear();
    Object.assign(counts, EMPTY);
    if (this.mode === "off" || !view.effects || frame.hideDressing || town.yard ||
        (!town.lots.length && !town.home?.daylight) || town.weatherDetail === "off") {
      this.flocks.length = 0;
      return;
    }
    const stress = this.mode === "stress";
    const reduced = town.weatherDetail === "reduced";
    const wind = breeze(town, t);
    const cold = town.look === "winter" || town.frozen;
    const dry = town.weather.kind === "clear" || town.weather.kind === "shimmer";
    const max = stress ? 30 : reduced ? 4 : 11;
    const n = cmds.length;
    const paint = (depth: number, run: (g: Graphics) => void) => {
      cmds.push({ chunk: "fx", mobile: true, depth, run });
      frame.total++;
      frame.visible++;
    };

    if (view.terrain && !reduced) {
      if (!town.frozen) this.ripples(frame.surface, camera, stress);
      if (dry && aircraft(ground, town, camera, t, stress)) counts.aircraft++;
    }

    for (let i = 0; i < n; i++) {
      const cmd = cmds[i], host = cmd.activity;
      if (!host) continue;
      const depth = cmd.depth + .02;
      if ("assetId" in host) {
        if (cmds.length - n >= max || !dry || cold || frame.tone.arid || reduced || host.broken || host.hp < host.maxHp || !host.lotId ||
            host.variant === 4 || host.variant === 5 || host.variant === 7 || counts.sprinklers >= (stress ? 8 : 2)) continue;
        const b = this.homes.get(host.lotId);
        if (!b || b.powerOut || b.fullyDown || b.retired || b.coreCollapse && b.coreCollapse.phase !== "standing") continue;
        const seed = mixSeed(town.seed ^ host.id);
        if (!stress && (seed % 3 !== 0 || (t + seed % 41) % 41 > 27)) continue;
        paint(depth, g => sprinkler(g, host, b, t + seed % 127, wind));
        counts.sprinklers++;
        continue;
      }
      const { b, fixture } = host;
      const z = host.z + (b.elev ?? 0);
      if (b.retired || b.fullyDown || b.coreCollapse && b.coreCollapse.phase !== "standing" ||
          fixture && fixture.state !== "mounted") continue;
      const box = cmd.cull!, alpha = cmd.paintAlpha ?? 1;
      const x = box.x + box.w / 2, y = box.y + box.d / 2;
      const seed = fixture?.seed ?? mixSeed(b.id ^ town.seed);
      const phase = t + seed % 61;
      const kind = fixture?.kind;
      if (cmds.length - n >= max && kind !== "bulkhead") continue;
      if (fixture && hasFans(fixture.kind)) {
        if ((b.powerOut && b.fanClock == null) || camera.zoom < (b.fanClock == null ? .72 : .56) || !stress && seed % 5 === 0 || counts.fans >= (stress ? 15 : 5)) continue;
        paint(depth, g => fans(g, box, fixture, z, b.fanClock ?? t, alpha));
        counts.fans++;
      } else if (kind === "comms-mast" && (stress || seed % 3 !== 0) && counts.flags < (stress ? 8 : 3)) {
        paint(depth, g => pennant(g, x, y, z, phase, wind, alpha));
        counts.flags++;
      } else if (fixture && kind === "bulkhead" && !reduced && town.weather.condition !== "storm" && town.weather.kind !== "dust") {
        this.perch(b, fixture, x, y, z + 1.28, depth, stress);
      } else if (!reduced && counts.steam < (stress ? 7 : 2) &&
          (!kind && (cold || town.look === "autumn") || kind === "exhaust-hood" && !b.powerOut || kind === "flue-stack") &&
          (cold || stress || phase % 13 < 8)) {
        const top = z + (kind === "exhaust-hood" ? .6 : kind === "flue-stack" ? .94 : 0);
        const pulse = cold || stress ? 1 : Math.min(1, phase % 13, 8 - phase % 13);
        paint(depth, g => steam(g, x, y, top, phase, wind, cold, alpha * pulse));
        counts.steam++;
      }
    }
    if (!view.gear || !view.roofs || reduced) this.flocks.length = 0;
    else if (!stress && this.flocks.length > 2) this.flocks.length = 2;
    this.fly(frame, camera, paint);
  }

  private ripples(grid: SurfaceGrid, camera: Camera, stress: boolean): void {
    if (this.stamp !== grid.stampRevision) {
      this.sites = rippleSites(grid, this.town!.seed);
      this.stamp = grid.stampRevision;
    }
    for (const site of this.sites) {
      const age = (this.time + site.phase) % (stress ? 3 : 14.3);
      if (age > 2.7 || !inView(camera, site.x, site.y, 0, 44)) continue;
      const p = worldToScreen(site.x, site.y);
      for (let i = 0; i <= 2; i++) {
        const q = (age - i * .35) / 2;
        if (q <= 0 || q >= 1) continue;
        const r = q * 1.29 * Math.SQRT2;
        this.water.ellipse(p.x, p.y, r * ISO_W, r * ISO_H)
          .stroke({ color: 0xd8faff, alpha: (1 - q) * .57, width: 1.2 - q * .54 });
      }
      if (++this.counts.ripples >= (stress ? 12 : 4)) break;
    }
  }

  private perch(b: Building, fixture: RooftopFixture, x: number, y: number, z: number, depth: number, stress: boolean): void {
    const current = this.flocks.find(f => f.fixture === fixture);
    if (current) { current.seen = true; return; }
    if (this.flocks.length >= (stress ? 6 : 2)) return;
    const seed = fixture.seed, phase = (this.time + seed % 53) % (stress ? 14 : 53);
    if (phase > 6) return;
    this.flocks.push({
      b, fixture, revision: b.visualRevision, seen: true, x, y, z, depth,
      start: this.time - Math.min(phase, .34), lift: this.time + 8 - phase,
      axisX: fixture.axis === "x", heading: seed % 2 ? -.34 : 1.84,
    });
  }

  private fly(frame: RenderFrame, camera: Camera, paint: (depth: number, run: (g: Graphics) => void) => void): void {
    const t = this.time;
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const f = this.flocks[i], { b, fixture } = f;
      // A neighbouring demolition can dislodge a perched flock even if
      // its own roof is untouched. Only inspect the bounded live FX pool.
      const nearby = t < f.lift && frame.particles.items.some(p => p.alive &&
        (p.kind === "dust" || p.kind === "spark") && (p.x - f.x) ** 2 + (p.y - f.y) ** 2 < 49);
      const disturbed = nearby || b.visualRevision !== f.revision || b.retired || fixture.state !== "mounted" ||
        b.coreCollapse && b.coreCollapse.phase !== "standing" ||
        frame.showPlayer && Math.hypot(frame.dozer.x - f.x, frame.dozer.y - f.y) < 5.5;
      if (disturbed) f.lift = Math.min(t, f.lift);
      const age = t - f.lift;
      if (age >= 7 || age < 0 && !f.seen || fixture.floor > frame.view.maxFloor) {
        this.flocks.splice(i, 1);
        continue;
      }
      f.seen = false;
      const seconds = Math.max(0, age);
      const distance = seconds * Math.min(1, seconds * 1.8) * 5.6;
      const x = f.x + Math.cos(f.heading) * distance, y = f.y + Math.sin(f.heading) * distance;
      const z = f.z + Math.log1p(seconds * 1.5) * 4.3;
      if (!inView(camera, x, y, z, 110)) continue;
      paint(Math.max(f.depth, depthKey(x, y, z)), g => birds(g, f, t, x, y, z));
      this.counts.flocks++;
    }
  }
}
