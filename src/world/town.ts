import { drySetback } from "./footprint";
import { gradeSurvey } from "./grading";
import { paintStreetSurface } from "../render/streetSurface";
import type { VehicleState } from '../vehicle/types';
import type { TrafficState } from '../vehicle/traffic';
import { composeNeighborhoods } from "./neighborhoods";
import { migrateVehicles } from '../vehicle/world';
import { resetVehicleIds } from '../vehicle/runtime';
import { populateTowerTest } from './towerTest';
import { applyYardClimate, populateTestYard, type TestYard } from './yardLayout';
import type { TestMapRequest } from './testMapRequest';
import { DRESSING } from "../game/constants";
import { Rng } from "../game/rng";
import type { CampaignLevelDef, CampaignLevelId } from "../game/campaign";
import { DEFAULT_DISTRICT_SEEDS, type DistrictId } from "../game/session";
import { resetDebrisSim } from "../sim/debris";
import { PileField } from "../sim/pile";
import { createBuildingFromArchetype, resetBuildingIds } from "../structure/building";
import type { Building, CollapsedSite, GroundMark, GroundPatch, Lot, Prop, Rubble } from "../structure/types";
import { resetPropIds, spawnAsset } from "./catalog";
import type { DistrictReport } from "./districts";
import { generateDistrictLayout } from "./districts";
import { buildingOccupy, dressLots, pickTemplate } from "./dressing";
import { CLASSIC_PLACEMENTS } from "./families";
import { completeLot, type NhoodDebug } from "./parcels";
import { identityFromBuilding } from "./lotUse";
import { linePoints, pt, RoadBuilder, emptyTerrain, type RoadNetwork, type TerrainField } from "./roads";
import { defaultBiome, type BiomeProfile } from "./biomes";
import { townSeasonState, type GroundCondition } from "./groundCondition";
import { climateForBiome, defaultClimate, type ClimateEnvelope } from "./climate";
import {
  resolveWeather,
  weatherPresetFor,
  type WeatherConditionId,
  type SeasonId,
  type WeatherDetail,
  type WeatherPreset,
} from "./season";
import type { LayoutEnvironment } from "./rural";
import { stampRegionalExterior } from "../structure/regionalExterior";
import { stampStreetFaces } from "../structure/facadeTrim";
import { tagRegionalSignatures, type RegionalPlacement } from "./regionalPlacement";
import type { TopologyFamily } from "./rural";
import { placeRailCars } from "../vehicle/rail";
import { placeFerries } from "../vehicle/ferry";
import { buildPlanGimmicks, planGimmickProps, standPlanProp, type PlanGimmickState } from "../sim/planGimmick";
import type { TreeField } from "../sim/trees";
import { buildMonorail, type MonorailState } from "../sim/monorail";
import { buildRoadBridge, roadBridgeProps, type RoadBridgeState } from "../sim/roadBridge";
import { deriveTerrainFeatures, type TerrainFeature } from "./terrainFeatures";
import {
  SURFACE_ID,
  emptyGrassGrid,
  enforceOpenCorridors,
  finalizeStampedSurface,
  generateSurfaceGrid,
  stampDeveloped,
  type SurfaceGrid,
} from "./terrain";

/** An axis-aligned trigger or display area on the Home Yard. */
export interface HomeZone { x: number; y: number; w: number; d: number }

/** Home Yard trigger zones, built by `src/world/homeYard.ts`. */
export interface HomeYardLayout {
  daylight?: import('../render/lighting').Daylight;
  apron: HomeZone;
  reset: HomeZone;
  lowboy: HomeZone;
  trophy: HomeZone;
  lanes: (HomeZone & { key: string; label: string })[];
  /** Where the dozer rolls out of the Heavy Shop, facing the yard. */
  exit: { x: number; y: number; heading: number };
  /** Painted pads the renderer draws with their labels. */
  pads: (HomeZone & { color: number; label: string; labelOffset?: number })[];
}

/** Optional local art for buildings after collapse, loose parts and their deposits.
 * The same physics, cover, draw order and tile invalidation still apply. */
