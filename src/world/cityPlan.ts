import { pointInPoly } from '../game/math';
import type { CoverKind, GroundPatch, RoadClass } from '../structure/types';
import { linePoints, pt, type RoadBuilder, type RoadNode } from './roads';
import { cellIndex, groundMixAt, SURFACE_ID, type SurfaceGrid, type TerrainSurface } from './terrain';
import type { FieldCropId } from './biomes';
import type { Bedrock } from './climate';
import type { MesaFeature } from './terrainFeatures';
import type { RailLine } from '../vehicle/rail';

/**
 * A city plan is the authored geography of one real place, played as one county (a region's Downtown, or any of a region's seven where it authors them all):
 * the coastline, the street grid, the parks and where each landmark stands. The town generator
 * still does everything else: it cuts lots along the plan's streets, fills them with the level's
 * ordinary buildings, and dresses them. Plans are data, in the lazy overworld chunk
 * (`cityPlans/`); this module is the startup-safe slice generation runs.
 *
 * Plan coordinates are world units with the origin at the map's north-west corner:
 * +x is east and +y is south.
 */
export type PlanPoint = readonly [x: number, y: number];
export type PlanPolygon = readonly PlanPoint[];

/** One straight street. `axis: 'x'` runs east-west along `y = at`; `'y'` runs north-south along `x = at`. */
export interface CityPlanStreet {
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  roadClass?: RoadClass;
  /** Lateral control offsets, sampled at regular stations between junctions. */
  offsets?: readonly number[];
  /** Optional override for a setback continuation or a decorative dead end. */
  gateways?: 'from' | 'to' | 'both' | 'none';
}

export interface CityPlanPark {
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  /** Trees scattered over the lawn; ponds come from the plan's `water`. */
  trees?: number;
  /** Catalog asset planted as the park's tree; absent is `mature-tree`. */
  tree?: string;
  /** Ground of a paved or bare plaza in place of lawn. Lots stay out of it all the same. */
  cover?: PlanGround;
}

/**
 * A stand of woods: forest ground the renderer covers in the biome's canopy (jungle on a tropical
 * island). Its outer ring is open understory; everything further in is forest core, which nothing
 * drives through, so keep it off the streets and away from anything the dozer must reach. Parks,
 * bluffs and water inside the box keep their own ground, and the generator clears the trees back
 * from any street or lot the box overlaps. Keep `x`, `y`, `w` and `d` on whole units.
 */
export interface CityPlanWoods {
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
}

/** Open ground a plan may choose where it is not turf. */
export type PlanGround = 'grass' | 'scrub' | 'dirt' | 'gravel' | 'sand' | 'talus';

/** Jets playing on a piece of the plan's water: a row from (`x0`, `y0`) to (`x1`, `y1`). Drawn only. */
export interface CityPlanFountain {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  jets: number;
  /** Peak height of the tallest jet, in world units. */
  height: number;
}

/** A vaulted canopy over one stretch of a street, on columns at the kerb. Drawn only: nothing collides with it. */
export interface CityPlanCanopy {
  name: string;
  axis: 'x' | 'y';
  /** The street's own `at`. */
  at: number;
  from: number;
  to: number;
  /** Half the span across the street, and the height of the crown. */
  halfWidth: number;
  height: number;
  color: number;
}

/**
 * A baseball diamond painted on the ground: a square of side `size` with home plate in the `home`
 * corner and the outfield fanning to the opposite one. Ground covers only; the stands round it are
 * a landmark package with an open middle.
 */
export interface CityPlanBallfield {
  x: number;
  y: number;
  size: number;
  home: 'nw' | 'ne' | 'sw' | 'se';
}

/**
 * A freight line across the plan: ballast and rails on the ground, with consists of rail cars
 * parked on it that the dozer can shove off the track (`vehicle/rail.ts`). Lots stay off it;
 * a street that crosses it is a level crossing, so keep the consists clear of the streets.
 */
export interface CityPlanRail extends RailLine {
  name: string;
}

