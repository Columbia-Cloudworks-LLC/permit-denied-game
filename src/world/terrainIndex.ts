import { clamp } from '../game/math';
import { SpatialHash } from '../sim/spatial';
import { pointOnRoad, type RoadNetwork, type RoadPoint } from './roads';

// Match projectPointToPolyline's projection, including its duplicate-point
// rule. Terrain needs only distance, never heading, elevation or arc length.
export function terrainEdge(a: RoadPoint, b: RoadPoint) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1e-6;
  return { x: a.x, y: a.y, dx, dy, square: length * length };
}

export function edgeDistance(edge: ReturnType<typeof terrainEdge>, x: number, y: number) {
  const u = clamp(((x - edge.x) * edge.dx + (y - edge.y) * edge.dy) / edge.square, 0, 1);
  return Math.hypot(x - (edge.x + edge.dx * u), y - (edge.y + edge.dy * u));
}

// Build once per terrain pass. A cell touches an intact road iff it is
// within the shoulder of any individual edge. A cut instead depends on the
// nearest edge of the entire segment, including ties. Keep the live query
// for that case. Never retain geometry across network edits or collapses.
export function roadCoverage(network: RoadNetwork) {
  if (network.segments.some(s => s.cuts?.length)) return (x: number, y: number) => pointOnRoad(network, x, y);
  type Edge = ReturnType<typeof terrainEdge> & { radius: number };
  const index = new SpatialHash<Edge>(4);
  for (const s of network.segments) {
    if (s.supportLost) continue;
    const radius = s.width * .5 + s.shoulder;
    // Round bounds outward so the exact test decides boundary contacts.
    const pad = radius + 1e-6;
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1]!, b = s.points[i]!;
      const edge = { ...terrainEdge(a, b), radius };
      index.insert(Math.min(a.x, b.x) - pad, Math.min(a.y, b.y) - pad,
        Math.abs(edge.dx) + 2 * pad, Math.abs(edge.dy) + 2 * pad, edge);
    }
  }
  const nearby: Edge[] = [];
  return (x: number, y: number) => {
    for (const edge of index.query(x, y, 0, 0, nearby)) {
      if (edgeDistance(edge, x, y) <= edge.radius) return true;
    }
    return false;
  };
}

type Box = { x: number; y: number; w: number; d: number };

// Store the real bounds, since the exclusion margin varies with each
// forest sample and is different again for water and crops.
function footprintIndex<T extends Box>(boxes: readonly T[], scale: (box: T) => number = () => 1) {
  const index = new SpatialHash<Box>(8);
  for (const b of boxes) {
    const factor = scale(b);
    const box = { x: b.x, y: b.y, w: b.w * factor, d: b.d * factor };
    index.insert(box.x, box.y, box.w, box.d, box);
  }
  const nearby: Box[] = [];
  return (x: number, y: number, margin: number) => {
    const reach = margin + 1e-6;
    for (const b of index.query(x - reach, y - reach, 2 * reach, 2 * reach, nearby)) {
      if (x >= b.x - margin && x <= b.x + b.w + margin &&
          y >= b.y - margin && y <= b.y + b.d + margin) return true;
    }
    return false;
  };
}

// The rural generator finishes the network and parcels before painting
// starts. Share one snapshot through those passes only.
export function terrainIndex(network: RoadNetwork, lots: readonly Box[], buildings: readonly (Box & { cellSize: number })[]) {
  return {
    onRoad: roadCoverage(network),
    onLot: footprintIndex(lots),
    onBuilding: footprintIndex(buildings, b => b.cellSize),
  };
}

export type TerrainIndex = ReturnType<typeof terrainIndex>;
