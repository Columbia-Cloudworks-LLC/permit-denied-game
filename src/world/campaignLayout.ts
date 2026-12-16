import { authorityProfile } from '../game/authority';
import { clamp } from '../game/math';
import type { CampaignLevelDef } from '../game/campaign';
import { createBuildingFromArchetype } from '../structure/building';
import type { Building, GroundPatch, Lot, Prop } from '../structure/types';
import { BUILDING_SITES, instantiateBuildingSite } from './buildingSites';
import { getAsset } from './catalog';
import { campaignEligible } from './campaignPlacement';
import { identityFromBuilding } from './lotUse';
import { attachDriveway, completeLot } from './parcels';
import {
  derivedRoadBoxes,
  emptyTerrain,
  linePoints,
  projectPointToPolyline,
  pt,
  RoadBuilder,
  samplePolyline,
} from './roads';
import { selectCampaignBiome } from './biomes';
import { DRESSING } from '../game/constants';
import { enforceOpenCorridors, finalizeStampedSurface, generateSurfaceGrid, stampDeveloped, surfaceAt } from './terrain';
import { deriveTerrainFeatures } from './terrainFeatures';
import { generateRuralLayout, type LayoutEnvironment, type RuralLayout } from './rural';
import { addEdgeRoads, dressAridRoads } from './edgeRoads';
import { climateForBiome } from './climate';
import { buildingOccupy } from './dressing';

export function generateCampaignLayout(level: CampaignLevelDef, seed: number, environment?: LayoutEnvironment): RuralLayout {
  const resolved: LayoutEnvironment = {
    season: environment?.season ?? "summer",
    biome: environment?.biome ?? selectCampaignBiome(seed),
    climate: environment?.climate,
    regional: environment?.regional,
  };
  // An authored capitol district stands its own mansion where its plan pins it; the estate site is the generic one.
  if (level.generation.topology === 'estate' && !resolved.regional?.cityPlan) return generateEstateLayout(level, seed, resolved);
  return generateRuralLayout('d30', seed, level.generation.topology === 'estate' ? 'loop' : level.generation.topology, level, resolved);
}

