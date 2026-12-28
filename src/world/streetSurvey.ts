import type { Town } from './town';
import { indexNetwork, type RoadNetwork, type RoadNode, type RoadPoint, type RoadSegment } from './roads';

type Point = { x: number; y: number };
export type Section = Point & { nx: number; ny: number; u: number; apron?: number };
export type Arm = Point & { h: number; angle: number };
type Range = [number, number];
export type End = { node: RoadNode; cut: number; highway: boolean; left: number; right: number };
export type Street = {
  sections: Section[];
  road: RoadSegment;
  start: End;
  end: End;
  breaks: { side: number; range: Range }[];
};

function unit(a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

// Offset adjacent straight pieces to their common intersection. The
// miter is shared by the asphalt, gutters and every lane marking.
function sections(points: RoadPoint[]) {
  const path: Section[] = [];
  let u = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      prev = points[i - 1],
      next = points[i + 1];
    if (prev) u += Math.hypot(prev.x - p.x, prev.y - p.y);
    const a = prev ? unit(prev, p) : unit(p, next);
    const b = next ? unit(p, next) : a;
    if (prev && next && a.x * b.x + a.y * b.y > 0.99999999) continue;
    const scale = 1 / Math.max(0.5, 1 + a.x * b.x + a.y * b.y);
    const edge = { x: p.x, y: p.y, nx: -(a.y + b.y) * scale, ny: (a.x + b.x) * scale, u };
    const last = path.at(-1);
    // Keep triangulation local on draped, undulating terrain.
    if (last) for (let s = last.u + 6; s < u - 0.001; s += 6) path.push(between(last, edge, s));
    path.push(edge);
  }
  return path;
}

export function between(a: Section, b: Section, u: number) {
  const t = (u - a.u) / (b.u - a.u);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    nx: a.nx + (b.nx - a.nx) * t,
    ny: a.ny + (b.ny - a.ny) * t,
    u,
  };
}
// Project the two real edges of a curved ramp onto the host shoulder.
// Both parapets stop at this opening, including shallow-angle merges
// where using only the heading at the terminal would leave a long gap.
export function rampMouth(s: RoadSegment, atStart: boolean, dir: Point, offset: number) {
  const ps = atStart ? s.points : [...s.points].reverse();
  const origin = ps[0],
    out = unit(origin, ps[1]);
  const side = Math.sign(dir.x * out.y - dir.y * out.x);
  const cuts: number[] = [];
  for (const edge of [-1, 1]) {
    let last = { u: 0, d: 0 };
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i],
        v = unit(ps[i - 1] ?? p, ps[i + 1] ?? p);
      const x = p.x - origin.x - edge * (s.width / 2 + 0.065) * v.y;
      const y = p.y - origin.y + edge * (s.width / 2 + 0.065) * v.x;
      const d = (dir.x * y - dir.y * x) * side,
        u = dir.x * x + dir.y * y;
      if (i && d >= offset && last.d < offset) {
        cuts.push(last.u + ((u - last.u) * (offset - last.d)) / (d - last.d));
        break;
      }
      last = { u, d };
      if (Math.abs(u) > 22) break;
    }
  }
  if (cuts.length !== 2) return;
  return { side, lo: Math.min(...cuts), hi: Math.max(...cuts) };
}

function mouth(node: RoadNode, s: RoadSegment): Arm {
  const v = unit(node, s.startId === node.id ? s.points[1] : s.points.at(-2)!);
  return { ...v, h: s.width / 2, angle: Math.atan2(v.y, v.x) };
}

export const radius = 0.76;
function intersection(road: RoadSegment, node: RoadNode, arms: Arm[]): End {
  const dir = mouth(node, road);
  const end = { node, cut: 0, left: 0, right: 0, highway: arms.some((a) => a.h > 3) };
  for (const a of arms) {
    const cross = dir.x * a.y - dir.y * a.x;
    if (Math.abs(cross) < 0.25) continue;
    const along = (a.h + dir.h * (dir.x * a.x + dir.y * a.y)) / Math.abs(cross);
    end.cut = Math.max(end.cut, along);
    end[cross > 0 ? 'right' : 'left'] = along + radius;
  }
  return end;
}

