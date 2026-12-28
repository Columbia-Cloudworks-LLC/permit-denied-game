import type { VehicleSource } from '../vehicle/definitions';
import type { VehicleDefinition, VehiclePart } from '../vehicle/types';
import type { PartSkin } from '../render/modularVehicle';
import { serviceGlass, serviceTrim } from '../render/scenery/service';
import { streetGlass } from '../render/scenery/street';
import { bransonGlass } from '../render/scenery/landmarks';
import { droneLens } from '../render/quadcopter';
import { Model, litColor, type Point, glass, sky, bright, steel, iron } from '../render/scenery/model';
import { factoryPaint, specialModels, type SpecialModel } from './specialModels';
import { waterBodyColors } from '../render/farms/supply';
import { colorHex, type Garage } from './design';

type Surface = { color: number; points: Point[]; lit: boolean; wheel?: string; both?: boolean };
type MaterialFace = Surface & { ink: string };
// Collect before back-face culling. The same model must work at every heading,
// including an overturned panel in a Wreck replay.
class Collector extends Model {
  readonly surfaces: Surface[] = [];
  private wheelName?: string;
  private axle = 0;
  override face(color: number, points: Point[], lit = false) {
    this.surfaces.push({ color, points, lit, wheel: this.wheelName });
  }
  override sheet(color: number, ...points: Point[]) {
    this.surfaces.push({ color, points, lit: false, both: true });
  }
  override wheelGroup(side: number, draw: () => void) {
    this.wheelName = 'wheel-' + ++this.axle + (side > 0 ? '-right' : side < 0 ? '-left' : '');
    draw();
    this.wheelName = undefined;
  }
}

function bounds(surfaces: Surface[]) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const { points } of surfaces)
    for (const p of points)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], p[i]);
        max[i] = Math.max(max[i], p[i]);
      }
  const [length, width, height] = max.map((v, i) => v - min[i]);
  return { x: (min[0] + max[0]) / 2, y: (min[1] + max[1]) / 2, z: min[2], length, width, height };
}
const cache = new Map<string, ReturnType<typeof collect>>();
function collect(spec: SpecialModel, style: number) {
  const m = new Collector(0, 1, 1, 1);
  spec.build(m, style);
  const b = bounds(m.surfaces);
  const groups = new Map<string, MaterialFace[]>([['frame', []]]);
  const color = factoryPaint(spec, style);
  const bands = spec.id === 'water-trailer' ? waterBodyColors(color) : [];
  for (const f of m.surfaces) {
    // Unit-space coordinates survive rescaling. The original surface and its
    // pixels stay on a single damage part even when that part detaches.
    const points = f.points.map(([x, y, z]): Point => [
      (2 * (x - b.x)) / b.length,
      (2 * (y - b.y)) / b.width,
      (z - b.z) / b.height,
    ]);
    const [x, y, z] = [0, 1, 2].map((k) => points.reduce((a, p) => a + p[k], 0) / points.length);
    const part =
      f.wheel ??
      (z < 0.26
        ? 'frame'
        : x > 0.47
          ? 'hood'
          : x < -0.47
            ? 'rear-deck'
            : z > 0.7
              ? 'roof'
              : Math.abs(y) > 0.63
                ? y < 0
                  ? 'door-left'
                  : 'door-right'
                : 'cab');
    if (!groups.has(part)) groups.set(part, []);
    groups.get(part)!.push({ ...f, points, ink: 'ink-' + colorHex(f.color).slice(1) });
  }
  // Very flat designs may have no separate undercarriage.
  if (!groups.get('frame')!.length) {
    const hull = [...groups.values()].find((parts) => parts.length > 1)!;
    groups.get('frame')!.push(hull.pop()!);
  }
  const extents = new Map([...groups].map(([id, faces]) => [id, bounds(faces)]));
  return { groups, b, color, bands, extents, hasWheels: m.surfaces.some((f) => f.wheel) };
}
function geometry(spec: SpecialModel, style: number) {
  const key = spec.id + '/' + style;
  let found = cache.get(key);
  if (!found) {
    found = collect(spec, style);
    cache.set(key, found);
  }
  return found;
}
function dimensions(spec: SpecialModel, style: number) {
  const { b } = geometry(spec, style);
  const k = spec.scale ?? 1;
  return {
    length: b.length * k,
    width: b.width * k,
    height: b.height * k * (spec.heightScale ?? 1),
  };
}

export function hasAxles(modelId: string | undefined) {
  const spec = modelId && specialModels.get(modelId);
  return !spec || geometry(spec, 0).hasWheels;
}

export function specialSource(spec: SpecialModel): VehicleSource {
  const c = factoryPaint(spec, 0);
  return {
    id: spec.id,
    modelId: spec.id,
    name: spec.name,
    family: spec.family,
    body: 'special',
    ...dimensions(spec, 0),
    mass: spec.mass,
    cash: Math.round(spec.mass * 8),
    paints: [c, c],
    speed: spec.family === 'passenger' ? 6 : 3,
    steering: 'front',
  };
}

