import type { Building, Material, WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { screenToWorld } from '../world/iso';
import { unit, type Space } from './mix';
import type { Cue } from './cues';

export type Point = { x: number; y: number };
export type View = { camX: number; camY: number; zoom: number; preset: string; spotter?: Point };
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const middle = (b: Building) => ({ x: b.x + (b.w * b.cellSize) / 2, y: b.y + (b.d * b.cellSize) / 2 });

export function listener(d: Dozer, view: View) {
  const zoom = Math.max(0.01, view.zoom);
  const camera = screenToWorld(view.camX / zoom, view.camY / zoom, (d.elev ?? 0) + 0.4);
  const weight = unit(1.1 - zoom) * 0.8;
  return { x: d.x + (camera.x - d.x) * weight, y: d.y + (camera.y - d.y) * weight };
}

// Intersect the open sight line with a building footprint. Ignore the source's
// own building and walls around the listener. A fallen shell no longer muffles traffic.
export function blocks(a: Point, b: Point, wall: Building) {
  if (wall.retired || wall.fullyDown) return false;
  let enter = -Infinity,
    exit = Infinity;
  for (const axis of ['x', 'y'] as const) {
    const delta = b[axis] - a[axis],
      lo = wall[axis] - a[axis];
    const hi = lo + (axis === 'x' ? wall.w : wall.d) * wall.cellSize;
    if (!delta) {
      if (lo >= 0 || hi <= 0) return false;
    } else {
      enter = Math.max(enter, (delta > 0 ? lo : hi) / delta);
      exit = Math.min(exit, (delta > 0 ? hi : lo) / delta);
    }
  }
  return enter < exit && enter > 0.01 && exit < 0.99;
}

export function space(ear: Point, p: Point, zoom: number, walls: Building[], range = 14): Space {
  const r = distance(ear, p);
  const far = r / (range / Math.max(0.35, Math.min(1, zoom)));
  const behind = r > 5 && walls.some((w) => blocks(ear, p, w));
  return {
    pan: (0.66 * (p.x - ear.x - (p.y - ear.y))) / (r + 3),
    level: (behind ? 0.52 : 1) / (1 + far * far),
    cutoff: (behind ? 1550 : 14000) / (1 + far * 0.55),
  };
}

export function drive(d: Dozer, load: number, zoom: number) {
  const speed = unit(Math.hypot(d.vx, d.vy) / 8.6);
  const throttle = Math.abs(d.throttle ?? 0);
  const strain = unit(
    load * 0.46 + (d.pileResistance ?? 0) * 0.34 + d.lastImpact * 1.9 + (d.pushT > 0 ? 0.35 : 0),
  );
  const pull = unit(throttle * (0.23 + 0.55 * strain + 0.22 * (1 - speed)) + 0.44 * strain);
  const rpm = unit(0.64 * speed + 0.48 * throttle + (d.pushT > 0 ? 0.18 : 0) - 0.24 * strain);
  const tracks = unit(speed + Math.abs(d.yaw) * 0.17 + pull * strain * 0.21);
  const close = 0.28 + 0.72 * unit(zoom * 1.25);
  return { speed, pull, rpm, tracks, close, strain };
}

export const breaks: Record<Material, readonly [Cue, Cue, Cue]> = {
  wood: ['wood', 'split', 'settle'],
  glass: ['glass', 'shards', 'shards'],
  brick: ['brick', 'brick2', 'debris'],
  metal: ['metal', 'tin', 'clack'],
  concrete: ['concrete', 'chunk', 'rocks'],
};

// One representative per sound family per simulation step. Favor the nearest
// hard hit, retaining the size of a cascade without multiplying its volume.
export function groupEvents(events: readonly WorldEvent[], ear: Point) {
  const groups = new Map<string, { event: WorldEvent; weight: number; count: number }>();
  for (const event of events) {
    const kind = event.kind;
    if (kind === 'cash' || kind === 'bowling-strike') continue;
    const r2 = (event.x - ear.x) ** 2 + (event.y - ear.y) ** 2;
    const weight = Math.max(0.1, event.mag) / (1 + r2 / 160);
    // Keep the release audible even if a nearby roof lands on the same frame.
    const key =
      event.coreCue ??
      (kind === 'breach' || kind === 'snap' ? kind + (event.yardCue ?? event.material) : kind);
    const group = groups.get(key);
    if (!group) groups.set(key, { event, weight, count: 1 });
    else {
      group.count++;
      if (weight > group.weight) {
        group.event = event;
        group.weight = weight;
      }
    }
  }
  return groups;
}
