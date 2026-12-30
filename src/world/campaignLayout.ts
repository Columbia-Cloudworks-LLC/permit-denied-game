import { authorityProfile } from '../game/authority';
import { clamp } from '../game/math';
import type { CampaignLevelDef } from '../game/campaign';
import { createBuildingFromArchetype } from '../structure/building';
import type { Building, GroundPatch, Lot, Prop } from '../structure/types';
import { BUILDING_SITES, instantiateBuildingSite } from './buildingSites';
import { getAsset } from './catalog';
import { campaignEligible } from './campaignPlacement';
import { identityFromBuilding } from './lotUse';
import { archetypeById } from './archetypes';
import { archetypeFootprint, attachDriveway, completeLot } from './parcels';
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
  const district = environment.regional?.estate;
  const originX = district ? district.portal.x - (site.w + 10) / 2 : 8;
  const originY = district ? district.portal.y - site.d - 10 : 8;
  const placed = district ? district.place(site, level.landmark.buildingId) : instantiateBuildingSite(site, originX + 6, originY + 8);
  let mansion = placed.buildings.find(building => building.archetypeId === (district ? level.landmark.buildingId : 'governors-mansion'));
  if (mansion && level.landmark.buildingId !== mansion.archetypeId) {
    // Keep the front steps on the garden axis even for a wider landmark
    // such as Newfoundland's Government House.
    const size = archetypeFootprint(archetypeById(level.landmark.buildingId));
    const x = mansion.x + (mansion.w * mansion.cellSize - size.w) / 2;
    const y = mansion.y + mansion.d * mansion.cellSize - size.d;
    const swap = createBuildingFromArchetype(level.landmark.buildingId, mansion.name, x, y);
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
  const plots = district?.streets(b);
  if (!district) {
    // The smaller standalone site has homes along two sides. End their
    // frontage streets at the last lots and leave the rear garden open.
    const ne = b.node(right, top + 14, 0);
    const se = b.node(right, bottom, 0);
    const sw = b.node(left, bottom, 0);
    const midS = b.node((left + right) * 0.5, bottom, 0);
    const midW = b.node(left, (top + bottom) * 0.5, 0);
    const midE = b.node(right, (top + bottom) * 0.5, 0);
    b.segment(ne, midE, linePoints(pt(ne), pt(midE)), { roadClass: 'residential' });
    b.segment(midE, se, linePoints(pt(midE), pt(se)), { roadClass: 'residential' });
    b.segment(se, midS, linePoints(pt(se), pt(midS)), { roadClass: 'rural' });
    b.segment(midS, sw, linePoints(pt(midS), pt(sw)), { roadClass: 'rural' });
    b.segment(sw, midW, linePoints(pt(sw), pt(midW)), { roadClass: 'residential' });
    const approach = b.node(midS.x, bottom + 16, 0);
    b.segment(midS, approach, linePoints(pt(midS), pt(approach)), { roadClass: 'rural' });
  }
  b.normalizeJunctions();
  const biome = environment.biome ?? selectCampaignBiome(seed);
  const season = environment.season ?? "summer";
  const surface = district?.surface(seed) ?? generateSurfaceGrid({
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
    if (!district && !attachEstateAccess(b, lot, building, lots) && !building.campaignLandmark) continue;
    building.lotId = lot.id;
    buildings.push(building);
    lots.push(lot);
  }
  const ground: GroundPatch[] = [];
  if (district && plots) {
    district.connect(b, lots, site);
    for (const plot of plots) {
      const def = archetypeById(plot.id);
      const size = archetypeFootprint(def);
      const ridge = def.kind === 'house' && def.roof === 'gable' ? { roofAxis: plot.roofAxis } : {};
      const building = createBuildingFromArchetype(plot.id, plot.name.toUpperCase(),
        plot.x - size.w / 2, plot.y - size.d / 2, ridge);
      const lot = estateLotFor(building, lots.length, plot.garden);
      if (!attachEstateAccess(b, lot, building, lots)) throw Error('Missing estate frontage for ' + plot.name);
      // Use parcel ground so the renderer paints lawns below driveways, and
      // neighborhood care and winter cover work as on other residential lots.
      if (plot.garden) ground.push({
        x: lot.x, y: lot.y, w: lot.w, d: lot.d, poly: lot.boundary,
        parcel: { heading: lot.heading, family: lot.zone === 'residential' },
        cover: lot.zone === 'residential' ? 'grass' : 'concrete',
        heading: 0, seed: (seed + lots.length * 137) >>> 0, z: 0,
      });
      building.lotId = lot.id;
      buildings.push(building);
      lots.push(lot);
    }
    placeEstateFob(b, level, district.gate.x + 8, district.gate.y + 8, buildings, lots);
  } else {
    placeEstateOutbuildings(b, level.generation.buildingCount, { left, top, right, bottom }, buildings, lots);
    placeEstateFob(b, level, right + 5, top + 44, buildings, lots);
  }

  const bounds = district?.bounds ?? estateBounds(buildings, { minX: left - 4, minY: top - 4, maxX: right + 4, maxY: bottom + 20 });
  if (!district) addEdgeRoads(b, bounds, [...lots, ...buildings.flatMap(buildingOccupy)]);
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

  enforceOpenCorridors(surface, network, lots, buildings);
  stampDeveloped(surface, network, lots, ground);
  if (!district) finalizeStampedSurface(surface, biome, seed, { network, lots, buildings }, environment.climate);
  const spawn = district?.spawn ?? samplePolyline(network.segments.find(seg => seg.roadClass === 'rural')?.points ?? network.segments[0]!.points, 0.2);
  const budget = level.generation.dressingBudget ?? DRESSING.districtMax.d30;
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
    propBudget: budget,
    reserved: district ? [{ x: left, y: top, w: right - left, d: bottom - top },
      { x: district.gate.x - 20, y: district.gate.y - 15, w: 47, d: 37 }, ...district.courts] : undefined,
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
    ...(district && { sceneryLimit: budget + 12 * lots.length }),
    district: 'd30',
    seed,
    topology: 'frontage',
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

/** Reserve a reachable Guard base at the inspection plaza or on the east frontage. */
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

function estateLotFor(building: Building, index: number, garden?: { w: number; d: number }): Lot {
  const boxes = [
    { x: building.x, y: building.y, w: building.w * building.cellSize, d: building.d * building.cellSize },
    ...building.decorBoxes,
  ];
  const minX = Math.min(...boxes.map(box => box.x));
  const minY = Math.min(...boxes.map(box => box.y));
  const maxX = Math.max(...boxes.map(box => box.x + box.w));
  const maxY = Math.max(...boxes.map(box => box.y + box.d));
  // Leave space inside the property for the pool, trees and boundary planting.
  const setbacks = garden
    ? { front: (garden.d - maxY + minY) / 2, side: (garden.w - maxX + minX) / 2, rear: (garden.d - maxY + minY) / 2 }
    : { front: 1.6, side: 1.2, rear: 1.6 };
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
