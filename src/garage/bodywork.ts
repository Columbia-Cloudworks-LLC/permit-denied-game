import { Matrix } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import type { VehicleFace, Vertex } from '../render/vehiclePainter';
import type { VehicleDefinition } from '../vehicle/types';
import { edges, type Garage, type Panel } from './design';
import { visibleOn } from './livery';

type Point = [number, number, number];

// Model coordinates are relative to the unladen chassis. Shape the same vertices
// as the fleet renderer, before posing the individual, breakable parts.
export function profile(g: Garage) {
  const m = g.morphs,
    edge = (key: 'roof' | 'hood' | 'rear', normal: number) => edges.indexOf(g.edges[key]) - normal;
  const brow = m.windshieldRake - 1,
    pillar = m.rearSlope - 1,
    slope = m.hoodSlope - 1,
    crown = edge('roof', 2),
    nose = edge('hood', 1),
    tail = edge('rear', 1);
  if (!(brow || pillar || slope || crown || nose || tail)) return;
  return ([x, y, z]: Point): Point => {
    const rise = Math.max(0, Math.min(1, (z - 0.5) * 2)),
      end = Math.max(0, Math.abs(x) - 0.43),
      corner = (x > 0 ? nose : tail) * end * Math.abs(y);
    return [
      x - 0.37 * rise * (x > 0 ? brow : pillar) * x - 0.042 * corner * x,
      y * (1 - 0.036 * crown * rise - 0.043 * corner),
      z -
        0.34 * slope * Math.max(0, x - 0.34) * Math.min(1, Math.max(0, z * 2)) -
        0.025 * crown * rise * y * y -
        0.025 * corner,
    ];
  };
}

// One UV layout per body, shared by the paint cursor and the saved map renderer.
// Rear and hood are the aft and forward decks on long vehicles.
const windowTints = new Set([
  0x294657, 0x234254, 0x396277, 0x567e8e, 0x203845, 0x2d5163, 0x3e6270, 0x507687, 0x325469, 0x466e84,
  0x203541, 0x284758, 0x3d6073, 0x60899c, 0x416779, 0x132129,
]);
const layouts: Record<string, [number, number, number, number]> = {
  combine: [-0.04, 0.52, 0.28, 0.83],
  car: [-0.42, 0.24, 0.17, 0.58],
  hatchback: [-0.67, 0.27, 0.17, 0.59],
  pickup: [-0.07, 0.38, 0.17, 0.6],
  'police-cruiser': [-0.44, 0.24, 0.17, 0.59],
  'state-interceptor': [-0.56, 0.17, 0.14, 0.56],
  'guard-humvee': [-0.48, 0.31, 0.23, 0.61],
  'guard-troop-truck': [0.14, 0.68, 0.29, 0.86],
  'box-truck': [0.14, 0.72, 0.3, 0.89],
  'dot-dump-truck': [0.12, 0.72, 0.28, 0.82],
  'panel-van': [-0.64, 0.65, 0.27, 0.81],
  'tactical-van': [-0.62, 0.64, 0.26, 0.79],
  bus: [-0.67, 0.67, 0.22, 0.57],
  'state-ferry': [-0.38, 0.38, 0.14, 0.53],
  'tank-car': [-0.32, 0.32, 0.3, 0.91],
  'monorail-car': [-0.65, 0.65, 0.22, 0.55],
  'freight-locomotive': [0.15, 0.6, 0.25, 0.75],
  boxcar: [-0.46, 0.46, 0.25, 0.89],
};
interface Corner {
  at: Vertex;
  x: number;
  y: number;
  z: number;
}
type UV = (p: Corner) => [number, number];

function clip(points: Corner[], value: (p: Corner) => number) {
  const out: Corner[] = [];
  let a = points[points.length - 1],
    u = value(a);
  for (const b of points) {
    const v = value(b);
    if (u * v < 0) {
      const t = u / (u - v),
        lerp = (a: number, b: number) => a + (b - a) * t;
      out.push({
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        z: lerp(a.z, b.z),
        at: { x: lerp(a.at.x, b.at.x), y: lerp(a.at.y, b.at.y), z: lerp(a.at.z, b.at.z) },
      });
    }
    if (v >= 0) out.push(b);
    a = b;
    u = v;
  }
  return out;
}