export interface WreckageArt {
  silk(g: import('pixi.js').Graphics, p: {x:number;y:number;z:number}): void;
  site(g: import('pixi.js').Graphics, site: CollapsedSite): void;
  body(g: import('pixi.js').Graphics, r: Rubble): boolean;
  salvage(r: Rubble, p: Prop): void;
  trim(g: import('pixi.js').Graphics, p: Prop): void;
  deposit(g: import('pixi.js').Graphics, x:number, y:number, height:number, size:number, material:number, seed:number): void;
}

export interface Town {
  wreckage?: WreckageArt;
  confluence?: import('./confluence').ConfluenceSite[];
  standardJob?: import('./cityPlan').CityPlan['standardJob'];
  /** Visual identity of a regional estate, independent of its climate. */
  estateRegion?: string;
  estatePlan?: import('./estatePlans').EstatePlan;
  estateApproach?: import('./estateRegions').EstateApproach;
  /** Optional victory camera for a contract with a quiet closing shot. */
  victoryFocus?: { x: number; y: number; z: number; receipt?: string };
  /** Local depth-sorted scenery. The fitted surface and structural cells own all collisions. */
  wreckSpawn?: typeof import('../wreck/pose').spawnStyled;
  wrecks?: import('../wreck/runtime').WreckRun[];
  countyWorks?: import('../game/countyWorks').CountyWorks;
  works?: import('../game/publicWorks').PublicWorks;
  wallStrike?: (v: VehicleState, b: Building, x: number, y: number, nx: number, ny: number, speed: number) => void;
  stepSite?: (dozer: import('../vehicle/dozer').Dozer, dt: number, particles: import('../fx/particles').ParticlePool, events: import('../structure/types').WorldEvent[]) => number;
  /** A tall foreground structure can mask the machine. Use the driver locator in play. */
  siteOccludes?: (x:number,y:number)=>boolean;
  placeShade?: (layer: import('../render/shadowLayer').ShadowLayer) => void;
  placeDecor?: (town: Town, dozer: { x: number; y: number }, clock: number) => import('../render/cityDecor').DecorPiece[];
  /** The surface of an authored slab or apron over the underlying terrain. */
  placeCover?: (x: number, y: number) => import('../structure/types').CoverKind | undefined;
  /** Lazy plan's fixed, ground-conforming built landscape. No destructible parts here. */
  placeGround?: (g: import("pixi.js").Graphics, town: Town) => void;
  /** Total scenery allowance for scaled towns and plans with their own planting. */
  sceneryLimit?: number;
  batchOverview?: boolean;
  /** Keep the major equipment visible in flat industrial yards at map zoom. */
  overviewProps?: Prop[];
  perimeter?: import('./cityPlan').CityPlan['perimeter'];
  authoredRelief?: boolean;
  pavedWalks?: boolean;
  /** Continuous public street finish, above the lot aprons on fixed city plans. */
  streetPaint?: (g: import("pixi.js").Graphics, town: Town) => void;
  deckShadows?: (g: import("pixi.js").Graphics, town: Town) => void;
  exhibit?: import("./exhibit").Exhibit;
  yard?: TestYard;
  /** Present only on the Home Yard. */
  home?: HomeYardLayout;
  debrisOwnerAt?: (x: number, y: number) => string | undefined;
  buildings: Building[];
  props: Prop[];
  /** Presentation copies allocate independently so skipping cannot alter live debris IDs. */
  presentationDebrisId?: number;
  rubble: Rubble[];
  marks: GroundMark[];
  pile: PileField;
  ottawaLocks?: import('../sim/ottawaLocks').OttawaLocks;
  shallowWater?: import('../sim/reflectingPool').ReflectingPool;
  water?: import('../sim/deluge').Deluge;
  loose?: import("../sim/loose").LooseField;
  vehicles: VehicleState[];
  /** Through traffic and police; set by the session, absent in tests, yards and captures. */
  traffic?: TrafficState | null;
  pedestrians?: import('../sim/pedestrians').Pedestrians;
  /** The county's authority response; set by the session with the traffic. */
  authority?: import('../sim/authority').AuthorityState | null;
  /** Lit fuses and fires; created by the first fuel prop that goes up. */
  /** Metre samples stripped of surface fuel by a forward blade pass. */
  firebreaks?: Set<number>;
  hazards?: import('../sim/fuse').HazardState;
  /** Camera/road-demo reference only; simulation membership is vehicles. */
  roadCar: VehicleState | null;
  spawnX: number;
  spawnY: number;
  spawnHeading: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  roads: { x: number; y: number; w: number; d: number }[];
  lots: Lot[];
  ground: GroundPatch[];
  network: RoadNetwork;
  terrain: TerrainField;
  district: DistrictId;
  campaignLevel?: CampaignLevelId;
  regionId?: string;
  seed: number;
  roadSpawnX: number;
  roadSpawnY: number;
  roadSpawnHeading: number;
  visualRevision: number;
  collapsedSites: CollapsedSite[];
  siteRevision: number;
  diagnostic: DistrictReport;
  nhood: NhoodDebug;
  topology?: TopologyFamily;
  biome: BiomeProfile;
  groundCondition: GroundCondition;
  /** Calendar season: weather odds, field states, briefings. Painting uses `look`. */
  season: SeasonId;
  /** Climate zone: what the season is allowed to do here. */
  climate: ClimateEnvelope;
  /** The season the map is painted in: a snowless winter borrows its zone's `winterLook`. */
  look: SeasonId;
  /** Ponds and rivers are ice the dozer can cross. */
  frozen: boolean;
  weather: WeatherPreset;
  weatherDetail: WeatherDetail;
  surface: SurfaceGrid;
  features: TerrainFeature[];
  featureRevision: number;
  /** Fountain jets and street canopies of an authored city: drawn only, nothing collides with them. */
  cityDecor?: import('./cityPlan').CityDecor;
  /** An authored city's beamways: which beams still stand and which cars still ride them. */
  monorails?: MonorailState[];
  /** An authored city's road bridges that can fall: which spans still carry the street. */
  roadBridges?: RoadBridgeState[];
  /** An authored plan's set pieces: which have gone off, and how far each flood has spread. */
  planGimmicks?: PlanGimmickState[];
  /** Trees swaying or falling (`sim/trees.ts`). */
  trees?: TreeField;
  /** Temporary pool spills and exposed shed footings, allocated on first breakage. */
  yardBreaks?: import("../sim/yardBreaks").YardBreak[];
}

