import {
  RoadBuilder,
  polylineLength,
  projectPointToPolyline,
  type RoadNode,
  type RoadPoint,
  type RoadSegment,
} from '../roads';
import { heightAt } from '../elevation';
import type { Town } from '../town';
import { buildInterchange, type Pier } from '../interchange';
import { rampMouth } from '../../render/streetSurface';
import { harborDecks } from '../../render/harborDecks';

type XY = [number, number];

// Cubic chain with a common tangent through the return. Rise is a function
// of travelled distance so the short inside of a bend doesn't get a steeper hill.
function ribbon(a: RoadNode, b: RoadNode, controls: XY[], crown = 0) {
  const knots: XY[] = [[a.x, a.y], ...controls, [b.x, b.y]];
  const points: RoadPoint[] = [{ x: a.x, y: a.y, elev: a.elev }];
  for (let i = 0; i < knots.length - 1; i += 3) {
    const [p, q, r, s] = knots.slice(i, i + 4);
    const n = Math.ceil(
      1.3 *
        (Math.hypot(q[0] - p[0], q[1] - p[1]) +
          Math.hypot(r[0] - q[0], r[1] - q[1]) +
          Math.hypot(s[0] - r[0], s[1] - r[1])),
    );
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        u = 1 - t;
      const at = (k: number) => u ** 3 * p[k] + 3 * u * u * t * q[k] + 3 * u * t * t * r[k] + t ** 3 * s[k];
      points.push({ x: at(0), y: at(1), elev: 0 });
    }
  }
  const length = polylineLength(points);
  let distance = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i],
      prev = points[i - 1];
    distance += Math.hypot(p.x - prev.x, p.y - prev.y);
    const t = distance / length;
    p.elev = a.elev + (b.elev - a.elev) * t + crown * Math.sin(Math.PI * t);
  }
  return points;
}

export function reattach(s: RoadSegment, old: RoadNode, next: RoadNode) {
  old.segmentIds = old.segmentIds.filter((id) => id !== s.id);
  next.segmentIds.push(s.id);
  if (s.startId === old.id) s.startId = next.id;
  else s.endId = next.id;
}

/** Grade the interchange after the basin. Keep driveway, route and lot IDs
 * stable. The two spines never share a node at their plan-view crossing. */
export function harborInterchange(town: Town) {
  const source = town.network;
  const b = new RoadBuilder('harbor-');
  b.nodes.push(...source.nodes);
  b.segments.push(...source.segments);
  b.lanes.push(...source.lanes);
  b.accesses.push(...source.accesses);
  const at = (x: number, y: number) => b.nodes.find((n) => n.x === x && n.y === y)!;
  const west = at(16, 198),
    split = at(27, 198),
    east = at(61, 198),
    cross = at(44, 198);
  const high = b.node(44, 198, 5.28);
  split.elev = 3.95;
  east.elev = 3.96;
  const nodes = new Map(b.nodes.map((n) => [n.id, n]));
  for (const s of b.segments) {
    const a = nodes.get(s.startId)!,
      end = nodes.get(s.endId)!;
    if (s.roadClass === 'highway' && a.y === 198 && end.y === 198 && a.x >= 16 && end.x <= 77) {
      if (a === cross || end === cross) reattach(s, cross, high);
      const start = nodes.get(s.startId)!,
        finish = nodes.get(s.endId)!;
      s.layer = 1;
      if (start === west || finish.x === 77) s.roadClass = 'ramp';
      s.points = ribbon(
        start,
        finish,
        [
          [start.x + (finish.x - start.x) / 3, 198],
          [finish.x - (finish.x - start.x) / 3, 198],
        ],
        s.roadClass === 'ramp' ? 0.085 : 0,
      );
    } else if (s.roadClass === 'ramp') {
      // Offset the diverge and merge throats. The south-west exit starts
      // before the viaduct to leave space above it for the express ramp.
      const south = end.y > 198,
        left = a.x < 44;
      if (left && south) reattach(s, a, west);
      const controls: XY[] = left
        ? south
          ? [
              [30, 204.8],
              [37.5, 203.6],
            ]
          : [
              [37, 193],
              [39.8, 191],
            ]
        : south
          ? [
              [52, 201.7],
              [48.8, 204],
            ]
          : [
              [50, 193.4],
              [48, 190],
            ];
      s.layer = 1;
      s.points = ribbon(nodes.get(s.startId)!, end, controls, left && south ? 1.24 : 0.52);
    }
  }
  const north = at(44, 168);
  const express = b.segment(
    split,
    north,
    ribbon(
      split,
      north,
      [
        [42, 202.3],
        [48.5, 218.4],
        [57.8, 218.4],
        [63.6, 218.4],
        [67, 214.1],
        [67, 209.7],
        [67, 201.3],
        [56, 198.5],
        [51.7, 189.2],
        [48.9, 183.15],
        [48.6, 174.5],
      ],
      4.75,
    ),
    { roadClass: 'ramp', layer: 2, width: 3.6 },
  );
  const network = { ...source, ...b.finish({ normalize: false, groundMeshOnly: true }) };
  const decks = network.segments.filter((s) => s.layer > 0);
  const piers: Pier[] = [];
  for (const s of decks) {
    let last = -Infinity;
    const main = s.width > 5;
    for (let i = 1; i < s.points.length - 1; i++) {
      const p = s.points[i],
        prev = s.points[i - 1],
        base = heightAt(town.terrain, p.x, p.y);
      if (p.elev - base < 1.43 || i - last < (main ? 10 : 14)) continue;
      if (
        Math.abs(p.x - 44) < 5.15 ||
        decks.some((o) => o !== s && projectPointToPolyline(o.points, p.x, p.y).dist < o.width / 2 + 1.25)
      )
        continue;
      if (piers.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 5.6)) continue;
      const heading = Math.atan2(p.y - prev.y, p.x - prev.x);
      // Cut on real cross-sections so a broken face meets the surviving concrete exactly.
      let first = i,
        end = i;
      while (first > 1 && Math.hypot(s.points[first].x - p.x, s.points[first].y - p.y) < 2.55) first--;
      while (end < s.points.length - 2 && Math.hypot(s.points[end].x - p.x, s.points[end].y - p.y) < 2.55) end++;
      piers.push({
        x: p.x,
        y: p.y,
        base,
        top: p.elev - 0.5,
        width: s.width,
        heading,
        segmentId: s.id,
        first,
        end,
        wear: 0,
      });
      last = i;
    }
  }
  town.network = network;
  const openings = decks.flatMap((s) => {
    const gap = s.width < 5 && rampMouth(s, true, { x: 1, y: 0 }, 3.72);
    return gap ? [{ side: gap.side, lo: gap.lo + s.points[0].x, hi: gap.hi + s.points[0].x }] : [];
  });
  network.interchange = buildInterchange(network, decks, piers, openings);
  town.placeDecor = harborDecks(town, decks, express, piers);
}
