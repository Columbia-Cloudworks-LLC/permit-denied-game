import { sceneryBudgetIssue } from "./sceneryBudget";
import { campaignLevelById } from "../game/campaign";
import { DRESSING } from "../game/constants";
import { aabbOverlap, convexOverlap, pointInAabb } from "../game/math";
import { validFuelIsland } from "./fuelIsland";
import { buildingOccupy } from "./dressing";
import type { DistrictId } from "../game/session";
import type { Building, Lot, Prop } from "../structure/types";
import { speciesCompatible } from "./biomes";
import { townSeasonState } from "./groundCondition";
import { resolveWeather, type SeasonId, type WeatherDetail } from "./season";
import { climateForBiome } from "./climate";
import type { LayoutEnvironment } from "./rural";
import { getAsset, validateCatalog } from "./catalog";
import { movementBlocked, terrainTraversalAt, validateFeatureLayout } from "./terrainFeatures";
import { aabbContainedInBox, aabbContainedInPoly, indexParcelRoads } from "./parcels";
import type { CampaignLevelDef } from "../game/campaign";
import { generateCampaignLayout } from "./campaignLayout";
import { generateRuralLayout, spawnPointClear, type TopologyFamily } from "./rural";
import {
  aabbOverlapsRoad,
  findRoadRoute,
  indexNetwork,
  nearestLane,
  pointOnRoad,
  publicStreetsReachable,
  roadsConnected,
  validateRoadNetwork,
} from "./roads";
import type { Town } from "./town";

const FOOTPRINT_GAP = 0.85;

export interface DistrictIssue {
  code: string;
  detail: string;
}

export interface DistrictReport {
  /** Phase 2 findings do not change existing dispatch or fixture admission. */
  footprintIssues?: string[];
  /** Includes advisory evidence, independent of legacy generation admission. */
  diagnosticStatus?: "pass" | "review" | "fail";
  ok: boolean;
  issues: DistrictIssue[];
}

export function generateDistrictLayout(
  id: Exclude<DistrictId, "classic">,
  seed: number,
  topology?: TopologyFamily,
  campaign?: CampaignLevelDef,
  environment?: LayoutEnvironment,
  weatherDetail: WeatherDetail = "on",
): Omit<Town, "vehicles" | "pile" | "rubble" | "marks" | "roadCar" | "visualRevision" | "collapsedSites" | "siteRevision"> {
  const season: SeasonId = environment?.season ?? "summer";
  const rural = campaign ? generateCampaignLayout(campaign, seed, { ...environment, season }) : generateRuralLayout(id, seed, topology, undefined, { ...environment, season });
  const climate = environment?.climate ?? climateForBiome(rural.biome);
  return {
    buildings: rural.buildings,
    sceneryLimit: rural.sceneryLimit,
    props: rural.props,
    spawnX: rural.spawnX,
    spawnY: rural.spawnY,
    spawnHeading: rural.spawnHeading,
    minX: rural.minX,
    minY: rural.minY,
    maxX: rural.maxX,
    maxY: rural.maxY,
    roads: rural.roads,
    lots: rural.lots,
    ground: rural.ground,
    network: rural.network,
    terrain: rural.terrain,
    district: rural.district,
    campaignLevel: rural.campaignLevel,
    seed: rural.seed,
    roadSpawnX: rural.roadSpawnX,
    roadSpawnY: rural.roadSpawnY,
    roadSpawnHeading: rural.roadSpawnHeading,
    diagnostic: rural.diagnostic,
    nhood: rural.nhood,
    topology: rural.topology,
    biome: rural.biome,
    climate,
    ...townSeasonState(season, climate),
    weather: resolveWeather(season, seed, climate),
    weatherDetail,
    surface: rural.surface,
    features: rural.features,
    featureRevision: 0,
    cityDecor: rural.cityDecor,
  };
}

export function validateTown(town: Town): DistrictReport {
  if (town.district === "classic") return validateClassicTown(town);
  const issues: DistrictIssue[] = [];
  const catalog = validateCatalog();
  for (const issue of catalog.issues) issues.push(issue);
  populationIssues(town, issues);
  propIssues(town, issues);
  for (let i = 0; i < town.buildings.length; i++) buildingPlacementIssues(town, i, issues);
  for (const p of town.props) {
    if (!p.broken && !getAsset(p.assetId).roadsideOk && pointOnRoad(town.network, p.x + p.w * 0.5, p.y + p.d * 0.5)) {
      issues.push({ code: "prop-road", detail: `${p.assetId} sits on pavement` });
    }
  }
  spawnIssues(town, issues);
  const footprints = new Set<string>();
  terrainIssues(town, issues, footprints);
  streetIssues(town, issues);
  const hitsRoad = indexParcelRoads(town.network.segments);
  for (let i = 0; i < town.lots.length; i++) lotIssues(town, i, issues, hitsRoad);
  drivewayRouteIssues(town, issues);
  for (const issue of town.diagnostic?.issues ?? []) {
    if (!issues.some((o) => o.code === issue.code && o.detail === issue.detail)) issues.push(issue);
  }

  pushPileCoverage(town, issues);
  return { ok: issues.length === 0, issues, diagnosticStatus: issues.length ? "fail" : footprints.size ? "review" : "pass", footprintIssues: [...footprints] };
}

