import { distToSegment } from "../game/math";
import { hashSeed, mixSeed, Rng } from "../game/rng";
import type { Lot } from "../structure/types";
import { aridLandscape } from "./climate";
import { indexNetwork } from "./roads";
import type { Town } from "./town";

export const COMMUNITIES = ["subdivision", "suburb", "historic", "working", "estate", "rural", "lakeside", "mixed"] as const;
export const MAINTENANCE = ["immaculate", "ordinary", "weathered", "neglected", "renovating"] as const;
export type Community = typeof COMMUNITIES[number];
export type Maintenance = typeof MAINTENANCE[number];
export interface Block {
  community: Community;
  streetSeed: number;
  collection?: boolean;
  sale?: boolean;
}

function waterside(t: Town, x: number, y: number) {
  if (aridLandscape(t.climate)) return false;
  return t.features.some(f => {
    if (f.kind !== "pond" && f.kind !== "lake" && f.kind !== "river") return false;
    const pts = f.kind === "river" ? f.path : f.poly;
    return pts.some((p, i) => {
      if (!i && f.kind === "river") return false;
      const q = pts[(i + pts.length - 1) % pts.length]!;
      return distToSegment(x, y, p.x, p.y, q.x, q.y) < 18;
    });
  });
}

function character(t: Town, lot: Lot, x: number, y: number, seed: number): Community {
  const rng = new Rng(seed);
  if (waterside(t, x, y) && rng.chance(.58)) return "lakeside";
  if (lot.urbanBand === "rural" || lot.districtRole === "scattered") return "rural";
  if (lot.urbanBand === "estate") return "estate";
  if (lot.urbanBand === "service-industrial" || lot.districtRole === "commercial-corridor") return "working";
  if (lot.urbanBand?.startsWith("downtown") || lot.urbanBand === "borough-mixed" ||
      lot.districtRole?.startsWith("village")) return rng.pick(["historic", "historic", "mixed", "working", "suburb"] as const);
  if (lot.districtRole === "suburb-edge" && rng.chance(.37)) return "subdivision";
  return rng.pick(["suburb", "suburb", "suburb", "historic", "estate", "working", "subdivision", "mixed", "mixed"] as const);
}

/** Frontage segments are split at driveways. Group by actual curb position and
 * direction rather than a segment number or a rectangular grid with hard edges.
 * Choose well-separated anchor addresses first so a chain cannot swallow a town. */
export function communityMap(t: Town, lots: Lot[], override?: Community): Map<Lot, Block> {
  const { segmentById } = indexNetwork(t.network);
  const fronts = lots.map(lot => {
    const point = segmentById.get(lot.drivewayId)?.points[0];
    const x = point?.x ?? lot.arrivalX, y = point?.y ?? lot.arrivalY;
    const seed = mixSeed(t.seed ^ hashSeed(lot.id + "/street"));
    return { lot, x, y, seed };
  }).sort((a, b) => a.seed - b.seed);
  type Address = (typeof fronts)[number];
  const anchors: Address[] = [];
  for (const p of fronts) {
    if (!anchors.some(a => Math.hypot(a.x - p.x, a.y - p.y) < 34)) anchors.push(p);
  }
  const result = new Map<Lot, Block>();
  for (const a of anchors) {
    const community = override ?? character(t, a.lot, a.x, a.y, a.seed);
    const block = { community, streetSeed: a.seed };
    result.set(a.lot, block);
  }
  for (const p of fronts) {
    if (result.has(p.lot)) continue;
    let nearest = Infinity;
    for (const a of anchors) {
      const distance = Math.hypot(a.x - p.x, a.y - p.y) + 9 * Math.abs(Math.sin(a.lot.heading - p.lot.heading));
      if (distance < nearest) {
        nearest = distance;
        result.set(p.lot, result.get(a.lot)!);
      }
    }
  }
  // A few same-street pairs put out the bins together, or share a Saturday sale.
  for (const a of anchors) {
    const day = new Rng(a.seed ^ 0x734bc);
    if (!day.chance(.15)) continue;
    const block = result.get(a.lot)!;
    const b = fronts.find(p => p !== a && result.get(p.lot) === block &&
      Math.cos(p.lot.heading - a.lot.heading) > .94 && Math.hypot(a.x - p.x, a.y - p.y) < 19);
    if (!b) continue;
    const story = day.chance(.27) && t.look !== "winter" ? { sale: true } : { collection: true };
    for (const lot of [a.lot, b.lot]) result.set(lot, { ...block, ...story });
  }
  return result;
}

/** A renovated house can still have an old garden. Maintenance and land use
 * are independent draws with only modest age and household tendencies. */
export function propertyHistory(community: Community, seed: number, interest: string) {
  const rng = new Rng(mixSeed(seed ^ 0xa2da));
  const value = rng.next();
  const age = community === "subdivision" ? value < .88 ? "new" : "established" :
    community === "historic" ? value < .9 ? "mature" : "established" :
    community === "mixed" ? value < .28 ? "new" : value < .59 ? "established" : "mature" :
    value < .06 ? "new" : value < .58 ? "established" : "mature";
  const roll = rng.next();
  const maintenance: Maintenance = interest === "renovator" && roll < .79 ? "renovating" :
    interest === "neglected" && roll < .78 ? "neglected" :
    roll < .052 ? "renovating" : roll < .11 && age !== "new" ? "neglected" :
    roll < (age === "mature" ? .42 : .26) && age !== "new" ? "weathered" :
    roll > (interest === "manicured" || interest === "gardener" ? .48 : community === "estate" ? .61 : .8)
      ? "immaculate" : "ordinary";
  return { age, maintenance } as const;
}
