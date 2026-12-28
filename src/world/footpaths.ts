import { SpatialHash } from '../sim/spatial';
import { cellPresent, type Building, type Cell } from '../structure/types';
import { heightAt } from './elevation';
import { between, legacyJunctions, legacyStripe, survey, zebraAt } from './streetSurvey';
import { surfaceAt } from './terrain';
import type { Town } from './town';

export interface Entrance {
  building: Building;
  cell: Cell;
}

export interface Stop {
  gathering?: boolean;
  x: number;
  y: number;
  z: number;
  links: Walk[];
  door?: Entrance;
}

export interface Walk {
  from: Stop;
  to: Stop;
  length: number;
  dx: number;
  dy: number;
  kind: 'sidewalk' | 'crossing' | 'entry' | 'gathering';
  door?: Entrance;
  back: Walk;
}

export function openDoor({ building: b, cell }: Entrance) {
  return (
    !b.retired &&
    !b.fullyDown &&
    cellPresent(cell) &&
    !cell.buckled &&
    (!b.coreCollapse || b.coreCollapse.phase === 'standing')
  );
}

type Box = { x: number; y: number; w: number; d: number };
type Pavement = { x: number; y: number; dx: number; dy: number; length: number; half: number };
const distance = (a: Stop, b: Stop) => Math.hypot(b.x - a.x, b.y - a.y);