/**
 * An elevated beamway on pylons, running along `x = at` or `y = at` from its first pylon to its
 * last. The pylons are props the dozer can break (`monorail-pylon`); a beam that loses a pylon
 * drops, and a car of the parked train that was on it comes down with it (`sim/monorail.ts`).
 * Keep the pylons clear of the cross streets.
 */
export interface CityPlanMonorail {
  name: string;
  axis: 'x' | 'y';
  at: number;
  /** Where each pylon stands along the line, ascending. */
  pylons: readonly number[];
  /** A train parked on the beam: the low end of its first car, and how many cars. */
  train?: { at: number; cars: number };
}

/** A ferry moored on the plan's water, lying along `axis` with its middle at (`x`, `y`), one rail against a pier. */
export interface CityPlanFerry {
  name: string;
  axis: 'x' | 'y';
  x: number;
  y: number;
}

/**
 * A bluff: a terraced block of the county's bedrock that nothing drives over, with a ring of
 * drivable talus at its foot. The world is flat, so this is how a plan tells a river bank that
 * climbs. Lots stay off it. Keep `x`, `y`, `w` and `d` on whole units: the surface grid is one unit square.
 */
export interface CityPlanBluff {
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  /** Terraces at its highest, 1 to 3; absent is 2. */
  tiers?: number;
}

/**
 * A road bridge the dozer can bring down: the stretch of the street on `at` between `from` and `to`,
 * which must be over the plan's water. A pier stands at each of `piers` (ascending, strictly between
 * the two ends) with a pier head the dozer can break at either kerb; a broken pier drops the span
 * on each side of it into the water (`sim/roadBridge.ts`). `bats` roosts a colony under the deck.
 */
export interface CityPlanBridge {
  name: string;
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  piers: readonly number[];
  bats?: boolean;
}

/** A catalog prop the plan stands at a point (its centre): a beach rack, a dike gate, a harbour crane. */
export interface CityPlanProp {
  assetId: string;
  x: number;
  y: number;
  heading?: number;
}

/**
 * A block of the plan's open ground that is farmed: one row crop the dozer mows for cash
 * (`crop`), or an orchard of one catalog tree in rows (`orchard`, such as `banana-plant`).
 * It takes only ground that is still open once the streets, lots and parks are down, so it never
 * moves a building. Keep two blocks at least two units apart, or they grow as one.
 */
export interface CityPlanFarm {
  name: string;
  x: number;
  y: number;
  w: number;
  d: number;
  crop?: FieldCropId;
  orchard?: string;
}

/** What a flood leaves on the ground. Each drags on tracks and tyres by its own amount (`sim/planGimmick.ts`). */
export type PlanFluid = 'mud' | 'water' | 'molasses';

/**
 * A set piece of the plan that breaking something sets off, once. It fires when any of its
 * `triggers` (props the plan stands for it) is broken, or when the pinned landmark at index
 * `landmark` comes down. Then, each where authored: `flood` spreads a fluid over a box of ground that
 * drags on everything driving through it, `boulders` drop rock at the given points, `fires` leave
 * burning fuel on the ground, `steam` vents at the trigger, and `castOff` parts the lines of the
 * plan's ferry at that index and sends it off along (`dx`, `dy`).
 */
export interface CityPlanGimmick {
  name: string;
  triggers?: readonly CityPlanProp[];
  landmark?: number;
  flood?: { fluid: PlanFluid; x: number; y: number; w: number; d: number };
  boulders?: readonly PlanPoint[];
  fires?: readonly PlanPoint[];
  steam?: boolean;
  castOff?: { ferry: number; dx: number; dy: number };
}

export interface CityPlanLandmark {
  buildingId: string;
  label: string;
  /** North-west corner of the building footprint. */
  x: number;
  y: number;
  /** Keep ordinary lots this far from the footprint: room for a figure wider than its plinth. */
  clear?: number;
  /** Keep ordinary lots this much further off on the camera side (south and east), so fill does not stand in front of it. */
  view?: number;
}

