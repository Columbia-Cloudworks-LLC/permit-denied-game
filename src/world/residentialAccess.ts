import { pointInPoly } from "../game/math";
import { Rng } from "../game/rng";
import { vehicleDefinition } from "../vehicle/definitions";
import type { Building, Lot } from "../structure/types";
import { aridLandscape } from "./climate";
import { drivewayPatch } from "./dressing";
import type { Space, Frame } from "./neighborhoods";
import { centered, landings, overlaps, type Point, type Rect } from "./parcelSpace";
import { indexNetwork, meshQuadPolygon } from "./roads";
import type { Town } from "./town";

export interface ResidentialAccess {
  material: "concrete" | "asphalt" | "gravel" | "earth" | "brick";
  paths: Point[][];
  pathWidth: number;
  stoops: Rect[];
  timber: boolean;
  apron?: Rect;
  oil?: Point;
  tires?: { offset: number; halfTrack: number };
}

function pavement(town: Town, lot: Lot, roll: number): ResidentialAccess["material"] {
  const { community, maintenance } = lot.household!;
  if (community === "estate" && roll < .55) return "brick";
  if (aridLandscape(town.climate)) return roll < .22 ? "earth" : roll < .88 ? "gravel" : "concrete";
  if (maintenance === "renovating") return roll < .35 ? "asphalt" : "concrete";
  if (community === "rural") return roll < .32 ? "earth" : roll < .82 ? "gravel" : "concrete";
  if (community === "lakeside" && roll < .55) return "gravel";
  if (community === "historic" && roll < .29) return "brick";
  return roll < (community === "subdivision" ? .14 : community === "working" ? .74 : .46) ? "asphalt" : "concrete";
}

/** One square-capped corridor per orthogonal leg. Use the same boxes for
 * validation, reservation and paving so no gap can open up at a turn. */
export function walkRects(path: Point[], width: number): Rect[] {
  return path.slice(1).map((q, i) => {
    const p = path[i];
    return centered((p.x + q.x) / 2, (p.y + q.y) / 2, Math.abs(p.x - q.x) + width, Math.abs(p.y - q.y) + width);
  });
}

function connect(start: Point, end: Point, b: Building, width: number, fits: (r: Rect) => boolean) {
  const left = b.x - .5, right = b.x + b.w * b.cellSize + .5;
  const y = Math.max(start.y, b.y + b.d * b.cellSize + .5);
  const turn = { x: start.x, y };
  const routes = [
    [start, { x: end.x, y: start.y }, end],
    [start, { x: start.x, y: end.y }, end],
    [start, turn, { x: end.x, y }, end],
    ...[left, right].sort((a, b) => Math.abs(a - start.x) - Math.abs(b - start.x))
      .map(x => [start, turn, { x, y }, { x, y: end.y }, end]),
  ];
  // Test the whole route before reserving a single tile. A blocked lot keeps its stoop.
  return routes.find(path => walkRects(path, width).every(fits));
}

/** Ground works follow the authored south-facing doors even when the street
 * is behind the house. Hardscape is independent of destructible facade trim. */