export interface TownOptions {
  /** Game sessions finish after the chosen contract has refitted its lots. */
  deferConfluence?: boolean;
  study?: import("./household").PropertyStudy;
  testMap?: TestMapRequest;
  towerTest?: boolean;
  showcase?: boolean;
  yard?: boolean;
  district?: DistrictId;
  seed?: number;
  topology?: TopologyFamily;
  campaign?: CampaignLevelDef;
  season?: SeasonId;
  biome?: BiomeProfile;
  /** Climate zone; absent follows the biome's home climate. */
  climate?: ClimateEnvelope;
  weatherDetail?: WeatherDetail;
  /** County weather chosen on the map; absent rolls the legacy seasonal preset from the seed. */
  weather?: WeatherConditionId;
  /** County flavor for campaign layouts: placement bias and signature tags. */
  regional?: RegionalPlacement;
  /** Fills an empty lot instead of generating a town (the lazily loaded Home Yard). */
  populate?: (town: Town) => Town;
}

export function createTown(options: TownOptions = {}): Town {
  resetVehicleIds();
  const town = createTownLayout(options);
  migrateVehicles(town);
  if (town.surface.geography) gradeSurvey(town, town.surface.geography.relief);
  if (town.campaignLevel || town.district === "d30" || town.district === "d100") {
    composeNeighborhoods(town, options.regional?.regionId ?? "", options.study);
  }
  const plan = options.regional?.cityPlan;
  if (town.campaignLevel && plan?.fitTerrain) {
    town.authoredRelief = true;
    plan.fitTerrain(town);
  }
  if (town.campaignLevel && !town.perimeter) options.regional?.dressTown?.(town);
  // Cuttable river bridges own their changing mesh. Keep their individual
  // spans and authored railings independent of continuous street ribbons.
  if (!town.streetPaint && !town.roadBridges?.length && !town.network.hasDecks &&
      town.network.segments.length && (town.campaignLevel || town.home)) {
    town.streetPaint = (g,t) => paintStreetSurface(g,t.network);
  }
  if (!town.surface.geography) for (const lot of town.lots) {
    const b = town.buildings.find(b => b.lotId === lot.id);
    if (b && lot.buildable) lot.buildable = drySetback(town.surface, lot.buildable,
      { x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize }, SURFACE_ID.water);
  }
  if (town.campaignLevel && !options.deferConfluence) options.regional?.confluence?.(town);
  return town;
}
function createTownLayout(options: TownOptions = {}): Town {
  const district = options.district ?? "classic";
  const seed = options.seed ?? DEFAULT_DISTRICT_SEEDS[district];
  resetBuildingIds();
  resetDebrisSim(seed);
  resetPropIds();

  if (options.populate) return options.populate(emptyTestTown(seed));
  if (options.testMap || (options.yard && district === 'classic')) {
    const yard = populateTestYard(emptyTestTown(seed), options.testMap);
    // A named climate preset dresses the test map; without one every asset stands as authored.
    if (options.climate) applyYardClimate(yard, options.climate, options.season ?? "summer");
    return yard;
  }

  if (district === "classic") {
    const town = createClassicTown(seed, options.showcase, options.season ?? "summer", options.weatherDetail ?? "on");
    if (options.towerTest) return populateTowerTest(town);
    return town;
  }

  const season = options.season ?? "summer";
  const regional = options.campaign ? options.regional : undefined;
  const environment: LayoutEnvironment = { season, biome: options.biome, climate: options.climate, regional };
  const layout = generateDistrictLayout(district, seed, options.topology, options.campaign, environment, options.weatherDetail ?? "on");
  if (options.weather) layout.weather = weatherPresetFor(season, options.weather, layout.climate);
  stampRegionalExterior(layout.buildings, layout.climate, seed);
  stampStreetFaces(layout.buildings, layout.lots);
  tagRegionalSignatures(layout.buildings, regional);
  regional?.finish?.(layout, seed);
  const monorails = (layout.cityDecor?.monorails ?? []).map(buildMonorail);
  for (const state of monorails) layout.props.push(...state.pylons);
  const roadBridges = (layout.cityDecor?.bridges ?? []).map(bridge => buildRoadBridge(bridge, layout.network));
  layout.props.push(...roadBridgeProps(roadBridges));
  const planGimmicks = layout.cityDecor ? buildPlanGimmicks(layout.cityDecor, layout.buildings) : [];
  layout.props.push(...(layout.cityDecor?.props ?? []).map(standPlanProp), ...planGimmickProps(planGimmicks));
  const perimeter = regional?.cityPlan?.perimeter;
  const route = regional?.cityPlan ? regional.cityPlan.estateApproach : regional?.estate;
  const pad = perimeter ? 0 : 2;
  const pileW = layout.maxX - layout.minX + 2 * pad;
  const pileD = layout.maxY - layout.minY + 2 * pad;
  return {
    ...layout,
    ...(regional?.regionId ? {regionId: regional.regionId} : {}),
    ...(regional?.estate && { estatePlan: regional.estate.plan }),
    ...(route && { estateApproach: { gate: route.gate, villages: route.villages } }),
    ...(options.campaign?.generation.topology === 'estate' && regional?.regionId ? {estateRegion: regional.regionId} : {}),
    rubble: [],
    marks: [],
    perimeter,
    standardJob: regional?.cityPlan?.standardJob,
    batchOverview: !!perimeter?.batchOverview || !!regional?.growth,
    pile: new PileField(layout.minX - pad, layout.minY - pad, pileW, pileD),
    vehicles: [...placeRailCars(layout.cityDecor?.rails ?? []), ...placeFerries(layout.cityDecor?.ferries ?? [])],
    ...(monorails.length ? { monorails } : {}),
    ...(roadBridges.length ? { roadBridges } : {}),
    ...(planGimmicks.length ? { planGimmicks } : {}),
    roadCar: null,
    visualRevision: 1,
    collapsedSites: [],
    siteRevision: 1,
  };
}

