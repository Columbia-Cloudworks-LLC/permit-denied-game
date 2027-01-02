import { ISO_H, ISO_Z } from "../game/constants";
import { clamp } from "../game/math";
import { screenToWorld } from "./iso";
import type { RoadPoint, TerrainField } from "./roads";

export const TILE = 16;
export const enum Grade { Natural, Road, Pad, Water, Trail }
export interface Relief extends TerrainField {
  relief: true;
  /** Engineering and water are protected from terrain brushes. */
  grade: Uint8Array;
  natural: Float32Array;
  low: number;
  high: number;
  revision: number;
  tiles: { x: number; y: number; w: number; d: number; low: number; high: number; revision: number }[];
  /** This relief models the cliff itself. Rock cells retain traversal semantics. */
  stone?: 'basalt' | 'tuff' | 'pahoehoe' | 'sandstone';
  dry: boolean;
  /** Service access outside the public lane graph, if present. */
  trail?: RoadPoint[];
}

export function createRelief(ox: number, oy: number, width: number, depth: number,
  sample: (x: number, y: number) => number, dry = false, citySurvey = false): Relief {
  // Large authored surveys share the tiled renderer. Keep the ordinary editor limit.
  const limit = citySurvey ? 1152 : 512;
  if (![ox, oy, width, depth].every(Number.isSafeInteger) || Math.abs(ox) > 1e6 || Math.abs(oy) > 1e6 ||
    width < 1 || depth < 1 || width > limit || depth > limit || width * depth > 1_048_576) throw new RangeError("Invalid terrain bounds");
  const cols = width + 1, rows = depth + 1;
  const height = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const h = sample(x + ox, y + oy);
    if (!Number.isFinite(h) || Math.abs(h) > 4096) throw new RangeError("Invalid terrain sample");
    height[y * cols + x] = h;
  }
  const field: Relief = { ox, oy, cell: 1, cols, rows, height, natural: height.slice(),
    grade: new Uint8Array(height.length), dry, low: 0, high: 0, tiles: [], revision: 0, relief: true };
  for (let y = 0; y < depth; y += TILE) for (let x = 0; x < width; x += TILE) {
    field.tiles.push({ x: ox + x, y: oy + y, w: Math.min(TILE, width - x), d: Math.min(TILE, depth - y),
      low: 0, high: 0, revision: 0 });
  }
  updateBounds(field);
  return field;
}

export function updateBounds(f: Relief, x = f.ox, y = f.oy, radius = Infinity): void {
  f.revision++;
  f.low = Infinity;
  f.high = -Infinity;
  for (const t of f.tiles) {
    // Include both copies of the seam and a halo for the lighting gradient.
    if (x + radius + 2 >= t.x && y + radius + 2 >= t.y &&
        x - radius - 2 <= t.x + t.w && y - radius - 2 <= t.y + t.d) {
      t.revision = f.revision;
      t.low = Infinity;
      t.high = -Infinity;
      for (let j = t.y; j <= t.y + t.d; j++) for (let i = t.x; i <= t.x + t.w; i++) {
        const z = f.height[(j - f.oy) * f.cols + i - f.ox];
        t.low = Math.min(t.low, z);
        t.high = Math.max(t.high, z);
      }
    }
    f.low = Math.min(f.low, t.low);
    f.high = Math.max(f.high, t.high);
  }
}

export function sculpt(f: Relief, x: number, y: number, radius: number, delta: number): boolean {
  if (![x, y, radius, delta].every(Number.isFinite) || radius <= 0 || radius > 512 || !delta) return false;
  let changed = false;
  for (let j = Math.max(f.oy, Math.ceil(y - radius)); j <= Math.min(f.oy + f.rows - 1, y + radius); j++) {
    for (let i = Math.max(f.ox, Math.ceil(x - radius)); i <= Math.min(f.ox + f.cols - 1, x + radius); i++) {
      const index = (j - f.oy) * f.cols + i - f.ox;
      const u = 1 - ((x - i) ** 2 + (y - j) ** 2) / (radius * radius);
      if (f.grade[index] || u <= 0) continue;
      const before = f.height[index];
      f.height[index] = clamp(before + delta * u * u, -4096, 4096);
      if (before !== f.height[index]) changed = true;
    }
  }
  if (changed) updateBounds(f, x, y, radius);
  return changed;
}

