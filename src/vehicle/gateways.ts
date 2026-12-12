import { edgeExitNodes } from '../world/edgeRoads';
import { indexNetwork, type RoadNetwork } from '../world/roads';
import type { Town } from '../world/town';

export interface Gateway { x: number; y: number; inbound: string; outbound: string }

/** Look through public lane links only. A driveway or an immediate reversal
 * must never make an isolated street appear to have a through route. */
export function publicReach(network: RoadNetwork, start: string): Set<string> {
  const { laneById, segmentById } = indexNetwork(network);
  const seen = new Set([start]);
  for (const id of seen) {
    const lane = laneById.get(id)!;
    for (const nextId of lane.next) {
      if (seen.has(nextId)) continue;
      const next = laneById.get(nextId);
      if (!next || next.segmentId === lane.segmentId) continue;
      const road = segmentById.get(next.segmentId);
      if (road && road.roadClass !== 'driveway') seen.add(nextId);
    }
  }
  return seen;
}

/** Discover actual continuations after lot access has split the street grid.
 * An authored terminal can have a private drive attached to it, but never
 * two public approaches. Nothing here extends roads or edits terrain. */
export function trafficGateways(town: Pick<Town, 'network' | 'minX' | 'minY' | 'maxX' | 'maxY'>): Gateway[] {
  const { network } = town;
  const idx = indexNetwork(network);
  const candidates: Gateway[] = [];
  const nodes = new Set(edgeExitNodes(network, town));
  for (const n of network.nodes) if (n.gateway) nodes.add(n);
  for (const n of nodes) {
    const roads = n.segmentIds.map(id => idx.segmentById.get(id)).filter(s => s && s.roadClass !== 'driveway');
    const seg = roads[0];
    if (roads.length !== 1 || !seg || seg.roadClass === 'ramp') continue;
    let inbound = '', outbound = '';
    for (const id of seg.laneIds) {
      const lane = idx.laneById.get(id);
      if (!lane) continue;
      if ((seg.endId === n.id) === (lane.dir === 1)) outbound = id;
      else inbound = id;
    }
    if (inbound && outbound) candidates.push({ x: n.x, y: n.y, inbound, outbound });
  }
  // Keep a lone procedural entrance for police dispatch, as on older maps.
  if (candidates.length === 1 && !network.nodes.some(n => n.gateway)) return candidates;
  return candidates.filter(entry => {
    const reach = publicReach(network, entry.inbound);
    return candidates.some(exit => exit !== entry && reach.has(exit.outbound));
  });
}
