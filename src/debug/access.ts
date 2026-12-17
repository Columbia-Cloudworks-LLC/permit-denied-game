import { DOZER } from "../game/constants";
import { availableBuildingValue } from "../game/campaignValue";
import { circleAabb, wrapAngle } from "../game/math";
import { SpatialHash } from "../sim/spatial";
import { beyondReach, bladeTouches, contactIndex, scarp, terrainPins, type SolidRef } from "../sim/worldSim";
import { roundRadius } from "../sim/yardBreaks";
import type { Building } from "../structure/types";
import { bladeClearance, bladePoints, createDozer } from "../vehicle/dozer";
import { boxBounds, boxContact, vehicleBoxes, type VehicleBox } from "../vehicle/world";
import { firstCell } from "../world/footprint";
import { SURFACE_ID } from "../world/terrain";
import { heightAt } from "../world/elevation";
import { roadSurfaceAt, terrainHeightAt } from "../world/roads";
import { movementBlocked, terrainTraversalAt } from "../world/terrainFeatures";
import type { Town } from "../world/town";

export type Pose = { x: number; y: number; heading: number };
type Node = Pose & { parent?: Node };
const directions = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

export function pathTo(end?: Node) {
  const steps: Pose[] = [];
  for (let n = end; n; n = n.parent) steps.push({ x: n.x, y: n.y, heading: n.heading });
  return steps.reverse();
}

/** Initial-state witnesses only. A missed heading, budget exhaustion or
 * a possible breach is inconclusive. Never clear a prop on speculation. */
