import type { Building, Prop } from '../structure/types';
import type { VehicleState } from '../vehicle/types';
import { createVehicle, stepVehicle, wreckFromAbove } from '../vehicle/runtime';
import { vehicleDefinition } from '../vehicle/definitions';
import { projectPointToPolyline, roadSurfaceAt } from '../world/roads';
import { heightAt } from '../world/elevation';
import { terrainTraversalAt } from '../world/terrainFeatures';
import { spawnAsset } from '../world/catalog';
import type { Town } from '../world/town';
import { clamp, distToSegment } from './math';

export type Point = { x: number; y: number };
export type Address = { target: Building; label: string };
export type Station = Address &
  Point & {
    number: number;
    heading: number;
    side: number;
    reach: number;
    plow: VehicleState;
    load: VehicleState;
    water: Prop;
    power: Prop;
    phase: 'ready' | 'warning' | 'rolling' | 'swept' | 'missed' | 'stalled';
    trim: number;
    armed?: boolean;
    soaked: boolean;
    dark: boolean;
    breaches: number;
  };

export function offset(p: Point, angle: number, far: number): Point {
  return { x: p.x + Math.cos(angle) * far, y: p.y + Math.sin(angle) * far };
}
export function centre(p: Point & { w: number; d: number; cellSize?: number }) {
  return { x: p.x + (p.w * (p.cellSize ?? 1)) / 2, y: p.y + (p.d * (p.cellSize ?? 1)) / 2 };
}
export const range = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const distance = (b: Building, p: Point) =>
  Math.hypot(clamp(p.x, b.x, b.x + b.w * b.cellSize) - p.x, clamp(p.y, b.y, b.y + b.d * b.cellSize) - p.y);

function elevation(town: Town, p: Point) {
  return town.network.grade ? heightAt(town.network.grade, p.x, p.y) : roadSurfaceAt(town.network, p.x, p.y, 0).elev;
}
function utility(town: Town, name: string, p: Point) {
  const fixture = spawnAsset(name, p.x, p.y);
  fixture.x -= fixture.w / 2;
  fixture.y -= fixture.d / 2;
  fixture.elev = elevation(town, p);
  town.props.push(fixture);
  return fixture;
}

/** Survey a ground-level shoulder alongside an actual property. The plow
 * must have a straight run on pavement, with room for the scrap and fittings.
 * Prefer a clear throwing line. A fence on the far side can still spoil it. */
