import { terrainIndex } from './terrainIndex';
import { pickSchool } from "./schoolVariants";
import { authorityProfile } from "../game/authority";
import { campaignPaintsOpenFields, type CampaignLevelDef, type CampaignLevelId } from "../game/campaign";
import { DRESSING } from "../game/constants";
import { aabbOverlap, convexOverlap, len } from "../game/math";
import { Rng } from "../game/rng";
import { DISTRICT_COUNTS, type DistrictId } from "../game/session";
import type { Building, GroundPatch, Lot, Prop } from "../structure/types";
import { selectBiome, type BiomeProfile } from "./biomes";
import type { Survey } from "./townGrowth";
import { ruralGridDims } from "./terrain";
import type { SeasonId } from "./season";
import { aridLandscape, climateForBiome, type ClimateEnvelope } from "./climate";
import { getAsset, spawnAsset } from "./catalog";
import { buildingOccupy, dressLots } from "./dressing";
import { deriveTerrainFeatures, type TerrainFeature } from "./terrainFeatures";
import { addEdgeRoads, dressAridRoads, type EdgeBounds } from "./edgeRoads";
import {
  PARCEL,
  allocateFrontage,
  archetypeFootprint,
  attachDriveway,
  completeLot,
  currentParcel,
  expandLotToFit,
  expandStreets,
  parcelHitsRoad,
  placeBuildingInLot,
  fitArchetypeInLot,
  runWithParcelProfile,
  type NhoodDebug,
  type NhoodReject,
} from "./parcels";
import { identityFromBuilding } from "./lotUse";
import { campaignEligible, campaignWeight, pickWeighted } from "./campaignPlacement";
import { regionalWeight, type RegionalPlacement } from "./regionalPlacement";
import {
  evaluateCampaignComposition,
  legalOrdinaryCandidates,
  planCampaignComposition,
  sameBandCandidates,
} from "./campaignComposition";
import {
  applyUrbanTags,
  classifyUrbanGeography,
  enumerateRoadBlocks,
  reserveNamedOpenSpaces,
  type UrbanGeographyReport,
} from "./urbanGeography";
import type { UrbanBand } from "./urbanBands";
import { ARCHETYPES, archetypeById, type Archetype } from "./archetypes";
import { boxOnPlanFixture, boxInLandmarkClearance, boxInPlanPark, boxOnPlanBluff, boxOnPlanRail, boxUnderPlanMonorail, buildPlanStreets, planBallfieldPatches, planBluffFeatures, planDecor, planIrrigatedAt, planRadius, planSurfaceAt, stampPlanFarms, type CityDecor, type CityPlan } from "./cityPlan";
import { createBuildingFromArchetype } from "../structure/building";
import {
  curvePoints,
  aabbOverlapsRoad,
  derivedRoadBoxes,
  emptyTerrain,
  linePoints,
  offsetPoint,
  pointOnRoad,
  polylineLength,
  projectPointToPolyline,
  pt,
  RoadBuilder,
  roadSurfaceAt,
  samplePolyline,
  type RoadNetwork,
  type RoadNode,
  type RoadSegment,
  type TerrainField,
} from "./roads";
import type { Town } from "./town";
import {
  estimateRuralSurfaceBounds,
  enforceOpenCorridors,
  generateSurfaceGrid,
  surfaceAt,
  meanRoadCost,
  sampleSegmentCenterline,
  lotEnvelopeRejected,
  intersectsWater,
  lotWaterShare,
  paintSurfaceGrid,
  stampDeveloped,
  finalizeStampedSurface,
  traversalAt,
  type SurfaceGrid,
} from "./terrain";

export interface LayoutIssue {
  code: string;
  detail: string;
}

export type TopologyFamily = "county" | "crossroads" | "tjunction" | "curve-farm" | "loop" | "frontage";

export interface RuralLayout {
  sceneryLimit?: number;
  buildings: Building[];
  props: Prop[];
  lots: Lot[];
  ground: GroundPatch[];
  network: RoadNetwork;
  terrain: TerrainField;
  roads: Town["roads"];
  spawnX: number;
  spawnY: number;
  spawnHeading: number;
  roadSpawnX: number;
  roadSpawnY: number;
  roadSpawnHeading: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  district: DistrictId;
  seed: number;
  topology: TopologyFamily;
  biome: BiomeProfile;
  surface: SurfaceGrid;
  features: TerrainFeature[];
  campaignLevel?: CampaignLevelDef['id'];
  diagnostic: { ok: boolean; issues: LayoutIssue[] };
  nhood: NhoodDebug;
  urban?: UrbanGeographyReport;
  /** Fountains and canopies an authored city draws; absent on every generic town. */
  cityDecor?: CityDecor;
}

function pickTopology(rng: Rng, count: number): TopologyFamily {
  const families: TopologyFamily[] = ["county", "crossroads", "tjunction", "curve-farm", "loop", "frontage"];
  void count;
  return rng.pick(families);
}

export interface LayoutEnvironment {
  season?: SeasonId;
  biome?: BiomeProfile;
  /** Climate zone: absent follows the biome's home climate (`climateForBiome`). */
  climate?: ClimateEnvelope;
  /** County flavor: reweights eligible buildings, never adds ineligible ones. */
  regional?: RegionalPlacement;
}

