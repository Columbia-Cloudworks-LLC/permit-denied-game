import type { Lot } from '../structure/types';
import { curvePoints, linePoints, type RoadBuilder, type RoadPoint } from './roads';
import type { Landscape } from './estateRegions';
import type { EstatePlan, EstateFootprint } from './estatePlans';

type Survey = EstateFootprint;
type Point = { x: number; y: number };
type Plot = Point & { w: number; d: number };
type Lane = { member: string; points: RoadPoint[]; width: number };
const pt = (x: number, y: number) => ({ x, y, elev: 0 });
const tau = Math.PI * 2;
const size: Record<string, [number, number]> = {
  'admin-west': [9.2, 6.9],
  'admin-east': [9.2, 6.9],
  'gate-south': [4.6, 4.6],
  'gate-north': [4.6, 4.6],
  garage: [6.9, 5.75],
  service: [4.6, 5.75],
};

function entrance(s: Survey) {
  const { axis: x, drive, n } = s;
  const front = s.rear + s.d * 1.15,
    y = Math.max(front + 5.4, 31.5);
  const bend = s.garden.x > 35 ? -1 : 1;
  const gate = pt(35, 58),
    start = pt(35, 48),
    end = pt(x, front + 2);
  const turns = () => {
    if (drive === 'court' || s.form === 'patio')
      return [pt(x + bend * 5, 40), pt(x, y + 4), pt(x, Math.max(s.entry + 11, front + 3))];
    if (drive === 'switchback') {
      const side = bend * (6 + n * 0.8);
      return [pt(x + side, 40), pt(x + side, 34), pt(x + side * 0.55, Math.max(29, front + 2)), end];
    }
    if (drive === 'crescent') return [pt(x + 8 * bend, 39.5), pt(x + 10 * bend, y), pt(x + 6 * bend, front + 2), end];
    if (drive === 'island') {
      const r = bend * (6.8 + n * 0.55);
      // Deep wings already reach the head of the oval.
      if (y - 6 <= front + 2) return [pt(x + r, y + 7), pt(x + r, front + 2), end];
      return [pt(x + r, y + 7), pt(x + r, y - 5), pt(x, y - 6), end];
    }
    return [pt(x, y), end];
  };
  // Hold the gate axis through the entrance lodge before turning.
  const control = [gate, start, pt(35, 42.5), ...turns()],
    points = [gate];
  for (let i = 1; i + 1 < control.length; i++) {
    const a = control[i],
      b = control[i + 1];
    const stop = i === control.length - 2 ? b : pt((a.x + b.x) / 2, (a.y + b.y) / 2);
    points.push(...curvePoints(points.at(-1)!, a, stop, 1).slice(1));
  }
  return { member: 'mansion', points, width: 4.5 };
}