// The graph is built once per site, in world space. A crossing is the only edge
// allowed across public asphalt. Driveways can intersect a footpath.
export function footpaths(town: Town) {
  const sidewalks: Walk[] = [],
    crossings: Walk[] = [],
    doors: Walk[] = [];
  const priority: Walk[] = [];
  const blocks = new SpatialHash<Box>(5),
    roads = new SpatialHash<Pavement>(6);
  const curbs = new SpatialHash<Stop>(6),
    corners = new SpatialHash<Stop>(4);
  const boxes: Box[] = [],
    ribbons: Pavement[] = [],
    near: Stop[] = [];
  const grade = town.network.grade;

  for (const b of town.buildings) {
    if (b.retired || b.fullyDown) continue;
    const w = b.w * b.cellSize,
      d = b.d * b.cellSize;
    blocks.insert(b.x, b.y, w, d, { x: b.x, y: b.y, w, d });
  }
  for (const p of town.props) {
    if (!p.broken && p.w > 0.06 && p.d > 0.06) blocks.insert(p.x, p.y, p.w, p.d, p);
  }
  for (const s of town.network.segments) {
    if (s.layer || s.roadClass === 'driveway') continue;
    const half = s.width / 2 + 0.08;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1],
        b = s.points[i];
      const x = b.x - a.x,
        y = b.y - a.y,
        length = Math.hypot(x, y);
      if (length < 0.001) continue;
      roads.insert(
        Math.min(a.x, b.x) - half,
        Math.min(a.y, b.y) - half,
        Math.abs(x) + 2 * half,
        Math.abs(y) + 2 * half,
        { x: a.x, y: a.y, dx: x / length, dy: y / length, length, half },
      );
    }
  }
  function clear(x: number, y: number, crossing = false) {
    if (
      x < town.minX ||
      y < town.minY ||
      x > town.maxX ||
      y > town.maxY ||
      surfaceAt(town.surface, x, y) === 'water'
    )
      return false;
    for (const b of blocks.query(x - 0.12, y - 0.12, 0.24, 0.24, boxes)) {
      if (x > b.x - 0.12 && y > b.y - 0.12 && x < b.x + b.w + 0.12 && y < b.y + b.d + 0.12) return false;
    }
    if (!crossing)
      for (const r of roads.query(x, y, 0, 0, ribbons)) {
        const u = x - r.x,
          v = y - r.y;
        const t = Math.max(0, Math.min(r.length, u * r.dx + v * r.dy));
        if ((u - t * r.dx) ** 2 + (v - t * r.dy) ** 2 < r.half ** 2) return false;
      }
    return true;
  }
  const ground = (x: number, y: number) => (grade ? heightAt(grade, x, y) : 0);
  const stop = (x: number, y: number): Stop => ({ x, y, z: ground(x, y), links: [] });
  function free(a: Stop, b: Stop, crossing = false) {
    const n = Math.max(1, Math.ceil(distance(a, b) / 0.3));
    let z = a.z;
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n,
        y = a.y + ((b.y - a.y) * i) / n;
      if (!clear(x, y, crossing)) return false;
      const next = ground(x, y);
      if (Math.abs(next - z) > 0.42) return false;
      z = next;
    }
    return true;
  }
  function pair(a: Stop, b: Stop, kind: Walk['kind'], door?: Entrance) {
    const length = distance(a, b);
    if (length < 0.02) return;
    const dx = (b.x - a.x) / length,
      dy = (b.y - a.y) / length;
    const leg = { from: a, to: b, length, dx, dy, kind, door } as Walk;
    const back = { from: b, to: a, length, dx: -dx, dy: -dy, kind, door, back: leg };
    leg.back = back;
    return leg;
  }
  function connect(a: Stop, b: Stop, kind: Walk['kind'], door?: Entrance) {
    const leg = pair(a, b, kind, door);
    if (!leg) return;
    a.links.push(leg);
    b.links.push(leg.back);
    if (kind === 'sidewalk') {
      sidewalks.push(leg);
      if (leg.length > 1 && (town.spawnX - a.x) ** 2 + (town.spawnY - a.y) ** 2 < 18 ** 2) priority.push(leg);
    }
    if (kind === 'crossing') crossings.push(leg);
    if (a.door) doors.push(leg);
  }

  const legacy = !town.streetPaint && grade ? legacyJunctions(town) : undefined;
  for (const street of survey(town.network).streets) {
    const { road, sections, start, end } = street;
    if (road.roadClass === 'highway' || road.roadClass === 'ramp' || road.supportLost || road.cuts?.length)
      continue;
    const length = sections.at(-1)!.u;
    const stripe = (e: typeof start) =>
      town.streetPaint ? zebraAt(street, e) : legacy?.has(e.node) ? legacyStripe(road) : 0;
    const first = stripe(start),
      last = stripe(end);
    const lo = first || start.cut + 0.82,
      hi = length - (last || end.cut + 0.82);
    if (hi - lo < 1) continue;
    const n = Math.ceil((hi - lo) / 1.9);
    let section = 1;
    const prev: (Stop | undefined)[] = [];
    for (let i = 0; i <= n; i++) {
      const at = lo + (i * (hi - lo)) / n;
      while (section < sections.length - 1 && sections[section].u < at) section++;
      const p = between(sections[section - 1], sections[section], at);
      for (let side = 0; side < 2; side++) {
        let node: Stop | undefined;
        for (const shift of [0.55, 0.22, 0.9]) {
          const off = (side ? 1 : -1) * (road.width / 2 + road.shoulder + shift);
          const x = p.x + p.nx * off,
            y = p.y + p.ny * off;
          if (clear(x, y)) {
            node = stop(x, y);
            break;
          }
        }
        const before = prev[side];
        prev[side] = node;
        if (!node) continue;
        if (before && free(before, node)) connect(before, node, 'sidewalk');
        curbs.insert(node.x, node.y, 0, 0, node);
        if (i === 0 || i === n) {
          for (const other of corners.query(node.x - 2.7, node.y - 2.7, 5.4, 5.4, near)) {
            if (distance(other, node) < 2.7 && !node.links.some((l) => l.to === other) && free(other, node))
              connect(other, node, 'sidewalk');
          }
          corners.insert(node.x, node.y, 0, 0, node);
        }
      }
      const [a, b] = prev;
      if (a && b && ((i === 0 && first) || (i === n && last)) && free(a, b, true)) connect(a, b, 'crossing');
    }
  }

  // Attach the visible foot of a walk-in door to a safe curb on the same block.
  // Reject loading bays, false fronts and parcels cut off by other buildings.
  for (const b of town.buildings) {
    if (b.retired || b.fullyDown || b.monument || b.ownShell || b.canopy || b.openDecks || b.elevatedTank)
      continue;
    for (const cell of b.cells) {
      if (
        cell.floor ||
        !cell.doorS ||
        !cell.exterior.south ||
        cell.loadingS ||
        (b.features.garage && cell.gx >= b.w - 2) ||
        !cellPresent(cell)
      )
        continue;
      const x = b.x + (cell.gx + 0.5) * b.cellSize,
        y = b.y + (cell.gy + 1) * b.cellSize + 0.15;
      if (!clear(x, y)) continue;
      const door = stop(x, y),
        step = stop(x, y + 0.46);
      if (!free(door, step)) continue;
      const entrance = { building: b, cell };
      door.door = entrance;
      door.z = b.elev;
      curbs.query(x - 12, y - 12, 24, 24, near);
      near.sort((a, c) => distance(step, a) - distance(step, c));
      for (const curb of near) {
        if (distance(step, curb) > 12) break;
        if (!curb.links.length || distance(step, curb) < 0.08) continue;
        const turn = stop(curb.x, step.y);
        const direct = free(step, curb);
        if (!direct && (!free(step, turn) || !free(turn, curb))) continue;
        connect(door, step, 'entry', entrance);
        if (direct || distance(step, turn) < 0.02 || distance(turn, curb) < 0.02)
          connect(step, curb, 'entry', entrance);
        else {
          connect(step, turn, 'entry', entrance);
          connect(turn, curb, 'entry', entrance);
        }
        break;
      }
    }
  }
  // Private approaches terminate in the forecourt. Only their outward legs
  // belong to the spot, so ordinary walkers never take a shortcut through it.
  function approaches(x: number, y: number) {
    if (!clear(x, y)) return [];
    const spot = stop(x, y);
    spot.gathering = true;
    curbs.query(x - 8, y - 8, 16, 16, near);
    near.sort((a, b) => distance(spot, a) - distance(spot, b));
    for (const curb of near) {
      const d = distance(spot, curb);
      if (d > 8) break;
      if (d < 0.55 || !curb.links.some((link) => link.kind === 'sidewalk') || !free(spot, curb)) continue;
      spot.links.push(pair(spot, curb, 'gathering')!);
      if (spot.links.length === 8) break;
    }
    return spot.links;
  }
  return { sidewalks, crossings, doors, priority, approaches, clear };
}