// NW–SE diagonal, identical to the triangles submitted to Pixi. No bilinear saddle error.
export function heightAt(f: TerrainField, x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
  const u = clamp(x - f.ox, 0, f.cols - 1), v = clamp(y - f.oy, 0, f.rows - 1);
  const i = Math.min(u | 0, f.cols - 2), j = Math.min(v | 0, f.rows - 2);
  const k = j * f.cols + i, h = f.height, a = u - i, b = v - j;
  return h[k] * (1 - Math.max(a, b)) + h[k + f.cols + 1] * Math.min(a, b)
    + (a > b ? h[k + 1] * (a - b) : h[k + f.cols] * (b - a));
}

/** Centered footprint, for normals and contact attitude across cell boundaries. */
export function gradient(f: Relief, x: number, y: number, radius = .75, out = {dx:0,dy:0}) {
  const r = Number.isFinite(radius) && radius >= .01 ? radius : .75;
  const dx = (heightAt(f, x + r, y) - heightAt(f, x - r, y)) / (2 * r);
  const dy = (heightAt(f, x, y + r) - heightAt(f, x, y - r)) / (2 * r);
  out.dx = dx; out.dy = dy;
  return out;
}

/** Contact plane of a rigid hull. Positive pitch lifts the nose, roll lifts its right track. */
export function contactPlane(f: Relief, x: number, y: number, heading: number) {
  const { dx, dy } = gradient(f, x, y, .9);
  const c = Math.cos(heading), s = Math.sin(heading);
  const k = 1 / Math.max(1, Math.hypot(dx, dy) / .48);
  return { pitch: (dx * c + dy * s) * k, roll: (dy * c - dx * s) * k };
}

/** Seat parked assemblies and newly arrived vehicles before their first simulation tick. */
export function seatOnTerrain(f: Relief, v: {
  x: number; y: number; heading: number; elev: number; pitch: number; roll: number;
  grade?: { pitch: number; roll: number };
}) {
  v.elev = heightAt(f, v.x, v.y);
  v.grade = contactPlane(f, v.x, v.y, v.heading);
  v.pitch = v.grade.pitch;
  v.roll = v.grade.roll;
}

export function terrainNormal(f: Relief, x: number, y: number) {
  const { dx, dy } = gradient(f, x, y), z = 1 / Math.hypot(dx, dy, 1);
  return { x: -dx * z, y: -dy * z, z, slope: Math.hypot(dx, dy) };
}

/** Walk from the camera along a fixed x-y. A ray is parallel to every cell diagonal,
 * so the signed distance is linear until the next x or y grid line. First hit wins. */
export function pickTerrain(f: Relief, sx: number, sy: number) {
  if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
  const { x, y } = screenToWorld(sx, sy), rise = 2 * ISO_H / ISO_Z;
  const end = Math.max(f.low / rise, f.ox - x, f.oy - y);
  let t = Math.min(f.high / rise, f.ox + f.cols - 1 - x, f.oy + f.rows - 1 - y);
  if (t < end - 1e-8) return;
  let prev = t * rise - heightAt(f, x + t, y + t);
  if (Math.abs(prev) < 1e-8) return { x: x + t, y: y + t, z: t * rise };
  while (t > end) {
    const next = Math.max(end, Math.ceil(x + t - 1e-9) - 1 - x, Math.ceil(y + t - 1e-9) - 1 - y);
    const dist = next * rise - heightAt(f, x + next, y + next);
    if (Math.abs(dist) < 1e-8 || prev * dist < 0) {
      const hit = Math.abs(dist) < 1e-8 ? next : t + (next - t) * prev / (prev - dist);
      return { x: x + hit, y: y + hit, z: hit * rise };
    }
    t = next;
    prev = dist;
  }
}