/** Lots within `r` of a core are downtown-core; the transition ring and edge follow by distance. */
export interface CityPlanCore {
  x: number;
  y: number;
  r: number;
}

export interface CityPlan {
  /** Standard contract copy loads with its city, never on the title screen. */
  standardJob?: { destinationId: string; title: string; objective: string };
  /** Preferred approach to the opening project. Use a generated spawn if blocked. */
  spawn?: { x: number; y: number; heading: number };
  /** Override downtown quotas for plans that extend into residential districts. */
  composition?: import('../game/campaign').CampaignLevelDef['composition'];
  /** End simulation at the survey. Only the renderer receives scenery beyond it. */
  perimeter?: {
    overviewFloor?: number;
    batchOverview?: boolean;
    band: number;
    backdrop(layer: import('pixi.js').Container, field: import('./elevation').Relief, network: import('./roads').RoadNetwork): void;
    tape(g: import('pixi.js').Graphics, field: import('./elevation').Relief, x: number, y: number, inset: number): void;
  };
  /** Narrow frontage and shallow lots for short, two-sided city blocks. */
  shortBlocks?: boolean | 'narrow';
  /** Shallow fronts and side yards for attached and pre-automobile blocks. */
  tightLots?: boolean;
  /** Reserve the NW corner of the district HQ when narrow parcels cannot guarantee a fit. */
  commandPost?: PlanPoint;
  /** The public resort and the inspection lanes on a private approach. */
  estateApproach?: import('./estateRegions').EstateApproach;
  /** Local building families compete for ordinary lots within these bounds. */
  frontages?: readonly {
    x: number; y: number; w: number; d: number;
    limit: number; types: readonly string[];
  }[];
  /** Grade the completed town after vehicles and neighborhood props are in place. */
  fitTerrain?: (town: import('./town').Town) => void;
  id: string;
  /** The city's name: the county is called this on the atlas and the HUD. */
  name: string;
  width: number;
  depth: number;
  /** Dry ground. Everything outside these rings is open water. */
  land: readonly PlanPolygon[];
  /** Water cut back out of the land: rivers, ponds, harbour slips. */
  water?: readonly PlanPolygon[];
  /**
   * Dry-ground covers for the open land, mixed in drifts with the middle ones commonest. Absent is
   * turf. With it set, only the parks are lawn, and they stay green under a desert climate.
   */
  ground?: readonly PlanGround[];
  fountains?: readonly CityPlanFountain[];
  canopies?: readonly CityPlanCanopy[];
  ballfields?: readonly CityPlanBallfield[];
  rails?: readonly CityPlanRail[];
  monorails?: readonly CityPlanMonorail[];
  ferries?: readonly CityPlanFerry[];
  bluffs?: readonly CityPlanBluff[];
  /** Stands of woods on the open ground. */
  woods?: readonly CityPlanWoods[];
  bridges?: readonly CityPlanBridge[];
  /** Farmed blocks of the open ground: fields and orchards. */
  farms?: readonly CityPlanFarm[];
  /** Dressing stood where the plan says, on top of what the generator scatters. Lots stay off it. */
  props?: readonly CityPlanProp[];
  gimmicks?: readonly CityPlanGimmick[];
  streets: readonly CityPlanStreet[];
  /** At-grade slip roads. Their two endpoints split the adjoining streets into junctions. */
  connectorClass?: RoadClass;
  ramps?: readonly (readonly PlanPoint[])[];
  parks: readonly CityPlanPark[];
  /** Pinned landmarks. The first is the county's objective; the rest pay as regional signatures. */
  landmarks: readonly CityPlanLandmark[];
  cores: readonly CityPlanCore[];
  /** Ordinary fill buildings between the landmarks. */
  fillCount: number;
  dollarTarget: number;
  timeLimit: number;
  /** Street blocks are smaller than the generic Downtown grid so the plan's blocks read as full. */
  block: { w: number; d: number };
}