function generateEstateLayout(level: CampaignLevelDef, seed: number, environment: LayoutEnvironment): RuralLayout {
  const site = BUILDING_SITES.find(entry => entry.id === 'governors-estate');
  if (!site) throw new Error('Missing governors-estate site package');
  const originX = 8;
  const originY = 8;
  const placed = instantiateBuildingSite(site, originX + 6, originY + 8);
  let mansion = placed.buildings.find(building => building.archetypeId === 'governors-mansion');
  if (mansion && level.landmark.buildingId !== mansion.archetypeId) {
    // A regional capitol (a statehouse) stands on the mansion's pad; it is authored to the same footprint.
    const swap = createBuildingFromArchetype(level.landmark.buildingId, mansion.name, mansion.x, mansion.y);
    placed.buildings[placed.buildings.indexOf(mansion)] = swap;
    mansion = swap;
  }
  if (mansion) {
    mansion.campaignLandmark = true;
    mansion.name = level.landmark.label.toUpperCase();
  }

  const b = new RoadBuilder();
  const left = originX;
  const top = originY;
  const right = originX + site.w + 10;
  const bottom = originY + site.d + 10;
  const nw = b.node(left, top, 0);
  const ne = b.node(right, top, 0);
  const se = b.node(right, bottom, 0);
  const sw = b.node(left, bottom, 0);
  const midN = b.node((left + right) * 0.5, top, 0);
  const midS = b.node((left + right) * 0.5, bottom, 0);
  const midW = b.node(left, (top + bottom) * 0.5, 0);
  const midE = b.node(right, (top + bottom) * 0.5, 0);
  b.segment(nw, midN, linePoints(pt(nw), pt(midN)), { roadClass: 'rural' });
  b.segment(midN, ne, linePoints(pt(midN), pt(ne)), { roadClass: 'rural' });
  b.segment(ne, midE, linePoints(pt(ne), pt(midE)), { roadClass: 'residential' });
  b.segment(midE, se, linePoints(pt(midE), pt(se)), { roadClass: 'residential' });
  b.segment(se, midS, linePoints(pt(se), pt(midS)), { roadClass: 'rural' });
  b.segment(midS, sw, linePoints(pt(midS), pt(sw)), { roadClass: 'rural' });
  b.segment(sw, midW, linePoints(pt(sw), pt(midW)), { roadClass: 'residential' });
  b.segment(midW, nw, linePoints(pt(midW), pt(nw)), { roadClass: 'residential' });
  const approach = b.node((left + right) * 0.5, bottom + 16, 0);
  b.segment(midS, approach, linePoints(pt(midS), pt(approach)), { roadClass: 'rural' });
  b.normalizeJunctions();
  const biome = environment.biome ?? selectCampaignBiome(seed);
  const season = environment.season ?? "summer";
  const surface = generateSurfaceGrid({
    fixedSite: true,
    seed,
    biome,
    minX: left - 4,
    minY: top - 4,
    maxX: right + 8,
    maxY: bottom + 20,
    spawnBand: { x: (left + right) * 0.5 - 4, y: bottom + 8, w: 8, d: 10 },
    openFields: false,
    climate: environment.climate,
  });

  const buildings: Building[] = [];
  const props: Prop[] = placed.props.filter(prop => campaignEligible(getAsset(prop.assetId).campaign, level.id));
  const lots: Lot[] = [];
  for (const building of placed.buildings) {
    const lot = estateLotFor(building, lots.length);
    if (!attachEstateAccess(b, lot, building, lots) && !building.campaignLandmark) continue;
    building.lotId = lot.id;
    buildings.push(building);
    lots.push(lot);
  }
  placeEstateOutbuildings(b, level.generation.buildingCount, { left, top, right, bottom }, buildings, lots);
  placeEstateFob(b, level, right + 5, top + 44, buildings, lots);

  const bounds = estateBounds(buildings, { minX: left - 4, minY: top - 4, maxX: right + 4, maxY: bottom + 20 });
  addEdgeRoads(b, bounds, [...lots, ...buildings.flatMap(buildingOccupy)]);
  const network = b.finish({ normalize: false });
  dressAridRoads(network, environment.climate ?? climateForBiome(biome), bounds, (x, y) => surfaceAt(surface, x, y) === "wash");
  for (const lot of lots) {
    const acc = network.accesses.find(access => access.id === lot.accessId || access.lotId === lot.id);
    if (acc) {
      lot.accessId = acc.id;
      lot.frontage.segmentId = acc.segmentId;
    }
  }
  const { minX, minY, maxX, maxY } = bounds;

  const ground: GroundPatch[] = [];
  enforceOpenCorridors(surface, network, lots, buildings);
  stampDeveloped(surface, network, lots, ground);
  finalizeStampedSurface(surface, biome, seed, { network, lots, buildings }, environment.climate);
  const spawn = samplePolyline(network.segments.find(seg => seg.roadClass === 'rural')?.points ?? network.segments[0]!.points, 0.2);
  const features = deriveTerrainFeatures({
    biome,
    seed,
    minX,
    minY,
    maxX,
    maxY,
    network,
    lots,
    buildings,
    props,
    ground,
    spawnX: spawn.x,
    spawnY: spawn.y,
    roadSpawnX: spawn.x,
    roadSpawnY: spawn.y,
    propBudget: level.generation.dressingBudget ?? DRESSING.districtMax.d30,
    surface,
    season,
    climate: environment.climate,
  });

  const estateUrban = () => ({
    center: { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5 },
    extent: Math.max(8, maxX - minX, maxY - minY),
    lots: lots.map(lot => ({
      lotId: lot.id,
      districtRole: 'estate' as const,
      urbanBand: 'estate' as const,
      distToCenter: 0,
      radius: 0,
      corner: false,
      roadClass: 'residential',
    })),
    openSpaces: [],
    blocks: [],
    byRole: { estate: lots.length },
    byBand: { estate: lots.length },
  });

  return {
    buildings,
    props,
    lots,
    ground,
    network,
    terrain: emptyTerrain(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4),
    roads: derivedRoadBoxes(network),
    spawnX: spawn.x,
    spawnY: spawn.y,
    spawnHeading: spawn.heading,
    roadSpawnX: spawn.x,
    roadSpawnY: spawn.y,
    roadSpawnHeading: spawn.heading,
    minX,
    minY,
    maxX,
    maxY,
    district: 'd30',
    seed,
    topology: 'loop',
    biome,
    surface,
    features,
    campaignLevel: level.id,
    diagnostic: { ok: !!mansion, issues: mansion ? [] : [{ code: 'landmark', detail: 'estate missing mansion' }] },
    nhood: {
      rejected: [],
      urban: estateUrban(),
    },
    urban: estateUrban(),
  };
}

const ESTATE_OUTBUILDINGS = ['colonial', 'detached-garage', 'pump-house', 'colonial', 'detached-garage', 'pump-house', 'colonial'];

