import { harborDecks, harborShadows } from '../../render/harborDecks';
import { paintStreetSurface } from '../../render/streetSurface';
import { heightAt } from '../elevation';
import { buildInterchange, type Pier } from '../interchange';
import { RoadBuilder } from '../roads';
import type { Town } from '../town';
import { reattach } from './harborInterchange';

/** Raise two uninterrupted blocks, retaining lane IDs and every ground
 * connection on the transverse street. A new driveway vetoes the upgrade. */
export function viaduct(t: Town, x: number, y: number, block: number, rise: number, axis: 'x' | 'y' = 'x') {
  const other = axis === 'x' ? 'y' : 'x', at = axis === 'x' ? y : x;
  const net = t.network;
  const cross = net.nodes.find((n) => n.x === x && n.y === y);
  if (!cross || net.hasDecks || t.roadBridges?.length || t.placeDecor) return;
  const decks = net.segments.filter((s) => {
    const a = s.points[0],
      b = s.points.at(-1)!;
    return a[other] === at && b[other] === at && b[axis] - a[axis] === block && (s.startId === cross.id || s.endId === cross.id);
  });
  if (decks.length !== 2 || decks.some((s) => net.accesses.some((a) => a.segmentId === s.id))) return;
  const builder = new RoadBuilder('viaduct-');
  builder.nodes.push(...net.nodes);
  builder.segments.push(...net.segments);
  builder.accesses.push(...net.accesses);
  builder.lanes.push(...net.lanes);
  const high = builder.node(
    x,
    y,
    Math.min(...decks.map((s) => Math.min(s.points[0].elev, s.points.at(-1)!.elev))) + rise,
  );
  const piers: Pier[] = [];
  for (const s of decks) {
    const west = s.endId === cross.id;
    const origin = s.points[0][axis];
    const foot = west ? s.points[0] : s.points.at(-1)!;
    reattach(s, cross, high);
    s.layer = 1;
    s.roadClass = 'ramp';
    s.portals = west ? [2.5, 0] : [0, 2.5];
    // Half-unit stations coincide with the rail panels and the fracture cuts.
    s.points = Array.from({ length: block * 2 + 1 }, (_, i) => {
      const u = Math.max(0, ((west ? i / 2 : block - i / 2) - 2.5) / (block - 2.5));
      return { x: axis === 'x' ? origin + i / 2 : x, y: axis === 'x' ? y : origin + i / 2, elev: foot.elev + (high.elev - foot.elev) * u * u * (3 - 2 * u) };
    });
    for (const offset of [6, 14]) {
      const i = west ? (block - offset) * 2 : offset * 2;
      const p = s.points[i],
        base = heightAt(t.terrain, p.x, p.y);
      if (p.elev - base < 1.4) continue;
      piers.push({
        x: p.x,
        y: p.y,
        base,
        top: p.elev - 0.5,
        width: s.width,
        heading: axis === 'x' ? 0 : Math.PI/2,
        segmentId: s.id,
        first: i - 5,
        end: i + 5,
        wear: 0,
      });
    }
  }
  const network = (t.network = { ...net, ...builder.finish({ normalize: false, groundMeshOnly: true }) });
  network.interchange = buildInterchange(network, decks, piers, []);
  t.placeDecor = harborDecks(t, decks, undefined, piers);
  t.streetPaint = (g, town) => paintStreetSurface(g, town.network);
  t.deckShadows = harborShadows;
}