/** Diagnostics start empty, without generating and discarding a populated district. */
function emptyTestTown(seed: number): Town {
  return {
    buildings: [], props: [], vehicles: [], rubble: [], marks: [], lots: [], ground: [], roads: [],
    pile: new PileField(0, 0, 2, 2), terrain: emptyTerrain(0, 0, 2, 2), network: new RoadBuilder().finish(),
    roadCar: null, spawnX: 16, spawnY: 24, spawnHeading: -Math.PI / 2,
    minX: 0, minY: 0, maxX: 32, maxY: 32, district: 'classic', seed,
    roadSpawnX: 4, roadSpawnY: 4, roadSpawnHeading: 0, visualRevision: 1, siteRevision: 1,
    collapsedSites: [], diagnostic: { ok: true, issues: [] }, nhood: { rejected: [] },
    biome: defaultBiome(), climate: defaultClimate(), ...townSeasonState("summer"), weather: resolveWeather("summer", seed), weatherDetail: "on", features: [], featureRevision: 0, surface: emptyGrassGrid(0, 0, 32, 32),
  };
}

function createClassicTown(seed: number, showcase = false, season: SeasonId = "summer", weatherDetail: WeatherDetail = "on"): Town {
  const placements: typeof CLASSIC_PLACEMENTS = showcase ? [
    { archetypeId: "ranch", name: "TIMBER RANCH", x: 5, y: 8 },
    { archetypeId: "rivertown", name: "RIVER MERCANTILE", x: 16, y: 8 },
    { archetypeId: "steel-warehouse", name: "STEEL WORKSHOP", x: 28, y: 8 },
  ] : CLASSIC_PLACEMENTS;
  const buildings: Building[] = placements.map((place) =>
    createBuildingFromArchetype(place.archetypeId, place.name, place.x, place.y, {
      w: place.w,
      d: place.d,
    }),
  );

  const props: Prop[] = [
    spawnAsset("light", 16.2, 16.4),
    spawnAsset("light", 22.6, 16.4),
    spawnAsset("light", 18.4, 10.4),
    spawnAsset("light", 12.2, 16.4),
    spawnAsset("camera", 20.1, 15.6),
    spawnAsset("camera", 15.4, 8.6),
    spawnAsset("car", 21.6, 17.4, 0.1),
    spawnAsset("car", 13.4, 17.6, 3.2),
    spawnAsset("car", 28.4, 16.8, -0.2),
    spawnAsset("dumpster", 15.6, 20.2),
    spawnAsset("dumpster", 26.2, 19.4),
    spawnAsset("barricade", 19.2, 19.1, 0.05),
    spawnAsset("mailbox", 16.9, 21.1, 0),
    spawnAsset("trash-can", 15.1, 20.9),
    spawnAsset("shrub", 11.4, 12.2),
    spawnAsset("mature-tree", 27.8, 21.6),
    spawnAsset("fire-hydrant", 18.9, 19.6),
  ];

  for (let i = 0; i < 5; i++) {
    props.push(spawnAsset("fence", 16.6 + i * 1.05, 20.55, 0, 0, { w: 1.0, d: 0.16 }));
  }
  for (let i = 0; i < 4; i++) {
    props.push(spawnAsset("fence", 26.7, 19.2 + i * 1.05, Math.PI / 2, 0, { w: 0.16, d: 1.0 }));
  }

  if (showcase) props.length = 0;
  const b = new RoadBuilder();
  const west = b.node(1, 17.6, 0, "west");
  const east = b.node(38, 17.6, 0, "east");
  const north = b.node(19.75, 1, 0, "north");
  const south = b.node(19.75, 34, 0, "south");
  const center = b.node(19.75, 17.6, 0, "center");
  b.segment(west, center, linePoints(pt(west), pt(center)), { roadClass: "rural", width: 3.2 });
  b.segment(center, east, linePoints(pt(center), pt(east)), { roadClass: "rural", width: 3.2 });
  if (!showcase) {
    b.segment(north, center, linePoints(pt(north), pt(center)), { roadClass: "residential", width: 3.1 });
    b.segment(center, south, linePoints(pt(center), pt(south)), { roadClass: "residential", width: 3.1 });
  }
  const network = b.finish();

  const rng = new Rng(seed ^ 0x51a11);
  const occBoxes = buildings.flatMap(buildingOccupy);
  for (const p of props) occBoxes.push({ x: p.x, y: p.y, w: p.w, d: p.d });
  const lots: Lot[] = buildings.map((building, i) => {
    const bw = building.w * building.cellSize;
    const bd = building.d * building.cellSize;
    const padX = 3.4;
    const padY = 3.2;
    const identity = identityFromBuilding(building);
    const mx = building.x + bw * 0.5 - 19.75;
    const my = building.y + bd * 0.5 - 17.6;
    const heading = Math.abs(mx) > Math.abs(my) ? (mx > 0 ? 0 : Math.PI) : my > 0 ? Math.PI / 2 : -Math.PI / 2;
    return completeLot({
      id: `classic${i}`,
      x: building.x - padX,
      y: building.y - padY,
      w: bw + padX * 2,
      d: bd + padY * 2,
      heading,
      zone: building.kind === "shop" ? "commercial" : building.kind === "industrial" ? "industrial" : "residential",
      identity,
      accessId: "",
      templateId: pickTemplate(identity, rng).id,
    });
  });
  const ground: GroundPatch[] = [
    { x: 12.2, y: 20.4, w: 4.2, d: 2.4, heading: 0, cover: "dirt", seed: seed ^ 5, z: 0.01 },
  ];
  const dressed = dressLots(lots, buildings, rng, occBoxes, showcase ? 0 : 4);
  props.push(...dressed.props);
  ground.push(...dressed.patches);

  const biome = defaultBiome();
  const surface = generateSurfaceGrid({
    fixedSite: true,
    seed,
    biome,
    minX: 1,
    minY: 1,
    maxX: 38,
    maxY: 34,
    spawnBand: { x: 18, y: 24, w: 8, d: 6 },
  });
  enforceOpenCorridors(surface, network, lots, buildings);
  stampDeveloped(surface, network, lots, ground);
  finalizeStampedSurface(surface, biome, seed, { network, lots, buildings });
  const features = showcase
    ? []
    : deriveTerrainFeatures({
      biome,
      seed,
      minX: 1,
      minY: 1,
      maxX: 38,
      maxY: 34,
      network,
      lots,
      buildings,
      props,
      ground,
      spawnX: 20.6,
      spawnY: 27.2,
      roadSpawnX: 3.4,
      roadSpawnY: 17.6,
      propBudget: DRESSING.districtMax.classic,
      surface,
      season,
    });

  return {
    buildings,
    props,
    rubble: [],
    marks: [],
    pile: new PileField(0, 0, 40, 36),
    vehicles: [],
    roadCar: null,
    spawnX: 20.6,
    spawnY: 27.2,
    spawnHeading: -Math.PI / 2,
    minX: 1,
    minY: 1,
    maxX: 38,
    maxY: 34,
    roads: [
      { x: 1, y: 16, w: 37, d: 3.2 },
      ...(!showcase ? [{ x: 18.2, y: 1, w: 3.1, d: 33 }] : []),
    ],
    lots,
    ground,
    network,
    terrain: emptyTerrain(0, 0, 40, 36),
    district: "classic",
    seed,
    roadSpawnX: 3.4,
    roadSpawnY: 17.6,
    roadSpawnHeading: 0,
    visualRevision: 1,
    collapsedSites: [],
    siteRevision: 1,
    diagnostic: { ok: true, issues: [] },
    nhood: { rejected: [] },
    biome,
    climate: climateForBiome(biome),
    ...townSeasonState(season, climateForBiome(biome)),
    weather: resolveWeather(season, seed, climateForBiome(biome)),
    weatherDetail,
    surface,
    features,
    featureRevision: 0,
  };
}