/** The hand-built classic lot only has to keep its seven buildings, a clear spawn and pile coverage. */
function validateClassicTown(town: Town): DistrictReport {
  const issues: DistrictIssue[] = [];
  if (town.buildings.length !== 7) {
    issues.push({ code: "count", detail: "classic fixture lost a building" });
  }
  if (!spawnClear(town.buildings, town.props, town.spawnX, town.spawnY)) {
    issues.push({ code: "spawn", detail: "dozer spawn is blocked" });
  }
  pushPileCoverage(town, issues);
  return { ok: issues.length === 0, issues };
}

/** Campaign maps need one landmark and a clear spawn; districts need their building count. */
function populationIssues(town: Town, issues: DistrictIssue[]): void {
  if (town.campaignLevel) {
    const landmarks = town.buildings.filter(building => building.campaignLandmark);
    if (landmarks.length !== 1) {
      issues.push({ code: "landmark", detail: `expected 1 landmark, got ${landmarks.length}` });
    }
    if (!spawnClear(town.buildings, town.props, town.spawnX, town.spawnY)) {
      issues.push({ code: "spawn", detail: "dozer spawn is blocked" });
    }
    return;
  }
  const expected = districtCount(town.district);
  if (town.buildings.length !== expected) {
    issues.push({
      code: "count",
      detail: `expected ${expected} buildings, got ${town.buildings.length}`,
    });
  }
}

function propIssues(town: Town, issues: DistrictIssue[]): void {
  const ids = new Set<number>();
  for (const p of town.props) {
    if (ids.has(p.id)) issues.push({ code: "dup-prop", detail: `prop ${p.id}` });
    ids.add(p.id);
    try {
      getAsset(p.assetId);
    } catch {
      issues.push({ code: "asset", detail: `unknown ${p.assetId}` });
    }
    if (p.x < town.minX - 1 || p.y < town.minY - 1 || p.x > town.maxX + 1 || p.y > town.maxY + 1) {
      issues.push({ code: "bounds", detail: `${p.assetId} ${p.id} leaves world bounds` });
    }
  }

  const budget = town.campaignLevel
    ? campaignLevelById(town.campaignLevel).generation.dressingBudget
    : DRESSING.districtMax[town.district];
  const detail = sceneryBudgetIssue(town, town.sceneryLimit ?? budget);
  if (detail) issues.push({ code: "density", detail });
}

/** Building `i` stays in bounds, off streets, clear of later buildings, and free of standing props. */
function buildingPlacementIssues(town: Town, i: number, issues: DistrictIssue[]): void {
  const a = town.buildings[i]!;
  const occupied = buildingOccupy(a);
  for (const box of occupied) {
    if (box.x < town.minX - 0.4 || box.y < town.minY - 0.4 || box.x + box.w > town.maxX + 0.4 || box.y + box.d > town.maxY + 0.4) {
      issues.push({ code: "bounds", detail: `${a.name} leaves world bounds` });
    }
  }
  const aw = a.w * a.cellSize;
  const ad = a.d * a.cellSize;
  if (aabbOverlapsRoad(town.network, a.x, a.y, aw, ad)) {
    issues.push({ code: "road", detail: `${a.name} overlaps a street` });
  }
  for (const box of occupied) {
    if (aabbOverlapsRoad(town.network, box.x, box.y, box.w, box.d)) {
      issues.push({ code: "road", detail: `${a.name} decor overlaps a street` });
    }
  }
  for (let j = i + 1; j < town.buildings.length; j++) {
    const b = town.buildings[j]!;
    if (aabbOverlap(a.x - FOOTPRINT_GAP * 0.5, a.y - FOOTPRINT_GAP * 0.5, aw + FOOTPRINT_GAP, ad + FOOTPRINT_GAP, b.x, b.y, b.w * b.cellSize, b.d * b.cellSize)) {
      issues.push({ code: "overlap", detail: `${a.name} crowds ${b.name}` });
    }
  }
  for (const p of town.props) if (!p.broken) propBuildingIssues(town, p, a, occupied, issues);
}