export function residentialAccess(town: Town, lot: Lot, b: Building, space: Space, f: Frame): void {
  const drive = indexNetwork(town.network).segmentById.get(lot.drivewayId);
  if (!drive || drive.points.length < 2) return;
  const { seed, community, compact, maintenance } = lot.household!;
  const rng = new Rng(seed ^ 0x32ea);
  const access: ResidentialAccess = {
    material: pavement(town, lot, rng.next()), paths: [], pathWidth: compact ? .43 : .56, stoops: [],
    timber: b.features.porch || (community === "lakeside" || community === "rural") && rng.chance(.65),
  };
  lot.access = access;
  // Keep the original parcel stamp for terrain and navigation. The clipped
  // road mesh now paints the driveway, including its transition at the curb.
  const stamp = drivewayPatch(lot);
  const same = (a: Rect, r: Rect) => a.x === r.x && a.y === r.y && a.w === r.w && a.d === r.d;
  const patch = town.ground.find(p => p.z === .01 && same(p, stamp));
  if (patch) patch.underDrive = true;
  const vehicle = town.vehicles.find(v => v.lotId === lot.id && v.residential);
  // Remember where the car parked. The print stays put if it is pushed away.
  if (vehicle) {
    const a = drive.points[0], p = drive.points.at(-1)!;
    const angle = Math.atan2(p.y - a.y, p.x - a.x);
    const offset = (vehicle.y - p.y) * Math.cos(angle) - (vehicle.x - p.x) * Math.sin(angle);
    const def = vehicleDefinition(vehicle.definitionId);
    access.tires = { offset, halfTrack: def.width * .43 };
    if (vehicle.residential?.project || (maintenance !== "immaculate" && rng.chance(.22))) {
      const nose = def.length * .32;
      access.oil = { x: vehicle.x + nose * Math.cos(vehicle.heading), y: vehicle.y + nose * Math.sin(vehicle.heading) };
    }
  }

  const size = b.cellSize, bottom = b.y + b.d * size;
  const home = drive.points.at(-1)!, near = drive.points.at(-2)!;
  const target = { x: home.x + .14 * (near.x - home.x), y: home.y + .14 * (near.y - home.y) };
  const paved = town.network.mesh.some(q => q.drivewayId === drive.id && pointInPoly(target.x, target.y, meshQuadPolygon(q)));
  const pads = [...landings(b), ...b.decorBoxes.filter(p => p.kind !== "chimney")];
  const body = { x: b.x, y: b.y, w: b.w * size, d: b.d * size };
  const ground = b.cells.filter(c => !c.floor);
  const bays = ground.filter(c => c.loadingS);
  const boxes: Rect[] = [];
  const fits = (r: Rect) => space.clear(r, true, 0, obstacle => pads.some(p => same(p, obstacle)) ||
    // Recessed rowhouse entries sit inside the envelope. Check actual ground
    // cells before admitting a path through a setback.
    same(obstacle, body) && !ground.some(c => overlaps(r,
      { x: b.x + c.gx * size, y: b.y + c.gy * size, w: size, d: size })));
  for (const c of ground) {
    if (!c.doorS) continue;
    const x = b.x + (c.gx + .5) * size, y = b.y + (c.gy + 1) * size + .005;
    for (const [w, d] of [[compact ? 1.1 : 1.46, .92], [.88, .58]]) {
      const stoop = centered(x, y + d / 2, w, d);
      if (!fits(stoop) || access.stoops.some(p => overlaps(stoop, p))) continue;
      access.stoops.push(stoop);
      const direct = Math.abs(x - target.x) <= w / 2 && target.y >= y && target.y <= y + d;
      const path = !paved ? undefined : direct ? [target] : connect({ x, y: y + d * .61 }, target, b, access.pathWidth, fits);
      if (path) {
        access.paths.push(path);
        boxes.push(...walkRects(path, access.pathWidth));
      }
      break;
    }
  }

  if (paved && bays.length && home.y > bottom) {
    const x = b.x + Math.min(...bays.map(c => c.gx)) * size;
    const pad = { x, y: bottom + .005, w: bays.length * size, d: 1.42 };
    if (home.x > x && home.x < x + pad.w && home.y < pad.y + pad.d && fits(pad)) access.apron = pad;
  } else if (paved && !compact && rng.chance(community === "estate" ? .8 : .36)) {
    // Widen a straight approach by one storage bay. Angled drives keep their
    // true ribbon rather than projecting a square pad across the lawn.
    const { x, y } = f.arrival, along = y - 1.65;
    if (Math.abs(f.drive(along) - x) < .065) {
      const hand = rng.chance(.5) ? 1 : -1;
      for (const side of [hand, -hand]) {
        const p = f.world(x + side * (drive.width / 2 + .61), along);
        const pad = f.axis % 2 ? centered(p.x, p.y, 3.2, 1.48) : centered(p.x, p.y, 1.48, 3.2);
        if (space.clear(pad, true, .02)) { access.apron = pad; break; }
      }
    }
  }
  if (access.apron) boxes.push(access.apron);
  space.occupied.push(...boxes, ...access.stoops);
}