const toPoly = (ring: PlanPolygon) => ring.map(([x, y]) => ({ x, y }));

/** A plan's drawn-only dressing, carried on the town for the renderer. */
export interface CityDecor {
  /** Authored plantings use the farm block budget instead of ordinary lot dressing. */
  farms?: readonly CityPlanFarm[];
  fountains: readonly CityPlanFountain[];
  canopies: readonly CityPlanCanopy[];
  /** Rail lines: the renderer draws the track, and the town parks the cars on it. */
  rails: readonly CityPlanRail[];
  /** Elevated beamways: the town stands their pylons and keeps what is left of the beam. */
  monorails: readonly CityPlanMonorail[];
  /** Moored ferries: the town floats one at each berth. */
  ferries: readonly CityPlanFerry[];
  /** Road bridges that can fall: the town stands their pier heads and keeps which spans are left. */
  bridges: readonly CityPlanBridge[];
  /** Pinned dressing: the town stands each prop. */
  props: readonly CityPlanProp[];
  /** Set pieces: the town stands their triggers and keeps which have gone off. */
  gimmicks: readonly CityPlanGimmick[];
  /** The plan's pinned landmarks, so a set piece can find the building it hangs on. */
  landmarks: readonly CityPlanLandmark[];
}

export function planDecor(plan: CityPlan | undefined): CityDecor | undefined {
  if (!plan?.farms?.length && !plan?.fountains?.length && !plan?.canopies?.length && !plan?.rails?.length && !plan?.monorails?.length && !plan?.ferries?.length && !plan?.bridges?.length && !plan?.props?.length && !plan?.gimmicks?.length) return undefined;
  return {
    farms: plan.farms,
    fountains: plan.fountains ?? [], canopies: plan.canopies ?? [], rails: plan.rails ?? [], monorails: plan.monorails ?? [], ferries: plan.ferries ?? [], bridges: plan.bridges ?? [],
    props: plan.props ?? [], gimmicks: plan.gimmicks ?? [], landmarks: plan.gimmicks?.length ? plan.landmarks : [],
  };
}

/** A beamway's size: the top of its pylons, the depth of the beam on them, and how far either side of the line lots are kept off it. */
export const MONORAIL_BEAM = { height: 3.6, depth: 0.6, half: 0.32, clear: 1.3 } as const;

/** The ground under a beamway, out to `pad` either side of its line. */
export function monorailBox(line: CityPlanMonorail, pad: number): { x: number; y: number; w: number; d: number } {
  const from = line.pylons[0]!, to = line.pylons[line.pylons.length - 1]!;
  return line.axis === 'x' ? { x: from, y: line.at - pad, w: to - from, d: pad * 2 } : { x: line.at - pad, y: from, w: pad * 2, d: to - from };
}

/** A box under one of the plan's beamways or too close beside it to build on. */
export function boxUnderPlanMonorail(plan: CityPlan, box: { x: number; y: number; w: number; d: number }): boolean {
  return (plan.monorails ?? []).some(line => {
    const under = monorailBox(line, MONORAIL_BEAM.clear);
    return box.x < under.x + under.w && box.x + box.w > under.x && box.y < under.y + under.d && box.y + box.d > under.y;
  });
}

/** Every prop a plan stands itself: its pinned dressing and the triggers of its set pieces. */
export function planFixtures(plan: Pick<CityPlan, 'props' | 'gimmicks'>): CityPlanProp[] {
  return [...(plan.props ?? []), ...(plan.gimmicks ?? []).flatMap(gimmick => gimmick.triggers ?? [])];
}

/** A box that one of the plan's own props stands in, or within `pad` of. */
export function boxOnPlanFixture(plan: CityPlan, box: { x: number; y: number; w: number; d: number }, pad = 1.2): boolean {
  return planFixtures(plan).some(prop => prop.x > box.x - pad && prop.x < box.x + box.w + pad && prop.y > box.y - pad && prop.y < box.y + box.d + pad);
}