/** Fill the estate up to its building count from fixed outbuilding slots south and east of the grounds. */
function placeEstateOutbuildings(b: RoadBuilder, buildingCount: number, edge: { left: number; top: number; right: number; bottom: number }, buildings: Building[], lots: Lot[]): void {
  const { left, top, right, bottom } = edge;
  const slots = [
    { x: left + 6, y: bottom + 5 },
    { x: left + 18, y: bottom + 5 },
    { x: left + 30, y: bottom + 5 },
    { x: left + 48, y: bottom + 5 },
    { x: left + 62, y: bottom + 5 },
    { x: right + 5, y: top + 16 },
    { x: right + 5, y: top + 32 },
  ];
  for (let i = 0; i < ESTATE_OUTBUILDINGS.length && buildings.length < buildingCount; i++) {
    const slot = slots[i]!, id = ESTATE_OUTBUILDINGS[i]!;
    const building = createBuildingFromArchetype(id, id.toUpperCase(), slot.x, slot.y);
    if (buildings.some(other => buildingsCrowd(building, other))) continue;
    const lot = estateLotFor(building, lots.length);
    if (!attachEstateAccess(b, lot, building, lots)) continue;
    building.lotId = lot.id;
    buildings.push(building);
    lots.push(lot);
  }
}

/** The Guard's forward operating base stands just outside the estate loop, east of the mansion grounds. */
function placeEstateFob(b: RoadBuilder, level: CampaignLevelDef, x: number, y: number, buildings: Building[], lots: Lot[]): void {
  const hq = authorityProfile(level.index).hq;
  const fob = createBuildingFromArchetype(hq.buildingId, hq.short, x, y);
  if (buildings.some(other => buildingsCrowd(fob, other))) return;
  const lot = estateLotFor(fob, lots.length);
  if (!attachEstateAccess(b, lot, fob, lots)) return;
  fob.lotId = lot.id;
  fob.commandHq = true;
  buildings.push(fob);
  lots.push(lot);
}

/** Footprints closer than 1.2 world units on both axes. */
function buildingsCrowd(a: Building, b: Building): boolean {
  return a.x < b.x + b.w * b.cellSize + 1.2 &&
    a.x + a.w * a.cellSize + 1.2 > b.x &&
    a.y < b.y + b.d * b.cellSize + 1.2 &&
    a.y + a.d * a.cellSize + 1.2 > b.y;
}

function estateBounds(buildings: readonly Building[], start: { minX: number; minY: number; maxX: number; maxY: number }): { minX: number; minY: number; maxX: number; maxY: number } {
  let { minX, minY, maxX, maxY } = start;
  for (const building of buildings) {
    minX = Math.min(minX, building.x - 1);
    minY = Math.min(minY, building.y - 1);
    maxX = Math.max(maxX, building.x + building.w * building.cellSize + 1);
    maxY = Math.max(maxY, building.y + building.d * building.cellSize + 1);
  }
  return { minX, minY, maxX, maxY };
}

function estateLotFor(building: Building, index: number): Lot {
  const boxes = [
    { x: building.x, y: building.y, w: building.w * building.cellSize, d: building.d * building.cellSize },
    ...building.decorBoxes,
  ];
  const minX = Math.min(...boxes.map(box => box.x));
  const minY = Math.min(...boxes.map(box => box.y));
  const maxX = Math.max(...boxes.map(box => box.x + box.w));
  const maxY = Math.max(...boxes.map(box => box.y + box.d));
  const setbacks = { front: 1.6, side: 1.2, rear: 1.6 };
  return completeLot({
    id: `estate-${index}`,
    x: minX - setbacks.side,
    y: minY - setbacks.front,
    w: maxX - minX + setbacks.side * 2,
    d: maxY - minY + setbacks.front + setbacks.rear,
    heading: Math.PI / 2,
    zone: building.archetypeId === 'governors-mansion' ? 'commercial' : building.kind === 'house' ? 'residential' : 'commercial',
    identity: identityFromBuilding(building),
    accessId: '',
    templateId: '',
    urbanBand: 'estate',
    districtRole: 'estate',
    setbacks,
    buildable: { x: minX, y: minY, w: maxX - minX, d: maxY - minY },
  });
}

function attachEstateAccess(b: RoadBuilder, lot: Lot, building: Building, others: Lot[]): boolean {
  const cx = building.x + building.w * building.cellSize * 0.5;
  const cy = building.y + building.d * building.cellSize * 0.5;
  const ranked = b.segments
    .filter(seg => seg.roadClass !== 'driveway' && seg.roadClass !== 'ramp')
    .map(seg => {
      const hit = projectPointToPolyline(seg.points, cx, cy);
      return { seg, hit, dist: Math.hypot(hit.x - cx, hit.y - cy) };
    })
    .sort((a, c) => a.dist - c.dist);
  for (const candidate of ranked.slice(0, 5)) {
    const live = b.segments.find(seg => seg.id === candidate.seg.id) ?? candidate.seg;
    const t = clamp(candidate.hit.t, 0.08, 0.92);
    lot.frontage = { segmentId: live.id, side: 1, t0: clamp(t - 0.05, 0, 1), t1: clamp(t + 0.05, 0, 1) };
    const curb = samplePolyline(live.points, t);
    lot.heading = Math.atan2(cy - curb.y, cx - curb.x);
    const drive = attachDriveway(b, lot, building, others);
    if (drive && !drive.reject) return true;
  }
  return false;
}