function propBuildingIssues(town: Town, p: Prop, a: Building, occupied: readonly { x: number; y: number; w: number; d: number }[], issues: DistrictIssue[]): void {
  for (const box of occupied) {
    if (aabbOverlap(p.x, p.y, p.w, p.d, box.x, box.y, box.w, box.d)) {
      // Only the first box is the roof envelope. Decorative boxes are always solid.
      if (box === occupied[0] && validFuelIsland(town, a, p, box)) continue;
      issues.push({ code: "prop-building", detail: `${p.assetId} intersects ${a.name}` });
    }
  }
}

function spawnIssues(town: Town, issues: DistrictIssue[]): void {
  if (!spawnClear(town.buildings, town.props, town.spawnX, town.spawnY)) {
    issues.push({ code: "spawn", detail: "dozer spawn is blocked" });
  }
  if (!spawnClear(town.buildings, town.props, town.roadSpawnX, town.roadSpawnY)) {
    issues.push({ code: "road-spawn", detail: "test car spawn is blocked" });
  }
  if (movementBlocked(terrainTraversalAt(town.features, town.spawnX, town.spawnY, town.surface), town.frozen)) {
    issues.push({ code: "spawn-terrain", detail: "dozer spawn is in water or forest core" });
  }
  if (terrainTraversalAt(town.features, town.roadSpawnX, town.roadSpawnY, town.surface) !== "open") {
    issues.push({ code: "road-spawn-terrain", detail: "test car spawn is in water or forest core" });
  }
}

function terrainIssues(town: Town, issues: DistrictIssue[], footprints: Set<string>): void {
  for (const detail of validateFeatureLayout(
    town.features,
    town.network,
    town.buildings,
    town.spawnX,
    town.spawnY,
    town.roadSpawnX,
    town.roadSpawnY,
    town.surface,
    town.lots,
    town.frozen,
    footprints,
    town.roadBridges,
  )) {
    issues.push({ code: "terrain-feature", detail });
  }
  if (town.biome) {
    for (const prop of town.props) {
      if (!speciesCompatible(town.biome, prop.assetId)) {
        issues.push({ code: "biome-species", detail: `${prop.assetId} is not in ${town.biome.id}` });
      }
    }
  }
}

function spawnOnRoad(town: Town): boolean {
  return pointOnRoad(town.network, town.spawnX, town.spawnY) ||
    town.roads.some((road) => pointInAabb(town.spawnX, town.spawnY, road.x, road.y, road.w, road.d)) ||
    town.roads.some((road) =>
      aabbOverlap(town.spawnX - 0.4, town.spawnY - 0.4, 0.8, 0.8, road.x, road.y, road.w, road.d),
    );
}

/** Spawn on a street, a reachable connected network, and every access tied to a lot, segment and lane. */
function streetIssues(town: Town, issues: DistrictIssue[]): void {
  if (!spawnOnRoad(town)) issues.push({ code: "spawn-road", detail: "dozer spawn is not on a street" });

  if (!roadsConnected(town.network) || !publicStreetsReachable(town.network, town.roadSpawnX, town.roadSpawnY)) {
    issues.push({ code: "streets", detail: "public streets are not reachable from the road spawn" });
  }

  const net = validateRoadNetwork(town.network);
  for (const issue of net.issues) {
    // Authored deck transitions retain their own clearance and grade policy.
    if (!town.surface.geography && (issue.code === "grade" || issue.code === "clearance")) continue;
    issues.push({ code: issue.code, detail: issue.detail });
  }

  const lotIds = new Set(town.lots.map((l) => l.id));
  for (const acc of town.network.accesses) {
    if (!lotIds.has(acc.lotId)) issues.push({ code: "orphan-access", detail: `${acc.id} has no retained lot` });
    const seg = town.network.segments.find((s) => s.id === acc.segmentId);
    if (!seg) issues.push({ code: "dangle-access", detail: acc.id });
    else if (!seg.laneIds.includes(acc.laneId) && !town.network.lanes.some((l) => l.id === acc.laneId)) {
      issues.push({ code: "access-lane", detail: acc.id });
    }
  }
}

const hasParcel = (lot: Lot): boolean => lot.boundary?.length >= 3;