// Find the shortest route through the open corners of the plots. Work
// back from the doors so all the existing lanes are potential endpoints.
function branch(lanes: Lane[], member: string, box: Plot, obstacles: Plot[]): Lane {
  const { x, y, w, d } = box;
  const width = member === 'garage' ? 2.47 : 1.68;
  const margin = width * 0.5 + 0.07;
  const blocks = obstacles.map((r) => ({
    l: r.x - margin,
    t: r.y - margin,
    r: r.x + r.w + margin,
    b: r.y + r.d + margin,
  }));
  const open = (p: Point) => !blocks.some((b) => p.x > b.l && p.x < b.r && p.y > b.t && p.y < b.b);
  const visible = (a: Point, b: Point) => {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    for (const r of blocks) {
      if (
        Math.max(a.x, b.x) <= r.l ||
        Math.min(a.x, b.x) >= r.r ||
        Math.max(a.y, b.y) <= r.t ||
        Math.min(a.y, b.y) >= r.b
      )
        continue;
      if (dx === 0 || dy === 0) return false;
      const tx = (r.l - a.x) / dx,
        ux = (r.r - a.x) / dx;
      const ty = (r.t - a.y) / dy,
        uy = (r.b - a.y) / dy;
      if (Math.max(Math.min(tx, ux), Math.min(ty, uy)) < Math.min(Math.max(tx, ux), Math.max(ty, uy))) return false;
    }
    return true;
  };
  type Step = { p: RoadPoint; cost: number; next?: Step };
  const nodes: Step[] = [];
  function add(p: RoadPoint, cost = Infinity) {
    if (open(p)) nodes.push({ p, cost });
  }
  add(pt(x + w / 2, y + d + 1.4), 0);
  add(pt(x - 1.4, y + d * 0.62), 1.5);
  add(pt(x + w + 1.4, y + d * 0.62), 1.5);
  add(pt(x + w / 2, y - 1.4), 2);
  for (const r of blocks)
    for (const u of [r.l - 0.45, r.r + 0.45]) for (const v of [r.t - 0.45, r.b + 0.45]) add(pt(u, v));
  // Leave enough length for a junction. RoadBuilder snaps nodes within
  // 0.35 units, which would collapse a short branch onto the next one.
  const fixed = lanes.flatMap((l) => [l.points[0], l.points.at(-1)!]);
  const joins = lanes
    .flatMap((l) => l.points.slice(2, -1))
    .filter((p) => open(p) && fixed.every((q) => p === q || Math.hypot(p.x - q.x, p.y - q.y) > 0.62));
  let cost = Infinity,
    route: Step | undefined;
  while (nodes.length) {
    let index = 0;
    for (let i = 1; i < nodes.length; i++) if (nodes[i].cost < nodes[index].cost) index = i;
    const [next] = nodes.splice(index, 1);
    if (next.cost >= cost) break;
    const a = next.p;
    for (const p of joins) {
      const dist = Math.hypot(p.x - a.x, p.y - a.y);
      if (dist < 1.45 || dist + next.cost >= cost || !visible(a, p)) continue;
      cost = dist + next.cost;
      route = { p, cost, next };
    }
    for (const step of nodes) {
      const p = step.p;
      const d = next.cost + Math.hypot(p.x - a.x, p.y - a.y) + 0.72;
      if (d >= cost || d >= step.cost || !visible(a, p)) continue;
      step.cost = d;
      step.next = next;
    }
  }
  if (!route) throw Error('No open carriage path to ' + member);
  const points = [route.p];
  // Soften each bend on the safe side of the corner. Long, clear
  // connections can bow gently away from the central axis.
  for (let step = route.next; step; step = step.next) {
    const start = points.at(-1)!,
      b = step.p;
    if (!step.next) {
      const dx = b.x - start.x,
        dy = b.y - start.y;
      for (const turn of [0.18, -0.18, 0]) {
        const c = pt(start.x + dx * 0.5 + dy * turn, start.y + dy * 0.5 - dx * turn);
        const arc = curvePoints(start, c, b, 0.94);
        if (turn && !arc.every(open)) continue;
        points.push(...arc.slice(1));
        break;
      }
    } else {
      const trim = (p: Point) => {
        const t = Math.min(0.38, 2.2 / Math.hypot(p.x - b.x, p.y - b.y));
        return pt(b.x + (p.x - b.x) * t, b.y + (p.y - b.y) * t);
      };
      const u = trim(start),
        v = trim(step.next.p);
      const arc = curvePoints(u, b, v, 0.85);
      if (arc.every(open)) points.push(...linePoints(start, u, 0.95).slice(1), ...arc.slice(1));
      else points.push(...linePoints(start, b, 0.95).slice(1));
    }
  }
  return { member, points, width };
}

function carriageways(s: Survey, plots: Record<string, Plot>) {
  const beds = [{ ...s.garden, w: 16, d: 8 }];
  const x = s.axis;
  if (s.drive === 'avenue' || s.drive === 'terrace')
    for (const side of [-1, 1]) beds.push({ x: x + side * 5.5 - 2.6, y: 28, w: 5.2, d: 12 });
  if (s.drive === 'island' || s.drive === 'crescent') beds.push({ x: x - 4.8, y: 29, w: 9.6, d: 9 });
  const obstacles = [
    ...Object.values(plots),
    ...beds,
    ...['hedge-w', 'hedge-e'].map((k) => ({ ...s.equipment[k], w: 1.45, d: 1.1 })),
    ...['court-tree-w', 'court-tree-e'].map((k) => ({ ...s.equipment[k], w: 1.1, d: 1.1 })),
  ];
  const lanes = [entrance(s)];
  // Start with the gate, then the closest buildings. Peripheral cottages
  // can share their neighbour's lane instead of fanning out at the gate.
  const order = Object.keys(size).sort((a, b) => plots[b].y - plots[a].y);
  for (const id of order) lanes.push(branch(lanes, id, plots[id], obstacles));
  return lanes;
}