/** A bluff's terrace height in world units, and how far beyond its box lots are kept. */
export const BLUFF = { tierHeight: 1.1, clear: 0.6 } as const;

/**
 * Terrace of a bluff under a world point: 0 off the rock (the talus ring is the outermost unit of
 * the box), then one step up for every two units in from the rock's edge, to the bluff's `tiers`.
 */
export function bluffTierAt(bluff: CityPlanBluff, x: number, y: number): number {
  const ix = Math.floor(x - bluff.x), iy = Math.floor(y - bluff.y);
  const edge = Math.min(ix, iy, bluff.w - 1 - ix, bluff.d - 1 - iy);
  return edge < 1 ? 0 : Math.min(bluff.tiers ?? 2, 1 + Math.floor((edge - 1) / 2));
}

/** The bluff whose box holds a world point, talus ring included. */
export function planBluffAt(plan: CityPlan, x: number, y: number): CityPlanBluff | undefined {
  return (plan.bluffs ?? []).find(bluff => x >= bluff.x && x < bluff.x + bluff.w && y >= bluff.y && y < bluff.y + bluff.d);
}

/** A box on one of the plan's bluffs or its talus. */
export function boxOnPlanBluff(plan: CityPlan, box: { x: number; y: number; w: number; d: number }): boolean {
  const pad = BLUFF.clear;
  return (plan.bluffs ?? []).some(bluff => box.x < bluff.x + bluff.w + pad && box.x + box.w > bluff.x - pad && box.y < bluff.y + bluff.d + pad && box.y + box.d > bluff.y - pad);
}

/** The plan's bluffs as standing rock for the renderer and the traversal checks, in the county's bedrock. */
export function planBluffFeatures(plan: CityPlan, bedrock: Bedrock): MesaFeature[] {
  return (plan.bluffs ?? []).map((bluff, index) => {
    const tiers = new Uint8Array(bluff.w * bluff.d);
    for (let iy = 0; iy < bluff.d; iy++) for (let ix = 0; ix < bluff.w; ix++) tiers[iy * bluff.w + ix] = bluffTierAt(bluff, bluff.x + ix + 0.5, bluff.y + iy + 0.5);
    return { kind: 'mesa', id: `bluff-${index}`, form: 'mesa', bedrock, x: bluff.x, y: bluff.y, cols: bluff.w, rows: bluff.d, tiers, tierHeight: BLUFF.tierHeight, seed: 4201 + index * 131 };
  });
}

/** The spans of a road bridge, low end first: abutment to first pier, pier to pier, last pier to abutment. */
export function bridgeSpans(bridge: CityPlanBridge): { from: number; to: number }[] {
  const stops = [bridge.from, ...bridge.piers, bridge.to];
  return stops.slice(0, -1).map((from, k) => ({ from, to: stops[k + 1]! }));
}

/** Half the width of a rail line's ballast, and how far either side of the centre line lots are kept off it. */
export const RAIL_BED = { half: 1.25, clear: 1.7 } as const;

/** The ground a rail line takes up, out to `pad` either side of its centre line. */
export function railBox(rail: CityPlanRail, pad: number): { x: number; y: number; w: number; d: number } {
  return rail.axis === 'x'
    ? { x: rail.from, y: rail.at - pad, w: rail.to - rail.from, d: pad * 2 }
    : { x: rail.at - pad, y: rail.from, w: pad * 2, d: rail.to - rail.from };
}

/** A box on a rail line or too close beside it to build on. */
export function boxOnPlanRail(plan: CityPlan, box: { x: number; y: number; w: number; d: number }): boolean {
  return (plan.rails ?? []).some(rail => {
    const bed = railBox(rail, RAIL_BED.clear);
    return box.x < bed.x + bed.w && box.x + box.w > bed.x && box.y < bed.y + bed.d && box.y + box.d > bed.y;
  });
}