/** Lot `i`: frontage, road clearance, no overlap with later lots, access, driveway, and its building inside the envelope. */
function lotIssues(town: Town, i: number, issues: DistrictIssue[], hitsRoad: ReturnType<typeof indexParcelRoads>): void {
  const lot = town.lots[i]!;
  if (!lot.frontage?.segmentId) {
    issues.push({ code: "frontage", detail: `${lot.id} missing frontage` });
  }
  if (hasParcel(lot) && hitsRoad(lot.boundary)) {
    issues.push({ code: "parcel-road", detail: `${lot.id} occupies a road corridor` });
  }
  for (let j = i + 1; j < town.lots.length; j++) {
    const other = town.lots[j]!;
    if (hasParcel(lot) && hasParcel(other) && convexOverlap(lot.boundary, other.boundary)) {
      issues.push({ code: "parcel-overlap", detail: `${lot.id} overlaps ${other.id}` });
    }
  }
  const acc = town.network.accesses.find((a) => a.id === lot.accessId || a.lotId === lot.id);
  if (!acc) issues.push({ code: "access", detail: `${lot.id} missing road access` });
  if (!lot.drivewayId || !town.network.segments.some((s) => s.id === lot.drivewayId && s.roadClass === "driveway")) {
    issues.push({ code: "driveway", detail: `${lot.id} missing driveway geometry` });
  }
  if (lot.buildable && hasParcel(lot) && !aabbContainedInPoly(lot.buildable, lot.boundary)) {
    issues.push({ code: "envelope", detail: `${lot.id} buildable leaves parcel` });
  }
  const building = town.buildings[i];
  if (building && lot.buildable) lotBuildingIssues(lot, building, issues);
}

function lotBuildingIssues(lot: Lot, building: Building, issues: DistrictIssue[]): void {
  for (const box of buildingOccupy(building)) {
    if (!aabbContainedInBox(box, lot.buildable, 0.05)) {
      issues.push({ code: "envelope", detail: `${building.name} leaves ${lot.id} buildable envelope` });
    }
    if (hasParcel(lot) && !aabbContainedInPoly(box, lot.boundary)) {
      issues.push({ code: "parcel-contain", detail: `${building.name} is not inside ${lot.id}` });
    }
  }
}

function drivewayRouteIssues(town: Town, issues: DistrictIssue[]): void {
  const start = nearestLane(town.network, town.roadSpawnX, town.roadSpawnY);
  const drive = town.network.lanes.find((l) => {
    const seg = indexNetwork(town.network).segmentById.get(l.segmentId);
    return seg?.roadClass === "driveway" && l.dir === 1;
  });
  if (start && drive && !findRoadRoute(town.network, start.id, drive.id)) {
    issues.push({ code: "driveway-route", detail: "no lane path from the road spawn into a driveway" });
  }
}

function districtCount(id: DistrictId): number {
  if (id === "classic") return 7;
  if (id === "d10") return 10;
  if (id === "d30") return 30;
  return 100;
}

function spawnClear(buildings: Building[], props: Prop[], x: number, y: number): boolean {
  return spawnPointClear(buildings, props, x, y, 1.35);
}

function pushPileCoverage(town: Town, issues: DistrictIssue[]): void {
  const pileMaxX = town.pile.ox + town.pile.cols * town.pile.cell;
  const pileMaxY = town.pile.oy + town.pile.rows * town.pile.cell;
  // A surveyed perimeter has no off-site cells, even on the low sides.
  const invalid = town.perimeter
    ? town.pile.ox !== town.minX || town.pile.oy !== town.minY || pileMaxX !== town.maxX || pileMaxY !== town.maxY
    : town.pile.ox > town.minX - 0.2 || town.pile.oy > town.minY - 0.2 || pileMaxX < town.maxX || pileMaxY < town.maxY;
  if (invalid) {
    issues.push({ code: "pile", detail: "pile field does not cover the district" });
  }
}

export function makeInvalidDisconnectedTown(base: Town): Town {
  const extra = {
    id: "orphan-seg",
    startId: "ghost-a",
    endId: "ghost-b",
    points: [
      { x: base.maxX + 40, y: base.maxY + 40, elev: 0 },
      { x: base.maxX + 52, y: base.maxY + 40, elev: 0 },
    ],
    roadClass: "residential" as const,
    surface: "asphalt" as const,
    width: 3.2,
    shoulder: 0.3,
    layer: 0,
    laneIds: ["orphan-lane"],
  };
  return {
    ...base,
    network: {
      ...base.network,
      nodes: [
        ...base.network.nodes,
        { id: "ghost-a", x: extra.points[0]!.x, y: extra.points[0]!.y, elev: 0, segmentIds: [extra.id], junction: "end" },
        { id: "ghost-b", x: extra.points[1]!.x, y: extra.points[1]!.y, elev: 0, segmentIds: [extra.id], junction: "end" },
      ],
      segments: [...base.network.segments, extra],
      lanes: [
        ...base.network.lanes,
        { id: "orphan-lane", segmentId: extra.id, dir: 1 as const, offset: 0, width: 1.2, speedClass: 1, next: [] },
      ],
    },
  };
}