export function scanAccess(t: Town, bladeWidthMul = 1, limit = 18000) {
  const { hash, solids } = contactIndex(t);
  // Ground attachments and late props use the same boxes as the contact hash.
  // Report candidates separately: bridge hardware and moorings may be intentional.
  const wetSolids = [];
  for (const r of solids) {
    if (r.cell) continue;
    const cell = firstCell(t.surface, r, SURFACE_ID.water);
    if (cell) wetSolids.push({ owner: r.prop?.assetId ?? r.building?.name, x: cell.x, y: cell.y });
  }
  const cars = new SpatialHash<VehicleBox>(4),
    parts = t.vehicles.flatMap(vehicleBoxes);
  for (const part of parts) {
    const b = boxBounds(part);
    cars.insert(b.x, b.y, b.w, b.d, part);
  }
  const nearby: SolidRef[] = [],
    vehicles: VehicleBox[] = [];
  const root: Node = { x: t.spawnX, y: t.spawnY, heading: t.spawnHeading };
  const d = createDozer(root.x, root.y, root.heading);
  d.bladeWidthMul = bladeWidthMul;
  d.bladeDown = true;
  const f = t.network.grade,
    inset = bladeClearance(d);
  const approaches = new Map<Building, Node>();
  const blocked: (Pose & { reason: string; from: Node })[] = [];
  const queue: Node[] = [];
  let street: Node | undefined,
    cash = 0;
  function probe(x: number, y: number, heading: number, from?: Node) {
    d.x = x;
    d.y = y;
    d.heading = heading;
    if (
      x < t.minX ||
      x > t.maxX ||
      y < t.minY ||
      y > t.maxY ||
      (f &&
        (x < f.ox + inset || x > f.ox + f.cols - 1 - inset || y < f.oy + inset || y > f.oy + f.rows - 1 - inset))
    )
      return "bounds";
    for (const p of terrainPins(d)) {
      const kind = terrainTraversalAt(t.features, p.x, p.y, t.surface);
      if (movementBlocked(kind, t.frozen)) return kind;
    }
    d.elev = f ? heightAt(f, x, y) : undefined;
    const z = d.elev ?? terrainHeightAt(t.terrain, x, y);
    if (parts.length)
      for (const part of cars.query(x - 1.1, y - 1.1, 2.2, 2.2, vehicles)) {
        if (
          part.z + part.h > z + 0.25 &&
          boxContact({ x, y, heading, z, w: DOZER.radius * 1.6, d: DOZER.radius * 1.6, h: 0.65 }, part)
        )
          return part.vehicle?.definitionId ?? "parked vehicle";
      }
    hash.query(x - inset, y - inset, 2 * inset, 2 * inset, nearby);
    for (const r of nearby) {
      if (r.prop?.broken || (f && beyondReach(d, r))) continue;
      const radius = r.prop && roundRadius(r.prop);
      if (
        radius
          ? Math.hypot(x - r.x - r.w / 2, y - r.y - r.d / 2) < radius + DOZER.radius
          : circleAabb(x, y, DOZER.radius, r.x, r.y, r.w, r.d).hit
      )
        return r.prop?.assetId ?? r.building?.name ?? r.kind;
    }
    if (!from) return;
    let points;
    for (const r of nearby) {
      const b = r.building;
      if (!b || !r.cell || approaches.has(b) || (f && beyondReach(d, r))) continue;
      points ??= bladePoints(d);
      if (points.some((p) => bladeTouches(r, p))) {
        approaches.set(b, { x, y, heading, parent: from });
        cash += availableBuildingValue(b);
      }
    }
  }
  const spawn = probe(root.x, root.y, root.heading);
  if (!spawn) queue.push(root);
  const stride = Math.ceil(t.maxX - t.minX) + 2;
  const seen = new Set<number>([0]);
  let cursor = 0;
  while (cursor < queue.length && cursor < limit) {
    const n = queue[cursor++]!;
    if (!street && roadSurfaceAt(t.network, n.x, n.y, 0, true).on) street = n;
    for (const [dx, dy] of directions) {
      const x = n.x + dx,
        y = n.y + dy,
        key = x - root.x + stride * (y - root.y);
      if (seen.has(key)) continue;
      const angle = Math.atan2(dy, dx);
      // Pivot in place or back up, whichever needs less track rotation.
      const turn = wrapAngle(angle - n.heading);
      const delta = Math.abs(turn) > Math.PI / 2 ? wrapAngle(turn + Math.PI) : turn;
      const heading = n.heading + delta;
      let reason: string | undefined;
      const steps = Math.ceil(Math.abs(delta) / 0.27);
      for (let i = 1; i <= steps && !reason; i++) reason = probe(n.x, n.y, n.heading + (delta * i) / steps, n);
      for (let i = 1; i <= 4 && !reason; i++) {
        const slope = f && scarp(f, n.x + (dx * (i - 1)) / 4, n.y + (dy * (i - 1)) / 4);
        reason =
          slope && slope.dx * dx + slope.dy * dy > 0
            ? "scarp"
            : probe(n.x + (dx * i) / 4, n.y + (dy * i) / 4, heading, n);
      }
      if (reason) {
        if (blocked.length < 2500)
          blocked.push({
            x: reason === "scarp" ? x : d.x,
            y: reason === "scarp" ? y : d.y,
            heading: reason === "scarp" ? heading : d.heading,
            reason,
            from: n,
          });
      } else {
        seen.add(key);
        queue.push({ x, y, heading, parent: n });
      }
    }
  }
  return {
    spawn,
    escaped: queue.some((n) => Math.hypot(n.x - root.x, n.y - root.y) >= 3),
    street,
    approaches,
    cash,
    blocked,
    queue,
    solids,
    wetSolids,
    parts,
    truncated: cursor < queue.length,
  };
}

export function assess(
  scan: ReturnType<typeof scanAccess>,
  targets: readonly Building[],
  goal = 0,
  required = targets.length,
  needsStreet = true,
) {
  const missing = targets.filter((b) => !scan.approaches.has(b));
  const count = targets.length - missing.length;
  const b = missing[0];
  const distance = (p: Pose) =>
    b ? Math.hypot(p.x - b.x - (b.w * b.cellSize) / 2, p.y - b.y - (b.d * b.cellSize) / 2) : 0;
  const near = scan.blocked.reduce<(typeof scan.blocked)[number] | undefined>(
    (best, p) => (!best || distance(p) < distance(best) ? p : best),
    undefined,
  );
  return {
    status: scan.spawn
      ? "spawn contact"
      : !scan.escaped || (needsStreet && !scan.street) || count < required || scan.cash < goal
        ? "inconclusive"
        : "approached",
    count,
    required,
    missing: missing.map((b) => b.name),
    cashPotential: scan.cash,
    escaped: scan.escaped,
    street: !!scan.street,
    spawn: scan.spawn,
    truncated: scan.truncated,
    frontier: near && { x: near.x, y: near.y, heading: near.heading, reason: near.reason },
  };
}