// Survey the planted shelves from the centre of the forecourt. Each corner
// needs a setback, with a steeper falloff between spurs in cliff country.
export function estateGround(s: Survey, land: Landscape) {
  const plots: Record<string, Plot> = { mansion: { ...s.pads.mansion, w: s.w * 1.15, d: s.d * 1.15 } };
  for (const [id, [w, d]] of Object.entries(size)) plots[id] = { ...s.pads[id], w, d };
  const lanes = carriageways(s, plots);
  const ledge = land === 'mesa' || land === 'pass' || land === 'cape';
  const wet = land === 'keys' || land === 'marsh' || land === 'river' || land === 'lakes';
  const center = pt((s.axis + 35) * 0.5, 28);
  const anchors: { x: number; y: number; radius: number }[] = [];
  function anchor(x: number, y: number, radius: number) {
    anchors.push({ x: x - center.x, y: y - center.y, radius });
  }
  for (const [id, r] of Object.entries(plots)) {
    for (const u of [r.x, r.x + r.w]) for (const v of [r.y, r.y + r.d]) anchor(u, v, id === 'mansion' ? 4.35 : 3.05);
  }
  for (const x of [s.garden.x, s.garden.x + 16]) for (const y of [s.garden.y, s.garden.y + 8]) anchor(x, y, 3.45);
  for (const lane of lanes)
    for (let i = 2; i < lane.points.length; i += 3) {
      const p = lane.points[i];
      anchor(p.x, p.y, 2.8);
    }
  for (const k of ['court-tree-w', 'court-tree-e']) anchor(s.equipment[k].x, s.equipment[k].y, 2.6);
  anchor(35, 50, 6.3);
  const side = s.garden.x < 35 ? 1 : -1;
  // A lookout over the pass, a point reaching into the water or a deep
  // stand of trees. Leave the opposite flank open to a cove or ravine.
  if (ledge) anchor(s.axis + side * (8 + s.n), s.rear - 6, 5);
  else if (wet) anchor(35 - side * 32, s.garden.y + 4, 5.8);
  else anchor(35 + side * 27, 25 - s.n * 2, 8);
  const slope = ledge ? 1.58 : wet ? 1.41 : 1.12;
  const phase = s.axis * 0.65 + s.n * 2.3;
  const count = 128;
  let radii = Array.from({ length: count }, (_, i) => {
    const a = (tau * i) / count,
      u = Math.cos(a),
      v = Math.sin(a);
    let radius = 18;
    for (const p of anchors) {
      const across = Math.abs(p.x * v - p.y * u);
      radius = Math.max(radius, p.x * u + p.y * v + p.radius * Math.hypot(1, slope) - slope * across);
    }
    return radius;
  });
  // Round the buttresses while preserving notches between the lobes.
  for (let k = 0; k < 7; k++)
    radii = radii.map((r, i) => (r * 2 + radii[(i + count - 1) % count] + radii[(i + 1) % count]) * 0.25);
  const edge = radii.map((r, i): [number, number] => {
    const a = (tau * i) / count;
    const wiggle =
      0.84 * Math.sin(5 * a + phase) +
      0.58 * Math.sin(9 * a - phase) +
      (ledge ? 0.54 : 0.26) * Math.cos(15 * a + phase);
    const radius = r + 2.1 + wiggle;
    radii[i] = radius;
    return [center.x + radius * Math.cos(a), center.y + radius * Math.sin(a)];
  });
  return { center, radii, edge, land, lanes, driveIds: [] as string[] };
}

export function distanceToGround(plan: EstatePlan, x: number, y: number) {
  const { center, radii } = plan.landscape;
  const u = x - plan.X - center.x,
    v = y - plan.Y - center.y;
  const angle = (Math.atan2(v, u) / tau + 1) * radii.length;
  const i = Math.floor(angle),
    t = angle - i;
  return Math.hypot(u, v) - radii[i % radii.length] * (1 - t) - radii[(i + 1) % radii.length] * t;
}

/** All seven lots share a single entrance from the approach. The forks
 * are real driveways. The garden painter finishes them in local stone. */
export function connectEstate(plan: EstatePlan, b: RoadBuilder, lots: Lot[], members: readonly { id: string }[]) {
  const { lanes, driveIds } = plan.landscape;
  const entrance = b.snapNode(plan.X + 35, plan.Y + 58, 0)!;
  const host = b.segments.find((s) => s.startId === entrance.id || s.endId === entrance.id)!;
  const t = host.startId === entrance.id ? 0 : 1;
  const joins = new Set(lanes.map((l) => l.points[0]));
  driveIds.length = 0;
  for (const lane of lanes) {
    const lot = lots[members.findIndex((m) => m.id === lane.member)];
    let first = 0;
    for (let i = 1; i < lane.points.length; i++) {
      if (!joins.has(lane.points[i]) && i < lane.points.length - 1) continue;
      const coords = lane.points.slice(first, i + 1).map((p) => pt(plan.X + p.x, plan.Y + p.y));
      const a = coords[0],
        z = coords.at(-1)!;
      const drive = b.segment(b.node(a.x, a.y), b.node(z.x, z.y), coords, {
        roadClass: 'driveway',
        width: lane.width,
        surface: 'gravel',
      });
      driveIds.push(drive.id);
      lot.drivewayId = drive.id;
      lot.arrivalX = z.x;
      lot.arrivalY = z.y;
      first = i;
    }
    lot.accessId = b.access(lot.id, host, t).id;
    lot.frontage = { segmentId: host.id, t0: t === 0 ? 0 : 0.93, t1: t === 0 ? 0.07 : 1, side: 1 };
  }
}