/** A point on the gravel ballast of one of the plan's rail lines. */
export function onPlanRailBed(plan: CityPlan, x: number, y: number): boolean {
  return (plan.rails ?? []).some(rail => {
    const bed = railBox(rail, RAIL_BED.half);
    return x >= bed.x && x <= bed.x + bed.w && y >= bed.y && y <= bed.y + bed.d;
  });
}

const FIELD_ARC = 10;

/**
 * Ground patches for the plan's ballfields, in paint order: warning track, outfield turf out to a
 * bowed fence line, the infield skin, the infield turf, the mound, the foul lines and the bases.
 */
export function planBallfieldPatches(plan: CityPlan): GroundPatch[] {
  const patches: GroundPatch[] = [];
  for (const [index, field] of (plan.ballfields ?? []).entries()) {
    const s = field.size, sx = field.home.endsWith('w') ? 1 : -1, sy = field.home.startsWith('n') ? 1 : -1;
    const ox = sx > 0 ? field.x : field.x + s, oy = sy > 0 ? field.y : field.y + s;
    // Field coordinates: (0, 0) is the home corner of the square, +u and +v run along its two walls.
    const at = (u: number, v: number) => ({ x: ox + sx * u, y: oy + sy * v });
    let z = 0.012;
    const paint = (cover: CoverKind, points: readonly (readonly [number, number])[]) => {
      const poly = points.map(([u, v]) => at(u, v));
      const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
      const x = Math.min(...xs), y = Math.min(...ys);
      patches.push({ x, y, w: Math.max(...xs) - x, d: Math.max(...ys) - y, heading: 0, cover, seed: 7001 + index * 97 + patches.length, z, poly });
      z += 0.002;
    };
    const box = (cover: CoverKind, u: number, v: number, half: number) => paint(cover, [[u - half, v - half], [u + half, v - half], [u + half, v + half], [u - half, v + half]]);
    const track = s * 0.05, plate = s * 0.14, base = s * 0.3, line = Math.max(0.09, s * 0.006);
    const fence = s - plate - track;
    const arc = (radius: (share: number) => number): [number, number][] => Array.from({ length: FIELD_ARC + 1 }, (_, i) => {
      const share = i / FIELD_ARC, a = share * Math.PI / 2;
      // Never past the warning track: the bow flattens against the wall near the foul poles.
      return [Math.min(s - track, plate + Math.cos(a) * radius(share)), Math.min(s - track, plate + Math.sin(a) * radius(share))];
    });
    paint('dirt', [[0, 0], [s, 0], [s, s], [0, s]]);
    // The fence bows out toward centre field.
    paint('grass', [[track, track], [plate + fence, track], ...arc(share => fence * (1 + 0.2 * Math.sin(share * Math.PI))), [track, plate + fence]]);
    paint('dirt', [[plate - s * 0.06, plate - s * 0.06], [plate + base * 1.5, plate - s * 0.06], ...arc(() => base * 1.5), [plate - s * 0.06, plate + base * 1.5]]);
    paint('grass', [[plate + base * 0.13, plate + base * 0.13], [plate + base * 0.87, plate + base * 0.13], [plate + base * 0.87, plate + base * 0.87], [plate + base * 0.13, plate + base * 0.87]]);
    paint('dirt', Array.from({ length: 8 }, (_, i): [number, number] => [plate + base / 2 + Math.cos(i / 8 * Math.PI * 2) * s * 0.045, plate + base / 2 + Math.sin(i / 8 * Math.PI * 2) * s * 0.045]));
    paint('concrete', [[plate, plate - line], [plate + fence, plate - line], [plate + fence, plate + line], [plate, plate + line]]);
    paint('concrete', [[plate - line, plate], [plate + line, plate], [plate + line, plate + fence], [plate - line, plate + fence]]);
    for (const [u, v] of [[0, 0], [base, 0], [base, base], [0, base]] as const) box('concrete', plate + u, plate + v, s * 0.016);
    box('concrete', plate + base / 2, plate + base / 2, s * 0.01);
  }
  return patches;
}

