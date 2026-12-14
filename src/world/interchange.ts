import { ISO_H, ISO_Z } from '../game/constants';
import type { TrafficAgent } from '../vehicle/types';
import { screenToWorld } from './iso';
import { heightAt } from './elevation';
import { indexNetwork, missingSpan, projectPointToPolyline, type RoadNetwork, type RoadSegment } from './roads';

import { FreewayDrive, trackLimit, type DriveStep, type Opening, type Pier } from './freewayDrive';
export type { Pier } from './freewayDrive';

interface Driver {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  elev?: number;
  deckId?: string;
  layer?: number;
  gradePitch?: number;
  traffic?: TrafficAgent;
}

type Hit = ReturnType<typeof projectPointToPolyline>;
interface DeckPick {
  x: number;
  y: number;
  z: number;
  road: string;
  normal: { x: number; y: number; z: number; slope: number };
}
export interface Interchange {
  pick(sx: number, sy: number, layer?: number): DeckPick | undefined;
  piers: Pier[];
  drive: FreewayDrive;
  /** Advance once per physics step. Returns the landing speed, if any. */
  step(step: DriveStep): number;
  ride(body: Driver, spawnSegment?: string): boolean;
  obscures(body: Pick<Driver, 'x' | 'y' | 'elev' | 'layer'>): boolean;
}

function oppose(d: Driver, nx: number, ny: number, depth: number) {
  d.x += nx * depth;
  d.y += ny * depth;
  const into = Math.min(0, d.vx * nx + d.vy * ny);
  d.vx -= nx * into;
  d.vy -= ny * into;
}

function rail(d: Driver, s: RoadSegment, h: Hit) {
  const limit = 'bladeDown' in d ? trackLimit(s, h, d) : s.width / 2 - 0.49;
  if (h.dist > limit) oppose(d, (h.x - d.x) / h.dist, (h.y - d.y) / h.dist, h.dist - limit);
}

/** Topology chooses the deck. A footprint hit by itself would teleport a
 * vehicle up to an overpass, or drop it through the return on its way down. */