function role(id: string): VehiclePart['role'] {
  if (id.startsWith('wheel-')) return 'wheel';
  if (id === 'cab' || id === 'frame') return id;
  if (id === 'rear-deck') return 'equipment';
  return 'panel';
}
function buildParts(mesh: ReturnType<typeof collect>, l: number, w: number, h: number, mass: number) {
  const parts: VehiclePart[] = [];
  for (const [id, b] of mesh.extents) {
    const kind = role(id),
      wheel = kind === 'wheel',
      root = id === 'frame';
    const p: VehiclePart = {
      id,
      role: kind,
      parent: root ? null : 'frame',
      shape: wheel ? 'wheel' : 'box',
      color: wheel ? 'dark' : 'paint',
      x: (b.x * l) / 2,
      y: (b.y * w) / 2,
      z: b.z * h,
      length: Math.max(0.025, (b.length * l) / 2),
      width: Math.max(0.025, (b.width * w) / 2),
      height: Math.max(0.06, b.height * h),
      strength: (root ? 85 : wheel ? 35 : 25) * Math.sqrt(mass / 2),
      mount: root ? 1e6 : (wheel ? 40 : 48) * Math.sqrt(mass / 2),
      mass: root ? 6 : kind === 'cab' ? 3 : 1,
      deform: root ? 0.24 : 0.68,
    };
    parts.push(p);
  }
  return parts;
}

export function specialBody(s: VehicleSource, g: Garage): VehicleDefinition {
  const spec = s.modelId && specialModels.get(s.modelId);
  const style = g.style ?? 0;
  if (!spec || style >= (spec.styles?.length ?? 1)) throw Error('Unknown vehicle design or version.');
  const base = dimensions(spec, 0),
    chosen = dimensions(spec, style);
  const mesh = geometry(spec, style);
  const l = (s.length * chosen.length) / base.length,
    w = (s.width * chosen.width) / base.width,
    h = (s.height * chosen.height) / base.height;
  return {
    ...s,
    length: l,
    width: w,
    height: h,
    crushable: s.mass <= 5,
    parts: buildParts(mesh, l, w, h, s.mass),
    drive: {
      steering: s.steering,
      speed: s.speed,
      accel: 4.2,
      turn: 0.96,
      wheelbase: l * 0.65,
      traction: 0.7,
      clearance: 0.08,
      push: s.mass * 0.58,
    },
  };
}

const windows = new Set([
  glass,
  sky,
  ...Object.values(serviceGlass),
  ...Object.values(streetGlass),
  bransonGlass,
  droneLens,
]);
const trim = new Set([steel, bright, iron, ...Object.values(serviceTrim)]);
export function drawSpecial(s: PartSkin, g: Garage) {
  const spec = specialModels.get(s.d.id)!;
  const style = g.style ?? 0;
  const mesh = geometry(spec, style);
  const { p, q, d } = s;
  const group = mesh.groups.get(p.id)!;
  const b = mesh.extents.get(p.id)!;
  const body = parseInt(g.panels.body.color.slice(1), 16);
  const bands = mesh.bands.length && body !== mesh.color ? waterBodyColors(body) : undefined;
  const glassPaint =
    g.panels.glass.color !== '#34586b' ? parseInt(g.panels.glass.color.slice(1), 16) : undefined;
  const metal = g.panels.trim ? parseInt(g.panels.trim.color.slice(1), 16) : undefined;
  const num = (key: string) => g.panels[key] && parseInt(g.panels[key].color.slice(1), 16);
  const partPaint = num(p.id);
  // Pose dimensions include wheel kits and damage. Compare with the original
  // mesh, since p itself has already been resized to fit the kit.
  const dx = (d.length * 0.5 * q.length) / Math.max(0.025, b.length * d.length * 0.5);
  const dy = (d.width * 0.5 * q.width) / Math.max(0.025, b.width * d.width * 0.5);
  const dz = (d.height * q.height) / Math.max(0.06, b.height * d.height);
  for (const f of group) {
    let c = f.color;
    const replace = partPaint ?? num(f.ink);
    if (replace !== undefined) c = replace;
    else if (c === mesh.color) c = body;
    else if (bands && mesh.bands.includes(c)) c = bands[mesh.bands.indexOf(c)];
    else if (windows.has(c) && glassPaint !== undefined) c = glassPaint;
    else if (metal !== undefined && trim.has(c)) c = metal;
    const xyz = s.sculpt && p.role !== 'wheel' ? f.points.map(s.sculpt) : f.points;
    const pts = xyz.map(([x, y, z]) => ({
      x: (x - b.x) * dx,
      y: (y - b.y) * dy,
      z: (z - b.z) * dz,
    }));
    const n = s.faces.length;
    s.poly(pts, c, f.points);
    if (f.both && s.faces.length === n) s.poly(pts.reverse(), c, f.points.slice().reverse());
    if (f.lit && s.faces.length > n) {
      const face = s.faces[n],
        normal = face.plane!.normal;
      face.color = litColor(c, normal);
    }
  }
}

// Expose stock material colors for details outside the five vinyl panels.
export function detailColors(spec: SpecialModel, style: number) {
  const { groups, color, bands } = geometry(spec, style);
  const scores = new Map<number, number>();
  for (const faces of groups.values())
    for (const f of faces) {
      if (f.wheel || f.color === color || bands.includes(f.color) || windows.has(f.color)) continue;
      const b = bounds([f]);
      const area = b.width * b.length + (b.length + b.width) * b.height;
      scores.set(f.color, (scores.get(f.color) ?? 0) + area);
    }
  return [...scores]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([c]) => colorHex(c));
}