/** Open covers a farm block may take: never water, rock, woods, sand, a lot or a street. */
const FARMABLE: ReadonlySet<number> = new Set((['grass', 'scrub', 'dirt', 'prairie', 'duff', 'leaf-litter', 'gravel'] as const).map(cover => SURFACE_ID[cover]));

/** Turn the open ground inside each of the plan's farm blocks to field, once the streets and lots are stamped. */
export function stampPlanFarms(grid: SurfaceGrid, plan: CityPlan): void {
  for (const farm of plan.farms ?? []) {
    for (let y = Math.floor(farm.y) + 0.5; y < farm.y + farm.d; y++) {
      for (let x = Math.floor(farm.x) + 0.5; x < farm.x + farm.w; x++) {
        const i = cellIndex(grid, Math.floor(x - grid.ox), Math.floor(y - grid.oy));
        if (i >= 0 && FARMABLE.has(grid.surface[i]!) && !planParkAt(plan, x, y) && !onPlanRailBed(plan, x, y)) grid.surface[i] = SURFACE_ID.field;
      }
    }
  }
  if (plan.farms?.length) grid.stampRevision++;
}

const GROUND_SALT = 0x9d5e7;

/** A point inside one of the plan's stands of woods. */
export function inPlanWoods(plan: Pick<CityPlan, 'woods'>, x: number, y: number): boolean {
  return (plan.woods ?? []).some(wood => x >= wood.x && x < wood.x + wood.w && y >= wood.y && y < wood.y + wood.d);
}

/** Surface classifier for the plan: water, a bluff's rock and talus, park lawn, a rail line's ballast, a stand of woods, or the plan's open ground. */
export function planSurfaceAt(plan: CityPlan): (x: number, y: number) => TerrainSurface {
  const land = plan.land.map(toPoly);
  const water = (plan.water ?? []).map(toPoly);
  const ground = plan.ground?.length ? plan.ground : undefined;
  return (x, y) => {
    if (!land.some(ring => pointInPoly(x, y, ring))) return 'water';
    if (water.some(ring => pointInPoly(x, y, ring))) return 'water';
    const bluff = planBluffAt(plan, x, y);
    if (bluff) return bluffTierAt(bluff, x, y) > 0 ? 'rock' : 'talus';
    const park = planParkAt(plan, x, y);
    if (park) return park.cover ?? 'grass';
    if (onPlanRailBed(plan, x, y)) return 'gravel';
    // Woods are core wherever the four cells round a point are also in the woods, and open floor on the rim.
    if (inPlanWoods(plan, x, y)) return inPlanWoods(plan, x - 1, y) && inPlanWoods(plan, x + 1, y) && inPlanWoods(plan, x, y - 1) && inPlanWoods(plan, x, y + 1) ? 'forest-core' : 'forest-floor';
    return ground ? groundMixAt(x, y, GROUND_SALT, ground) : 'grass';
  };
}

/** Park lawns are watered where the plan's open ground is dry; undefined when the whole plan is turf. */
export function planIrrigatedAt(plan: CityPlan): ((x: number, y: number) => boolean) | undefined {
  return plan.ground?.length ? (x, y) => { const park = planParkAt(plan, x, y); return !!park && !park.cover; } : undefined;
}

export function planParkAt(plan: CityPlan, x: number, y: number, pad = 0): CityPlanPark | undefined {
  return plan.parks.find(park => x >= park.x - pad && x <= park.x + park.w + pad && y >= park.y - pad && y <= park.y + park.d + pad);
}

/** A box inside the clear ground a pinned landmark asks for around its footprint. */
export function boxInLandmarkClearance(plan: CityPlan, footprints: ReadonlyMap<string, { x: number; y: number; w: number; d: number }>, box: { x: number; y: number; w: number; d: number }): boolean {
  return plan.landmarks.some(pin => {
    const at = pin.clear || pin.view ? footprints.get(pin.buildingId) : undefined;
    if (!at) return false;
    const pad = pin.clear ?? 0, near = pad + (pin.view ?? 0);
    return box.x < at.x + at.w + near && box.x + box.w > at.x - pad && box.y < at.y + at.d + near && box.y + box.d > at.y - pad;
  });
}