// Three corresponding corners give the affine map even on a sloping surface.
// Reject edge-on fragments before they can produce a singular texture matrix.
function projection(points: Corner[], uv: UV) {
  if (points.length < 3) return;
  const a = points[0],
    [u, v] = uv(a),
    p = worldToScreen(a.at.x, a.at.y, a.at.z);
  for (let i = 1; i + 1 < points.length; i++) {
    const b = points[i],
      c = points[i + 1],
      [ub, vb] = uv(b),
      [uc, vc] = uv(c);
    const det = (ub - u) * (vc - v) - (uc - u) * (vb - v);
    if (Math.abs(det) < 1e-7) continue;
    const q = worldToScreen(b.at.x, b.at.y, b.at.z),
      r = worldToScreen(c.at.x, c.at.y, c.at.z);
    const xx = ((q.x - p.x) * (vc - v) - (r.x - p.x) * (vb - v)) / det,
      xy = ((q.y - p.y) * (vc - v) - (r.y - p.y) * (vb - v)) / det,
      yx = ((r.x - p.x) * (ub - u) - (q.x - p.x) * (uc - u)) / det,
      yy = ((r.y - p.y) * (ub - u) - (q.y - p.y) * (uc - u)) / det;
    if (Math.abs(xx * yy - xy * yx) < 1e-6) return;
    return new Matrix(xx, xy, yx, yy, p.x - u * xx - v * yx, p.y - u * xy - v * yy);
  }
}

export function panelFaces(f: VehicleFace, d: VehicleDefinition, g: Garage, all = false): VehicleFace[] {
  const coords = f.modelPoints;
  if (!coords || coords.length < 3) return [f];
  // A car on a ferry and the grain inside a hopper are cargo, not bodywork.
  if (
    f.part === 'car-deck' &&
    coords.every(([x, y, z]) => Math.abs(x) > 0.6 && Math.abs(y) < 0.61 && z >= 0.229)
  )
    return [f];
  if (/^(beacon-|funnel|wheelhouse-|header|fork-|stack)/.test(f.part)) return [f];
  const [a, b, c] = coords;
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    ex = c[0] - a[0],
    ey = c[1] - a[1],
    ez = c[2] - a[2];
  const nx = dy * ez - dz * ey,
    ny = dz * ex - dx * ez,
    nz = dx * ey - dy * ex;
  const [rear, front, low, high] = layouts[d.id] ?? [-0.48, 0.3, 0.19, 0.78];
  const side = Math.abs(ny) > Math.abs(nz) * 0.78 && Math.abs(ny) > Math.abs(nx) * 0.55;
  if (!side && Math.abs(nx) > 1.5 * nz) return [f];
  // Don't wrap pinstripes across lights, window panes, tyres or individual rivets.
  const r = f.color >> 16,
    green = (f.color >> 8) & 255,
    blue = f.color & 255;
  const glass = windowTints.has(f.color);
  if ((side ? Math.abs(ny) : nz) < 0.007 || glass || Math.max(r, green, blue) < 43) return [f];
  const original = coords.map(([x, y, z], i) => ({ x, y, z, at: f.points[i] }));
  const out: VehicleFace[] = [];
  const add = (key: Panel, points: Corner[], uv: UV) => {
    const matrix = projection(points, uv);
    if (!matrix) return;
    const piece: VehicleFace = { points: points.map((p) => p.at), color: f.color, part: f.part };
    if (all || g.panels[key] || g.layers.some((l) => visibleOn(l, key)))
      piece.surface = { panel: key, matrix };
    out.push(piece);
  };
  if (side) {
    const sign = ny > 0 ? 1 : -1;
    if (
      original.every((p) => p.z <= low) ||
      original.every((p) => p.z >= high) ||
      original.some((p) => Math.abs(p.x) > 1.02)
    )
      return [f];
    // Crop the paint at the beltline, keeping the parts of the face above
    // and below the texture instead of sampling the neighbouring atlas cell.
    for (const test of [(p: Corner) => low - p.z, (p: Corner) => p.z - high]) {
      if (!original.some((p) => test(p) > 0)) continue;
      const rim = clip(original, test);
      if (rim.length >= 3) out.push({ points: rim.map((p) => p.at), color: f.color, part: f.part });
    }
    const middle = clip(
      clip(original, (p) => p.z - low),
      (p) => high - p.z,
    );
    add(sign === 1 ? 'right' : 'left', middle, (p) => [
      (1 + (p.x * sign) / 1.02) * 0.5,
      (high - p.z) / (high - low),
    ]);
  } else {
    const top = (key: Panel, lo: number, hi: number) => {
      if (!original.some((p) => p.x > lo) || !original.some((p) => p.x < hi)) return;
      add(
        key,
        clip(
          clip(original, (p) => p.x - lo),
          (p) => hi - p.x,
        ),
        (p) => [(p.y + 1.02) / 2.04, (hi - p.x) / (hi - lo)],
      );
    };
    if (original.some((p) => Math.abs(p.y) > 1.02 || p.x < -1.02 || p.x > 1.02)) return [f];
    top('rear', -1.02, rear);
    top('roof', rear, front);
    top('hood', front, 1.02);
  }
  return out.some((piece) => piece.surface) ? out : [f];
}
