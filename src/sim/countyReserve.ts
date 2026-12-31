import { range, type Point, type Station } from '../game/worksSites';
import { vehicleDefinition } from '../vehicle/definitions';
import { createVehicle } from '../vehicle/runtime';
import { sightBlocked, lanePoints, newAgent } from '../vehicle/traffic';
import { heightAt } from '../world/elevation';
import { terrainTraversalAt } from '../world/terrainFeatures';
import { roadSurfaceAt } from '../world/roads';
import type { Town } from '../world/town';
import type { VehicleState } from '../vehicle/types';

/** Park a visible reserve on an open shoulder before the drop. Don't clear
 * a lot or materialize a truck in the player's path in response to an order.
 * If no safe berth fits, an ordinary patrol can take the call later. */
export function reserve(town: Town, sites: Station[], tier: number) {
  const streets = town.traffic;
  if (!streets) return;
  const start = { x: town.spawnX, y: town.spawnY };
  const id = [
    'panel-van',
    'pickup',
    'dot-dump-truck',
    'state-interceptor',
    'tactical-van',
    'tactical-van',
    'guard-troop-truck',
  ][tier - 1];
  const def = vehicleDefinition(id);
  const scale = tier === 6 ? 1.14 : 1;
  const pad = (Math.hypot(def.length, def.width) * scale) / 2 + 0.35;
  const free = (q: Point) => {
    if (
      terrainTraversalAt(town.features, q.x, q.y, town.surface) !== 'open' ||
      q.x < town.minX + pad ||
      q.x > town.maxX - pad ||
      q.y < town.minY + pad ||
      q.y > town.maxY - pad
    )
      return false;
    if (sites.some((s) => range(s, q) < 7 + pad || range(s.plow, q) < 4 + pad)) return false;
    if (town.vehicles.some((v) => range(v, q) < pad + (vehicleDefinition(v.definitionId).length * v.scale) / 2 + 0.7))
      return false;
    if (
      town.props.some(
        (p) => !p.broken && q.x > p.x - pad && q.x < p.x + p.w + pad && q.y > p.y - pad && q.y < p.y + p.d + pad
      )
    )
      return false;
    return !town.buildings.some(
      (b) =>
        q.x > b.x - pad && q.x < b.x + b.w * b.cellSize + pad && q.y > b.y - pad && q.y < b.y + b.d * b.cellSize + pad
    );
  };
  const candidates = streets.samples.filter((p) => {
    const r = range(p, start);
    return r >= 11 && r < 34;
  });
  candidates.sort((a, b) => Math.abs(15 - range(a, start)) - Math.abs(15 - range(b, start)));
  const visited = new Set<string>();
  for (const p of candidates) {
    const tile = Math.floor(p.x / 3) + '/' + Math.floor(p.y / 3);
    if (visited.has(tile)) continue;
    visited.add(tile);
    const points = lanePoints(town.network, p.lane);
    const i = points.findIndex((l) => l.x === p.x && l.y === p.y);
    if (i < 0 || points.length < 2) continue;
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)];
    let h = Math.atan2(b.y - a.y, b.x - a.x);
    if ((p.x - start.x) * Math.cos(h) + (p.y - start.y) * Math.sin(h) > 0) h += Math.PI;
    for (const side of [-2.8, 2.8, -1.45, 1.45]) {
      const q = { x: p.x - Math.sin(h) * side, y: p.y + Math.cos(h) * side };
      if (range(q, start) < 10 || !free(q) || sightBlocked(town, q.x, q.y, start.x, start.y)) continue;
      const road = roadSurfaceAt(town.network, p.x, p.y, 0);
      if (!road.on) continue;
      const elev = town.network.grade ? heightAt(town.network.grade, q.x, q.y) : road.elev;
      const base = town.network.grade ? heightAt(town.network.grade, start.x, start.y) : 0;
      if (Math.abs(elev - base) > 1.2) continue;
      const truck = createVehicle(id, q.x, q.y, h);
      truck.elev = elev;
      truck.scale = scale;
      truck.parkingBrake = true;
      town.vehicles.push(truck);
      return { truck, lane: p.lane };
    }
  }
}

export function callReserve(v: VehicleState, lane: string, tier: number) {
  v.traffic = newAgent('police', lane, 9);
  v.traffic.mode = 'ram';
  v.autonomous = true;
  v.parkingBrake = false;
  v.sleeping = false;
  v.routeStatus = 'driving';
  v.wreckAfterHits = [2, 3, 4, 4, 6, 7, 9][tier - 1];
  v.hits = 0;
}