/** A box touches a park when it overlaps the lawn itself (the bounding streets are outside it). */
export function boxInPlanPark(plan: CityPlan, box: { x: number; y: number; w: number; d: number }): boolean {
  return plan.parks.some(park => box.x < park.x + park.w && box.x + box.w > park.x && box.y < park.y + park.d && box.y + box.d > park.y);
}

/**
 * Build the plan's street grid: a node wherever two streets cross or one ends, and a segment
 * between each pair of neighbouring nodes along a street.
 */
export function buildPlanStreets(b: RoadBuilder, plan: CityPlan): void {
  const eps = 0.01;
  const within = (v: number, s: CityPlanStreet) => v >= s.from - eps && v <= s.to + eps;
  for (const street of plan.streets) {
    const stops = new Set<number>([street.from, street.to]);
    for (const other of plan.streets) {
      if (other.axis === street.axis) continue;
      if (within(other.at, street) && within(street.at, other)) stops.add(other.at);
    }
    for (const ramp of plan.ramps ?? []) {
      for (const [x, y] of [ramp[0], ramp.at(-1)!]) {
        const along = street.axis === 'x' ? x : y, across = street.axis === 'x' ? y : x;
        if (Math.abs(across - street.at) < eps && within(along, street)) stops.add(along);
      }
    }
    const ordered = [...stops].sort((a, c) => a - c);
    const nodeAt = (along: number): RoadNode => street.axis === 'x' ? b.node(along, street.at, 0) : b.node(street.at, along, 0);
    // Only the street's own longitudinal ends can be portals. The camera
    // margin is added later and is deliberately not the plan boundary.
    const limit = street.axis === 'x' ? plan.width : plan.depth;
    const from = street.gateways ? ['from', 'both'].includes(street.gateways) : Math.abs(street.from) < eps;
    const to = street.gateways ? ['to', 'both'].includes(street.gateways) : Math.abs(street.to - limit) < eps;
    for (let i = 0; i < ordered.length - 1; i++) {
      if (ordered[i + 1]! - ordered[i]! < 1) continue;
      const a = nodeAt(ordered[i]!);
      const c = nodeAt(ordered[i + 1]!);
      if (from && i === 0) a.gateway = true;
      if (to && i === ordered.length - 2) c.gateway = true;
      const points = linePoints(pt(a), pt(c), street.offsets ? 1.3 : 2.4);
      if (street.offsets) {
        const offsets = [0, ...street.offsets, 0];
        for (let j = 1; j < points.length - 1; j++) {
          const t = j / (points.length - 1) * (offsets.length - 1);
          const k = Math.floor(t), u = t - k;
          const delta = offsets[k] + (offsets[k + 1] - offsets[k]) * u * u * (3 - 2 * u);
          points[j][street.axis === "x" ? "y" : "x"] += delta;
        }
      }
      b.segment(a, c, points, { roadClass: street.roadClass ?? 'residential' });
    }
  }
  for (const ramp of plan.ramps ?? []) {
    const points = ramp.map(([x, y]) => ({ x, y, elev: 0 }));
    b.segment(b.node(...ramp[0]), b.node(...ramp.at(-1)!), points, { roadClass: plan.connectorClass ?? 'ramp' });
  }
  b.normalizeJunctions();
}

/** Radius for the level's role bands: 0 inside a core, rising to 1 two core-radii beyond its rim. */
export function planRadius(plan: CityPlan, x: number, y: number): number {
  let best = 0.86;
  for (const core of plan.cores) {
    const beyond = Math.hypot(x - core.x, y - core.y) - core.r;
    best = Math.min(best, beyond <= 0 ? 0 : 0.38 + (beyond / (core.r * 2)) * 0.62);
  }
  // Outside every core is still city: the industrial edge only comes from service streets.
  return Math.min(0.86, best);
}