function survey(town: Town, b: Building, others: Station[]) {
  const c = centre(b);
  const roads = town.network.segments
    .filter((s) => s.points.length > 1 && s.layer === 0 && !s.supportLost && !s.cuts?.length && s.width >= 2.8)
    .map((s) => ({ p: projectPointToPolyline(s.points, c.x, c.y), width: s.width }))
    .filter(({ p, width }) => distance(b, p) <= width / 2 + 17)
    .sort((a, b) => a.p.dist - b.p.dist)
    .slice(0, 6);
  const spawn = { x: town.spawnX, y: town.spawnY };
  const open = (p: Point) =>
    p.x > town.minX + 1.8 &&
    p.x < town.maxX - 1.8 &&
    p.y > town.minY + 1.8 &&
    p.y < town.maxY - 1.8 &&
    terrainTraversalAt(town.features, p.x, p.y, town.surface) === 'open';
  for (const { p, width } of roads) {
    const sign = (c.y - p.y) * Math.cos(p.heading) - (c.x - p.x) * Math.sin(p.heading) > 0 ? 1 : -1;
    const near = town.props.filter((o) => !o.broken && range(p, o) < 26);
    const cars = town.vehicles.filter((o) => range(p, o) < 22);
    const lots = town.buildings.filter((o) => distance(o, p) < 24);
    let alternate: ReturnType<typeof candidate> | undefined;
    function candidate(h: number, along: number, inset: number) {
      const angle = h + (Math.PI / 2) * sign * (h === p.heading ? 1 : -1);
      const at = offset(offset(p, h, along), angle, Math.max(0, width / 2 - inset));
      const reach = distance(b, at);
      if (reach < 2.8 || reach > 16.5 || others.some((s) => range(s, at) < 19)) return;
      const end = offset(at, angle, reach + 0.8);
      if (distance(b, end) > 0.6 || range(spawn, at) < 6) return;
      const start = offset(at, h, -8.5);
      const line = (o: Point) => distToSegment(o.x, o.y, start.x, start.y, at.x, at.y);
      if (line(spawn) < 5 || cars.some((v) => line(v) < 1.55 + (vehicleDefinition(v.definitionId).length * v.scale) / 2))
        return;
      for (let i = -10; i <= 1; i += 1) {
        const q = offset(at, h, i);
        if (!open(q) || !roadSurfaceAt(town.network, q.x, q.y, 0).on || lots.some((l) => distance(l, q) < 1.4)) return;
      }
      const water = offset(at, angle, 1.33),
        power = offset(at, angle, 2.29);
      if (!open(water) || !open(power) || lots.some((l) => distance(l, water) < 0.35 || distance(l, power) < 0.46)) return;
      let clutter = false;
      for (const o of near) {
        const a = centre(o),
          radius = Math.hypot(o.w, o.d) / 2;
        if (line(a) < radius + 1.16 || range(a, water) < radius + 0.23 || range(a, power) < radius + 0.4) return;
        if (distToSegment(a.x, a.y, at.x, at.y, end.x, end.y) < radius + 0.9) clutter = true;
      }
      if (cars.some((v) => distToSegment(v.x, v.y, at.x, at.y, end.x, end.y) < 2.3)) clutter = true;
      return { ...at, reach, heading: h, side: h === p.heading ? sign : -sign, start, water, power, clutter };
    }
    for (const inset of [0.08, 0.68, 1.25, 1.82])
      for (const along of [0, 0.85, -0.85, 1.7, -1.7, 2.55, -2.55, 3.4, -3.4]) {
        for (const h of [p.heading, p.heading + Math.PI]) {
          const plan = candidate(h, along, inset);
          if (plan && !plan.clutter) return plan;
          alternate ??= plan;
        }
      }
    if (alternate) return alternate;
  }
}

/** No props are removed to make a site fit. Pick another frontage instead.
 * Reserve the first crews for the actual checklist, command and landmark. */
export function installStations(town: Town, required: Address[], max: number) {
  const sites: Station[] = [];
  const spawn = { x: town.spawnX, y: town.spawnY };
  const targets = new Map<Building, string>();
  const add = (target?: Building | null, label?: string) => {
    if (target && !targets.has(target)) targets.set(target, label || target.name);
  };
  if (required.length) add(required[0].target, required[0].label);
  add(town.authority?.hq, 'Dispatch HQ');
  add(town.buildings.find((b) => b.campaignLandmark));
  for (const job of required) add(job.target, job.label);
  for (const b of [...town.buildings].sort((a, b) => range(centre(a), spawn) - range(centre(b), spawn)).slice(0, 32))
    add(b);
  for (const [target, label] of targets) {
    if (sites.length >= max) break;
    const plan = survey(town, target, sites);
    if (!plan) continue;
    const { x, y, heading, side, reach, start } = plan;
    const plow = createVehicle('skid-steer', start.x, start.y, heading);
    plow.scale = 1.36;
    plow.elev = elevation(town, start);
    const load = createVehicle('car', x, y, heading, 1);
    load.elev = elevation(town, plan);
    load.paid = true;
    wreckFromAbove(load, 8);
    for (let i = 0; i < 40; i++) stepVehicle(load, 1 / 60);
    load.pendingCash = 0;
    town.vehicles.push(plow, load);
    const water = utility(town, 'fire-hydrant', plan.water),
      power = utility(town, 'transformer', plan.power);
    sites.push({
      x,
      y,
      heading,
      side,
      reach,
      number: 14 + sites.length,
      target,
      label,
      plow,
      load,
      water,
      power,
      phase: 'ready',
      trim: 0,
      soaked: false,
      dark: false,
      breaches: 0,
    });
  }
  return sites;
}