export function generateRuralLayout(
  id: Exclude<DistrictId, "classic">,
  seed: number,
  topologyOverride?: TopologyFamily,
  campaign?: CampaignLevelDef,
  environment?: LayoutEnvironment,
): RuralLayout {
  const generate = (attempt: number, topology = topologyOverride) =>
    generateRuralLayoutInner(id, attempt ? seed ^ Math.imul(attempt, 0x9e3779b9) : seed,
      topology, campaign, environment, seed, attempt);
  // Keep the same geography and topology through every frontage retry.
  // Never publish a known shortfall as a playable procedural town.
  const fill = () => {
    const original = generate(0);
    if (environment?.regional?.cityPlan || !original.diagnostic.issues.some(issue => issue.code === "capacity")) return original;
    for (let attempt = 1; attempt <= 5; attempt++) {
      const layout = generate(attempt, original.topology);
      if (layout.diagnostic.ok) return withLayoutSeed(layout, seed);
    }
    throw Error(`Insufficient dry frontage for ${campaign?.id ?? id} seed ${seed} after six layouts`);
  };
  if (!campaign) return fill();
  const growth = environment?.regional?.cityPlan ? undefined : environment?.regional?.growth;
  const parcel = growth?.parcels(campaign) ?? campaign.generation.parcel;
  return runWithParcelProfile(parcel, parcel, () => {
    if (!campaign.composition) return fill();
    // Exhaust the original sequence first. Some regional mixes (Clyde River)
    // need more candidate blocks to meet the same skyline and diversity rules.
    const attempts = campaign.composition.placementAttempts * (environment?.regional?.regionId ? 3 : 1);
    const errors: string[] = [];
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const layout = withLayoutSeed(generate(attempt), seed);
        // The district quotas apply to the original core, including the objective and dispatch.
        const core = growth ? layout.buildings.slice(0, campaign.generation.buildingCount + 1) : layout.buildings;
        const report = evaluateCampaignComposition(core, campaign, ARCHETYPES);
        if (report.ok && (environment?.regional?.cityPlan || layout.diagnostic.ok) && layout.buildings.filter(building => building.campaignLandmark).length === 1) return layout;
        errors.push(`attempt ${attempt}: ${report.issues.join('; ') || 'landmark or count failed'}`);
      } catch (err) {
        errors.push(`attempt ${attempt}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    throw new Error(`Campaign composition failed for ${campaign.id} seed ${seed}. ${errors.join(' | ')}`);
  });
}

function withLayoutSeed(layout: RuralLayout, seed: number): RuralLayout {
  layout.seed = seed;
  return layout;
}

type ArchetypePick = (lot: Lot, rng: Rng, tried: ReadonlySet<string>) => Archetype | undefined;

/** Placement state shared by every phase of one rural or campaign layout attempt. */
interface RuralPlacement {
  stock: readonly Archetype[];
  campaign: CampaignLevelDef | undefined;
  count: number;
  rng: Rng;
  b: RoadBuilder;
  surface: SurfaceGrid;
  issues: LayoutIssue[];
  rejected: NhoodReject[];
  buildings: Building[];
  kept: Lot[];
  corridors: { x: number; y: number }[][];
  used: Map<string, number>;
  publicSegs: () => RoadSegment[];
  pick: ArchetypePick | undefined;
  regional: RegionalPlacement | undefined;
  /** The authored city this layout follows; absent on every generic town. */
  plan: CityPlan | undefined;
}

function generateRuralLayoutInner(
  id: Exclude<DistrictId, "classic">,
  seed: number,
  topologyOverride: TopologyFamily | undefined,
  campaign: CampaignLevelDef | undefined,
  environment: LayoutEnvironment | undefined,
  geographySeed: number,
  attempt: number,
): RuralLayout {
  const plan = campaign ? environment?.regional?.cityPlan : undefined;
  // A plan's level counts its fill and the objective; its other pinned landmarks stand on top of that.
  // Every campaign map also stands one authority Command HQ on top of its objective and fill.
  const count = (campaign?.generation.buildingCount ?? DISTRICT_COUNTS[id]) + (plan ? plan.landmarks.length - 1 : 0) + (campaign ? 1 : 0);
  const rng = new Rng(seed);
  const topology = (campaign && campaign.generation.topology !== 'estate'
    ? campaign.generation.topology
    : topologyOverride) ?? pickTopology(rng, count);
  const biome = environment?.biome ?? selectBiome(id, geographySeed, topology);
  const season = environment?.season ?? "summer";
  const climate = environment?.climate ?? climateForBiome(biome);
  const originX = 4;
  const originY = 4;
  // Reserve enough candidate frontage for rejected shore lots. Dense profiles
  // already include a separate budget for urban composition and open space.
  const demand = campaign?.composition ? count + 8 : Math.ceil(count * 1.45);
  const regional = environment?.regional;
  const growth = !plan && campaign ? regional?.growth : undefined;
  const total = growth?.total;
  const area = campaign ? growth?.survey(campaign, geographySeed) : undefined;
  const surface = plan
    ? paintSurfaceGrid({ minX: 0, minY: 0, maxX: plan.width, maxY: plan.depth }, seed, planSurfaceAt(plan), planIrrigatedAt(plan), !!plan.perimeter)
    : ruralSurface(geographySeed, biome, demand, campaign, originX, originY, climate, area);
  // A new random stream alone barely moves a rectangular grid. Explore
  // distinct offsets within the existing survey margin after a shortfall.
  const dx = attempt ? (attempt % 2 ? 10 : -4) : 0;
  const dy = attempt === 1 ? -10 : 0;
  const b = area && growth ? growth.streets(area, surface, seed, attempt) : plan ? new RoadBuilder()
    : pickSkeleton(surface, topology, demand, originX + dx, originY + dy, seed, campaign, attempt >= 2).builder;
  if (plan) buildPlanStreets(b, plan);
  else if (!area) growStreets(b, rng, count, campaign, surface);

  const buildings: Building[] = [];
  const used = new Map<string, number>();
  // Expanded towns place these families separately by verified destination.
  // Only these three surveyed plans have verified city evidence for both
  // families and retain their original seeded regional choices.
  const verifiedPlan = plan && ['chicago', 'new-york-city', 'los-angeles'].includes(plan.id);
  const stock = ARCHETYPES.filter(a => {
    // Preserve the original atlas street plan and its recorded approaches.
    if (a.traits?.form?.includes("school")) return false;
    if (regional && a.traits?.form?.includes('hometown')) return false;
    if (a.campaign?.family === 'synagogue') return verifiedPlan && (regional?.regionBoosts?.[a.id] ?? 1) > 1;
    if (a.campaign?.family === 'mosque') return verifiedPlan && regionalWeight(regional, a.id) > 1;
    return true;
  });
  const run: RuralPlacement = {
    stock,
    campaign, count, rng, b, surface,
    issues: [], rejected: [], buildings, kept: [], corridors: [], used,
    publicSegs: () => b.segments.filter((s) => s.roadClass !== "driveway" && s.roadClass !== "ramp"),
    pick: campaign ? campaignPicker(campaign, used, buildings, stock, environment?.regional) : undefined,
    regional: environment?.regional,
    plan,
  };
  if (plan) placePlanLandmarks(run, plan);
  const { pool, urban } = plan && campaign ? planLotPool(run, plan, campaign, seed) : ruralLotPool(run, seed, total);
  if (area && growth && total && regional && campaign) {
    const districts = growth.neighborhoods(pool, b, area, seed, regional, campaign);
    placeRuralBuildings(run, districts.core, seed);
    run.count = total;
    // Keep the original center and inner streets in seed order for recorded drives.
    let next = 0;
    const fillStreets = (limit: number) => {
      while (run.kept.length < limit && next < districts.streets.length) {
        const { lot, stock } = districts.streets[next++]!;
        if (lot.openSpaceName || run.kept.some(other => other.id === lot.id)) continue;
        placeCampaignLot(run, lot, undefined, pool, (parcel, random, tried) => districts.pick(stock, parcel, random, tried));
      }
    };
    // Smaller settlements need fewer sites and can leave more frontage to housing.
    // Give the agricultural district first choice of farm and home plots.
    fillStreets(campaign.index === 1 ? total - growth.community.length
      : Math.floor(total * (growth.community.length <= 2 ? 2 / 3 : .6)));
    // Work on copies so a failed expansion never consumes a parcel.
    for (const def of growth.community) {
      const size = archetypeFootprint(def);
      for (const { lot } of districts.communityLots(def, run.kept, run.buildings)) {
        const parcel = { ...lot, frontage: { ...lot.frontage } };
        if (parcel.buildable.w < size.w + .08 || parcel.buildable.d < size.d + .08) {
          const expanded = expandLotToFit(parcel, size.w + 2, size.d + 2, run.publicSegs(), run.kept, run.surface);
          if (!expanded || expanded.length) continue;
        }
        if (placeCampaignLot(run, parcel, undefined, pool, (_, __, tried) => tried.size ? undefined : def)) break;
      }
    }
    // Preserve recorded approaches through the established center and inner streets.
    fillStreets(total - 2);
    // Prefer vacant frontage in the same neighborhoods as the remaining lots.
    const remaining = districts.streets.slice(next).map(entry => entry.lot);
    placeSchools(run, campaign, pool, seed, remaining);
    fillStreets(total);
    if (run.kept.length < total) run.issues.push({
      code: "capacity", detail: `placed ${run.kept.length} of ${total} from ${pool.length} lots`,
    });
  } else placeRuralBuildings(run, pool, seed);
  if (regional && campaign && !plan) placeHometownShops(run, campaign, seed);
  const { network, bounds } = finishRuralNetwork(run, urban, originX, originY);
  dressAridRoads(network, climate, bounds, (x, y) => surfaceAt(surface, x, y) === "wash");
  const kept = run.kept;
  const { props, ground } = dressRuralLots(run, network, aridLandscape(climate));
  if (plan) plantPlanParks(plan, props, network, surface, seed);
  if (plan) ground.push(...planBallfieldPatches(plan));
  const { minX, minY, maxX, maxY } = bounds;

  const terrain = surface.geography?.relief ?? emptyTerrain(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4);
  const index = terrainIndex(network, kept, buildings);
  enforceOpenCorridors(surface, network, kept, buildings, index);
  stampDeveloped(surface, network, kept, ground, index.onRoad);
  // A plan's ground is authored: no biome quota repaints its parks and vacant blocks.
  if (!plan) finalizeStampedSurface(surface, biome, seed, { network, lots: kept, buildings, index }, climate);
  if (campaign && urban) finalizeUrbanReport(campaign, urban, kept, network, !!plan);

  const roads = derivedRoadBoxes(network);
  const { spawn, roadSpawn } = ruralSpawns(network, buildings, props, campaign, surface);
  if (plan?.spawn && spawnOpen(plan.spawn, buildings, props, roadSpawn, surface)) {
    Object.assign(spawn, plan.spawn);
  }
  const propBudget = total ? total * 4 : campaign?.generation.dressingBudget ?? DRESSING.districtMax[id];
  if (plan) stampPlanFarms(surface, plan);
  // The island has a painted checkpoint instead of mainland building lots.
  // Honor its inspection apron and landing pad during natural prop placement.
  const gate = plan?.estateApproach?.gate;
  const features = deriveTerrainFeatures({
    biome,
    seed,
    minX,
    minY,
    maxX,
    maxY,
    network,
    lots: kept,
    buildings,
    props,
    ground,
    spawnX: spawn.x,
    spawnY: spawn.y,
    roadSpawnX: roadSpawn.x,
    roadSpawnY: roadSpawn.y,
    propBudget,
    surface,
    season,
    climate,
    reserved: gate
      ? [...(urban?.openSpaces ?? []), { x: gate.x - 17, y: gate.y - 14, w: 32, d: 21 },
         { x: gate.x - 17, y: gate.y + 7, w: 13, d: 12 }]
      : urban?.openSpaces,
    farms: plan?.farms,
  }, index);
  // A plan's bluffs are already rock on the surface it painted; these are the same rock for the renderer.
  if (plan) features.push(...planBluffFeatures(plan, climate.geography.bedrock));

  return {
    buildings,
    props,
    lots: kept,
    ground,
    network,
    terrain,
    roads,
    spawnX: spawn.x,
    spawnY: spawn.y,
    spawnHeading: spawn.heading,
    roadSpawnX: roadSpawn.x,
    roadSpawnY: roadSpawn.y,
    roadSpawnHeading: roadSpawn.heading,
    minX,
    minY,
    maxX,
    maxY,
    district: id,
    seed,
    topology,
    biome,
    surface,
    features,
    campaignLevel: campaign?.id,
    sceneryLimit: total ? propBudget : undefined,
    diagnostic: { ok: run.issues.length === 0 && kept.length === run.count, issues: run.issues },
    nhood: { rejected: run.rejected, urban },
    urban,
    cityDecor: planDecor(plan),
  };
}

function ruralSurface(seed: number, biome: BiomeProfile, count: number, campaign: CampaignLevelDef | undefined, originX: number, originY: number, climate: ClimateEnvelope, area?: Survey): SurfaceGrid {
  const blockW = campaign?.generation.parcel.blockW ?? 40;
  const blockD = campaign?.generation.parcel.blockD ?? 36;
  const bounds = area ?? estimateRuralSurfaceBounds(count, originX, originY, blockW, blockD);
  return generateSurfaceGrid({
    seed,
    biome,
    minX: bounds.minX,
    minY: bounds.minY,
    maxX: bounds.maxX,
    maxY: bounds.maxY,
    spawnBand: { x: originX + 2, y: originY + 8, w: 18, d: 18 },
    openFields: campaign ? campaignPaintsOpenFields(campaign.id) : true,
    climate,
  });
}

/** Add side streets until the frontage can hold the town, trying terrain-aware routing first. */
function growStreets(b: RoadBuilder, rng: Rng, count: number, campaign: CampaignLevelDef | undefined, surface: SurfaceGrid): void {
  const maxExpand = campaign?.generation.parcel.maxExpand ?? PARCEL.maxExpand;
  for (let pass = 0; pass <= maxExpand; pass++) {
    const slots = estimateSlots(b.segments, b.nodes);
    if (slots >= count * 1.7) break;
    if (!expandStreets(b, rng, pass, surface) && !expandStreets(b, rng, pass)) {
      if (slots >= count) break;
      continue;
    }
    b.normalizeJunctions();
  }
}

/** Cut lots along a compact street cluster; campaign lots also get urban roles and reserved open spaces. */
function ruralLotPool(run: RuralPlacement, seed: number, total?: number): { pool: Lot[]; urban: UrbanGeographyReport | undefined } {
  const { b, campaign, count } = run;
  const developed = total ? b.segments : selectStreetCluster(
    b.segments,
    b.nodes,
    campaign ? Math.ceil(count * 2.4) + 4 : Math.ceil(count * 1.7) + 6,
    new Rng(seed ^ 0x51a11),
  );
  const alloc = allocateFrontage(developed, b.nodes, total ?? (campaign ? count * 4 : count * 3), new Rng(seed ^ 0x51a11), [], b.segments, run.surface);
  const pool = total ? alloc.lots : selectLotCluster(alloc.lots, campaign ? Math.min(alloc.lots.length, count * 3) : count * 2, new Rng(seed ^ 0xc1a55));
  run.rejected.push(...alloc.rejected);
  if (!campaign) return { pool, urban: undefined };
  const urban = reserveNamedOpenSpaces(campaign, pool, classifyUrbanGeography(campaign, pool, b.segments, b.nodes));
  applyUrbanTags(pool, urban);
  return { pool, urban };
}

function placeRuralBuildings(run: RuralPlacement, pool: Lot[], seed: number): void {
  const { campaign, count, kept } = run;
  if (campaign && !run.plan) placeCampaignLandmark(run, campaign, pool);
  if (campaign && !run.plan?.commandPost) placeCommandHq(run, campaign, pool);
  if (campaign && !run.plan && !run.regional?.growth) {
    // Preserve the first half of the original district before reserving campus frontage.
    if (run.regional && !campaign.composition && campaignEligible(archetypeById("elementary-school").campaign, campaign.id)) {
      placeOrdinaryLots(run, pool, new Map(), pool, Math.floor(count / 2));
    }
    placeSchools(run, campaign, pool, seed);
  }
  const { lots, assignedId } = planOrdinaryLots(run, pool);
  placeOrdinaryLots(run, lots, assignedId, pool);
  if (kept.length < count && !run.plan) placeExtraFrontage(run, seed);
  if (kept.length < count) placeOrdinaryLots(run, lots, assignedId, pool);
  const missing = campaign && !run.plan && (!run.buildings.some(b => b.campaignLandmark) || !run.buildings.some(b => b.commandHq));
  if (kept.length < count || missing) {
    run.issues.push({
      code: "capacity",
      detail: missing ? "missing campaign objective or HQ" : `placed ${kept.length} of ${count} after bounded expansion (${run.rejected.length} rejected)`,
    });
  }
}

/** Reserve fitting lots in a district, never pin houses individually or enlarge
 * a parcel into its neighbor. The normal collision and access checks still run. */
function localFrontages(plan: CityPlan | undefined, lots: Lot[], needed: number) {
  const result = new Map<string, string>();
  for (const band of plan?.frontages ?? []) {
    const stock = band.types.map(id => archetypeById(id));
    let used = 0;
    for (const lot of lots) {
      if (used >= band.limit || result.size >= needed) break;
      const x = lot.x + lot.w / 2, y = lot.y + lot.d / 2;
      if (x < band.x || y < band.y || x > band.x + band.w || y > band.y + band.d ||
        result.has(lot.id) || lot.openSpaceName) continue;
      for (let j = 0; j < stock.length; j++) {
        const def = stock[(used + j) % stock.length], size = archetypeFootprint(def);
        if (def.campaign?.landmarkOnly || size.w > lot.buildable.w || size.d > lot.buildable.d) continue;
        result.set(lot.id, def.id);
        used++;
        break;
      }
    }
  }
  return result;
}

/** Lots left after the landmark; with composition rules, planned lots come first with their assigned buildings. */
function planOrdinaryLots(run: RuralPlacement, pool: readonly Lot[]): { lots: Lot[]; assignedId: Map<string, string> } {
  const { campaign, kept } = run;
  const lots = pool.filter(lot => !kept.some(keptLot => keptLot.id === lot.id));
  if (!campaign) return { lots, assignedId: new Map() };
  const needed = run.count - run.buildings.length;
  const reserved = localFrontages(run.plan, lots, needed);
  if (!campaign.composition) {
    // A plan can have a working waterfront even on a level without a
    // skyline quota. Preserve all unassigned lots in generator order.
    if (reserved.size) lots.sort((a, b) => +reserved.has(b.id) - +reserved.has(a.id));
    return { lots, assignedId: reserved };
  }
  // Still plan the full skyline quota. Local streets consume the low end of the
  // height-sorted queue. The whole city's ordinary stock must pass composition.
  const plan = planCampaignComposition(campaign, reserved.size ? lots.filter(l => !reserved.has(l.id)) : lots,
    needed, run.stock, run.rng, run.regional);
  for (const [lotId, buildingId] of reserved) plan.assignments.unshift({ lotId, buildingId });
  for (const detail of plan.issues.filter(text => !text.includes('planned'))) {
    run.issues.push({ code: 'composition-plan', detail });
  }
  const order = (lot: Lot) => {
    const index = plan.assignments.findIndex(entry => entry.lotId === lot.id);
    return index < 0 ? 1e9 : index;
  };
  return {
    lots: [...lots].sort((a, c) => order(a) - order(c)),
    assignedId: new Map(plan.assignments.map(entry => [entry.lotId, entry.buildingId])),
  };
}

/**
 * Stand each of the plan's landmarks where the plan pins it, on a lot cut to its footprint and
 * served from the nearest street. The first is the county's objective; the others pay as signatures.
 */
function placePlanLandmarks(run: RuralPlacement, plan: CityPlan): void {
  // Fit a reserved HQ through the same lot, road clearance and driveway path.
  // It uses one ordinary slot, and never earns a signature or objective bonus.
  const hq = plan.commandPost && run.campaign ? authorityProfile(run.campaign.index).hq : undefined;
  const pins = hq && plan.commandPost ? [...plan.landmarks, {
    buildingId: hq.buildingId, label: hq.short, x: plan.commandPost[0], y: plan.commandPost[1],
  }] : plan.landmarks;
  pins.forEach((pin, index) => {
    const building = createBuildingFromArchetype(pin.buildingId, pin.label.toUpperCase(), pin.x, pin.y);
    const lot = pinnedLot(building, index, run.campaign?.id);
    // Keep the public right of way out of the landmark's private apron.
    // Never shrink a building, its decor, or its buildable envelope to fit.
    const streets = run.publicSegs();
    if (parcelHitsRoad(lot.boundary, streets)) {
      for (const inset of [0.4, 0.2, 0.1, 0.05, 0.01]) {
        const candidate = pinnedLot(building, index, run.campaign?.id, inset);
        if (!parcelHitsRoad(candidate.boundary, streets)) {
          Object.assign(lot, candidate);
          break;
        }
      }
    }
    if (!attachPinnedAccess(run, lot, building)) {
      run.issues.push({ code: "plan-landmark", detail: `${plan.id}: no street access for ${pin.buildingId}` });
      return;
    }
    building.lotId = lot.id;
    if (index === plan.landmarks.length) building.commandHq = true;
    else if (index === 0) building.campaignLandmark = true;
    else {
      building.cityLandmark = true;
      building.regionalSignature = pin.label;
    }
    run.buildings.push(building);
    run.kept.push(lot);
    run.used.set(building.archetypeId, 1);
  });
}

/** The band and role a plan's pinned lots and parks take on each level: its civic heart. */
const PLAN_HEART: Record<CampaignLevelId, { band: UrbanBand; role: NonNullable<Lot["districtRole"]> }> = {
  county: { band: "rural", role: "rural" },
  village: { band: "village-main-street", role: "village-main-street" },
  township: { band: "village-main-street", role: "civic-center" },
  suburb: { band: "suburban", role: "commercial-corridor" },
  "city-borough": { band: "borough-mixed", role: "borough-center" },
  "city-downtown": { band: "downtown-core", role: "downtown-core" },
  "governors-mansion": { band: "estate", role: "estate" },
};

function pinnedLot(building: Building, index: number, level: CampaignLevelId = "city-downtown", inset = 0.6): Lot {
  const heart = PLAN_HEART[level];
  const boxes = [
    { x: building.x, y: building.y, w: building.w * building.cellSize, d: building.d * building.cellSize },
    ...building.decorBoxes,
  ];
  const minX = Math.min(...boxes.map(box => box.x));
  const minY = Math.min(...boxes.map(box => box.y));
  const maxX = Math.max(...boxes.map(box => box.x + box.w));
  const maxY = Math.max(...boxes.map(box => box.y + box.d));
  const setbacks = { front: inset, side: inset, rear: inset };
  return completeLot({
    id: `pin${index}`,
    x: minX - setbacks.side,
    y: minY - setbacks.front,
    w: maxX - minX + setbacks.side * 2,
    d: maxY - minY + setbacks.front + setbacks.rear,
    heading: Math.PI / 2,
    zone: "commercial",
    identity: identityFromBuilding(building),
    accessId: "",
    templateId: "",
    urbanBand: heart.band,
    districtRole: heart.role,
    setbacks,
    buildable: { x: minX, y: minY, w: maxX - minX, d: maxY - minY },
  });
}

/** Driveway from the nearest public street that reaches the pinned building without crossing another pin. */
function attachPinnedAccess(run: RuralPlacement, lot: Lot, building: Building): boolean {
  const cx = building.x + building.w * building.cellSize * 0.5;
  const cy = building.y + building.d * building.cellSize * 0.5;
  const ranked = run.publicSegs()
    .map(seg => {
      const hit = projectPointToPolyline(seg.points, cx, cy);
      return { seg, hit, dist: Math.hypot(hit.x - cx, hit.y - cy) };
    })
    .sort((a, c) => a.dist - c.dist);
  for (const candidate of ranked.slice(0, 4)) {
    const live = run.b.segments.find(seg => seg.id === candidate.seg.id);
    if (!live) continue;
    const t = Math.min(0.92, Math.max(0.08, candidate.hit.t));
    lot.frontage = { segmentId: live.id, side: 1, t0: Math.max(0, t - 0.05), t1: Math.min(1, t + 0.05) };
    const curb = samplePolyline(live.points, t);
    const dx = cx - curb.x, dy = cy - curb.y;
    lot.heading = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : Math.PI) : dy > 0 ? Math.PI / 2 : -Math.PI / 2;
    const drive = attachDriveway(run.b, lot, building, run.kept);
    if (drive && !drive.reject) {
      run.corridors.push(drive.corridor);
      return true;
    }
  }
  return false;
}

/**
 * Lots along every street of the plan, less the ones in a park or over water. Roles come
 * from the plan's cores, and its parks are the named open spaces.
 */
function planLotPool(run: RuralPlacement, plan: CityPlan, campaign: CampaignLevelDef, seed: number): { pool: Lot[]; urban: UrbanGeographyReport } {
  const { b, count } = run;
  const pinned = new Set(run.kept.map(lot => lot.id));
  const alloc = allocateFrontage(run.publicSegs(), b.nodes, count * 8, new Rng(seed ^ 0x51a11), run.kept, b.segments, run.surface);
  run.rejected.push(...alloc.rejected);
  const footprints = new Map(run.buildings.map(building => [building.archetypeId, { x: building.x, y: building.y, w: building.w * building.cellSize, d: building.d * building.cellSize }]));
  const pool = alloc.lots.filter(lot => (!plan.fitTerrain || (lot.buildable.x >= 0 && lot.buildable.y >= 0 &&
    lot.buildable.x + lot.buildable.w <= plan.width && lot.buildable.y + lot.buildable.d <= plan.depth)) &&
    !pinned.has(lot.id) && !boxInPlanPark(plan, lot) && !boxOnPlanRail(plan, lot) && !boxOnPlanBluff(plan, lot) && !boxUnderPlanMonorail(plan, lot) && !boxOnPlanFixture(plan, lot) && !boxInLandmarkClearance(plan, footprints, lot) && lotWaterShare(run.surface, { x: lot.x, y: lot.y, w: lot.w, d: lot.d }) <= 0.08);
  const urban = classifyUrbanGeography(campaign, pool, b.segments, b.nodes, (x, y) => planRadius(plan, x, y));
  urban.openSpaces = plan.parks.map((park, index) => ({
    id: `park${index}`, kind: "park", name: park.name, x: park.x, y: park.y, w: park.w, d: park.d, band: PLAN_HEART[campaign.id].band,
  }));
  applyUrbanTags(pool, urban);
  return { pool, urban };
}

/** Trees over each park lawn, clear of the streets and the water. */
function plantPlanParks(plan: CityPlan, props: Prop[], network: RoadNetwork, surface: SurfaceGrid, seed: number): void {
  const rng = new Rng(seed ^ 0x7ee5);
  for (const park of plan.parks) {
    const planted: { x: number; y: number }[] = [];
    for (let tries = 0; planted.length < (park.trees ?? 0) && tries < (park.trees ?? 0) * 6; tries++) {
      const x = rng.range(park.x + 1.5, park.x + park.w - 1.5);
      const y = rng.range(park.y + 1.5, park.y + park.d - 1.5);
      if (surfaceAt(surface, x, y) === "water" || pointOnRoad(network, x, y)) continue;
      if (planted.some(tree => len(tree.x - x, tree.y - y) < 2.4)) continue;
      planted.push({ x, y });
      props.push(spawnAsset(park.tree ?? "mature-tree", x - 0.4, y - 0.4, 0, rng.int(0, 2)));
    }
  }
}

function placeOrdinaryLots(run: RuralPlacement, lots: readonly Lot[], assignedId: ReadonlyMap<string, string>, pool: Lot[], limit = run.count): void {
  for (const lot of lots) {
    if (run.kept.length >= limit) break;
    if (lot.openSpaceName || run.kept.some((k) => k.id === lot.id)) continue;
    placeCampaignLot(run, lot, assignedId.get(lot.id), pool);
  }
}

/** Second chance: frontage from a wider street cluster around the lots already kept. */
function placeExtraFrontage(run: RuralPlacement, seed: number): void {
  const { b, campaign, count, kept } = run;
  const extraSegs = selectStreetCluster(b.segments, b.nodes, Math.ceil(count * 3.2), new Rng(seed ^ 0x222));
  const extra = allocateFrontage(extraSegs, b.nodes, count * 3, new Rng(seed ^ 0x222), kept, b.segments, run.surface);
  run.rejected.push(...extra.rejected);
  if (campaign && extra.lots.length) {
    const extraFresh = extra.lots.filter(lot => !kept.some(keptLot => keptLot.id === lot.id));
    applyUrbanTags(extraFresh, classifyUrbanGeography(campaign, extraFresh, b.segments, b.nodes));
  }
  for (const lot of extra.lots) {
    if (kept.length >= count) break;
    if (kept.some((k) => k.id === lot.id)) continue;
    placeCampaignLot(run, lot, undefined, extra.lots);
  }
}

/** Trim the network to the kept lots, re-home their accesses, and push campaign buildings off the pavement. */
function finishRuralNetwork(run: RuralPlacement, urban: UrbanGeographyReport | undefined, originX: number, originY: number): { network: RoadNetwork; bounds: EdgeBounds } {
  const { b, kept, campaign } = run;
  b.dropAccessesForLots(new Set(kept.map((l) => l.id)));
  if (campaign?.composition && !run.plan) {
    const keepPads = [
      ...kept,
      ...(urban?.openSpaces ?? []).map(space => ({ x: space.x, y: space.y, w: space.w, d: space.d })),
    ];
    b.dropPublicRoadsAwayFromLots(keepPads, 12);
  }
  // Bounds come from the town before its edge roads, which then run out to them.
  const bounds = run.plan?.perimeter
    ? { minX: 0, minY: 0, maxX: run.plan.width, maxY: run.plan.depth }
    : ruralBounds(originX, originY, b, kept, run.surface);
  // A plan runs its own streets off the map; a generated exit would cross open water.
  if (!run.plan) addEdgeRoads(b, bounds, [
    ...kept,
    ...run.buildings.flatMap(buildingOccupy),
    ...(urban?.openSpaces ?? []).map(space => ({ x: space.x, y: space.y, w: space.w, d: space.d })),
  ]);
  if (run.regional?.growth) b.trimDeadEnds((x, y) => surfaceAt(run.surface, x, y) === "water");
  const network = b.finish({ normalize: false });
  if (run.plan?.perimeter) network.survey = bounds;
  for (const lot of kept) {
    const acc = network.accesses.find((a) => a.id === lot.accessId || a.lotId === lot.id);
    if (acc) {
      lot.accessId = acc.id;
      lot.frontage.segmentId = acc.segmentId;
    }
  }
  if (campaign) nudgeBuildingsOffStreets(run.buildings, kept, network);
  return { network, bounds };
}

function dressRuralLots(run: RuralPlacement, network: RoadNetwork, arid: boolean): { props: Prop[]; ground: GroundPatch[] } {
  const { buildings, kept, campaign, count, rng, corridors } = run;
  const occBoxes = buildings.flatMap(buildingOccupy);
  const perLot = campaign?.generation.propsPerLot ?? (count >= 80 ? 8 : 10);
  const eligible = campaign
    ? (assetId: string) => campaignEligible(getAsset(assetId).campaign, campaign.id)
    : undefined;
  const dressed = dressLots(kept, buildings, rng, occBoxes, perLot, corridors, eligible, arid);
  const props: Prop[] = [...dressed.props];
  const ground: GroundPatch[] = [...dressed.patches];
  placeRoadside(network, kept, buildings, props, rng, count, corridors);
  for (let i = props.length - 1; i >= 0; i--) {
    const p = props[i]!;
    // A supported road does not make its bank a foundation for a sign.
    if ((run.surface.geography && intersectsWater(run.surface, p)) || !propAllowed(p, network, campaign)) props.splice(i, 1);
  }
  return { props, ground };
}

function propAllowed(p: Prop, network: RoadNetwork, campaign: CampaignLevelDef | undefined): boolean {
  const def = getAsset(p.assetId);
  if (campaign && !campaignEligible(def.campaign, campaign.id)) return false;
  if (propInTravelLane(network, p)) return false;
  return def.roadsideOk || !propTouchesPavement(network, p);
}

/** Roadside dressing may sit on the shoulder, never in a public travel lane where traffic drives. */
function propInTravelLane(network: RoadNetwork, p: Prop): boolean {
  const hit = roadSurfaceAt(network, p.x + p.w * 0.5, p.y + p.d * 0.5);
  if (!hit.on || !hit.segmentId) return false;
  const seg = network.segments.find(s => s.id === hit.segmentId);
  if (!seg || seg.roadClass === "driveway") return false;
  return hit.dist - Math.max(p.w, p.d) * 0.5 < seg.width * 0.5 - 0.1;
}

/** World bounds: the origin pad, every node and lot with margin, and the whole surface grid. */
function ruralBounds(originX: number, originY: number, network: { nodes: readonly RoadNode[] }, kept: readonly Lot[], surface: SurfaceGrid): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = originX - 2;
  let minY = originY - 2;
  let maxX = originX + 20;
  let maxY = originY + 20;
  for (const n of network.nodes) {
    minX = Math.min(minX, n.x - 6);
    minY = Math.min(minY, n.y - 6);
    maxX = Math.max(maxX, n.x + 6);
    maxY = Math.max(maxY, n.y + 6);
  }
  for (const lot of kept) {
    minX = Math.min(minX, lot.x - 1);
    minY = Math.min(minY, lot.y - 1);
    maxX = Math.max(maxX, lot.x + lot.w + 1);
    maxY = Math.max(maxY, lot.y + lot.d + 1);
  }
  minX = Math.min(minX, surface.ox);
  minY = Math.min(minY, surface.oy);
  maxX = Math.max(maxX, surface.ox + surface.cols * surface.cell);
  maxY = Math.max(maxY, surface.oy + surface.rows * surface.cell);
  return { minX, minY, maxX, maxY };
}

type RoadBlock = ReturnType<typeof enumerateRoadBlocks>[number];
const BLOCK_OPEN_SPACE_NAMES = {
  plaza: ['Market Plaza', 'Station Plaza', 'Founders Plaza'],
  park: ['Borough Green', 'Elm Park', 'Canal Park'],
} as const;

/** Drop lots that were not kept, classify every road block, and recount roles and bands. */
function finalizeUrbanReport(campaign: CampaignLevelDef, urban: UrbanGeographyReport, kept: readonly Lot[], network: RoadNetwork, planned = false): void {
  const keptIds = new Set(kept.map(lot => lot.id));
  urban.lots = urban.lots.filter(info => keptIds.has(info.lotId));
  // A plan names its own open spaces; its water and bridges would otherwise read as empty blocks.
  urban.blocks = planned ? [] : enumerateRoadBlocks(network.nodes).map(block => classifyBlock(campaign, urban, kept, block));
  const byRole: Record<string, number> = {};
  const byBand: Record<string, number> = {};
  for (const info of urban.lots) {
    byRole[info.districtRole] = (byRole[info.districtRole] ?? 0) + 1;
    byBand[info.urbanBand] = (byBand[info.urbanBand] ?? 0) + 1;
  }
  urban.byRole = byRole;
  urban.byBand = byBand;
}

const lotCentreIn = (lot: Lot, block: RoadBlock): boolean => {
  const cx = lot.x + lot.w * 0.5, cy = lot.y + lot.d * 0.5;
  return cx >= block.x && cx <= block.x + block.w && cy >= block.y && cy <= block.y + block.d;
};

/** City blocks left empty become a named plaza (downtown) or park (borough). */
function classifyBlock(campaign: CampaignLevelDef, urban: UrbanGeographyReport, kept: readonly Lot[], block: RoadBlock): UrbanGeographyReport['blocks'][number] {
  const inside = kept.filter(lot => lotCentreIn(lot, block));
  const prior = urban.openSpaces.find(space => Math.abs(space.x - block.x) < 3 && Math.abs(space.y - block.y) < 3);
  const empty = inside.length === 0 && block.w * block.d >= 80;
  const kind = campaign.id === 'city-downtown' ? 'plaza' : 'park';
  if (empty && !prior && (campaign.id === 'city-borough' || campaign.id === 'city-downtown')) reserveBlock(urban, block, kind);
  return {
    ...block,
    lotIds: inside.map(lot => lot.id),
    coverage: inside.reduce((sum, lot) => sum + lot.w * lot.d, 0) / Math.max(1, block.w * block.d),
    role: prior?.kind ?? (empty ? kind : 'borough-neighborhood'),
    reserved: !!(prior || empty),
  };
}

function reserveBlock(urban: UrbanGeographyReport, block: RoadBlock, kind: 'plaza' | 'park'): void {
  const names = BLOCK_OPEN_SPACE_NAMES[kind];
  const used = new Set(urban.openSpaces.map(space => space.name));
  const name = names.find(entry => !used.has(entry)) ?? names[urban.openSpaces.length % names.length]!;
  urban.openSpaces.push({
    id: block.id,
    kind,
    name,
    x: block.x,
    y: block.y,
    w: block.w,
    d: block.d,
    band: kind === 'park' ? 'borough-mixed' : 'downtown-core',
  });
}

/** Dozer spawn first, then a separate test-car spawn; campaign spawns lean toward the building cluster. */
function ruralSpawns(network: RoadNetwork, buildings: Building[], props: Prop[], campaign: CampaignLevelDef | undefined, surface: SurfaceGrid): { spawn: { x: number; y: number; heading: number }; roadSpawn: { x: number; y: number; heading: number } } {
  const cluster = campaign && buildings.length
    ? {
      x: buildings.reduce((sum, building) => sum + building.x + building.w * building.cellSize * 0.5, 0) / buildings.length,
      y: buildings.reduce((sum, building) => sum + building.y + building.d * building.cellSize * 0.5, 0) / buildings.length,
    }
    : undefined;
  const spawn = pickSpawn(network, buildings, props, 0, undefined, cluster, surface);
  const roadSpawn = pickSpawn(network, buildings, props, 1, spawn, cluster, surface);
  return { spawn, roadSpawn };
}

function addTopologyFlavor(b: RoadBuilder, topology: TopologyFamily, ox: number, oy: number, rng: Rng): void {
  const host = b.segments.find((s) => s.roadClass === "rural") ?? b.segments[0];
  if (!host) return;
  if (topology === "loop") {
    const p = samplePolyline(host.points, 0.35);
    const j = b.joinAt(p.x, p.y, p.elev, host.layer);
    const r = 14;
    const ring = [0, 1, 2, 3].map((i) => {
      const a = (i / 4) * Math.PI * 2 + 0.2;
      return b.node(j.x + 16 + Math.cos(a) * r, j.y + Math.sin(a) * r, p.elev);
    });
    for (let i = 0; i < ring.length; i++) {
      b.segment(ring[i]!, ring[(i + 1) % ring.length]!, linePoints(pt(ring[i]!), pt(ring[(i + 1) % ring.length]!)), {
        roadClass: "residential",
      });
    }
    b.segment(j, ring[0]!, linePoints(pt(j), pt(ring[0]!)), { roadClass: "residential" });
    b.segment(ring[0]!, ring[2]!, linePoints(pt(ring[0]!), pt(ring[2]!)), { roadClass: "residential" });
  } else if (topology === "curve-farm") {
    const p = samplePolyline(host.points, 0.6);
    const j = b.joinAt(p.x, p.y, p.elev, host.layer);
    const end = b.node(p.x + 22, p.y + 18, p.elev + 0.3);
    b.segment(j, end, curvePoints(pt(j), { x: p.x + 8, y: p.y + 16, elev: p.elev + 0.15 }, pt(end)), { roadClass: "rural" });
  } else if (topology === "tjunction" || topology === "frontage") {
    const p = samplePolyline(host.points, 0.45);
    const j = b.joinAt(p.x, p.y, p.elev, host.layer);
    const dead = b.node(p.x + rng.range(10, 16), p.y + (topology === "tjunction" ? 20 : -14), p.elev);
    b.segment(j, dead, linePoints(pt(j), pt(dead)), { roadClass: topology === "frontage" ? "service" : "residential" });
  }
  void ox;
  void oy;
}

function selectStreetCluster(
  segments: readonly RoadSegment[],
  nodes: readonly RoadNode[],
  needSlots: number,
  rng: Rng,
  grid?: SurfaceGrid,
): RoadSegment[] {
  const publicSegs = segments.filter((s) => s.roadClass !== "driveway" && s.roadClass !== "ramp");
  if (!publicSegs.length) return [];
  const byId = new Map(publicSegs.map((s) => [s.id, s]));
  const start = publicSegs[rng.int(0, publicSegs.length - 1)]!;
  const selected = new Set<string>([start.id]);
  const selectedList = () => publicSegs.filter((s) => selected.has(s.id));
  while (estimateSlots(selectedList(), nodes) < needSlots) {
    const frontier = clusterFrontier(selected, byId, nodes);
    if (!frontier.length) {
      const leftover = publicSegs.find((s) => !selected.has(s.id));
      if (!leftover) break;
      selected.add(leftover.id);
      continue;
    }
    selected.add(closestToCluster(frontier, selectedList(), grid).id);
  }
  return selectedList();
}

/** Unselected segments touching the selection, once per touching end. */
function clusterFrontier(selected: ReadonlySet<string>, byId: ReadonlyMap<string, RoadSegment>, nodes: readonly RoadNode[]): RoadSegment[] {
  const frontier: RoadSegment[] = [];
  for (const id of selected) {
    const seg = byId.get(id);
    if (seg) pushUnselectedNeighbours(seg, selected, byId, nodes, frontier);
  }
  return frontier;
}

function pushUnselectedNeighbours(seg: RoadSegment, selected: ReadonlySet<string>, byId: ReadonlyMap<string, RoadSegment>, nodes: readonly RoadNode[], out: RoadSegment[]): void {
  for (const nid of [seg.startId, seg.endId]) {
    const node = nodes.find((n) => n.id === nid);
    if (!node) continue;
    for (const sid of node.segmentIds) {
      const other = selected.has(sid) ? undefined : byId.get(sid);
      if (other) out.push(other);
    }
  }
}

/** Frontier segment nearest the selection's endpoint centroid; with a grid, cheap terrain outweighs distance. */
function closestToCluster(frontier: readonly RoadSegment[], selected: readonly RoadSegment[], grid: SurfaceGrid | undefined): RoadSegment {
  let cx = 0;
  let cy = 0;
  let n = 0;
  for (const s of selected) {
    const a = s.points[0]!;
    const b = s.points[s.points.length - 1]!;
    cx += a.x + b.x;
    cy += a.y + b.y;
    n += 2;
  }
  cx /= Math.max(1, n);
  cy /= Math.max(1, n);
  let best = frontier[0]!;
  let bestD = Infinity;
  for (const s of frontier) {
    const d = clusterDistance(s, cx, cy, grid);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function clusterDistance(s: RoadSegment, cx: number, cy: number, grid: SurfaceGrid | undefined): number {
  const mid = samplePolyline(s.points, 0.5);
  const d = (mid.x - cx) * (mid.x - cx) + (mid.y - cy) * (mid.y - cy);
  if (!grid) return d;
  const cost = meanRoadCost(grid, sampleSegmentCenterline(s));
  return d * 0.25 + (Number.isFinite(cost.mean) ? cost.mean : 8) * 40 + cost.reject * 12;
}

function selectLotCluster(lots: readonly Lot[], want: number, rng: Rng): Lot[] {
  if (lots.length <= want) return [...lots];
  const origin = lots[rng.int(0, lots.length - 1)]!;
  const picked: Lot[] = [origin];
  const remaining = lots.filter((l) => l.id !== origin.id);
  while (picked.length < want && remaining.length) picked.push(remaining.splice(nearestToCluster(picked, remaining), 1)[0]!);
  return picked;
}

/** Index of the remaining lot closest to the picked centroid; sharing a street frontage counts as much nearer. */
function nearestToCluster(picked: readonly Lot[], remaining: readonly Lot[]): number {
  const cx = picked.reduce((s, l) => s + l.x + l.w * 0.5, 0) / picked.length;
  const cy = picked.reduce((s, l) => s + l.y + l.d * 0.5, 0) / picked.length;
  let bi = 0;
  let best = Infinity;
  for (let i = 0; i < remaining.length; i++) {
    const l = remaining[i]!;
    const score = ((l.x + l.w * 0.5 - cx) ** 2 + (l.y + l.d * 0.5 - cy) ** 2) * (picked.some((p) => p.frontage.segmentId === l.frontage.segmentId) ? 0.4 : 1);
    if (score < best) {
      best = score;
      bi = i;
    }
  }
  return bi;
}

function buildBlockGrid(b: RoadBuilder, count: number, ox: number, oy: number, rng: Rng, blockW = 40, blockD = 36, extraRow = false): void {
  const { ew: original, ns } = ruralGridDims(count);
  // Open a final row of frontage within the two reserved margins. The
  // survey stays fixed and road spacing stays at the district's block depth.
  const ew = original + Number(extraRow);
  if (extraRow) oy -= blockD / 2;
  const rows: ReturnType<RoadBuilder["node"]>[][] = [];
  for (let r = 0; r < ew; r++) rows.push(blockGridRow(b, r, ns, ox + 2, oy + 12 + r * blockD + rng.range(-0.3, 0.3), blockW));
  for (let c = 0; c <= ns; c++) {
    for (let r = 0; r < ew - 1; r++) {
      b.segment(rows[r]![c]!, rows[r + 1]![c]!, linePoints(pt(rows[r]![c]!), pt(rows[r + 1]![c]!)), {
        roadClass: c === 0 || c === ns ? "rural" : "residential",
      });
    }
  }
  if (blockW >= 34) {
    const dead = rows[0]![0]!;
    const spur = b.node(dead.x - 18, dead.y + rng.range(-1, 1), dead.elev);
    b.segment(dead, spur, linePoints(pt(dead), pt(spur)), { roadClass: "service" });
  }
}

/** One east-west street of the block grid: `ns + 1` nodes joined left to right. */
function blockGridRow(b: RoadBuilder, r: number, ns: number, x0: number, y: number, blockW: number): ReturnType<RoadBuilder["node"]>[] {
  const row = [];
  for (let c = 0; c <= ns; c++) {
    row.push(b.node(x0 + c * blockW, y, r * 0.02));
  }
  for (let c = 0; c < ns; c++) {
    b.segment(row[c]!, row[c + 1]!, linePoints(pt(row[c]!), pt(row[c + 1]!)), {
      roadClass: r === 0 ? "rural" : "residential",
    });
  }
  return row;
}

function pickSkeleton(
  grid: SurfaceGrid,
  topology: TopologyFamily,
  count: number,
  originX: number,
  originY: number,
  seed: number,
  campaign: CampaignLevelDef | undefined,
  extraRow: boolean,
): { builder: RoadBuilder; originX: number; originY: number } {
  let best: { builder: RoadBuilder; originX: number; originY: number; reject: number; mean: number } | undefined;
  for (const dy of [0, -1, 1, -2, 2]) {
    for (const dx of [0, -1, 1, -2, 2]) {
      const ox = originX + dx;
      const oy = originY + dy;
      const b = new RoadBuilder();
      buildSkeleton(b, topology, count, ox, oy, new Rng(seed), campaign, extraRow);
      b.normalizeJunctions();
      const score = skeletonCost(b, grid);
      if (!best || score.reject < best.reject || (score.reject === best.reject && score.mean < best.mean)) {
        best = { builder: b, originX: ox, originY: oy, reject: score.reject, mean: score.mean };
      }
      if (score.reject === 0 && estimateSlots(b.segments, b.nodes) >= count * 1.5) return best;
    }
  }
  return best ?? { builder: new RoadBuilder(), originX, originY };
}

/** Terrain cost along every public street centreline. */
function skeletonCost(b: RoadBuilder, grid: SurfaceGrid): ReturnType<typeof meanRoadCost> {
  const samples: { x: number; y: number }[] = [];
  for (const seg of b.segments) {
    if (seg.roadClass === "driveway" || seg.roadClass === "ramp") continue;
    samples.push(...sampleSegmentCenterline(seg));
  }
  return meanRoadCost(grid, samples);
}

/** Street spacing for the small hand-shaped skeletons. */
interface SkeletonPlan {
  count: number;
  ox: number;
  oy: number;
  rng: Rng;
  pairPitch: number;
  collectors: number;
  spineLen: number;
  branch: number;
}

const SKELETONS: Record<TopologyFamily, (b: RoadBuilder, plan: SkeletonPlan) => void> = {
  county: countySkeleton,
  crossroads: crossroadsSkeleton,
  tjunction: tjunctionSkeleton,
  "curve-farm": curveFarmSkeleton,
  loop: loopSkeleton,
  frontage: frontageSkeleton,
};

function buildSkeleton(
  b: RoadBuilder,
  topology: TopologyFamily,
  count: number,
  ox: number,
  oy: number,
  rng: Rng,
  campaign: CampaignLevelDef | undefined,
  extraRow: boolean,
): RoadSegment[] {
  if (count >= 8) {
    buildBlockGrid(b, count, ox, oy, rng, campaign?.generation.parcel.blockW, campaign?.generation.parcel.blockD, extraRow);
    addTopologyFlavor(b, topology, ox, oy, rng);
    return b.segments.filter((s) => s.roadClass !== "driveway");
  }
  const pairPitch = 14.2 * 2 + 9.5;
  const collectors = Math.max(2, Math.ceil(count / 14));
  const slotsPerSide = Math.ceil(count / (collectors * 2)) + 4;
  const spineLen = Math.max(80, slotsPerSide * 12.8 + 18);
  const branch = Math.max(pairPitch * 0.6, 20 + count * 0.14);
  SKELETONS[topology](b, { count, ox, oy, rng, pairPitch, collectors, spineLen, branch });
  if (count >= 24) addSpurStreets(b, count);
  return b.segments.filter((s) => s.roadClass !== "driveway");
}

function countySkeleton(b: RoadBuilder, { count, ox, oy, rng, pairPitch, collectors, spineLen, branch }: SkeletonPlan): void {
  for (let r = 0; r < collectors; r++) {
    const y = oy + 16 + r * pairPitch + rng.range(-1.0, 1.0);
    const elev = r * 0.08;
    const a = b.node(ox, y, elev);
    const m = b.node(ox + spineLen * 0.5, y + rng.range(-1.6, 1.6), elev + 0.1);
    const c = b.node(ox + spineLen, y + rng.range(-1.0, 1.0), elev + 0.2);
    b.segment(a, m, linePoints(pt(a), pt(m)), { roadClass: "rural" });
    b.segment(m, c, linePoints(pt(m), pt(c)), { roadClass: "rural" });
  }
  const crosses = Math.max(1, collectors + (count >= 30 ? 2 : 0));
  const main = b.segments[0]!;
  for (let i = 0; i < crosses; i++) {
    const t = 0.16 + (i / Math.max(1, crosses)) * 0.68 + rng.range(-0.015, 0.015);
    const p = samplePolyline(main.points, Math.min(0.9, t));
    const at = b.joinAt(p.x, p.y, p.elev, 0);
    const n0 = b.node(p.x, oy + 4, p.elev);
    const n1 = b.node(p.x + rng.range(-0.8, 0.8), oy + 16 + (collectors - 1) * pairPitch + branch * 0.4, p.elev);
    b.segment(n0, at, linePoints(pt(n0), pt(at)), { roadClass: "residential" });
    b.segment(at, n1, linePoints(pt(at), pt(n1)), { roadClass: "residential" });
  }
}

function crossroadsSkeleton(b: RoadBuilder, { count, ox, oy, rng, spineLen, branch }: SkeletonPlan): void {
  const cx = ox + spineLen * 0.42;
  const cy = oy + branch * 0.55;
  const c = b.node(cx, cy, 0.1);
  const w = b.node(ox, cy + rng.range(-1, 1), 0);
  const e = b.node(ox + spineLen, cy + rng.range(-1, 1), 0.25);
  const n = b.node(cx + rng.range(-1, 1), oy + branch * 1.15, 0.15);
  const s = b.node(cx + rng.range(-1, 1), oy, 0);
  b.segment(w, c, linePoints(pt(w), pt(c)), { roadClass: "rural" });
  b.segment(c, e, linePoints(pt(c), pt(e)), { roadClass: "rural" });
  b.segment(n, c, linePoints(pt(n), pt(c)), { roadClass: "residential" });
  b.segment(c, s, linePoints(pt(c), pt(s)), { roadClass: "residential" });
  if (count >= 24) {
    const svc = b.node(cx + 8, cy + 7, 0.1);
    b.segment(c, svc, linePoints(pt(c), pt(svc)), { roadClass: "service" });
  }
  if (count >= 16) {
    const mid = samplePolyline(b.segments[0]!.points, 0.55);
    const j = b.joinAt(mid.x, mid.y, mid.elev, 0);
    const spur = b.node(mid.x, mid.y + branch * 0.35, mid.elev);
    b.segment(j, spur, linePoints(pt(j), pt(spur)), { roadClass: "residential" });
  }
}

function tjunctionSkeleton(b: RoadBuilder, { ox, oy, rng, spineLen, branch }: SkeletonPlan): void {
  const c = b.node(ox + spineLen * 0.4, oy + 16, 0.1);
  const w = b.node(ox, oy + 16, 0);
  const e = b.node(ox + spineLen, oy + 16, 0.2);
  const n = b.node(ox + spineLen * 0.4, oy + 16 + branch, 0.15);
  b.segment(w, c, linePoints(pt(w), pt(c)), { roadClass: "rural" });
  b.segment(c, e, linePoints(pt(c), pt(e)), { roadClass: "rural" });
  b.segment(c, n, linePoints(pt(c), pt(n)), { roadClass: "residential" });
  const stem = samplePolyline(b.segments[2]!.points, 0.58);
  const j = b.joinAt(stem.x, stem.y, stem.elev, 0);
  const dead = b.node(stem.x + branch * 0.42, stem.y + rng.range(-1.2, 1.2), stem.elev);
  b.segment(j, dead, linePoints(pt(j), pt(dead)), { roadClass: "residential" });
}

function curveFarmSkeleton(b: RoadBuilder, { count, ox, oy, rng, spineLen, branch }: SkeletonPlan): void {
  const a = b.node(ox, oy + 10, 0);
  const ctrl = { x: ox + spineLen * 0.45, y: oy + 10 + branch * 0.55, elev: 0.4 };
  const c = b.node(ox + spineLen, oy + 12 + rng.range(-2, 4), 0.7);
  const mid = b.node(ctrl.x, ctrl.y, ctrl.elev);
  b.segment(a, mid, curvePoints(pt(a), ctrl, pt(mid)), { roadClass: "rural" });
  b.segment(mid, c, curvePoints(pt(mid), { x: (ctrl.x + c.x) * 0.5, y: ctrl.y - 4, elev: 0.55 }, pt(c)), {
    roadClass: "rural",
  });
  const spur = b.node(ctrl.x + 6, ctrl.y + branch * 0.35, 0.4);
  b.segment(mid, spur, linePoints(pt(mid), pt(spur)), { roadClass: "service" });
  if (count >= 20) {
    const p = samplePolyline(b.segments[0]!.points, 0.48);
    const j = b.joinAt(p.x, p.y, p.elev, 0);
    const local = b.node(p.x - 4, p.y + 16, p.elev);
    b.segment(j, local, linePoints(pt(j), pt(local)), { roadClass: "residential" });
  }
}

function loopSkeleton(b: RoadBuilder, { count, ox, oy }: SkeletonPlan): void {
  const r = Math.max(18, 14 + count * 0.28);
  const cx = ox + r + 8;
  const cy = oy + r + 8;
  const nodes = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * Math.PI * 2;
    return b.node(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.05);
  });
  for (let i = 0; i < nodes.length; i++) {
    b.segment(nodes[i]!, nodes[(i + 1) % nodes.length]!, linePoints(pt(nodes[i]!), pt(nodes[(i + 1) % nodes.length]!)), {
      roadClass: "residential",
    });
  }
  const stem = b.node(cx + r + 16, cy, 0);
  b.segment(nodes[0]!, stem, linePoints(pt(nodes[0]!), pt(stem)), { roadClass: "rural" });
  b.segment(nodes[2]!, nodes[5]!, linePoints(pt(nodes[2]!), pt(nodes[5]!)), { roadClass: "residential" });
}

function frontageSkeleton(b: RoadBuilder, { count, ox, oy, spineLen }: SkeletonPlan): void {
  const a = b.node(ox, oy + 20, 0);
  const c = b.node(ox + spineLen, oy + 20, 0.15);
  b.segment(a, c, linePoints(pt(a), pt(c)), { roadClass: "rural" });
  const s0 = b.node(ox + 6, oy + 12, 0);
  const s1 = b.node(ox + spineLen - 6, oy + 12, 0.1);
  b.segment(s0, s1, linePoints(pt(s0), pt(s1)), { roadClass: "service" });
  const links = count >= 20 ? 3 : 2;
  for (let i = 0; i < links; i++) {
    const t = 0.2 + (i / Math.max(1, links - 1)) * 0.6;
    const p = samplePolyline(b.segments[0]!.points, t);
    const q = samplePolyline(b.segments[1]!.points, t);
    const n0 = b.joinAt(p.x, p.y, p.elev, 0);
    const n1 = b.joinAt(q.x, q.y, q.elev, 0);
    b.segment(n0, n1, linePoints(pt(n0), pt(n1)), { roadClass: "residential" });
  }
}

/** Perpendicular residential spurs off the first streets, one per ten buildings. */
function addSpurStreets(b: RoadBuilder, count: number): void {
  const extras = Math.ceil(count / 10);
  for (let i = 0; i < extras; i++) {
    const host = b.segments.filter((s) => s.roadClass !== "driveway")[i % Math.max(1, b.segments.length)]!;
    const t = 0.28 + (i * 0.19) % 0.5;
    const p = samplePolyline(host.points, t);
    const j = b.joinAt(p.x, p.y, p.elev, host.layer);
    const heading = p.heading + (i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    const reach = 28 + count * 0.08;
    const end = b.node(j.x + Math.cos(heading) * reach, j.y + Math.sin(heading) * reach, p.elev, undefined, host.layer);
    b.segment(j, end, linePoints(pt(j), pt(end)), { roadClass: "residential", layer: host.layer });
  }
}

function estimateSlots(segments: readonly RoadSegment[], nodes: readonly { id: string; segmentIds: string[] }[]): number {
  const publicSegs = segments.filter((s) => s.roadClass !== "driveway" && s.roadClass !== "ramp");
  const publicIds = new Set(publicSegs.map((s) => s.id));
  let n = 0;
  for (const seg of publicSegs) {
    const path = polylineLength(seg.points);
    const start = (nodes.find((x) => x.id === seg.startId)?.segmentIds.filter((id) => publicIds.has(id)).length ?? 1) >= 3 ? 3.6 : 1.4;
    const end = (nodes.find((x) => x.id === seg.endId)?.segmentIds.filter((id) => publicIds.has(id)).length ?? 1) >= 3 ? 3.6 : 1.4;
    const parcel = currentParcel();
    const pitch = parcel === PARCEL ? 9 : Math.max(6, parcel.minFront + parcel.lotGap);
    n += Math.max(0, Math.floor((path - start - end) / pitch)) * 2;
  }
  return n;
}

function zoneForIndex(i: number, count: number, segmentId: string, segs: readonly RoadSegment[]): Lot["zone"] {
  const seg = segs.find((s) => s.id === segmentId);
  const roadClass = seg?.roadClass ?? "residential";
  if (roadClass === "service" || roadClass === "commercial") return i % 3 === 0 ? "industrial" : "commercial";
  if (i === 0) return "commercial";
  if (i >= count - 2) return "industrial";
  return i % 6 === 0 ? "commercial" : "residential";
}


function placeRoadside(
  network: RoadNetwork,
  lots: Lot[],
  buildings: Building[],
  props: Prop[],
  rng: Rng,
  count: number,
  corridors: readonly { x: number; y: number }[][],
): void {
  const occ = [...buildings.flatMap(buildingOccupy), ...lots.map((l) => ({ x: l.x, y: l.y, w: l.w, d: l.d }))];
  for (const p of props) occ.push({ x: p.x, y: p.y, w: p.w, d: p.d });
  const roadside = { occ, props, corridors, placed: 0, cap: Math.min(count + 8, 4 + Math.floor(count * 0.35)) };
  for (const seg of network.segments) {
    if (seg.roadClass !== "driveway") placeAlongSegment(seg, rng, roadside);
  }
}

const ROADSIDE_IDS = ["stop-sign", "power-pole", "fire-hydrant", "guardrail", "traffic-barrel", "billboard", "light"];

/** One or two roadside props on alternating sides of a segment, skipping spots that are taken. */
function placeAlongSegment(
  seg: RoadSegment,
  rng: Rng,
  roadside: { occ: { x: number; y: number; w: number; d: number }[]; props: Prop[]; corridors: readonly { x: number; y: number }[][]; placed: number; cap: number },
): void {
  const path = Math.max(8, polylineLength(seg.points));
  const n = path > 30 ? 2 : 1;
  for (let i = 0; i < n && roadside.placed < roadside.cap; i++) {
    const t = 0.18 + i * 0.38 + rng.range(0, 0.08);
    const p = samplePolyline(seg.points, Math.min(0.86, t));
    const side = i % 2 === 0 ? 1 : -1;
    const pos = offsetPoint(p.x, p.y, p.heading, (seg.width * 0.5 + 0.55) * side);
    const id = rng.pick(ROADSIDE_IDS);
    const asset = spawnAsset(id, pos.x - 0.15, pos.y - 0.15, p.heading + (side > 0 ? 0 : Math.PI), rng.int(0, 2));
    if (roadside.occ.some((box) => aabbOverlap(asset.x, asset.y, asset.w, asset.d, box.x, box.y, box.w, box.d))) continue;
    if (roadside.corridors.some((poly) => pointNearPoly(asset.x + asset.w * 0.5, asset.y + asset.d * 0.5, poly))) continue;
    roadside.props.push(asset);
    roadside.occ.push({ x: asset.x, y: asset.y, w: asset.w, d: asset.d });
    roadside.placed++;
  }
}

function pointNearPoly(x: number, y: number, poly: readonly { x: number; y: number }[]): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const c = poly[(i + 1) % poly.length]!;
    const abx = c.x - a.x;
    const aby = c.y - a.y;
    const t = clamp01(((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby + 1e-8));
    if (len(x - (a.x + abx * t), y - (a.y + aby * t)) < 1.1) return true;
  }
  return false;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function propTouchesPavement(network: RoadNetwork, p: Prop): boolean {
  return pointOnRoad(network, p.x + p.w * 0.5, p.y + p.d * 0.5);
}

/** Clear of `avoid` by 6 units, on open terrain, and with room for a vehicle. */
function spawnOpen(p: { x: number; y: number }, buildings: Building[], props: Prop[], avoid: { x: number; y: number } | undefined, grid: SurfaceGrid | undefined): boolean {
  if (avoid && len(p.x - avoid.x, p.y - avoid.y) < 6) return false;
  if (grid && traversalAt(grid, p.x, p.y) !== "open") return false;
  if (grid?.geography && (p.x < grid.ox + 2 || p.y < grid.oy + 2 ||
      p.x > grid.ox + grid.cols - 2 || p.y > grid.oy + grid.rows - 2)) return false;
  return spawnPointClear(buildings, props, p.x, p.y, 1.4);
}

function pickSpawn(
  network: RoadNetwork,
  buildings: Building[],
  props: Prop[],
  pick: number,
  avoid?: { x: number; y: number },
  prefer?: { x: number; y: number },
  grid?: SurfaceGrid,
): { x: number; y: number; heading: number } {
  const segs = network.segments.filter((s) => s.roadClass === "rural" || s.roadClass === "residential");
  const pool = segs.length ? segs : network.segments.filter((s) => s.roadClass !== "driveway");
  const candidates: { x: number; y: number; heading: number }[] = [];
  for (const seg of pool) {
    for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const p = samplePolyline(seg.points, t);
      candidates.push(p);
    }
  }
  // Rank first, then test clearance only until we have the requested
  // open spot. Stable sorting retains the segment order for equal distances.
  if (prefer) candidates.sort((a, b) => len(a.x - prefer.x, a.y - prefer.y) - len(b.x - prefer.x, b.y - prefer.y));
  let chosen;
  for (const p of candidates) {
    if (!spawnOpen(p, buildings, props, avoid, grid)) continue;
    chosen = p;
    if (pick-- === 0) break;
  }
  // The second spawn falls back to the first if it is the only clear spot.
  if (chosen) return chosen;
  const scanned = grid ? scanForSpawn(pool, buildings, props, avoid, grid) : undefined;
  if (scanned) return scanned;
  const fallback = samplePolyline(pool[0]!.points, 0.4);
  return { x: fallback.x, y: fallback.y, heading: fallback.heading };
}

/** Finer 5% walk along each segment for the first open spot. */
function scanForSpawn(pool: readonly RoadSegment[], buildings: Building[], props: Prop[], avoid: { x: number; y: number } | undefined, grid: SurfaceGrid): { x: number; y: number; heading: number } | undefined {
  for (const seg of pool) {
    for (let t = 0.05; t <= 0.95; t += 0.05) {
      const p = samplePolyline(seg.points, t);
      if (spawnOpen(p, buildings, props, avoid, grid)) return p;
    }
  }
  return undefined;
}

/** No building or unbroken prop within the `rad` square around the point. */
export function spawnPointClear(buildings: readonly Building[], props: readonly Prop[], x: number, y: number, rad: number): boolean {
  for (const b of buildings) {
    if (aabbOverlap(x - rad, y - rad, rad * 2, rad * 2, b.x, b.y, b.w * b.cellSize, b.d * b.cellSize)) return false;
  }
  for (const p of props) {
    if (p.broken) continue;
    if (aabbOverlap(x - rad, y - rad, rad * 2, rad * 2, p.x, p.y, p.w, p.d)) return false;
  }
  return true;
}

// Borough centers share a band with lower streets. Check the actual lot
// when substituting for a planned building that did not fit.
function fitsSkyline(entry: Archetype, lot: Lot): boolean {
  return entry.floors > 1 || (lot.districtRole !== "borough-center" && lot.districtRole !== "downtown-core");
}

function assignedPicker(
  stock: readonly Archetype[],
  campaign: CampaignLevelDef,
  used: Map<string, number>,
  assignedId: string,
  ordinaryTarget: number,
  local = false,
  fallback?: ArchetypePick,
) {
  const assigned = archetypeById(assignedId);
  return (lot: Lot, rng: Rng, tried: ReadonlySet<string>) => {
    if (!tried.has(assigned.id) && (local || campaignEligible(assigned.campaign, campaign.id, { used: used.get(assigned.id) ?? 0 }))) {
      const size = archetypeFootprint(assigned);
      if (size.w + 0.08 <= lot.buildable.w && size.d + 0.08 <= lot.buildable.d) return assigned;
    }
    if (!campaign.composition) return fallback?.(lot, rng, tried);
    const fallbacks = sameBandCandidates(assigned, campaign, stock, used, ordinaryTarget)
      .filter(entry => !tried.has(entry.id) && fitsSkyline(entry, lot))
      .sort((a, b) => {
        if (assigned.floors >= 8) {
          const prefer = (entry: Archetype) => entry.floors >= 8 ? 0 : 1;
          const ranked = prefer(a) - prefer(b);
          if (ranked) return ranked;
        }
        return Math.abs(a.floors - assigned.floors) - Math.abs(b.floors - assigned.floors);
      });
    const fitting = fallbacks.filter(entry => {
      const size = archetypeFootprint(entry);
      return size.w + 0.08 <= lot.buildable.w && size.d + 0.08 <= lot.buildable.d;
    });
    return fitting[0] ?? pickWeighted(fitting, entry => campaignWeight(entry.campaign, campaign.id) || 1, (min, max) => rng.range(min, max));
  };
}

function placeCampaignLot(run: RuralPlacement, lot: Lot, assignedId: string | undefined, neighbors: Lot[], local?: ArchetypePick): boolean {
  const { campaign, kept, rejected } = run;
  lot.zone = zoneForIndex(kept.length, run.count, lot.frontage.segmentId, run.b.segments);
  if (lot.boundary.length >= 3 && kept.some((k) => k.boundary.length >= 3 && convexOverlap(lot.boundary, k.boundary))) {
    rejected.push({ kind: "lot", reason: "overlap", points: lot.boundary });
    return false;
  }
  if (campaign && assignedId) growLotForAssigned(run, lot, archetypeFootprint(archetypeById(assignedId)), neighbors);
  const ordinaryTarget = campaign ? campaign.generation.buildingCount - 1 : 0;
  const picker = local ?? (campaign && assignedId ? assignedPicker(run.stock, campaign, run.used, assignedId, ordinaryTarget,
    run.plan?.frontages?.some(band => band.types.includes(assignedId)), run.pick) : run.pick);
  const building = placeBuildingInLot(lot, run.rng, run.buildings, run.publicSegs(), run.corridors, picker);
  if (!building) {
    rejected.push({ kind: "building", reason: assignedId ? `no-fit:${assignedId}` : "no-fit", points: lot.boundary });
    return false;
  }
  if (lotEnvelopeRejected(run.surface, lot)) {
    rejected.push({ kind: "lot", reason: "terrain", points: lot.boundary });
    return false;
  }
  lot.identity = identityFromBuilding(building);
  lot.templateId = "";
  const drive = attachDriveway(run.b, lot, building, [...kept, ...neighbors], run.surface);
  if (!drive || drive.reject) {
    rejected.push(drive?.reject ?? { kind: "driveway", reason: "failed", points: lot.boundary });
    return false;
  }
  run.buildings.push(building);
  kept.push(lot);
  run.corridors.push(drive.corridor);
  run.used.set(building.archetypeId, (run.used.get(building.archetypeId) ?? 0) + 1);
  return true;
}

/** Grow a lot too small for its assigned building; undo the growth if it fails or would evict a kept lot. */
function growLotForAssigned(run: RuralPlacement, lot: Lot, size: { w: number; d: number }, neighbors: Lot[]): void {
  if (!(lot.buildable.w + 0.08 < size.w || lot.buildable.d + 0.08 < size.d)) return;
  const { kept } = run;
  const snapshot = {
    frontage: { ...lot.frontage },
    boundary: lot.boundary.map(point => ({ ...point })),
    buildable: { ...lot.buildable },
    x: lot.x,
    y: lot.y,
    w: lot.w,
    d: lot.d,
    heading: lot.heading,
  };
  const evicted = expandLotToFit(lot, size.w, size.d, run.publicSegs(), [...neighbors, ...kept], run.surface);
  if (!evicted || evicted.some(id => kept.some(entry => entry.id === id))) {
    Object.assign(lot, snapshot);
    return;
  }
  for (const id of evicted) {
    const index = neighbors.findIndex(entry => entry.id === id);
    if (index >= 0) neighbors.splice(index, 1);
  }
}

function neighborSharesArchetype(buildings: readonly Building[], lot: Lot, id: string): boolean {
  const cx = lot.x + lot.w * 0.5;
  const cy = lot.y + lot.d * 0.5;
  for (const building of buildings) {
    if (building.archetypeId !== id) continue;
    const bx = building.x + building.w * building.cellSize * 0.5;
    const by = building.y + building.d * building.cellSize * 0.5;
    if (Math.hypot(bx - cx, by - cy) < 28) return true;
  }
  return false;
}

// Reserve complete grounds on the north side of a street. The driveway ends
// at the bus loop so no road geometry crosses the island or the school.
function placeSchools(run: RuralPlacement, campaign: CampaignLevelDef, pool: Lot[], seed: number, candidates = pool) {
  for (const high of [true, false]) {
    if (run.kept.length >= run.count) break;
    const { id, westParking } = pickSchool(high, seed, run.regional?.regionId ?? "", campaign.id);
    const def = archetypeById(id);
    if (!campaignEligible(def.campaign, campaign.id)) continue;
    const w = 22, d = high ? 26 : 19;
    const roads = run.publicSegs();
    const anchor = candidates[high ? 0 : 1];
    const distance = (l: Lot) => anchor ? Math.hypot(l.x - anchor.x, l.y - anchor.y) : 0;
    const sites = candidates === pool ? pool : candidates.slice().sort((a, b) => distance(a) - distance(b));
    for (const source of sites) {
      if (source.openSpaceName || run.kept.some(l => l.id === source.id) ||
          !campaignEligible(def.campaign, campaign.id, { urbanBand: source.urbanBand as UrbanBand | undefined })) continue;
      const seg = roads.find(r => r.id === source.frontage.segmentId);
      if (!seg) continue;
      const curb = samplePolyline(seg.points, (source.frontage.t0 + source.frontage.t1) / 2);
      if (Math.cos(curb.heading) * source.frontage.side > -.9) continue;
      const x = curb.x - w / 2;
      const y = curb.y - seg.width / 2 - seg.shoulder - 1 - Math.abs(Math.tan(curb.heading)) * w / 2 - d;
      const lot = completeLot({
        ...source, frontage: { ...source.frontage }, x, y, w, d, heading: -Math.PI / 2,
        boundary: undefined, buildable: undefined, setbacks: { front: .8, side: .8, rear: .8 },
        identity: "shop", zone: "commercial", templateId: "",
      });
      if (run.kept.some(other => convexOverlap(lot.boundary, other.boundary)) ||
          run.corridors.some(c => convexOverlap(lot.boundary, c)) ||
          parcelHitsRoad(lot.boundary, roads) || intersectsWater(run.surface, lot)) continue;
      const size = archetypeFootprint(def);
      const left = westParking ? w - 1.5 - size.w : 1.5;
      const building = createBuildingFromArchetype(id, def.label, x + left, y + d - 6.5 - size.d);
      const drive = attachDriveway(run.b, lot, building, [...run.kept, ...pool], run.surface,
        { x: curb.x, y: y + d - 1.6 });
      if (!drive || drive.reject) continue;
      building.lotId = lot.id;
      run.kept.push(lot);
      run.buildings.push(building);
      run.corridors.push(drive.corridor);
      run.used.set(id, 1);
      break;
    }
  }
}

/** Keep the surveyed street grid and driveways intact. Only lease ordinary
 * retail sites, using the same clearance checks as the original tenant. */
function placeHometownShops(run: RuralPlacement, campaign: CampaignLevelDef, seed: number) {
  const venues = ARCHETYPES.filter(a => a.traits?.form?.includes("hometown") && a.campaign?.levels[campaign.id]);
  if (!venues.length) return;
  const rng = new Rng(seed ^ 0x44cc17);
  const lots = new Map(run.kept.map(l => [l.id, l]));
  const roads = run.publicSegs();
  for (const [i, host] of run.buildings.entries()) {
    if (host.commandHq || host.campaignLandmark || host.cityLandmark || !host.lotId || host.floors !== 1) continue;
    const lot = lots.get(host.lotId);
    if (lot?.identity !== "shop" || host.theme !== "storefront" || host.canopy || !rng.chance(.65)) continue;
    const fitting = venues.filter(a => campaignEligible(a.campaign, campaign.id, {
      used: run.used.get(a.id), urbanBand: lot.urbanBand as UrbanBand | undefined,
    }));
    const others = run.buildings.filter(b => b !== host);
    while (fitting.length) {
      const def = rng.pick(fitting);
      fitting.splice(fitting.indexOf(def), 1);
      const shop = fitArchetypeInLot(lot, def, others, roads, run.corridors);
      if (!shop) continue;
      shop.name = `LOT ${i+1} ${def.label}`;
      run.buildings[i] = shop;
      run.used.set(def.id, 1);
      break;
    }
  }
}

function campaignPicker(campaign: CampaignLevelDef, used: Map<string, number>, buildings: readonly Building[], stock: readonly Archetype[], regional?: RegionalPlacement) {
  return (lot: Lot, rng: Rng, tried: ReadonlySet<string>) => {
    const ordinaryTarget = campaign.generation.buildingCount - 1;
    const legal = campaign.composition
      ? legalOrdinaryCandidates(campaign, stock, used, ordinaryTarget)
      : stock.filter(a => campaignEligible(a.campaign, campaign.id, { zone: lot.zone, used: used.get(a.id) ?? 0 }));
    const pool = legal.filter(a => fitsSkyline(a, lot) &&
      !tried.has(a.id) &&
      campaignEligible(a.campaign, campaign.id, {
        zone: lot.zone,
        used: used.get(a.id) ?? 0,
        urbanBand: lot.urbanBand as UrbanBand | undefined,
      }),
    );
    const fitting = pool.filter(a => {
      const size = archetypeFootprint(a);
      return size.w + 0.08 <= lot.buildable.w && size.d + 0.08 <= lot.buildable.d;
    });
    const zoned = (fitting.length ? fitting : pool).filter(a =>
      (a.campaign?.zones ? a.campaign.zones.includes(lot.zone) : a.zones[lot.zone] > 0) || !a.campaign?.zones,
    );
    const pickFrom = zoned.length ? zoned : (fitting.length ? fitting : pool);
    return pickWeighted(pickFrom, (a) => {
      const base = (campaignWeight(a.campaign, campaign.id) || 1) * regionalWeight(regional, a.id);
      return neighborSharesArchetype(buildings, lot, a.id) ? base * 0.12 : base;
    }, (min, max) => rng.range(min, max));
  };
}

const CIVIC_RANK: Readonly<Record<string, number>> = {
  'downtown-core': 3, 'borough-center': 3, 'civic-center': 3, 'village-main-street': 3,
  'transition-ring': 2, 'mixed-use-corridor': 2, 'commercial-corridor': 2,
};
const civicRank = (lot: Lot): number => CIVIC_RANK[lot.districtRole ?? ''] ?? 1;

function placeCampaignLandmark(run: RuralPlacement, campaign: CampaignLevelDef, pool: Lot[]): void {
  const landmark = archetypeById(campaign.landmark.buildingId);
  const ranked = [...pool]
    .filter(lot => !lot.openSpaceName)
    .sort((a, c) => civicRank(c) - civicRank(a) || c.w * c.d - a.w * a.d || (c.x + c.w * 0.5) - (a.x + a.w * 0.5));
  for (const lot of ranked) {
    const building = landmarkOnLot(run, landmark, lot, pool);
    if (!building) continue;
    building.campaignLandmark = true;
    building.name = campaign.landmark.label.toUpperCase();
    return;
  }
}

/**
 * Stand the county's authority Command HQ on the lot farthest from the objective, so going for
 * dispatch first is a real detour. A procedural miss must trigger a frontage retry.
 */
function placeCommandHq(run: RuralPlacement, campaign: CampaignLevelDef, pool: Lot[]): void {
  const hq = authorityProfile(campaign.index).hq;
  const landmark = run.buildings.find(building => building.campaignLandmark);
  const lx = landmark ? landmark.x + landmark.w * landmark.cellSize * 0.5 : 0;
  const ly = landmark ? landmark.y + landmark.d * landmark.cellSize * 0.5 : 0;
  const away = (lot: Lot) => Math.hypot(lot.x + lot.w * 0.5 - lx, lot.y + lot.d * 0.5 - ly);
  const ranked = pool
    .filter(lot => !lot.openSpaceName && !run.kept.some(kept => kept.id === lot.id))
    .sort((a, c) => away(c) - away(a) || a.id.localeCompare(c.id));
  const archetype = archetypeById(hq.buildingId);
  for (const lot of ranked) {
    const zone = lot.zone, identity = lot.identity;
    const building = landmarkOnLot(run, archetype, lot, pool);
    if (!building) {
      lot.zone = zone;
      lot.identity = identity;
      continue;
    }
    building.commandHq = true;
    building.name = hq.short;
    return;
  }
  if (run.plan) run.count -= 1;
}

/** Try the landmark on one lot, growing the lot (and evicting pool lots) when it is too small. */
function landmarkOnLot(run: RuralPlacement, landmark: Archetype, lot: Lot, pool: Lot[]): Building | null {
  const size = archetypeFootprint(landmark);
  lot.zone = 'commercial';
  lot.identity = 'shop';
  if (lotEnvelopeRejected(run.surface, lot)) return null;
  if (lot.buildable.w + 0.08 < size.w || lot.buildable.d + 0.08 < size.d) {
    const evicted = expandLotToFit(lot, size.w, size.d, run.publicSegs(), pool, run.surface);
    if (!evicted) return null;
    for (let i = pool.length - 1; i >= 0; i--) {
      if (evicted.includes(pool[i]!.id)) pool.splice(i, 1);
    }
  }
  const pickLandmark = (_lot: Lot, _rng: Rng, tried: ReadonlySet<string>) => tried.has(landmark.id) ? undefined : landmark;
  const building = placeBuildingInLot(lot, run.rng, run.buildings, run.publicSegs(), run.corridors, pickLandmark);
  if (!building) return null;
  lot.identity = identityFromBuilding(building);
  lot.templateId = "";
  const drive = attachDriveway(run.b, lot, building, [...run.kept, ...pool], run.surface);
  if (!drive || drive.reject) return null;
  run.buildings.push(building);
  run.kept.push(lot);
  run.corridors.push(drive.corridor);
  run.used.set(building.archetypeId, 1);
  return building;
}

/** Forward, left, right, back relative to the lot's street heading. */
function lotDirections(heading: number): readonly [number, number][] {
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  return [
    [fx, fy],
    [-fy, fx],
    [fy, -fx],
    [-fx, -fy],
  ];
}

const boxesTouchRoad = (network: RoadNetwork, boxes: readonly { x: number; y: number; w: number; d: number }[]): boolean =>
  boxes.some(box => aabbOverlapsRoad(network, box.x, box.y, box.w, box.d));

function nudgeBuildingsOffStreets(buildings: Building[], lots: readonly Lot[], network: RoadNetwork): void {
  const byId = new Map(lots.map(lot => [lot.id, lot]));
  for (const building of buildings) {
    const lot = byId.get(building.lotId ?? '');
    if (!lot) continue;
    const footprint = { w: building.w * building.cellSize, d: building.d * building.cellSize };
    if (!boxesTouchRoad(network, [{ x: building.x, y: building.y, ...footprint }, ...building.decorBoxes])) continue;
    for (const [dx, dy] of lotDirections(lot.heading)) {
      if (slideOffStreet(building, footprint, lot, network, dx, dy)) break;
    }
  }
}

/** Step the building up to ten 0.28-unit moves along (dx, dy) inside its envelope; restore it unless it clears the road. */
function slideOffStreet(building: Building, footprint: { w: number; d: number }, lot: Lot, network: RoadNetwork, dx: number, dy: number): boolean {
  const originX = building.x;
  const originY = building.y;
  const originDecor = building.decorBoxes.map(box => ({ ...box }));
  for (let step = 0; step < 10; step++) {
    const next = { x: building.x + dx * 0.28, y: building.y + dy * 0.28, ...footprint };
    if (!aabbContained(next, lot.buildable)) break;
    building.x = next.x;
    building.y = next.y;
    for (const box of building.decorBoxes) {
      box.x += dx * 0.28;
      box.y += dy * 0.28;
    }
    if (!boxesTouchRoad(network, [{ x: building.x, y: building.y, ...footprint }, ...building.decorBoxes])) return true;
  }
  building.x = originX;
  building.y = originY;
  for (let i = 0; i < building.decorBoxes.length; i++) {
    building.decorBoxes[i] = originDecor[i]!;
  }
  return false;
}

function aabbContained(
  box: { x: number; y: number; w: number; d: number },
  env: { x: number; y: number; w: number; d: number },
): boolean {
  return box.x >= env.x - 0.02
    && box.y >= env.y - 0.02
    && box.x + box.w <= env.x + env.w + 0.02
    && box.y + box.d <= env.y + env.d + 0.02;
}
