import { DEBRIS, DOZER } from '../game/constants';
import { scarp } from '../sim/worldSim';
import { traversalAt } from '../world/terrain';
import { centre, indexAt, key, tilePoint, TILE, type MapFile, type Point } from './document';
import { cellsUnder } from './layout';
import type { Scene } from './compile';

export interface Issue {
  text: string;
  at?: Point;
  reach?: boolean;
}
export function checkMap(doc: MapFile, scene: Scene) {
  const { town, layout, total, buildings, missing } = scene;
  const issues: Issue[] = [];
  const cells = town.buildings.reduce((n, b) => n + b.cells.length, 0);
  // Estimate peak load, reserving active slots for the dozer and authored hazards.
  const bodies =
    1 +
    town.vehicles.length +
    town.props.length +
    town.rubble.length +
    Object.values(doc.pins).filter((p) => p.kind === 'hazard').length;
  const load = Math.max(cells / 6000, bodies / DEBRIS.activeCap, town.props.length / (doc.size * doc.size * 0.25));
  const spawn = Object.values(doc.pins).find((p) => p.kind === 'spawn')!;
  if (doc.rules.cash > total) issues.push({ text: 'Cash target exceeds the $' + total + ' available.' });
  if (doc.rules.mode === 'challenge' && !doc.rules.cash && !Object.values(doc.pins).some((p) => p.kind === 'demolish'))
    issues.push({ text: 'Add a cash goal or a demolition pin to win.' });
  const n = doc.size * TILE;
  const solid = new Uint8Array(n * n);
  for (const [id, o] of Object.entries(layout.objects)) {
    const at = centre(o);
    if (missing.has(id)) issues.push({ text: 'Missing asset ' + o.assetId, at });
    if (!buildings.has(id)) continue;
    const heights = cellsUnder(o).map((k) => layout.tiles[k]?.height ?? 0);
    if (Math.max(...heights) - Math.min(...heights) > 1)
      issues.push({ text: 'Steep ground under ' + buildings.get(id)!.name, at });
    if (cellsUnder(o).some((k) => layout.tiles[k]?.cover === 'water'))
      issues.push({ text: 'Water under ' + buildings.get(id)!.name, at });
    const r = DOZER.radius;
    for (let j = Math.max(0, Math.floor(o.y - r)); j < Math.min(n, o.y + o.d + r); j++)
      for (let i = Math.max(0, Math.floor(o.x - r)); i < Math.min(n, o.x + o.w + r); i++) solid[j * n + i] = 1;
  }
  const free = (x: number, y: number) =>
    x >= 1 &&
    y >= 1 &&
    x < n - 1 &&
    y < n - 1 &&
    !solid[y * n + x] &&
    (town.frozen || traversalAt(town.surface, x, y) !== 'water') &&
    !scarp(town.network.grade!, x, y);
  const sx = Math.round(spawn.x),
    sy = Math.round(spawn.y);
  const queue: number[] = [];
  if (
    !free(sx, sy) ||
    Object.values(layout.objects).some(
      (o) => spawn.x > o.x - 0.92 && spawn.x < o.x + o.w + 0.92 && spawn.y > o.y - 0.92 && spawn.y < o.y + o.d + 0.92,
    )
  )
    issues.push({ text: 'Move the dozer onto clear, drivable ground.', at: spawn });
  else queue.push(sy * n + sx);
  const reached = new Set<number>(queue);
  for (let i = 0; i < queue.length; i++) {
    const pos = queue[i];
    for (const k of [pos - 1, pos + 1, pos + n, pos - n]) {
      if (reached.has(k) || !free(k % n, Math.floor(k / n))) continue;
      reached.add(k);
      queue.push(k);
    }
  }
  for (const p of Object.values(doc.pins)) {
    const o = layout.objects[p.target ?? ''];
    if ((p.target && !o) || (['protect', 'demolish'].includes(p.kind) && !buildings.has(p.target ?? ''))) {
      issues.push({ text: 'Attach this pin to a building.', at: p });
    } else if (p.kind === 'demolish' && o) {
      // A blade needs an approach to the outside, never a route through an intact wall.
      let near = false;
      for (let y = Math.floor(o.y - 2); y <= o.y + o.d + 2 && !near; y++)
        for (let x = Math.floor(o.x - 2); x <= o.x + o.w + 2; x++) {
          if (x < 0 || x >= n || y < 0 || y >= n) continue;
          if (reached.has(y * n + x)) {
            near = true;
            break;
          }
        }
      if (!near) issues.push({ text: 'No route to ' + buildings.get(p.target!)!.name, at: centre(o), reach: true });
    }
    if (p.kind === 'hazard' && !layout.tiles[indexAt(p)]?.road && Math.min(p.x, p.y, n - p.x, n - p.y) > TILE)
      issues.push({ text: 'Move this hazard to a street or map edge.', at: p });
  }
  const blocks = new Set<string>();
  for (const k of reached) blocks.add(key(Math.floor((k % n) / TILE), Math.floor(Math.floor(k / n) / TILE)));
  const reachable = [...blocks].map(tilePoint);
  return { issues, cells, bodies, load, reachable };
}