// Join across driveway splits and through-nodes before laying any paint.
// Elevated side ramps have their own merge, not a surface intersection.
export function survey(net: RoadNetwork) {
  const { segmentById } = indexNetwork(net);
  const mouths = new Map<string, Arm[]>(),
    links = new Map<string, RoadSegment[]>();
  const streets: Street[] = [];
  const corners: { node: RoadNode; arms: Arm[] }[] = [];
  const nodes = new Map(net.nodes.map((n) => [n.id, n]));
  for (const n of net.nodes) {
    const publicRoads = n.segmentIds
      .map((id) => segmentById.get(id)!)
      .filter((s) => s.roadClass !== 'driveway' && (!s.layer || s.width > 5));
    const [a, b] = publicRoads;
    if (publicRoads.length === 2 && !a.layer && !b.layer && a.width === b.width && a.surface === b.surface && a.roadClass === b.roadClass) {
      links.set(n.id, publicRoads);
      continue;
    }
    if (!publicRoads.some((s) => !s.layer)) continue;
    const arms = publicRoads.map((s) => mouth(n, s)).sort((a, b) => a.angle - b.angle);
    mouths.set(n.id, arms);
    if (arms.length >= 2) corners.push({ node: n, arms });
  }
  const visited = new Set<string>();
  function walk(first: RoadSegment, from: string) {
    let id = from,
      road = first;
    const path: RoadPoint[] = [];
    const breaks: Street['breaks'] = [];
    let length = 0;
    for (;;) {
      visited.add(road.id);
      const forward = id === road.startId;
      const ps = forward ? road.points : [...road.points].reverse();
      for (const p of ps) {
        const prev = path.at(-1);
        if (prev) {
          const step = Math.hypot(p.x - prev.x, p.y - prev.y);
          if (step < 1e-6) continue;
          length += step;
        }
        path.push(p);
      }
      id = forward ? road.endId : road.startId;
      const next = links.get(id)?.find((s) => !visited.has(s.id));
      if (!next) break;
      const node = nodes.get(id)!;
      const dir = unit(path.at(-2)!, node);
      for (const sid of node.segmentIds) {
        const s = segmentById.get(sid)!;
        if (s.roadClass !== 'driveway') continue;
        const a = mouth(node, s),
          cross = dir.x * a.y - dir.y * a.x;
        if (Math.abs(cross) < 0.08) continue;
        const sin = Math.abs(cross);
        const u = length + ((dir.x * a.x + dir.y * a.y) * (road.width / 2 + 0.18)) / sin;
        const half = (a.h + 0.14) / sin;
        breaks.push({ side: Math.sign(cross), range: [u - half, u + half] });
      }
      road = next;
    }
    if (path.length < 2) return;
    if (first.roadClass === 'highway') {
      const dir = unit(path[0], path.at(-1)!);
      for (const s of net.segments) {
        if (!s.layer || s.width >= 5) continue;
        const target = nodes.get(s.endId)!;
        const x = target.x - path[0].x,
          y = target.y - path[0].y;
        const u = x * dir.x + y * dir.y;
        if (Math.abs(x * dir.y - y * dir.x) > 0.001 || u < 0 || u > length) continue;
        const gap = rampMouth(s, false, dir, first.width / 2 + 0.12);
        if (gap) breaks.push({ side: gap.side, range: [u + gap.lo, u + gap.hi] });
      }
    }
    const start = intersection(first, nodes.get(from)!, mouths.get(from) ?? []);
    const end = intersection(road, nodes.get(id)!, mouths.get(id) ?? []);
    const ribbon = sections(path);
    // Square off an oblique gateway on the survey line, so clipping the
    // outer half of a curve cannot leave a triangular crack at the seam.
    for (const [key, edge] of [
      [from, ribbon[0]],
      [id, ribbon.at(-1)!],
    ] as const) {
      if (!nodes.get(key)?.gateway) continue;
      edge.apron = key === from ? -0.12 : 0.12;
      if (Math.abs(edge.nx) > 0.5) {
        edge.nx = Math.sign(edge.nx);
        edge.ny = 0;
      } else {
        edge.ny = Math.sign(edge.ny);
        edge.nx = 0;
      }
    }
    streets.push({ sections: ribbon, road: first, start, end, breaks });
  }
  for (const cycles of [false, true])
    for (const s of net.segments) {
      if (visited.has(s.id) || s.layer || s.roadClass === 'driveway') continue;
      if (!cycles && links.has(s.startId) && links.has(s.endId)) continue;
      walk(s, links.has(s.startId) ? s.endId : s.startId);
    }
  return { streets, corners };
}

/** Distances along a continuous street, independent of driveway splits. */
export const stripeStart = 0.69;
export const stripeLength = 0.79;

export function zebraAt(street: Street, end: End) {
  const { road, sections, start, end: finish } = street;
  if (!end.cut || end.highway || road.roadClass === 'rural' || road.roadClass === 'service' ||
      road.surface === 'gravel' || road.surface === 'dirt' ||
      sections.at(-1)!.u - start.cut - finish.cut < 4) return 0;
  return end.cut + stripeStart + stripeLength / 2;
}

export const legacyStripe = (s: RoadSegment) => s.width / 2 + .93;

export function hardscape(town: Town) {
  return town.pavedWalks ?? town.biome.id === 'temperate-broadleaf';
}

/** Older towns paint only the public arms of full junctions. */
export function legacyJunctions(town: Town) {
  const junctions = new Map<RoadNode, RoadSegment[]>();
  if (town.pavedWalks === false) return junctions;
  const paved = hardscape(town);
  const { segmentById } = indexNetwork(town.network);
  for (const n of town.network.nodes) {
    if (n.segmentIds.length < 3) continue;
    const streets = n.segmentIds.map(id => segmentById.get(id)!).filter(s => s.roadClass !== 'driveway');
    if (streets.length < 3 || town.perimeter && streets.some(s => s.roadClass === 'highway' || s.roadClass === 'ramp')) continue;
    // Cities on a bridge network use this older paint pass. A paved urban
    // junction still needs markings outside the broadleaf biome.
    if (!paved && streets.some(s => s.layer || s.surface === 'gravel' || s.surface === 'dirt' ||
        (s.roadClass !== 'arterial' && s.roadClass !== 'commercial' && s.roadClass !== 'residential'))) continue;
    junctions.set(n, streets);
  }
  return junctions;
}