export function buildInterchange(
  network: RoadNetwork,
  decks: RoadSegment[],
  piers: Pier[],
  openings: Opening[],
): Interchange {
  const drive = new FreewayDrive(network, decks, piers, openings);
  const index = indexNetwork(network),
    field = network.grade!;
  const nearby: RoadSegment[] = [];
  const bounds = decks.flatMap((s) => s.points);
  const x0 = Math.min(...bounds.map((p) => p.x)) - 6,
    x1 = Math.max(...bounds.map((p) => p.x)) + 6;
  const y0 = Math.min(...bounds.map((p) => p.y)) - 6,
    y1 = Math.max(...bounds.map((p) => p.y)) + 6;
  const contains = (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1;
  const entries = new Set(
    decks
      .flatMap((s) => [s.startId, s.endId])
      .filter((id) => index.nodeById.get(id)!.segmentIds.some((other) => !index.segmentById.get(other)!.layer)),
  );
  function ride(d: Driver, spawnSegment?: string, step?: DriveStep) {
    if ('fall' in d && d.fall) return true;
    if (!contains(d.x, d.y)) return false;
    const previous = d.deckId && index.segmentById.get(d.deckId);
    const base = heightAt(field, d.x, d.y);
    const agent = d.traffic;
    const lane = agent?.lanes[agent.path[agent.pathIndex]?.lane ?? 0];
    const target = lane && index.laneById.get(lane)?.segmentId;
    if (!previous && !spawnSegment) {
      for (const p of piers) {
        if (p.age !== undefined) continue;
        const dx = d.x - p.x,
          dy = d.y - p.y;
        if (Math.abs(dx) > 1.1 || Math.abs(dy) > 1.1) continue;
        const distance = Math.hypot(dx, dy),
          limit = p.width > 5 ? 1.04 : 0.91;
        if (distance < limit) oppose(d, distance ? dx / distance : 1, distance ? dy / distance : 0, limit - distance);
      }
    }
    index.hash.query(d.x - 1, d.y - 1, 2, 2, nearby);
    let best: { s: RoadSegment; h: Hit } | undefined,
      cost = Infinity;
    const height = previous ? d.elev! : base;
    for (const s of nearby) {
      if (s.supportLost || (spawnSegment && s.id !== spawnSegment)) continue;
      if (
        previous &&
        previous !== s &&
        previous.startId !== s.startId &&
        previous.startId !== s.endId &&
        previous.endId !== s.startId &&
        previous.endId !== s.endId
      )
        continue;
      if (!previous && s.layer && !spawnSegment && !entries.has(s.startId) && !entries.has(s.endId)) continue;
      const h = projectPointToPolyline(s.points, d.x, d.y);
      if (h.dist > s.width / 2 + 0.25 && s !== previous) continue;
      if (missingSpan(s, h.index)) {
        // Stay on this route until contact is lost. Never transfer to an
        // unrelated road occupying the same x/y at another elevation.
        if (s === previous) {
          if (step) {
            drive.launch(step.d, s);
            return true;
          }
          if ('bladeDown' in d) return true;
          d.deckId = undefined;
          return false;
        }
        continue;
      }
      const dz = Math.abs((s.layer ? h.elev : base) - height);
      if (!spawnSegment && previous !== s && dz > (previous ? 0.56 : 0.36)) continue;
      // A lane alongside a ramp can be nearer to its centre than to the
      // freeway centre. Prefer alignment within the usable carriageway.
      const overrun = (d.x - h.x) * Math.cos(h.heading) + (d.y - h.y) * Math.sin(h.heading);
      // Once the tracks have passed a flush portal, the cross street owns
      // them. A radial end cap here traps a machine following the tangent.
      if (
        !spawnSegment &&
        s.layer &&
        ((h.t === 1 && overrun > 0.04 && entries.has(s.endId)) ||
          (h.t === 0 && overrun < -0.04 && entries.has(s.startId)))
      )
        continue;
      const beyond = Math.abs(overrun);
      const score =
        h.dist * 0.12 +
        Math.max(0, h.dist - s.width * 0.33) +
        beyond +
        (1 - Math.abs(Math.cos(h.heading - d.heading))) * 9 -
        (s === previous ? 0.09 : 0) -
        (s.id === target ? 0.65 : 0);
      if (score < cost) {
        cost = score;
        best = { s, h };
      }
    }
    if (!best?.s.layer) {
      if (previous) {
        d.deckId = undefined;
        d.layer = 0;
        d.gradePitch = 0;
      }
      return false;
    }
    const { s, h } = best;

    const a = s.points[h.index],
      b = s.points[h.index + 1];
    d.deckId = s.id;
    d.layer = s.layer;
    d.elev = h.elev;
    if (step) {
      drive.guide(step, s, h);
      if (step.d.fall) return true;
    }
    rail(d, s, h);
    d.gradePitch = ((b.elev - a.elev) / Math.hypot(b.x - a.x, b.y - a.y)) * Math.cos(d.heading - h.heading);
    return true;
  }

  // Shift deck samples back along the isometric view ray. The locator
  // should follow the projected parapet, not the road directly overhead.
  const slope = ISO_Z / (2 * ISO_H);
  const projected = decks.map((s) => ({
    s,
    points: s.points.map((p) => ({ x: p.x - p.elev * slope, y: p.y - p.elev * slope, elev: p.elev })),
  }));
  return {
    ride,
    drive,
    step(step) {
      const { d } = step;
      if (drive.closures || contains(d.x, d.y)) drive.supports(step);
      if (d.fall) return drive.advance(step);
      if (!ride(d, undefined, step)) d.elev = heightAt(field, d.x, d.y);
      return 0;
    },
    piers,
    pick(sx, sy, layer) {
      const base = screenToWorld(sx, sy);
      let top: DeckPick | undefined;
      for (const { s, points } of projected) {
        if (s.supportLost || (layer !== undefined && s.layer !== layer)) continue;
        let h = projectPointToPolyline(points, base.x, base.y);
        if (h.dist > s.width / 2 + 0.9) continue;
        // The projected centreline gives an exact seed on the centre and
        // a close bound on either shoulder. Refine the oblique ray there.
        for (let i = 0; i < 7; i++) {
          const p = screenToWorld(sx, sy, h.elev);
          h = projectPointToPolyline(s.points, p.x, p.y);
        }
        if (h.dist > s.width / 2 + 0.12 || (top && top.z >= h.elev) || missingSpan(s, h.index)) continue;
        const a = s.points[h.index],
          b = s.points[h.index + 1];
        const rise = (b.elev - a.elev) / Math.hypot(b.x - a.x, b.y - a.y),
          z = 1 / Math.hypot(1, rise);
        top = {
          ...screenToWorld(sx, sy, h.elev),
          z: h.elev,
          road: s.id,
          normal: {
            x: -Math.cos(h.heading) * rise * z,
            y: -Math.sin(h.heading) * rise * z,
            z,
            slope: Math.abs(rise),
          },
        };
      }
      return top;
    },
    obscures(d) {
      if (!contains(d.x, d.y)) return false;
      const z = d.elev ?? heightAt(field, d.x, d.y),
        shift = (z + 0.55) * slope;
      return projected.some(({ s, points }) => {
        if (s.layer <= (d.layer ?? 0)) return false;
        const h = projectPointToPolyline(points, d.x - shift, d.y - shift);
        return h.elev - z > 0.9 && h.dist < s.width / 2 + 0.62 && !missingSpan(s, h.index);
      });
    },
  };
}
