import { preserveEffects } from '../fx/fidelity';
import { blockColor } from '../structure/blockPlan';
import { shade } from './palette';
import { cabBeacon, screensCab, suspendedPose } from './cabVisibility';
import { markerPlacement } from './markerPlacement';
import { ARMOR } from '../vehicle/armor';
import { mosqueHeadroom } from "./mosqueRegistry";
import type { RoofJobs } from './roofJobs';
import { shellRevision } from '../structure/silos';
import { CanopyIndex } from './canopyIndex';
import type { OverviewMesh } from './overviewMesh';
import { OverviewTerrain } from './overviewTerrain';
import type { Renderer } from 'pixi.js';
import { ParticleStream } from './particleStream';
import { OverviewBatches } from './overviewBatches';
import { storeys } from "./storeys";
import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import { estate } from "./estate/registry";
import { gearPose, stationRoof } from "./responseRoof";
import { civicCrown } from "./civicRoof";
import { civic, sanctuaryBounds } from "./civicStyle";
import { civicArt } from "./civicArt";
import { elevation } from "./homeStyles";
import { canopyPost } from "./serviceBays";
import { regionBackdrop } from "./regionBackdrop";
import { playableBounds } from "../world/survey";
import { warning, band } from "./boundaryTape";
import { yardDisplays } from "./yardDisplays";
import { trimIdleDrawings } from "./graphicsCapacity";
import { Skyline, shadeDeck, shadeFacade } from "./skyline";
import { standOfPines } from "./hillside";
import { currentGround, onGround, onTracks } from "./groundProjection";
import { heightAt } from "../world/elevation";
import { ShadowLayer } from "./shadowLayer";
import { cast, sweep } from "./shadowGeometry";
import { drawVehicleAssembly, vehiclePaint, vehicleRenderGroups } from './modularVehicle';
import { BowlingStrikes } from './bowlingStrikes';
import { CashPopups } from './cashPopups';
import { MarkLayer } from './markLayer';
import { DETAILED_FLOORS, fallingShell } from '../structure/coreCollapse';
import { cellWorldBox, cellPresent, impactWear } from '../structure/types';
import { DrawCache } from './drawCache';
import { churchArt } from "../churches/registry";
import type { YardBay } from '../world/yardCatalog';
import { defaultDebugView } from "../debug/view";

import { Container, Graphics, Text } from "pixi.js";
import { emptyGrassGrid, TERRAIN_GEN_VERSION } from "../world/terrain";
import { drawForestGarnish, drawForestMass, planForestGarnish, planForestMasses, type ForestGarnish, type ForestMass } from "./forestCanopy";
import { chunkCount, clearTerrainLayer } from "./terrainTiles";
import { paintLandscape } from "./liveTerrain";
import { distanceInside } from "../world/survey";
import { bladeClearance } from "../vehicle/dozer";
import { GroundDetails } from "./groundDetails";
import { FLOOR_Z, ISO_H, ISO_W, ISO_Z } from "../game/constants";
import { depthKey, screenAabbVisible, worldToScreen } from "../world/iso";
import type { ParticlePool } from "../fx/particles";
import { displacedRoofVerts, openBayMask, roofCoverage } from "../structure/roof";
import type { Bird, Building, CoverKind, GroundPatch, Particle, RoofSection, RooftopFixture, Rubble } from "../structure/types";
import type { Dozer } from "../vehicle/dozer";
import type { Town } from "../world/town";
import { flatRoofDecks, getBuildingSurfaces, releaseBuildingSurfaces, type FlatDeck, type WallSpan } from "./buildingSurfaces";
import { wallPaintSpans } from "./wallPaint";
import { drawCatalogProp, PropPaintVersions } from "./assets";
import { getAsset } from "../world/catalog";
import { crownAlpha, crownPlacement, drawResidentialTree } from "./residentialTrees";
import { interiorCmds, roofCommandDepth } from "./interiorDraw";
import { drawGroundPoly, drawIsoBox, drawOrientedGround, drawOrientedIsoBox } from "./drawIso";
import { hazeVeil, presentationTint, SeasonWeather } from "../fx/seasonWeather";
import { groundTone } from "./coverPalette";
import { blastFlash, daylight, daylightPreset, setSunlight, sunlightFor } from "./lighting";
import {
  drawFallingCell,
  drawWallSpan,
} from "./facadeDraw";
import { dozerContact } from "./objectShade";
import type * as ResponseKit from '../game/responseKit';
import type { Survival } from '../sim/survival';
import type { Encore } from '../fx/encore';
import { facadeDetailCommand, wallPlaneDepth } from './facadeDetails';
import { cityArt } from './cityArt';
import { monumentSweep } from '../structure/monument';
import { buildingHidesDozer, skylineBlocksDriver, skylineHidesDozer, cutawayFade, objectOcclusionFade, pieceHidesDozer, VisibilityFades, wallSpanFadeRuns } from "./occlusion";
import {
  buildingAnimating,
  buildingIsLive,
  buildingLod,
  landingOpacity,
  detailZoom,
  distantBuilding,
  buildingNeedsDetails,
  buildingNeedsInterior,
  facadeZoom,
  ChunkSplitMemory,
  coalesceStaticChunks,
  chunkVersion,
  debugViewSignature,
  type BuildingLod,
} from "./buildingLod";
import type { RenderFrame } from "./renderFrame";
import { drawCollapsedSite, drawCover } from "./groundDraw";
import { drawMesaSlice, mesaHeight, planMesaSlices, type MesaSlice } from "./landformDraw";
import { chimneyWorld, drawChimney, drawRoofBay } from "./roofDraw";
import { deckHasFrontParapet, drawDeckFrontParapet, drawFlatDeck } from "./roofFinish";
import { AmbientActivity, type ActivityHost } from "./ambientActivity";
import { drawRooftopFixture, rooftopHeight, rooftopVisibleAt } from "./rooftopDraw";
import { raisedSanctuary, rooftopCells, rooftopClearance } from "../structure/rooftop";
export interface CullBox {
  x: number;
  y: number;
  w: number;
  d: number;
  z0: number;
  z1: number;
}

/** Painter-order batch for airborne particles, weather flakes, and birds. */
const FX_CHUNK = "fx";
/** Clear-view radii of the distance haze, as shares of the half view; each ring past one adds a step of veil. */
// Twelve close steps: the veil thickens smoothly instead of in visible bands.
const HAZE_RINGS = Array.from({ length: 12 }, (_, i) => 0.42 + i * 0.085);

interface NearBuildingDraw {
  key: string;
  cmds: Cmd[];
  raised?: { base: number; cmds: Cmd[] };
  /** Fade keys the build sampled, kept alive on reuse. */
  fades: string[];
  occluded: boolean;
  visible: number;
}

export interface Cmd {
  distant?: Cmd;
  layerPiece?: boolean;
  projectedLayer?: Cmd;
  vehicle?: import('../vehicle/types').VehicleState;
  activity?: ActivityHost;
  /** Opacity baked into geometry, independent of display-object alpha. */
  paintAlpha?: number;
  fadeable?: boolean;
  fixedDetail?: boolean;
  fixedPose?: boolean;
  stationaryId?: string;
  interiorPaint?: string;
  immutable?: boolean;
  ownPaint?: boolean;
  alpha?: number;
  floor?: number;
  key?: string;
  version?: string | number;
  offsetX?: number;
  offsetY?: number;
  mobile?: boolean;
  movingShade?: boolean;
  retain?: boolean;
  chunk?: string;
  depth: number;
  run: (g: Graphics) => void;
  cull?: CullBox;
}

// Mutable only within one renderer. Recycle records after the synchronous
// mesh draw so each flying particle keeps its own depth and original tie order.
class ParticleDraw implements Cmd {
  readonly mobile = true;
  chunk: string | undefined = FX_CHUNK;
  key?: string;
  version?: number;
  depth = 0;
  offsetY = 0;
  speck = false;
  // Plain overview particles can use the mesh writer after landing too.
  // The original stamp still controls the quantized fade and slot reuse.
  settledSpeck?: Particle;
  private stamp = 0;
  private parked?: { x: number; y: number; z: number; rot: number; fade: number;
    size: number; kind: string; tint?: number; speck: boolean; key: string };
  constructor(public particle: Particle) {}

  assign(p: Particle, index: number, depth: number, base: number, speck: boolean, plain: boolean) {
    this.settledSpeck = plain && p.settled ? p : undefined;
    this.particle = p;
    this.depth = depth;
    this.offsetY = -base*ISO_Z;
    this.speck = speck;
    if (!p.settled) {
      this.key = this.version = undefined;
      this.chunk = FX_CHUNK;
      return;
    }
    // Preserve exactly the pose and alpha steps used by settledParticleVersion.
    // A slot can be reused after expiry, so compare every paint input.
    const x=Math.round(p.x*100), y=Math.round(p.y*100), z=Math.round(p.z*100);
    const rot=Math.round(p.rot*100), fade=Math.round(Math.min(1,p.life/p.maxLife)*32);
    const s = this.parked ??= {x,y,z,rot,fade,size:p.size,kind:p.kind,tint:p.tint,speck,key:'particle:'+index};
    if (s.x!==x || s.y!==y || s.z!==z || s.rot!==rot || s.fade!==fade ||
        s.size!==p.size || s.kind!==p.kind || s.tint!==p.tint || s.speck!==speck) {
      s.x=x; s.y=y; s.z=z; s.rot=rot; s.fade=fade;
      s.size=p.size; s.kind=p.kind; s.tint=p.tint; s.speck=speck;
      this.stamp++;
    }
    this.key = s.key;
    this.version = this.stamp;
    this.chunk = undefined;
  }

  run(g: Graphics) {
    if (this.speck) cityArt?.drawParticleSpeck(g, this.particle);
    else cityArt?.drawParticle(g, this.particle);
  }
}

// Keep one moving draw record per rigid body. The pose stamp has the same
// precision as debrisVersion. Static and fallback renderers can still use
// their own version strings without holding a mutable draw record.
export class BodyDraw implements Cmd {
  seen = 0;
  readonly mobile = true;
  #name?: string;
  depth = 0;
  paintY = 0;
  key?: string;
  chunk?: string;
  alpha?: number;
  version?: string;
  retain = false;
  #x = NaN; #y = NaN; #z = NaN;
  #angle = NaN; #pitch = NaN;
  #width = 0; #length = 0; #height = 0;
  #damage = 0; #powder?: number; #tint?: number;
  #skin = ''; #material = ''; #shape = ''; #seed = 0;
  constructor(public body: Rubble, public wreckage: Town['wreckage']) {}
  assign(r: Rubble, base: number, opacity: number, batch: boolean, continuous: boolean) {
    this.depth = depthKey(r.x,r.y,base+r.elev+r.thickness*.5)+(r.binSheet ? 1700 : 0);
    this.paintY = -base*ISO_Z;
    const x=Math.round(r.x*100), y=Math.round(r.y*100), z=Math.round(r.elev*100);
    const angle=Math.round(r.heading*100), pitch=Math.round((r.pitch ?? 0)*100);
    const alpha = opacity < 1 ? opacity : undefined;
    const fresh = !continuous || this.#x!==x || this.#y!==y || this.#z!==z || this.#angle!==angle ||
      this.#pitch!==pitch || this.#width!==r.w || this.#length!==r.d || this.#height!==r.thickness ||
      this.#damage!==r.damage || this.#powder!==r.powder || this.#tint!==r.tint || this.#material!==r.material ||
      this.#skin!==r.skin || this.#shape!==r.shape || this.#seed!==r.seed || this.alpha!==alpha;
    if (fresh) {
      this.#x=x; this.#y=y; this.#z=z; this.#angle=angle; this.#pitch=pitch;
      this.#width=r.w; this.#length=r.d; this.#height=r.thickness; this.#damage=r.damage;
      this.#powder=r.powder; this.#tint=r.tint; this.#material=r.material;
      this.#skin=r.skin; this.#shape=r.shape; this.#seed=r.seed;
    }
    this.alpha=alpha;
    // A new body acquires its real ID at release. Moving bodies have
    // no cache key until the first frame at the same pose.
    this.key=fresh ? undefined : (this.#name ??= 'debris:' + r.id);
    // At rest, match the existing version even across a brief wake-up.
    // Moving fragments never need a string or a cache lookup.
    if (fresh) this.version=undefined;
    else if (this.version === undefined) {
      const pose=cityArt?.debrisVersion(r) ?? '';
      this.version=opacity < 1 ? pose+':'+opacity : pose;
    }
    this.chunk=fresh ? FX_CHUNK : undefined;
    this.retain=!fresh && batch && r.sleeping;
  }
  run(g: Graphics) {
    // Only the mesh can bake the elevation without a Graphics state push.
    const translate = this.paintY && !('overviewFaces' in g);
    if (translate) g.save().translateTransform(0,this.paintY);
    try {
      if (!this.wreckage?.body(g,this.body)) cityArt?.drawDebris(g,this.body);
    } finally { if (translate) g.restore(); }
  }
}
function lifted(base: number, run: (g: Graphics) => void) {
  // A single pooled Graphics can contain many effects on different parts of a hill.
  if (!base) return run;
  return (g: Graphics) => {
    g.save().translateTransform(0, -base * ISO_Z);
    try { run(g); }
    finally { g.restore(); }
  };
}

// Preproject immutable facade runs once. Pages cover consecutive commands
// so a partial block can never reorder an interior, window or wall.
interface FacadePage {
  start: number; end: number;
  left: number; right: number; top: number; bottom: number;
}
interface ProjectedFacade {
  base: number; cmds: Cmd[]; pages: FacadePage[];
}

function facadePages(commands: readonly Cmd[], base: number): FacadePage[] {
  const pages: FacadePage[] = [];
  for (let start = 0; start < commands.length; start += 48) {
    const end = Math.min(commands.length, start + 48);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = start; i < end; i++) {
      const b = commands[i]!.cull;
      if (!b) continue;
      const x0 = Math.min(b.x, b.x + b.w), x1 = Math.max(b.x, b.x + b.w);
      const y0 = Math.min(b.y, b.y + b.d), y1 = Math.max(b.y, b.y + b.d);
      left = Math.min(left, (x0 - y1) * ISO_W);
      right = Math.max(right, (x1 - y0) * ISO_W);
      top = Math.min(top, (x0 + y0) * ISO_H - (Math.max(b.z0, b.z1) + base) * ISO_Z);
      bottom = Math.max(bottom, (x1 + y1) * ISO_H - (Math.min(b.z0, b.z1) + base) * ISO_Z);
    }
    pages.push({ start, end, left, right, top, bottom });
  }
  return pages;
}

export class WorldRenderer {
  divine?: import('../sim/retribution').Retribution;
  readonly root = new Container();
  response?: typeof ResponseKit;
  strictOverview?: typeof import('./strictOverview');
  survival?: Survival;
  encore?: Encore;
  private water?:import('./deluge').WaterPass;
  private ignition?:import('./ignition').Ignition;
  private readonly actionLayer = new Graphics();
  private readonly contacts = new Graphics();
  private screened = false;
  private beacon = 0;
  private get fireMark() {
    return (this.device?.canvas as {fireMark?: {x:number; y:number}} | undefined)?.fireMark;
  }
  readonly bowlingStrikes = new BowlingStrikes();
  readonly ambient = new AmbientActivity();
  airlift?: import('../game/airlift').Airlift;
  readonly cashPopups = new CashPopups();
  yardPreview: YardBay[] = [];
  yardPreviewValid = true;
  private yardLabels: Text[] = [];
  private yardLabelKey = "";
  private readonly terrainLayer = new Container();
  private landscape?: ReturnType<typeof paintLandscape>;
  private terrainSource?: Town["surface"];
  private terrainChunksRebuilt = 0;
  private terrainUploadBytes = 0;
  private waveTime = 0;
  private readonly ground = new Graphics();
  private readonly tape = new Graphics();
  private tapePose?: { x: number; y: number; inset: number; revision: number };
  private base = 0;
  private raisedPieces = new WeakMap<Building, Cmd[]>();
  private readonly raisedActivity = new WeakMap<Cmd, Cmd>();
  private readonly groundDetails = new GroundDetails();
  private featureSource?: Town["features"];
  private readonly sites = new Graphics();
  private readonly marks = new MarkLayer();
  private readonly nhood = new Container();
  private readonly nhoodGfx = new Graphics();
  private readonly world = new Graphics();
  private readonly padSurfaces = new Graphics();
  private readonly groundOverlays = new Graphics();
  private skyline?: Skyline;
  private readonly settled = new WeakMap<Building, { revision: number; needsInterior: boolean; view: string }>();

  /** Reuse the structure scan, including offscreen casters. A revision starts
   * a new scan. Animated shells keep scanning until their last pose lands. */
  private moving(b: Building, frame: RenderFrame): boolean {
    const cached = this.settled.get(b);
    if (cached?.revision === shellRevision(b) && cached.view === frame.viewSig && !b.structureDirty && !b.roofDirty) return false;
    if (buildingAnimating(b)) {
      this.settled.delete(b);
      return true;
    }
    this.settled.set(b, { revision: shellRevision(b), view: frame.viewSig,
      needsInterior: buildingNeedsInterior(b, frame.view, "street") || !!storeys(b)?.openShop?.(b) });
    return false;
  }

  device?: Renderer;
  private overviewMesh?: OverviewMesh;
  private roofJobs?: RoofJobs;
  private meshFallback = false;

  private releaseOverviewMesh() {
    this.roofJobs?.destroy();
    this.roofJobs = undefined;
    this.overviewMesh?.destroy();
    this.overviewMesh = undefined;
    this.meshFallback = false;
    this.drawing.root.visible = true;
  }

  private readonly overviewTerrain = new OverviewTerrain();
  private readonly overviewGroups = new OverviewBatches();
  private batching = false;
  private readonly shadows = new ShadowLayer();
  private readonly drawing = new DrawCache(900, 24000, 150, 16);
  private detail = 1.15;
  private facadeDetail = 1.15;
  private previousScale = 0;
  private zooming = false;
  private chunkSplits = new ChunkSplitMemory();
  private readonly towerAlpha = new Map<string, number>();
  /** Debris pose versions submitted last frame, to tell resting fragments from moving ones. */
  private debrisPoses = new Map<number, string | BodyDraw>();
  private readonly cmds: Cmd[] = [];
  private readonly airborne: ParticleDraw[] = [];
  private readonly stream = new ParticleStream();
  private movingBodies = 0;
  private bodyFrame = 0;
  private shownBodies = 0;
  private spareDebrisPoses = new Map<number, string | BodyDraw>();
  private readonly vehicleSkins = new Set<import('../vehicle/types').VehicleState>();
  private readonly airspace: import('./divineDraw').DivineCommand[] = [];
  private staticBuildingCmds = new WeakMap<Building, {
    key: string; cmds: Cmd[]; raised?: ProjectedFacade;
  }>();
  private raisedThrough = 0;
  /** A near building's last build, reused while the dozer and camera hold still and its fades have landed. */
  private nearBuildingCmds = new WeakMap<Building, NearBuildingDraw>();
  readonly debug = defaultDebugView();
  /** Still frames have no following render tick to finish the mound, or street boundary to mark. */
  isolatedPreview = false;
  jobTarget?: Building;
  noHud = false;
  tasks?: import('../game/objectives').MapObjectives;
  landmarkTarget?: Building;
  noticeTarget?: import('../game/cityProjects').CityProjects['noticeTarget'];
  /** The county's authority Command HQ: pinned and pointed at in red while it stands. */
  commandHq?: Building;
  /** The spotter helicopter, flown by the session; presentation only. */
  spotter?: { x: number; y: number; z: number; heading: number; rotor: number };
  readonly hudOverlay = new Container();
  /** Screen-space haze for fog and storms. Presentation only, never touches simulation. */
  private readonly hazeVeil = new Graphics();
  /** Screen wash of a fuel fireball. Reads the sim's flash level, never writes it. */
  private readonly flashVeil = new Graphics();
  private flashKey = "";
  private readonly landmarkPin = new Graphics();
  markerTop = 0;
  markerFloor = 0;
  noticeShowing = false;
  private readonly hqPin = new Graphics();
  touchMarkers = false;
  private readonly fades = new VisibilityFades();
  private readonly debugOverlay = new Graphics();
  get showNhood(): boolean { return this.debug.overview; }
  set showNhood(value: boolean) { this.debug.overview = value; }
  camX = 0;
  camY = 0;
  zoom = 1.15;
  viewW = 1;
  viewH = 1;
  private readonly weather = new SeasonWeather();
  private groundKey = "";
  private terrainKey = "";
  private garnishKey = "";
  private garnish: ForestGarnish[] = [];
  private canopy?: CanopyIndex;
  private forestMasses: ForestMass[] = [];
  /** Painter-order strips of the town's rock formations, planned once per feature list. */
  private mesaSlices: MesaSlice[] = [];
  private mesaSource?: Town["features"];
  private pileHints?:import('./pileHints').PileHintLayer;
  private siteKey = "";
  stats = {
    total: 0,
    visible: 0,
    commands: 0,
    surfaceGeometry: 0,
    cached: 0,
    rebuilt: 0,
    terrainChunks: 0,
    terrainCells: 0,
    groundRebuilds: 0,
    terrainChunksRebuilt: 0,
    terrainUploadBytes: 0,
    roadQuadsRebuilt: 0,
    fieldsRebuilt: 0,
    pileTilesRebuilt: 0,
    markBucketsRebuilt: 0,
  };
  dozerHidden = false;

  constructor() {
    this.root.once('destroyed', () => this.releaseOverviewMesh());
    this.nhood.addChild(this.nhoodGfx);
    this.root.addChild(this.terrainLayer, this.ambient.water, this.ground, this.groundDetails.root, this.sites, this.marks.root, this.padSurfaces, this.shadows.root, this.groundOverlays, this.tape, this.drawing.root, this.world, this.nhood, this.debugOverlay);
    this.root.addChild(this.actionLayer, this.contacts, this.cashPopups.root, this.bowlingStrikes.root);
    this.hudOverlay.addChild(this.hazeVeil, this.flashVeil, this.hqPin, this.landmarkPin);
    this.root.sortableChildren = false;
  }

  invalidate(maxTextures?: number): void {
    this.releaseOverviewMesh();
    this.overviewGroups.clear();
    this.overviewTerrain.clear(this.terrainLayer);
    this.ambient.reset();
    this.drawing.clear();
    this.facadeDetail = this.detail = this.encore?.start.zoom ?? this.zoom;
    this.previousScale = this.zoom;
    this.shadows.clear();
    // Cached receiver functions close over this scene's tower envelopes.
    this.staticBuildingCmds = new WeakMap();
    this.nearBuildingCmds = new WeakMap();
    this.skyline = undefined;
    this.groundKey = "";
    this.groundDetails.clear();
    this.tapePose = undefined;
    this.tape.clear();
    if (maxTextures) {
      clearTerrainLayer(this.terrainLayer);
      trimIdleDrawings(maxTextures);
    }
    this.featureSource = undefined;
    this.terrainKey = "";
    this.terrainSource = undefined;
    this.landscape = undefined;
    this.garnishKey = "";
    this.garnish = [];
    this.canopy = undefined;
    this.forestMasses = [];
    this.marks.invalidate();
    this.pileHints?.invalidate();
    this.siteKey = "";
    // Frame-to-frame memory goes too, so a reloaded scene paints exactly as it did fresh.
    this.chunkSplits = new ChunkSplitMemory();
    this.debrisPoses = new Map();
    this.spareDebrisPoses.clear();
    this.airborne.length = 0;
    this.stream.clear();
  }

  layout(viewW: number, viewH: number, shakeX: number, shakeY: number): void {
    this.viewW = viewW;
    this.viewH = viewH;
    this.root.position.set(viewW / 2 - this.camX + shakeX, viewH / 2 - this.camY + shakeY);
    this.root.scale.set(this.zoom);
  }

  private hazeKey = "";

  /**
   * The weather veil, centred on the dozer and oversized so it covers the view wherever the
   * dozer sits. Dust thickens in rings away from it. Repainted only when the veil changes.
   */
  private drawHaze(town: Town, dozer: Dozer): void {
    const veil = hazeVeil(town.weather, town.weatherDetail);
    const w = this.viewW, h = this.viewH;
    const key = veil ? `${w}x${h}:${veil.color}:${veil.alpha}:${veil.edge}` : "";
    const at = worldToScreen(dozer.x, dozer.y, dozer.elev);
    this.hazeVeil.position.set(at.x * this.zoom + this.root.x, at.y * this.zoom + this.root.y);
    if (key === this.hazeKey) return;
    this.hazeKey = key;
    this.hazeVeil.clear();
    if (!veil) return;
    if (veil.alpha > 0) this.hazeVeil.rect(-w, -h, w * 2, h * 2).fill({ color: veil.color, alpha: veil.alpha });
    if (veil.edge <= 0) return;
    for (const reach of HAZE_RINGS) {
      this.hazeVeil.rect(-w, -h, w * 2, h * 2).fill({ color: veil.color, alpha: veil.edge / HAZE_RINGS.length });
      this.hazeVeil.ellipse(0, 0, w * 0.5 * reach, h * 0.5 * reach).cut();
    }
  }

  private visibleBox(x: number, y: number, w: number, d: number, z0: number, z1: number): boolean {
    // Same AABB and guard band as screenAabbVisible. Reject on the first
    // separating axis before projecting height or allocating a rectangle.
    const l = this.viewW * .5 - this.camX, t = this.viewH * .5 - this.camY, zoom = this.zoom;
    const x0 = Math.min(x, x+w), x1 = Math.max(x, x+w);
    const y0 = Math.min(y, y+d), y1 = Math.max(y, y+d);
    return l+(x1-y0)*ISO_W*zoom > -64 && l+(x0-y1)*ISO_W*zoom < this.viewW+64 &&
      t+((x1+y1)*ISO_H-(Math.min(z0,z1)+this.base)*ISO_Z)*zoom > -64 &&
      t+((x0+y0)*ISO_H-(Math.max(z0,z1)+this.base)*ISO_Z)*zoom < this.viewH+64;
  }

  #visibleParticle(p: Particle, pad: number, base: number, z1: number): boolean {
    // All four horizontal radii are positive. Keep the same additions
    // as visibleBox for particles exactly on the guard band. Project in
    // place without passing two extra coordinates for every speck.
    const x0 = p.x-pad, x1 = x0+pad*2, y0 = p.y-pad, y1 = y0+pad*2;
    const l = this.viewW*.5-this.camX, t = this.viewH*.5-this.camY, zoom = this.zoom;
    return l+(x1-y0)*ISO_W*zoom > -64 && l+(x0-y1)*ISO_W*zoom < this.viewW+64 &&
      t+((x1+y1)*ISO_H-(Math.min(base,z1)+this.base)*ISO_Z)*zoom > -64 &&
      t+((x0+y0)*ISO_H-(Math.max(base,z1)+this.base)*ISO_Z)*zoom < this.viewH+64;
  }

  private cmdOnScreen(cmd: Cmd): boolean {
    const box = cmd.cull;
    if (!box) return true;
    return this.visibleBox(box.x, box.y, box.w, box.d, box.z0, box.z1);
  }

  /** Filter cached geometry against the current camera, then keep open-deck painter order. */
  private takeStaticBuildingCmds(built: Cmd[], openDecks: boolean): Cmd[] {
    if (this.batching && !openDecks) return built;
    const shown = built.filter((cmd) => this.cmdOnScreen(cmd));
    // Scale changes only split cached facades at a moving viewport edge.
    // A fully visible building keeps all of its existing painter runs.
    if (this.zooming && !openDecks && shown.length !== built.length) {
      let j = 0;
      for (let i = 0; i < built.length; i++) {
        const cmd = built[i]!;
        if (cmd.chunk && cmd.ownPaint && cmd.retain) {
          // A merged run may still reference the original command.
          built[i] = { ...cmd, chunk: undefined };
        }
        if (cmd === shown[j]) shown[j++] = built[i]!;
      }
    }
    if (!openDecks || shown.length === 0) return shown;
    const decks = shown.slice().sort((a, c) => (a.floor ?? -1) - (c.floor ?? -1) || a.depth - c.depth);
    const head = decks[0]!;
    const last = decks[decks.length - 1]!;
    return [{
      key: `chunk:${head.chunk ?? "deck"}:${head.depth}:${last.depth}:${decks.length}`,
      version: chunkVersion(decks),
      chunk: head.chunk,
      depth: Math.max(...decks.map((cmd) => cmd.depth)),
      run: (g) => {
        for (const cmd of decks) cmd.run(g);
      },
    }];
  }

  /** Diagnostic snapshot only. No tile traversal in the normal frame loop. */
  terrainActivity() {
    return this.landscape && "activity" in this.landscape ? this.landscape.activity()
      : {visibleRelief:0, groundTriangles:0, preparedRelief:0};
  }

  /** The live painter order for Designer hit testing. No physics proxies or hidden layers. */
  get paintedObjects() { return this.drawing.root; }

  submittedKeys(): string[] {
    return this.overviewMesh?.keys() ?? this.drawing.keys();
  }

  draw(town: Town, dozer: Dozer, particles: ParticlePool, birds: Bird[], dt = 1 / 60, showPlayer = true): void {
    const frame = this.beginDraw(town, dozer, particles, birds, dt, showPlayer);
    const batch = !!town.batchOverview && frame.view.overview;
    if (batch !== this.batching) {
      this.batching = batch;
      this.raisedPieces = new WeakMap();
      this.releaseOverviewMesh();
      this.overviewTerrain.clear(this.terrainLayer);
      this.overviewGroups.clear();
    }
    this.passYard(frame);
    this.passTerrain(frame);
    if (batch && this.device && this.landscape) {
      this.overviewTerrain.draw(this.device, this.terrainLayer, this.landscape.glints,
        this.zoom, this.viewW/2-this.camX, this.viewH/2-this.camY, this.terrainChunksRebuilt > 0);
    }
    const field = town.network.grade;
    const inset = bladeClearance(dozer);
    const bounds = playableBounds(town);
    const revision = field?.revision ?? 0;
    if (showPlayer && !this.isolatedPreview && !frame.view.overview && distanceInside(bounds, dozer) < band + inset) {
      const prev = this.tapePose;
      if (!prev || prev.x !== dozer.x || prev.y !== dozer.y || prev.inset !== inset || prev.revision !== revision) {
        warning(this.tape.clear(), field, dozer.x, dozer.y, inset, bounds);
        this.tapePose = { x: dozer.x, y: dozer.y, inset, revision };
      }
    } else if (this.tapePose) {
      this.tape.clear();
      this.tapePose = undefined;
    }
    if (field) onGround(field, () => this.groundPasses(frame));
    else this.groundPasses(frame);
    if (field && dozer.elev === undefined) frame.dozer = { ...dozer, elev: heightAt(field, dozer.x, dozer.y) };
    this.roofJobs?.begin();
    this.passBuildings(frame);
    this.roofJobs?.dispatch();
    this.passProps(frame);
    this.passAmbient(frame);
    this.passGarnish(frame);
    this.passLandforms(frame);
    this.passCityDecor(frame);
    this.shadows.groupParked = batch;
    this.vehicleSkins.clear();
    this.airspace.length = 0;
    const sling = town.countyWorks?.command?.flights.find(a => a.sling?.cargo && a.age > 0 && a.age < 137);
    const load = sling?.sling?.cargo;
    if (town.authority?.cia && frame.view.vehicles && !frame.view.overview) {
      this.response?.submitAgents(town.authority.cia, this.preset,
        (x, y, z) => this.visibleBox(x - .6, y - .6, 1.2, 1.2, z, z + 2),
        cmd => this.cmds.push(cmd));
    }
    if (town.authority?.mounted && frame.view.vehicles && !frame.view.overview) {
      this.response?.submitMounted(town.authority.mounted, frame.dozer,
        (x, y, z) => this.visibleBox(x - 1.3, y - 1.3, 2.6, 2.6, z, z + 3.6),
        cmd => this.cmds.push(cmd));
    }
    if (town.pedestrians && frame.view.vehicles && !frame.view.overview) {
      this.response?.submitPedestrians(town.pedestrians, this.zoom,
        (x, y, z, r = .4, h = 1.5) => this.visibleBox(x - r, y - r, 2 * r, 2 * r, z, z + h),
        cmd => this.cmds.push(cmd), this.encore?.evacuation?.people);
    }
    if (town.loose && frame.view.debris) cityArt?.submitLoose(town.loose, field, frame.view.overview,
      (...args) => this.visibleBox(...args), cmd => this.cmds.push(cmd), this.zoom < 1.55);
    if (frame.showPlayer && !this.airlift?.active && !this.encore && (this.tasks || town.authority)) {
      this.response?.submitCounty(town, this.tasks, frame.dozer, cmd => {
        if (cmd.replaces) this.vehicleSkins.add(cmd.replaces);
        if (load && cmd.replaces === load) this.airspace.push({ ...cmd, depth: 2.9e6 });
        else if (cmd.airborne) this.airspace.push(cmd);
        else this.cmds.push(cmd);
      },
        (x,y,r=3) => this.visibleBox(x-r,y-r,2*r,2*r,-2,22), this.noticeTarget);
    }
    this.screened = false;
    this.passDynamics(frame, load);
    if (this.divine && frame.showPlayer && !this.airlift?.active && !this.encore) {
      this.response?.submitDivine(this.divine, frame.dozer, this.shadows,
        cmd => this.cmds.push(cmd), (x, y, r) => this.visibleBox(x-r, y-r, r*2, r*2, -2, 26),
        frame.view.overview, frame.view.effects);
    }
    // Allocate the passes while placing the town. No synthetic hazards or simulation ticks.
    const prepared = town.confluence?.length;
    if (!this.water && (town.water || prepared) && cityArt) {
      this.water = new cityArt.WaterPass(!!this.device && 'gl' in this.device);
      this.root.addChildAt(this.water.ground, this.root.getChildIndex(this.shadows.root));
      this.root.addChildAt(this.water.air, this.root.getChildIndex(this.world)+1);
    }
    this.water?.draw(town, frame.dozer, frame.view.effects, (x,y,r,run,key,age) =>
      this.pushFx(frame, x-r, y-r, r*2, r*2, -1, 10, depthKey(x,y,1), run, key, age), {
        left: -this.root.x/this.zoom, top: -this.root.y/this.zoom, w: this.viewW/this.zoom, h: this.viewH/this.zoom, zoom: this.zoom,
      });
    const engine = this.survival && this.survival.engine < this.survival.maxEngine * .25 ? this.survival : undefined;
    if (!this.ignition && cityArt && (town.hazards || town.countyWorks || this.encore || engine || prepared)) {
      const fire = this.ignition = new cityArt.Ignition(!!this.device && 'gl' in this.device);
      this.root.addChildAt(fire.ground,this.root.getChildIndex(this.overviewMesh?.mesh ?? this.drawing.root));
      this.root.addChildAt(fire.root,this.root.getChildIndex(this.actionLayer));
    }
    this.ignition?.draw(town, frame.dozer, this.encore, this.zoom, -this.root.x / this.zoom, -this.root.y / this.zoom,
      this.viewW / this.zoom, this.viewH / this.zoom, frame.view.effects, engine?.time);
    // Rigging changes the machine's paint order, never the ground it casts on.
    const flight = this.encore?.flight;
    if (flight?.foreground) {
      if (!flight.departed && !frame.dozer.deckId) {
        if (flight.airborne)
          this.shadows.batch("fulton", flight.local, g => this.response?.envelopeShade(g, flight));
        this.shadows.player(flight.lifted ? flight.pose : frame.dozer, flight.lifted);
      }
    } else if (frame.view.vehicles && frame.showPlayer && !this.airlift?.carrying) this.pushPlayer(frame);
    if (this.encore?.show === 'Hostile Takeover')
      this.response?.submitConvoy(this.encore, this.shadows, cmd => this.cmds.push(cmd));
    // Separate atmospheric depth from street depth. Roofs and low smoke
    // occlude ground traffic, but never paint over an aircraft or its sling.
    if (this.airspace.length) {
      this.airspace.sort((a,b) => a.depth - b.depth);
      if (this.ignition) this.ignition.drawMachine(
        this.device && 'gl' in this.device && !this.meshFallback ? this.device : undefined,
        g => { for (const c of this.airspace) c.run(g); }
      );
      else this.cmds.push(...this.airspace);
    }
    this.passEffects(frame);
    const heap = this.airlift?.heap;
    if (heap && this.visibleBox(heap.x - 2, heap.y - 2, 4, 4, heap.z, heap.z + 1)) {
      this.airlift?.submitHeap((depth, run) => this.cmds.push({ key: "landing-silk", version: 1, depth, run }));
    }
    frame.town.exhibit?.draw((x, y, radius, depth, run, key, offsetX, offsetY) => {
      if (this.visibleBox(x - radius, y - radius, radius * 2, radius * 2, -2, 24)) {
        this.cmds.push(key ? { key, version: 1, depth, run, offsetX, offsetY } : { chunk: FX_CHUNK, mobile: true, depth, run });
      }
    }, this.shadows);
    // The mile-zero light casts narrow shadows across the entire shot.
    const fine = !!this.encore?.signal && this.viewW * this.viewH <= 2100000;
    if (field) onGround(field, () => this.shadows.submit(this.zoom, batch, this.device, fine));
    else this.shadows.submit(this.zoom, batch, this.device, fine);
    this.submitDraw(frame);
    this.contacts.clear();
    if (!this.noHud && !frame.view.overview && frame.view.walls && (frame.view.effects || (showPlayer && !this.isolatedPreview)))
      cityArt?.drawWallHits(this.contacts, particles.wallHits.recent, this.zoom);
    // Contacts are cleared after scene submission. Draw the cab cue last,
    // above the same IGNITION plume that triggered it, and ease it back out.
    const live = (town.countyWorks || town.works) && !town.countyWorks?.siege?.end &&
      frame.showPlayer && !this.noHud && !this.airlift?.active && !this.encore &&
      !frame.view.overview && !frame.dozer.fall && !this.divine?.rise;
    const blocked = this.screened || frame.occluded || this.ignition?.foreground;
    this.beacon = !live ? 0 : blocked ? 1 : Math.max(0, this.beacon-frame.dt*3.6);
    if (this.beacon > 0) cabBeacon(this.contacts,frame.dozer,this.zoom,this.beacon);
    if (this.airlift?.carrying) this.airlift.paint(this.actionLayer);
    else if (!town.countyWorks?.siege?.end) this.response?.drawSurvival(this.actionLayer, town, frame.dozer, this.survival, this.encore, this.groundOverlays);
  }

  /** Shared draw-frame state: camera caches, counters, and the current debug view. */
  private groundPasses(frame: RenderFrame) {
    this.passGround(frame);
    this.passSites(frame);
    this.passMarks(frame);
    this.passNhood(frame);
  }

  private drawFlash(town: Town): void {
    const flash = blastFlash(this.encore || town.countyWorks?.siege?.end ? 0 : town.hazards?.flash ?? 0, town.weatherDetail, town.hazards?.flashTint);
    this.flashVeil.visible = !!flash;
    if (!flash) return;
    this.flashVeil.alpha = flash.alpha;
    const key = `${this.viewW}x${this.viewH}:${flash.color}`;
    if (key === this.flashKey) return;
    this.flashKey = key;
    this.flashVeil.clear().rect(0, 0, this.viewW, this.viewH).fill(flash.color);
  }
  private victoryPass?: ReturnType<typeof ResponseKit.victoryPass>;
  private victoryPassActive = false;

  // Keep subpixel mullions, slings and lettering from blinking on the long
  // zoom. Only multisample the scene, on smaller WebGL2 drawing buffers.
  // The HUD and gameplay keep their original raster and cost.
  private victoryEdges(): void {
    const dev = this.device;
    const on = this.encore && this.response && dev && 'gl' in dev && dev.context.webGLVersion === 2 &&
      dev.resolution < 1.5 && dev.canvas.width <= 2048 && dev.canvas.height <= 2048 &&
      dev.canvas.width * dev.canvas.height <= 2100000;
    if (on && this.response) {
      if (!this.victoryPass) {
        const pass = this.victoryPass = this.response.victoryPass();
        this.root.once('destroyed', () => pass.destroy());
      }
      if (!this.victoryPassActive) {
        this.root.filters = this.victoryPass;
        this.root.filterArea = new this.response.Rectangle();
        this.victoryPassActive = true;
      }
      const box = this.root.filterArea!;
      box.x = (-this.root.x - 1) / this.zoom;
      box.y = (-this.root.y - 1) / this.zoom;
      box.width = (this.viewW + 2) / this.zoom;
      box.height = (this.viewH + 2) / this.zoom;
    } else if (this.victoryPassActive) {
      this.root.filters = null;
      this.root.filterArea = undefined;
      this.victoryPassActive = false;
    }
  }

  private weatherTown?: Town;
  private sunKey = "";
  preset = daylightPreset(typeof location === "undefined" ? "" : location.search);

  private beginDraw(town: Town, dozer: Dozer, particles: ParticlePool, birds: Bird[], dt: number, showPlayer: boolean): RenderFrame {
    if (this.weatherTown !== town) {
      this.beacon = 0;
      this.weather.reset("");
      this.weatherTown = town;
      this.stream.clear();
      this.airborne.length = 0;
      this.releaseOverviewMesh();
      // Set up before preparing the ground. Switching Pixi render groups on
      // zoom can leave the parent's tint baked into the child a second time.
      const webgl2 = !!this.device && 'gl' in this.device && this.device.context.webGLVersion === 2;
      this.groundDetails.root.isRenderGroup = !!town.batchOverview || webgl2;
      this.terrainLayer.isRenderGroup = webgl2;
      this.overviewGroups.clear();
      this.drawing.clear();
      this.facadeDetail = this.detail = this.encore?.start.zoom ?? this.zoom;
      this.previousScale = this.zoom;
      this.skyline = undefined;
      this.shadows.clear();
    }
    const strikeAt = worldToScreen(dozer.x, dozer.y, dozer.elev);
    this.bowlingStrikes.draw(dt, strikeAt.x, strikeAt.y, this.zoom);
    this.shadows.field = town.network.grade;
    this.cashPopups.grouped = !!(town.wreckage || town.countyWorks || town.works);
    this.cashPopups.draw(dt, this.zoom, town.network.grade, this.cashPopups.grouped ? {
      x:this.root.x, y:this.root.y, width:this.viewW, height:this.viewH,
      top:Math.max(40,this.markerTop + (this.noticeShowing ? 67 : 12)),
      bottom:this.markerFloor+10, aim:this.fireMark,
      cab:{x:strikeAt.x*this.zoom+this.root.x,y:strikeAt.y*this.zoom+this.root.y-17*this.zoom}
    } : undefined);
    const children = this.root.children;
    if (children.at(-2) !== this.cashPopups.root || children.at(-1) !== this.bowlingStrikes.root) {
      this.root.setChildIndex(this.cashPopups.root, children.length - 1);
      this.root.setChildIndex(this.bowlingStrikes.root, children.length - 1);
    }
    const sun = sunlightFor(town.climate, town.weather, town.look, town.home?.daylight ?? this.preset);
    // Face and shadow colours are baked into cached geometry, so a new sun repaints everything.
    if (sun.key !== this.sunKey) { this.sunKey = sun.key; this.invalidate(); }
    setSunlight(sun);
    this.victoryEdges();
    const post = town.countyWorks?.command?.base?.id;
    this.root.tint = post === 8 ? 0xbcdfff : post === 3 || post === 5 ? 0xe5f5ff :
      post === 7 || town.countyWorks?.siege?.battle ? 0xeeffff : town.works ? 0xfffdf0 : presentationTint(sun.tint, town.weatherDetail);
    this.drawHaze(town, dozer);
    this.drawFlash(town);
    this.fades.begin();
    const view = this.debug;
    this.zooming = this.previousScale !== this.zoom;
    this.previousScale = this.zoom;
    this.detail = detailZoom(this.zoom, this.detail, this.encore?.start.zoom);
    this.facadeDetail = facadeZoom(this.detail, this.facadeDetail, this.encore ? 0 : dt);
    this.sites.visible = view.sites;
    this.nhood.visible = view.graph;
    this.world.clear();
    this.padSurfaces.clear();
    this.groundOverlays.clear();
    this.cmds.length = 0;
    const surface = town.surface ?? emptyGrassGrid(town.minX, town.minY, town.maxX, town.maxY);
    return {
      town, dozer, particles, birds, dt, showPlayer, view,
      total: 0, visible: 0, occluded: false, groundRebuilds: 0, surfaceGeometry: 0,
      hideDressing: view.overview || this.detail < .55,
      viewSig: debugViewSignature(view),
      condition: town.groundCondition,
      tone: groundTone(town),
      surface,
      terrainCounts: chunkCount(surface),
    };
  }

  /** Yard bay labels and placement preview. */
  private passYard(frame: RenderFrame): void {
    const { town } = frame;
    const displays = town.home && yardDisplays.get(town.home);
    if (displays) for (const display of displays) if (!display.visible || display.visible()) this.cmds.push(display);
    const pads = town.home?.pads ?? [];
    const yardKey = town.yard ? `${town.seed}:${town.yard.bays.map(b => b.key).join(',')}` : pads.length ? `home:${pads.map(p => `${p.label}@${p.x},${p.y}`).join('|')}` : '';
    if (yardKey !== this.yardLabelKey) {
      for (const label of this.yardLabels) label.destroy();
      this.yardLabels = [];
      for (const bay of town.yard?.bays ?? []) {
        const label = new Text({ text: `${bay.asset.category} / ${bay.asset.name}`, style: { fontSize: 10, fill: 0xffe7a0, fontFamily: 'monospace' } });
        const p = worldToScreen(bay.x, bay.y); label.position.set(p.x, p.y); this.root.addChild(label); this.yardLabels.push(label);
      }
      for (const pad of pads) {
        const label = new Text({ text: pad.label, style: { fontSize: 11, fill: 0xfff1c0, fontFamily: 'monospace', fontWeight: 'bold', stroke: { color: 0x10140f, width: 3 } } });
        const p = worldToScreen(pad.x + pad.w / 2, pad.y + pad.d / 2 + (pad.labelOffset ?? 0), 0.05);
        label.anchor.set(0.5, 0.5); label.position.set(p.x, p.y); this.root.addChild(label); this.yardLabels.push(label);
      }
      this.yardLabelKey = yardKey;
    }
    // Home Yard pads: a painted border with a lighter fill, under everything that drives over them.
    for (const pad of pads) {
      drawOrientedGround(this.padSurfaces, pad.x + pad.w / 2, pad.y + pad.d / 2, 0, pad.w, pad.d, pad.color, .85, .015);
      drawOrientedGround(this.padSurfaces, pad.x + pad.w / 2, pad.y + pad.d / 2, 0, Math.max(0, pad.w - .5), Math.max(0, pad.d - .5), pad.color, .35, .018);
    }
    for (const b of this.yardPreview) drawOrientedGround(this.groundOverlays, b.x + b.w / 2, b.y + b.d / 2, 0, b.w, b.d, this.yardPreviewValid ? 0x55ff99 : 0xff5555, .3, .03);
  }

  /** Terrain atlas chunks and forest garnish plan. */
  private passTerrain(frame: RenderFrame): void {
    const { town, view } = frame;
    const revision = frame.surface.stampRevision - (frame.surface.bridgeRevision ?? 0);
    const replaced = this.terrainSource !== town.surface;
    this.terrainSource = town.surface;
    this.terrainChunksRebuilt = this.terrainUploadBytes = 0;
    const tKey = `${view.terrain}:${TERRAIN_GEN_VERSION}:${frame.surface.cols}x${frame.surface.rows}:${frame.surface.ox}:${frame.surface.oy}:${revision}:${town.seed}:${frame.condition}:${town.look}:${frame.tone.key}`;
    if (replaced || tKey !== this.terrainKey) {
      this.overviewTerrain.clear(this.terrainLayer);
      this.terrainLayer.visible = view.terrain;
      clearTerrainLayer(this.terrainLayer);
      this.landscape = undefined;
      if (view.terrain) {
        if (town.perimeter && town.network.grade) town.perimeter.backdrop(this.terrainLayer, town.network.grade, town.network);
        else regionBackdrop(this.terrainLayer, town, frame.surface, !!frame.tone.arid, frame.condition === "snow");
        this.landscape = paintLandscape(this.terrainLayer, frame);
        this.terrainChunksRebuilt = town.network.grade ? 0 : frame.terrainCounts.chunks;
        this.terrainUploadBytes = this.landscape.bytes;
      }
      this.terrainKey = tKey;
      frame.groundRebuilds++;
    } else if (this.landscape) {
      const update = this.landscape.update();
      if (town.network.grade && update.chunks) {
        // Light rays can reach outside an edited tile. The mesh upload stays local.
        this.shadows.clear();
        this.marks.invalidate();
      }
      this.terrainChunksRebuilt = update.chunks;
      this.terrainUploadBytes = update.bytes;
    }
    this.terrainLayer.visible = view.terrain;
    if (this.landscape) {
      if ("cull" in this.landscape) {
        const prepared = this.landscape.cull(this, frame.dt);
        this.terrainChunksRebuilt += prepared.chunks;
        this.terrainUploadBytes += prepared.bytes;
      }
      this.waveTime += frame.dt;
      const { glints } = this.landscape;
      for (let i = 0; i < glints.length; i++) {
        const group = i % 3;
        const layer = glints[i]!, phase = this.waveTime * (1.53 + group * .23) + group * 2.1;
        layer.alpha = .43 + .36 * Math.sin(phase);
        layer.x = 2.4 * Math.sin(phase * .74);
      }
    }
    const garnishKey = `${town.look}:${town.seed}:${town.biome.id}:${frame.surface.ox}:${frame.surface.oy}:${frame.surface.cols}x${frame.surface.rows}:${revision}`;
    if (replaced || garnishKey !== this.garnishKey) {
      this.shadows.clear();
      this.garnish = planForestGarnish(frame.surface, town.biome, town.seed, town.look);
      if (town.network.grade && !town.surface.geography && !town.authoredRelief && town.biome.id === "mixed-woodland") this.garnish.push(...standOfPines(town, town.network.grade));
      this.forestMasses = planForestMasses(frame.surface, town.biome, town.seed);
      estate?.clearGarden(town, this.garnish, this.forestMasses);
      this.canopy = this.garnish.length > 400 ? new CanopyIndex(this.garnish) : undefined;
      this.garnishKey = garnishKey;
    }
  }

  /** Lot covers, terrain features, and road mesh on the ground layer. */
  private passGround(frame: RenderFrame): void {
    const { town, view } = frame;
    const gKey = groundKey(frame);
    const reset = gKey !== this.groundKey || this.featureSource !== town.features;
    if (reset) {
      this.ground.clear();
      estate?.bind(town);
      estate?.plant(town, farms?.windbreak(town));
      frame.groundRebuilds++;
      if (view.terrain) for (const patch of groundCovers(town)) {
        if (patch.w !== 6.2 && patch.z !== -0.02) drawCover(this.ground, patch, frame.condition, town.look, frame.tone);
      }
      this.featureSource = town.features;
      this.groundKey = gKey;
    }
    this.groundDetails.update(frame, reset);
  }

  /** Persistent collapsed-site footprints. */
  private passSites(frame: RenderFrame): void {
    const { town } = frame;
    const sKey = `${town.siteRevision}:${town.collapsedSites.length}`;
    if (sKey !== this.siteKey) {
      this.sites.clear();
      for (const site of town.collapsedSites) (town.wreckage?.site ?? drawCollapsedSite)(this.sites, site);
      this.siteKey = sKey;
    }
  }

  /** Ground marks and pile hints on their own layers under the painter-sorted world. */
  private passMarks(frame: RenderFrame): void {
    const { town, view } = frame;
    this.marks.root.visible = view.effects;
    if (view.effects) {
      frame.total += town.marks.length;
      frame.visible += this.marks.update(town.marks, town.look, (x, y, w, d) => this.visibleBox(x, y, w, d, 0, .02 + (currentGround()?.high ?? 0)),
        this.overviewMesh ? cityArt?.OverviewMesh : undefined);
    }
    if (!this.pileHints && cityArt && view.debris) {
      this.pileHints = new cityArt.PileHintLayer();
      this.root.addChildAt(this.pileHints.root, this.root.getChildIndex(this.padSurfaces));
    }
    this.pileHints?.update(town, view.debris, (x, y, w, d) => this.visibleBox(x, y, w, d, 0, 3.5 + (currentGround()?.high ?? 0)), this.isolatedPreview);
  }

  /** Neighborhood band overlay. */
  private passNhood(frame: RenderFrame): void {
    const { town } = frame;
    if (frame.view.graph) cityArt?.drawNhoodOverlay(this.nhoodGfx, this.nhood, town);
    else cityArt?.clearNhoodOverlay(this.nhoodGfx, this.nhood);
  }

  /** Building shells, interiors, roofs, and static command cache. */
  private passBuildings(frame: RenderFrame): void {
    this.towerAlpha.clear();
    if (!this.skyline) this.skyline = new Skyline(frame.town.buildings);
    this.skyline.update(frame.view.walls ? frame.view.maxFloor : -1);
    let localPlayer: Dozer | undefined;
    for (const b of frame.town.buildings) {
      if (b.ownShell) continue;
      const firstPiece = this.cmds.length;
      if (b.retired) releaseBuildingSurfaces(b);
      // The floodplain has dozens of level pads. Their local commands already
      // have the correct depth and elevation, even at full overview.
      else if (frame.town.network.grade && !(frame.town.home && b.elev === 0)) {
        const start = this.cmds.length;
        this.raisedThrough = start;
        this.base = b.elev;
        const player = frame.dozer;
        localPlayer ??= { ...player };
        localPlayer.elev = (player.elev ?? 0) - b.elev;
        frame.dozer = localPlayer;
        try { this.drawBuilding(frame, b); }
        finally { this.base = 0; frame.dozer = player; }
        if (this.raisedThrough < this.cmds.length) {
          // A moving cutaway creates fresh display commands on every tick.
          // Retain by building and local slot, never by a temporary object.
          let previous = this.raisedPieces.get(b);
          if (!previous) this.raisedPieces.set(b, previous = []);
          for (let i = this.raisedThrough; i < this.cmds.length; i++) {
            const j = i - start;
            this.cmds[i] = previous[j] = this.raisePiece(this.cmds[i]!, b.elev, previous[j]);
          }
          previous.length = this.cmds.length - start;
        }
      } else this.drawBuilding(frame, b);

      if (b.directedLean && !b.monument && !b.fullyDown) b.directedLean.paint(this.cmds, firstPiece);

      // Move the projected pieces together. The original footprint stays reserved,
      // and no retained command or physical building is edited by the renderer.
      const rise = this.divine?.active && this.divine.lift(b);
      if (rise) for (let i=firstPiece; i<this.cmds.length; i++) {
        this.cmds[i] = this.raisePiece(this.cmds[i], rise);
      }

      // Reveal the street behind a tall foreground wall. Use display alpha on
      // frame-local copies, leaving retained wall, roof and collapse art alone.
      if (firstPiece === this.cmds.length || !frame.showPlayer || frame.view.overview ||
          (b.floors < 3 && !this.encore?.flight?.delay) || b.fullyDown || b.coreCollapse?.phase === 'falling') continue;
      const d = frame.dozer;
      const local = { x:d.x, y:d.y, heading:d.heading, elev: (d.elev ?? 0) - b.elev };
      const blocked = !this.encore?.flight?.clearOfStreet && skylineBlocksDriver(local, b);
      if (blocked) frame.occluded = true;
      // Inside the footprint the per-piece cutaway owns visibility. A
      // second tower fade here would erase the floor and surviving supports.
      const inside = d.x >= b.x - .6 && d.x <= b.x + b.w * b.cellSize + .6 &&
        d.y >= b.y - .6 && d.y <= b.y + b.d * b.cellSize + .6;
      // Follow the struck tower down with the same sight-line test as the
      // player. Ease only the intervening towers, never move the camera.
      const flight = this.encore?.flight, target = flight?.strike?.hit.building;
      let goal = blocked && !inside ? .085 : flight?.lapCover(b.id) ?? 1;
      if (target && target !== b && target.coreCollapse && flight && !flight.delay) {
        // Glass, mullions and windows accumulate several layers of opacity.
        // Clear them together. If the same tower also screens the landing,
        // keep the gap open instead of bringing it back during the pull.
        const origin = flight.from;
        const screen = skylineBlocksDriver({ x:origin.x, y:origin.y, heading:origin.heading,
          elev:(origin.elev ?? 0) - b.elev }, b);
        const focus = { x: target.x + target.w * target.cellSize / 2, y: target.y + target.d * target.cellSize / 2,
          heading: d.heading, elev: target.elev - b.elev };
        // Test both sides of the slab. A centre ray can leave half
        // the wreck and its pressure wave behind a neighbouring roof.
        const radius = target.w * target.cellSize * .39;
        const landing = skylineHidesDozer(focus, b) ||
          skylineHidesDozer({ ...focus, x:focus.x-radius }, b) ||
          skylineHidesDozer({ ...focus, x:focus.x+radius }, b);
        if (screen && !inside) {
          const t = Math.min(1, Math.max(0, (flight.local - 2.55) / 1.35));
          goal = Math.min(goal, .003 + .997 * t*t*(3 - 2*t));
        }
        // Hold the sight line through the final view of the rubble.
        if (landing) {
          const t = screen ? 1 : Math.min(1, Math.max(0, (flight.sinceImpact - .38) / .86));
          goal = Math.min(goal, 1 - .997 * t*t*(3 - 2*t));
        }
      }
      const opacity = this.fades.sample('sky:' + b.id, goal, frame.dt);
      if (opacity === 1) continue;
      // One chunk belongs to one building. Keep the original command identities
      // until coalescing so a fade never splits or retessellates a retained run.
      this.towerAlpha.set(`b${b.id}`, opacity);
      for (let i = firstPiece; i < this.cmds.length; i++) {
        const c = this.cmds[i];
        if (!c.chunk) this.cmds[i] = { ...c, alpha: opacity * (c.alpha ?? 1) };
      }
    }
  }

  private drawBuilding(frame: RenderFrame, b: Building): void {
    const { dozer, view } = frame;
    let commandStart = this.cmds.length;
    const bw = b.w * b.cellSize;
    const bd = b.d * b.cellSize;
    // Rooftop plant stands above the parapet: keep it inside the building's cull box.
    const z1 = churchArt.has(b.archetypeId) ? 40 : b.floors * FLOOR_Z + (b.elevatedTank ? b.elevatedTank.definition.height + .5 : b.monument ? b.monument.definition.height * 1.1 : Math.max(b.archetypeId === "textile-mill" ? 5.1 : raisedSanctuary(b) ? 4.5 : civic(b) ? 4.1 : elevation(b) && b.roof === "gable" ? 3 : storeys(b) ? (b.floors > 12 ? 9 : 4.4) : farms?.farm(b) ? 8 : b.placeModel || b.placeRoof || estate?.style(b) ? b.placeRoofHeight ?? 4.3 : b.facadeDetails.some(d=>d.kind==="rooftop-sign") ? FLOOR_Z : 0, .8 + rooftopClearance(b), mosqueHeadroom(b.archetypeId)));
    // A toppling statue lies its whole height beyond the plinth; a rolling one travels its reach.
    const fall = b.monument ? monumentSweep(b.monument.definition) : 1.4;
    frame.total += b.cells.length;
    const shadowTop = b.silos?.reduce((h, s) => Math.max(h, s.definition.height), z1) ?? z1;
    const distant = view.overview || distantBuilding(this.facadeDetail, b.id);
    let animating: boolean | undefined;
    if (this.shadows.visible(this, b.x - fall, b.y - fall, bw + fall * 2, bd + fall * 2, shadowTop)) {
      animating = b.coreCollapse?.phase === "falling" || this.moving(b, frame);
      // Airborne structures cast from the lifted sill in submitDivine.
      if (!this.divine?.lift(b)) this.shadows.structure(b, view, view.details && !distant, animating, frame.town);
    }
    if (!this.visibleBox(b.x - fall, b.y - fall, bw + fall * 2, bd + fall * 2, -0.4, z1)) return;
    if (buildingHidesDozer(dozer, b)) frame.occluded = true;
    if (b.placeModel && view.walls && (!frame.town.estateApproach || view.roofs) && view.maxFloor >= b.floors-1 && !b.fullyDown &&
        b.cells.every(cell => cell.state === 'intact') && b.roofs.every(roof => roof.state === 'intact')) {
      this.pushShown(frame, [(this.encore?.start.zoom ?? this.zoom) < .21 && b.placeModel.distant ? b.placeModel.distant : b.placeModel]);
      return;
    }
    if (b.elevatedTank) {
      this.pushShown(frame, utilities?.tower(b,view) ?? []);
      return;
    }
    if (b.silos && cityArt) {
      this.pushShown(frame, cityArt.visibleSilos(b, frame, this.fades, this.sunKey));
      // Independent bin geometry must not also enter the building's cache.
      commandStart = this.cmds.length;
    }
    if (b.monument && cityArt) {
      this.pushShown(frame, cityArt.monumentCommands(b, view, this.waveTime));
      // The pavilion is static while its sunshade pivots. Never cache a
      // former wing angle with the wall commands behind the moving one.
      if (b.monument.definition.figure === 'sunshade-wings') commandStart = this.cmds.length;
    }
    // Reveal the fragments on the falling ground floor before its tiles
    // give way. A pit covers only the part of the debris it swallows.
    if (view.debris && view.sites && this.encore?.world?.sources.has(b) &&
        !this.encore.world.sources.get(b)?.fullyDown && cityArt) {
      const show = this.encore.show;
      // A delayed blast leaves a few supports standing after the front bays
      // fall. Reveal their fragments progressively, even between arcs.
      const t = cityArt.lotSettlement(b,
        show === 'The Big One' || show === 'Hostile Takeover' || show === 'Permit Denied');
      if (t > 0) {
        this.cmds.push({depth:depthKey(b.x+bw,b.y+bd)-10, alpha:t,
          key:'lot-wreckage:'+b.id, version:b.archetypeId, mobile:true,
          offsetY:-ISO_Z*(1-t)*.8, run:g=>cityArt?.drawLotWreckage(g,b)});
        commandStart = this.cmds.length;
      }
    }
    // Bind large fragments to the floor pulses, including the final view
    // after the shell is gone. Keep them in the same depth pass as the tower.
    const core = b.coreCollapse;
    if (this.encore?.world?.sources.has(b) && core &&
        (core.phase === 'falling' || core.phase === 'settled')) {
      const depth = depthKey(b.x + bw / 2, b.y + bd / 2);
      const age = this.encore.world?.settledAge(b) ?? 0;
      if (view.debris) this.cmds.push({ depth:depth-100,
        key:'crushed:'+b.id, version:b.visualRevision, run:g=>cityArt?.drawCoreWreckage(g,b) });
      if (view.effects && age < 1.45) this.cmds.push({ depth:depth+200,
        run:g=>cityArt?.drawCorePressure(g,b,age) });
    }
    // The aggregate mound owns the finished visual; a ground slab must not paint over it.
    if (b.coreCollapse?.phase === 'settled') return;
    // The site and loose pile are already underneath the building. Do not cover
    // them with a pristine interior floor until the player leaves the lot.
    if (b.fullyDown && b.collapseBonusPaid && view.sites) {
      const alpha = this.encore?.world?.remainingFloor(b) ?? 0;
      if (alpha > 0 && view.floors && view.maxFloor >= 0 && !b.canopy && !b.openDecks) {
        // Keep just the ground spans, never furniture or fallen upper floors.
        const floor = interiorCmds(b, alpha, { maxFloor: 0 }).filter(c => c.kind === "floor" && c.floor === 0);
        this.pushShown(frame, floor);
      }
      return;
    }
    if (b.coreCollapse?.phase === 'falling') this.pushCoreCollapse(frame, b, bw, bd);
    else this.drawStandingBuilding(frame, b, bw, bd, commandStart, animating ?? this.moving(b, frame), distant);
  }

  private pushShown(frame: RenderFrame, commands: Cmd[]): void {
    frame.visible += commands.length;
    this.cmds.push(...commands);
  }

  private pushCoreCollapse(frame: RenderFrame, b: Building, bw: number, bd: number): void {
    const core = b.coreCollapse!;
    const { drop } = core;
    // The peak is behind the front walls. A cut at peak height leaves
    // daylight below the sill as soon as the pile starts to grow.
    const burial = frame.view.debris ? Math.min(
      this.encore?.world?.sources.has(b) ? .42 : 3.5,
      frame.town.pile.sample(b.x + bw / 2, b.y + bd / 2).height
    ) : 0;
    const snow = frame.town.groundCondition === "snow";
    if (this.encore?.world?.sources.has(b) && !b.strippedCrown && !b.openDecks && drop < FLOOR_Z * .72) {
      const shell = fallingShell(b);
      if (shell.cells.some(c => c.floor === 0 && c.state === 'gone')) {
        // Keep the ground plane stationary as the walls sink past it.
        const t = drop / (FLOOR_Z * .72);
        const room = interiorCmds(shell, 1 - t*t*(3 - 2*t), {
          maxFloor: 0, reveal: shell.construction.skin === 'glass', replay: true,
        }).filter(c => c.floor === 0).sort((a, b) => a.depth - b.depth);
        this.pushShown(frame, [{ depth: depthKey(b.x + bw / 2, b.y + bd / 2) - 101,
          run: g => { for (const c of room) c.run(g); } }]);
      }
    }
    if (this.overviewMesh) this.strictOverview?.adoptStoreys(this.overviewMesh,b,fallingShell(b),snow);
    // A wide podium must never sort on top of its own setback. Only the storey
    // crossing the pile repaints. Each higher floor translates as a cached unit.
    for (let floor = 0; floor < b.floors; floor++) {
      const z = floor * FLOOR_Z - drop;
      if (z + FLOOR_Z <= burial) continue;
      frame.visible++;
      const depth = depthKey(b.x + bw / 2, b.y + bd / 2, z);
      const key = `core:${b.id}:${floor}:${+snow}`;
      // Blend the exposed suite into its broken slab over the last storey.
      // Fade both layers. The slab supporting the exposed rooms otherwise
      // hides the entire rubble pile until its final 16 cm disappear.
      const sill = (z - burial) / FLOOR_Z;
      let alpha = 1;
      if (b.strippedCrown && floor === b.floors - 1)
        alpha = Math.min(1, Math.max(0, sill));
      else if (b.strippedCrown && floor === b.floors - 2)
        alpha = Math.min(1, Math.max(0, sill + .94)) ** 2;
      else if (this.encore?.world && floor === b.floors - 1)
        alpha = Math.min(1, Math.max(0, sill + 1)) ** 2;
      this.cmds.push({ depth, key, alpha, version: z >= burial ? 'shell' : b.visualRevision,
        mobile: true, offsetY: drop * ISO_Z, run: g => cityArt?.drawCoreStorey(g, b, floor, burial + drop, snow) });
    }
  }

  private drawStandingBuilding(frame: RenderFrame, b: Building, bw: number, bd: number, commandStart: number, animating: boolean, distant: boolean): void {
    const { town, dozer } = frame;
    const plan = this.planStandingBuilding(frame, b, bw, bd, animating, distant);
    const lightKey = (this.skyline?.forBuilding(b)?.key ?? "") + (b.wallFrame ? ":ad" + b.wallFrame(this.decorClock) : "");
    const visBefore = frame.visible;
    const paint = `${shellRevision(b)}:${frame.viewSig}:${town.look}:${town.groundCondition}:${this.sunKey}${lightKey}`;
    const buildKey = `${paint}:${plan.lod}:${+plan.needsInterior}:${+plan.needsDetails}`;
    // A fixed inspection camera can keep a distant impact exposed when
    // switching away from the driver's cutaway.
    const cacheKey = plan.live ? "" : buildKey + ":" + +frame.showPlayer;
    if (cacheKey && this.reuseStaticBuilding(frame, b, cacheKey, visBefore)) {
      if (!plan.needsInterior && this.overviewMesh?.approach(b, dozer, paint)) {
        // Isolate counts and keep live cutaway fades untouched. Actual
        // visibility, alpha, spans and painter order still come from the player.
        const start = this.cmds.length;
        const near = this.buildingVisit({ ...frame }, b, bw, bd,
          { ...plan, lod: 'near', needsInterior: true, needsDetails: !!frame.view.details });
        this.pushInteriors(near);
        for (const span of wallPaintSpans(b, true)) this.pushWallSpan(near, span);
        this.stampBuildingCmds(b, start, paint, true, paint);
        this.overviewMesh.stage(this.cmds.splice(start), -this.base * ISO_Z);
      }
      return;
    }
    const nearKey = plan.live && !plan.animating ? this.nearBuildingKey(dozer, buildKey) : "";
    if (nearKey && this.reuseNearBuilding(frame, b, nearKey, visBefore)) return;
    const occludedBefore = frame.occluded;
    frame.occluded = false;
    const visit = this.buildingVisit(frame, b, bw, bd, plan);
    this.pushBuildingPieces(visit, buildKey);
    // Moving the dozer can change the selection, split and fade of individual
    // pieces. It does not change the paint on every other wall in the building.
    // Falling poses can advance between visual revisions.
    this.stampBuildingCmds(b, commandStart, plan.animating ? buildKey + ":motion:" + this.chunkSplits.frame : buildKey, !plan.animating, paint);
    // Live decks still bake painter order here. Static decks keep per-piece commands
    // so submit-time culling can reveal floors without waiting on a cache rebuild.
    if (b.openDecks && plan.live) this.bakeLiveDecks(commandStart);
    const occluded = frame.occluded;
    frame.occluded = occludedBefore || occluded;
    if (nearKey) this.storeNearBuilding(b, nearKey, visit.fades, commandStart, occluded, frame.visible - visBefore);
    if (cacheKey) this.storeStaticBuilding(frame, b, cacheKey, commandStart, visBefore);
  }

  /** Level of detail for one building, plus its ground-layer outline. */
  private planStandingBuilding(frame: RenderFrame, b: Building, bw: number, bd: number, animating: boolean, distant: boolean): BuildingPlan {
    const { dozer, view } = frame;
    const near = dozer.x > b.x - 6 && dozer.x < b.x + bw + 6 && dozer.y > b.y - 6 && dozer.y < b.y + bd + 6;
    const lod = buildingLod(near, distant);
    // A damaged shell holding still between revisions stays on the static cache.
    // A suspended load is drawn above the skyline. Its ground footprint must
    // never punch a transparency hole through the struck facade.
    const live = buildingIsLive(lod, animating) && !(this.encore?.flight && this.encore.flight.local >= 2.66);
    const plan = { lod, animating, live, needsInterior: lod === "near" || (this.settled.get(b)?.needsInterior ?? buildingNeedsInterior(b, view, lod)), needsDetails: buildingNeedsDetails(view, lod) };
    const surfaces = getBuildingSurfaces(b);
    frame.surfaceGeometry += surfaces.geometryCount;
    if (this.jobTarget === b) this.drawJobOutline(b, bw, bd);
    return plan;
  }

  private buildingVisit(frame: RenderFrame, b: Building, bw: number, bd: number, plan: BuildingPlan): BuildingVisit {
    const { dozer } = frame;
    const { live } = plan;
    // At pickup the dozer no longer drives towards its blade. Keep any
    // existing cutaway easing, but require real cover between cab and lens.
    const flight = this.encore?.flight;
    const cutaway = !flight || (!flight.clearOfStreet && skylineHidesDozer(dozer, b));
    const fades = new BuildingFades(this.fades, b.id, frame.dt);
    const damage = frame.view.walls && !frame.view.overview && frame.view.maxFloor > 0 &&
      (!frame.showPlayer || plan.lod === "near")
      ? cityArt?.damageView(b) : undefined;
    return {
      ...plan, frame, b, bw, bd, fades, damage, cutaway,
      fadeBox: (key, x, y, w, d, z, top) => {
        const cover = damage?.blocks(x, y, w, d, z, top) ? damage.opacity : 1;
        if (!live) return cover;
        const alpha = fades.sample(key, !cutaway ? 1 : cutawayFade(dozer, b, x, y, w, d, z, top));
        if (alpha < .6 || pieceHidesDozer(dozer, x, y, w, d, z, top)) frame.occluded = true;
        return Math.min(cover, alpha);
      },
    };
  }

  /** Every piece of a standing building, in the order the painter sort ties expect. */
  private pushBuildingPieces(visit: BuildingVisit, buildKey: string): void {
    const { b, frame: { view } } = visit;
    const church = churchArt.get(b.archetypeId);
    if (church && view.walls && view.roofs && !view.reveal && view.maxFloor >= 0) {
      if (visit.needsInterior) this.pushInteriors(visit);
      const { dozer, showPlayer } = visit.frame;
      const behind = dozer.x <= b.x + visit.bw + .5 && dozer.y <= b.y + visit.bd + .5;
      const alpha = showPlayer && behind && !view.overview
        ? visit.fadeBox("church", b.x, b.y, visit.bw, visit.bd, 0, 40) : 1;
      this.pushShown(visit.frame, church(b, alpha));
      return;
    }
    const style = visit.needsDetails && view.maxFloor >= 0 ? civic(b) : undefined;
    const sanctuary = visit.needsDetails && view.maxFloor >= 0 &&
      (b.archetypeId === "mosque-brick" || b.archetypeId === "synagogue-byzantine");
    const detail = style?.detail ?? (sanctuary ? civicArt?.sanctuaryDetails : undefined);
    if (detail) {
      // Keep the garden floor behind the near eaves while the crown clears them.
      const pushLayer = (foreground: boolean) => {
        visit.frame.visible++;
        const depth = foreground ? depthKey(b.x + visit.bw, b.y + visit.bd + (sanctuary ? .55 : 0)) + 20
          : depthKey(b.x + visit.bw / 2, b.y + visit.bd / 2);
        this.cmds.push({ key: `site-detail:${b.id}:${foreground}`, depth, run: g => detail(g, b, foreground) });
      };
      if (style?.courtyard) pushLayer(false);
      pushLayer(true);
    }
    if(b.authoredBlocks && view.walls) for(const c of b.cells){
      const p=c.block;
      if(!p||!cellPresent(c)||c.floor>view.maxFloor)continue;
      const box=cellWorldBox(b,c),z=c.floor*FLOOR_Z,h=(p.height??FLOOR_Z)*(1-c.sag*.16);
      const color=shade(blockColor(p),c.state==='cracked'?.68:1);
      const a=visit.fadeBox('block:'+c.floor+':'+c.gx+':'+c.gy,box.x,box.y,box.w,box.d,z,z+h);
      this.cmds.push({key:'building:'+b.id+':block:'+p.id+':'+c.gx+':'+c.gy,
        depth:depthKey(box.x+box.w*.5,box.y+box.d*.5,z+h),floor:c.floor,paintAlpha:a,
        run:g=>{
          const bands=p.material==='brick'?6:p.material==='wood'?4:1;
          for(let j=0;j<bands;j++){
            const k=j%2?.94:1;
            drawIsoBox(g,box.x,box.y,box.w,box.d,z+j*h/bands,h/bands-.012,
              shade(color,1.15),shade(color,k*.66),shade(color,k*.9),p.material==='glass'?a*.66:a);
          }
          if(p.hazard||p.material==='metal'||p.material==='glass')
            for(const v of [.08,.86])drawIsoBox(g,box.x-.01,box.y-.01,box.w+.02,box.d+.02,z+h*v,.08,0x697371,0x273934,0x40524d,a);
        }});
    }
    this.pushCoreSupports(visit);
    this.pushFacadeDetails(visit);
    // Split long facades only when interior slabs can cover them in painter order.
    const walls = wallPaintSpans(b, !!visit.damage || visit.needsInterior || !!storeys(b));
    this.pushDeckSlabs(visit);
    this.pushDeckTiles(visit);
    if (this.overviewMesh && !visit.damage && visit.live && !visit.animating && !this.zooming && view.walls &&
        b.floors >= 3 && !b.canopy && !b.openDecks && !b.silos && !b.wallFrame && !b.monument &&
        !this.skyline?.cached(b)?.moving && !b.structureDirty && !b.roofDirty) {
      this.overviewMesh.layers.draw(this.chunkSplits.frame, buildKey, visit, walls, this.cmds,
        box => this.cullBoxVisible(box), v => this.pushStoreys(v, walls));
    } else this.pushStoreys(visit, walls);
    if (view.walls) this.pushFallingCells(visit);
    this.pushRoofs(visit);
  }

  private pushStoreys(visit: BuildingVisit, walls: WallSpan[]) {
    const { b, frame: { view } } = visit;
    if (view.walls && !b.canopy && !b.openDecks) for (const span of walls) this.pushWallSpan(visit, span);
    if (visit.needsInterior || b.authoredBlocks) this.pushInteriors(visit);
  }

  private storeNearBuilding(b: Building, nearKey: string, fades: BuildingFades, commandStart: number, occluded: boolean, visible: number): void {
    if (fades.settled) {
      this.nearBuildingCmds.set(b, { key: nearKey, cmds: this.cmds.slice(commandStart), fades: fades.keys, occluded, visible });
    } else this.nearBuildingCmds.delete(b);
  }

  private drawJobOutline(b: Building, bw: number, bd: number): void {
    const inset = .3;
    for (const [x, y, w, d] of [[b.x - inset, b.y - inset, bw + inset * 2, .07],
      [b.x - inset, b.y + bd + inset, bw + inset * 2, .07],
      [b.x - inset, b.y - inset, .07, bd + inset * 2], [b.x + bw + inset, b.y - inset, .07, bd + inset * 2]]) {
      drawGroundPoly(this.groundOverlays, x!, y!, w!, d!, 0xd5b568, .65);
    }
  }

  private raisePiece(c: Cmd, base: number, old?: Cmd): Cmd {
    const offsetY = (c.offsetY ?? 0) - base * ISO_Z;
    if (c.projectedLayer?.offsetY === offsetY) return c.projectedLayer;
    // Activity hosts also submit the same retained command outside the
    // building's local slot, with the original bounds and paint alpha.
    const activity = c.retain && c.activity && this.raisedActivity.get(c);
    if (activity && activity.offsetY === offsetY) return activity;
    if (old?.immutable && c.retain && c.key && c.version !== undefined && !c.activity && !old.activity &&
        old.key === c.key && old.version === c.version && old.offsetY === offsetY && old.offsetX === c.offsetX &&
        old.alpha === c.alpha && old.chunk === c.chunk && old.depth === c.depth + base * 2 &&
        old.mobile === c.mobile && old.fadeable === c.fadeable) return old;
    // Selection and culling are finished. Keep the same compact command
    // shape for the street painter and overview mesh, even on live towers.
    const lifted = {
      key: c.key, version: c.version, depth: c.depth + base * 2,
      offsetX: c.offsetX, offsetY, alpha: c.alpha, chunk: c.chunk,
      retain: c.retain, mobile: c.mobile, run: c.run, activity: c.activity, immutable: !!c.retain,
      // Rooftop activity still needs the bounds and baked opacity after projection.
      cull: c.cull, paintAlpha: c.paintAlpha, fadeable: c.fadeable,
    };
    if (c.layerPiece) c.projectedLayer = lifted;
    if (c.retain && c.activity) this.raisedActivity.set(c, lifted);
    return lifted;
  }

  private reuseStaticBuilding(frame: RenderFrame, b: Building, cacheKey: string, visBefore: number): boolean {
    const hit = this.staticBuildingCmds.get(b);
    if (!hit || hit.key !== cacheKey) return false;
    // A zoom can split a cached paint run. Reproject after the split.
    if (this.zooming && !this.batching) hit.raised = undefined;
    else if (!b.openDecks && frame.town.network.grade &&
        !(frame.town.home && b.elev === 0) && this.cmds.length === this.raisedThrough) {
      if (!hit.raised || hit.raised.base !== this.base) {
        hit.raised = {
          base: this.base, cmds: hit.cmds.map(c => this.raisePiece(c, this.base)),
          pages: facadePages(hit.cmds, this.base),
        };
      }
      const { cmds, pages } = hit.raised;
      const start = this.cmds.length;
      if (this.batching) this.cmds.push(...cmds);
      else {
        const l = this.viewW * .5 - this.camX, t = this.viewH * .5 - this.camY;
        for (const page of pages) {
          const inside = l + page.left * this.zoom > -64 && l + page.right * this.zoom < this.viewW + 64 &&
            t + page.top * this.zoom > -64 && t + page.bottom * this.zoom < this.viewH + 64;
          for (let i = page.start; i < page.end; i++) {
            const c = cmds[i]!;
            if (inside || this.cmdOnScreen(c)) this.cmds.push(c);
          }
        }
      }
      frame.visible = visBefore + this.cmds.length - start;
      this.raisedThrough = this.cmds.length;
      return true;
    }
    const shown = this.takeStaticBuildingCmds(hit.cmds, !!b.openDecks);
    frame.visible = visBefore + shown.length;
    this.cmds.push(...shown);
    return true;
  }

  private storeStaticBuilding(frame: RenderFrame, b: Building, cacheKey: string, commandStart: number, visBefore: number): void {
    const built = this.cmds.slice(commandStart);
    this.staticBuildingCmds.set(b, { key: cacheKey, cmds: built });
    const shown = this.takeStaticBuildingCmds(built, !!b.openDecks);
    this.cmds.length = commandStart;
    this.cmds.push(...shown);
    frame.visible = visBefore + shown.length;
  }

  /**
   * A near building fades around the dozer and culls live against the camera, so its
   * build holds only for one dozer pose and camera, and only once every fade has landed.
   * The camera only culls, so whole pixels are enough while follow easing creeps in.
   */
  private nearBuildingKey(dozer: Dozer, buildKey: string): string {
    // Stamp and retain the settled wall chunks once the mesh is ready.
    // A zooming frame may still have individual, ungrouped trim commands.
    const flight = this.encore?.flight;
    return [buildKey, flight ? (flight.clearOfStreet ? "lift" : "rig") : "", +this.zooming, +!!this.overviewMesh, dozer.x.toFixed(2), dozer.y.toFixed(2), dozer.heading.toFixed(2), (dozer.elev ?? 0).toFixed(2),
      Math.round(this.camX), Math.round(this.camY), this.zoom.toFixed(3), this.viewW, this.viewH].join(":");
  }

  private reuseNearBuilding(frame: RenderFrame, b: Building, nearKey: string, visBefore: number): boolean {
    const hit = this.nearBuildingCmds.get(b);
    if (!hit || hit.key !== nearKey) return false;
    this.fades.keep(hit.fades);
    this.overviewMesh?.layers.keep(this.chunkSplits.frame, b);
    if (hit.occluded) frame.occluded = true;
    frame.visible = visBefore + hit.visible;
    if (frame.town.network.grade && !(frame.town.home && b.elev === 0) && this.cmds.length === this.raisedThrough) {
      if (!hit.raised || hit.raised.base !== this.base)
        hit.raised = { base: this.base, cmds: hit.cmds.map(c => this.raisePiece(c, this.base)) };
      this.cmds.push(...hit.raised.cmds);
      this.raisedThrough = this.cmds.length;
    } else this.cmds.push(...hit.cmds);
    return true;
  }

  private pushCoreSupports({ frame, b, live }: BuildingVisit): void {
    const { dozer, view } = frame;
    if (!view.walls) return;
    const support = storeys(b)?.support;
    for (const c of b.cells) if (c.coreSupport && cellPresent(c)) {
      const box = cellWorldBox(b, c);
      const alpha = !live || view.reveal || view.maxFloor === 0 ? 1 : objectOcclusionFade(dozer, box.x, box.y, box.w, box.d, 0, FLOOR_Z);
      this.cmds.push({
        paintAlpha: alpha, depth: depthKey(box.x + .3, box.y + .3, .1),
        cull: { x: box.x, y: box.y, w: box.w, d: box.d, z0: 0, z1: FLOOR_Z },
        run: g => support ? support(g, b, c, alpha) : drawIsoBox(g, box.x, box.y, box.w, box.d, 0, FLOOR_Z, 0xb6a784, 0x827754, 0x9c8d68, alpha),
      });
    }
  }

  private pushFacadeDetails({ frame, b, live, needsDetails, fadeBox }: BuildingVisit): void {
    const suite = storeys(b);
    if ((suite && !suite.retain) || utilities?.has(b) || farms?.farm(b)) return;
    const style = estate?.style(b);
    const porch = frame.view.walls && (style || needsDetails) && (style ? estate!.entry(b, frame.view.maxFloor, style) : civicArt?.civicEntry(b, frame.view.maxFloor));
    if (porch && (!live || this.cullBoxVisible(porch))) {
      const alpha = fadeBox("portico",porch.x,porch.y,porch.w,porch.d,0,porch.z1);
      frame.visible++;
      this.cmds.push({key:`building:${b.id}:portico`, depth:porch.depth, cull:porch,
        paintAlpha:alpha, run:g=>porch.draw(g,alpha)});
    }
    for (const detail of needsDetails ? b.facadeDetails : []) {
      if (suite && !suite.retain?.(b, detail, frame.view.roofs)) continue;
      if (style && (detail.kind === "dormer" || detail.kind === "porch" || detail.kind === "signboard")) continue;
      if (porch && (detail.kind === "porch" || detail.kind === "entry-steps" || detail.kind === "signboard" && !b.brandId)) continue;
      if (detail.floor > frame.view.maxFloor) continue;
      const z0 = detail.floor * FLOOR_Z;
      const detailBox = {
        x: b.x + detail.gx * b.cellSize,
        y: b.y + detail.gy * b.cellSize,
        w: (detail.side === "south" ? detail.width : 1) * b.cellSize,
        d: (detail.side === "east" ? detail.width : 1) * b.cellSize,
        z0,
        z1: z0 + FLOOR_Z + (detail.kind === "rooftop-sign" ? FLOOR_Z : detail.kind === "roof-duct" && b.archetypeId === "textile-mill" ? 5.1 : 0),
      };
      if (live && !this.cullBoxVisible(detailBox)) continue;
      const alpha = fadeBox(`detail:${detail.id}`, detailBox.x, detailBox.y, detailBox.w, detailBox.d, detailBox.z0, detailBox.z1);
      const command = facadeDetailCommand(b, detail, alpha);
      if (command) {
        frame.visible++;
        this.cmds.push({ ...command, key: `building:${b.id}:detail:${detail.id}`, paintAlpha: alpha, cull: detailBox });
      }
    }
  }

  private cullBoxVisible(box: CullBox): boolean {
    return this.visibleBox(box.x, box.y, box.w, box.d, box.z0, box.z1);
  }

  /** Canopy and parking-deck slabs, one per standing cell. */
  private pushDeckSlabs({ frame, b, bw, bd, live, fadeBox }: BuildingVisit): void {
    const { view } = frame;
    if (!(b.canopy || b.openDecks) || !view.walls) return;
    for (const c of b.cells) {
      if (c.state === 'gone' || c.state === 'falling' || c.floor > view.maxFloor) continue;
      const deckBox = { x: b.x, y: b.y, w: bw, d: bd, z0: c.floor * FLOOR_Z, z1: (c.floor + 1) * FLOOR_Z };
      if (live && !this.cullBoxVisible(deckBox)) continue;
      const box = cellWorldBox(b, c);
      const a = b.openDecks ? fadeBox("post:" + c.floor + ":" + c.gx + ":" + c.gy, box.x, box.y, box.w, box.d, deckBox.z0, deckBox.z1) : 1;
      this.cmds.push({ paintAlpha:a, key: `building:${b.id}:slab:${c.floor}:${c.gx}:${c.gy}`, floor:c.floor, depth: depthKey(box.x + box.w / 2, box.y + box.d / 2, c.floor * FLOOR_Z),
        cull: deckBox,
        run: g => {
          if (c.state === 'breached') {
            drawIsoBox(g, box.x, box.y, box.w, box.d, deckBox.z0, .27, 0x938b78, 0x514943, 0x70685c, a);
            return;
          }
          if (b.canopy && cityArt?.buckledPost(g, b, c)) return;
          if (b.openDecks) cityArt?.garagePost(g, box.x, box.y, c.floor, a);
          else if (b.archetypeId === "service-station-canopy") canopyPost(g, box.x, box.y);
          else drawIsoBox(g, box.x, box.y, box.w, box.d, deckBox.z0, FLOOR_Z, 0xb7bab0, 0x697a70, 0x8d9c91);
          const wear = impactWear(c.hp, c.maxHp);
          if (wear) drawIsoBox(g, box.x - .02, box.y - .02, .36, .36, deckBox.z0 + .55, wear * .13 + (c.state === 'cracked' ? .22 : 0), 0x877562, 0x443a33, 0x605143, a);
        } });
    }
  }

  private pushDeckTiles({ frame, b, fadeBox }: BuildingVisit): void {
    const { view } = frame;
    if (!b.openDecks || !view.walls) return;
    for (const tile of b.floorTiles) {
      if (tile.void || tile.state === "gone" || !tile.floor || tile.floor > view.maxFloor) continue;
      const cs = b.cellSize, x = b.x + tile.gx*cs, y = b.y + tile.gy*cs;
      const z = tile.floor*FLOOR_Z*(1-tile.fallT**2)+.23;
      const support = b.grid[tile.floor-1]![tile.gx]![tile.gy]!;
      if (tile.state === "intact" && (support.state === "intact" || support.state === "cracked")) {
        for (const east of [false, true]) {
          if (east ? tile.gx !== b.w-1 : tile.gy !== b.d-1) continue;
          const px = x + (east ? cs : cs/2), py = y + (east ? cs/2 : cs);
          const alpha = fadeBox(`pier:${tile.floor}:${px}:${py}`,px-.3,py-.3,.6,.6,z-FLOOR_Z,z+.45);
          this.cmds.push({floor:tile.floor, paintAlpha:alpha, depth:depthKey(px,py,z)+1,
            run:g=>cityArt?.garagePier(g,px,py,z,east,tile.floor,east ? tile.gy===5 : tile.gx===5,alpha)});
        }
      }
      for (const [bx,by,bw,bd] of deckBarriers(b,tile.gx,tile.gy,x,y)) {
        const alpha = fadeBox(`rail:${tile.floor}:${bx}:${by}`, bx!,by!,bw!,bd!,z-.49,z+.48);
        this.cmds.push({floor:tile.floor, paintAlpha:alpha, depth:depthKey(bx!+bw!/2,by!+bd!/2,z),
          cull:{x,y,w:cs,d:cs,z0:z-.49,z1:z+.48},
          run:g=>cityArt?.garageRail(g,bx!,by!,bw!,bd!,z,tile.floor,alpha)});
      }
    }
  }

  private pushWallSpan({ frame, b, live, fades, cutaway, needsDetails, needsInterior, damage }: BuildingVisit, span: WallSpan): void {
    const { dozer, view } = frame;
    if (span.floor > view.maxFloor) return;
    const display = b.wallFrame?.(this.decorClock);
    const wallZ = span.floor * FLOOR_Z;
    const wallTop = (span.floor + 1) * FLOOR_Z;
    if (live && !this.cullBoxVisible(wallSpanBox(b, span, wallZ, wallTop))) return;
    const receiver = this.skyline?.cached(b);
    // Cached split facades need the same face-plane depth as live runs.
    // The midpoint of the original merged wall can lie behind the furniture.
    const runs = live && cutaway ? wallSpanFadeRuns(b, span, dozer) : [{ span, fade: 1 }];
    const faceDepth = (!live || !cutaway) && (damage || needsInterior || elevation(b) || civic(b) || estate?.style(b) || storeys(b) || utilities?.has(b) || farms?.farm(b)) ? wallPlaneDepth(b, span) : undefined;
    for (const run of runs) {
      const s = run.span;
      const box = wallSpanBox(b, s, wallZ, wallTop);
      const moving = receiver?.moving;
      const normal = live
        ? fades.sample(`wall:${s.dir}:${s.floor}:${s.gx0}:${s.gy0}`,
          !cutaway ? 1 : Math.min(run.fade, cutawayFade(dozer, b, box.x, box.y, box.w, box.d, wallZ, wallTop)))
        : 1;
      const alpha = damage?.wall(b, s, normal) ?? normal;
      if (live && (normal < .6 || pieceHidesDozer(dozer, box.x, box.y, box.w, box.d, wallZ, wallTop))) frame.occluded = true;
      frame.visible++;
      this.cmds.push({
        // Trimmed and bare walls are different drawings of the same run.
        key: `building:${b.id}:wall:${s.dir}:${s.floor}:${s.gx0}:${s.gy0}:${s.gx1}:${s.gy1}${needsDetails && b.construction.skin !== "glass" ? ":t" : ""}`,
        fixedPose: true, fixedDetail: b.construction.skin === "glass",
        interiorPaint: b.silos && !moving ? cityArt?.siloPanelPaint(b, s, receiver?.key) : undefined,
        ownPaint: b.construction.skin !== "glass",
        paintAlpha: alpha, depth: faceDepth ?? run.span.depth,
        cull: box,
        run: (g) => {
          drawWallSpan(g, b, run.span, alpha, needsDetails, view.roofs, display);
          if (!moving) shadeFacade(g, b, run.span, alpha, receiver);
        },
      });
      if (moving && (s.dir === "south" ? daylight().dy : daylight().dx) < 0) {
        this.cmds.push({ depth: s.depth, cull: box, movingShade: true,
          key: "shade:" + this.cmds[this.cmds.length - 1]!.key,
          run: g => shadeFacade(g, b, s, alpha, receiver) });
      }
    }
  }

  private pushInteriors({ frame, b, fadeBox, animating }: BuildingVisit): void {
    const { view } = frame;
    const reveal = b.authoredBlocks || view.reveal || b.openDecks || b.construction.skin === 'glass' || !view.roofs || !view.walls || view.maxFloor < b.floors - 1;
    const interiors = interiorCmds(b, 1, { fadeBox, reveal, maxFloor: view.maxFloor, trackPaint: animating, replay: !!this.encore?.world })
      .filter(c => c.kind === "floor" ? view.floors : c.kind === "fixture" ? view.contents : view.walls);
    // Interior selection is independent of camera culling. Number its pieces
    // within this pass so a clipped wall never renumbers all the floor tiles.
    for (let i = 0; i < interiors.length; i++) {
      const cmd: Cmd = interiors[i]!;
      // Falling tiles and exposed stubs change the list indices. An intact
      // slab or supported fixture keeps its own identity through those changes.
      const id = cmd.stationaryId ?? i;
      cmd.key = `building:${b.id}:inside:${id}`;
      cmd.fixedDetail = true;
    }
    this.pushShown(frame, interiors);
    const art = storeys(b);
    if (!art) return;
    const sections = art.sections(b, view, fadeBox, reveal);
    const floor = b.floors - 1;
    if (b.strippedCrown && b.coreCollapse && floor >= DETAILED_FLOORS &&
        !b.roofs.some(r => r.floor === floor && r.state !== 'gone') &&
        !b.cells.some(c => c.floor === floor && cellPresent(c))) {
      // From the last panel on, the exposed rooms must have the same
      // internal painter order and depth as their descending storey.
      const room = sections.filter(c => c.floor === floor).sort((a,c) => a.depth - c.depth);
      this.pushShown(frame, sections.filter(c => c.floor !== floor));
      if (room.length) this.pushShown(frame, [{
        depth: depthKey(b.x + b.w * b.cellSize / 2, b.y + b.d * b.cellSize / 2, floor * FLOOR_Z),
        floor, run: g => { for (const command of room) command.run(g); },
      }]);
    } else this.pushShown(frame, sections);
  }

  private pushFallingCells({ frame, b }: BuildingVisit): void {
    for (const cell of b.cells) {
      if (cell.floor > frame.view.maxFloor || cell.state !== "falling") continue;
      frame.visible++;
      this.cmds.push({
        depth: depthKey(
          b.x + (cell.gx + 0.5) * b.cellSize + cell.fallDx * cell.fallT,
          b.y + (cell.gy + 0.5) * b.cellSize + cell.fallDy * cell.fallT,
          cell.floor * FLOOR_Z,
        ) + (b.victoryReplay && (cell.exterior.east || cell.exterior.south)
          ? b.cellSize * 510 * (1 - cell.fallT * cell.fallT) : 0),
        // Let debris show through during the last few frames of a landing.
        run: (g) => drawFallingCell(g, b, cell, this.encore?.world || b.crownMotion ? Math.min(1, (1-cell.fallT)*6) : 1),
      });
    }
  }

  /**
   * Roofs: intact flat cells as merged decks (no cell seams), every other live panel on its own,
   * then the rooftop gear and the near parapets that stand in front of it.
   */
  private pushRoofs(visit: BuildingVisit): void {
    const { frame, b, lod } = visit;
    const { view } = frame;
    if (!view.roofs) {
      // In a roof-off section keep the mow and trusses above the ground-floor cut.
      if (view.walls && ((view.maxFloor > 0 && farms?.frame(b)) || (view.maxFloor >= b.floors && storeys(b)?.frame)))
        for (const roof of b.roofs) if (roof.state !== "gone") this.pushRoof(visit, roof);
      return;
    }
    if (b.roofs.some((roof) => roof.state !== "gone" && roof.floor <= view.maxFloor)) {
      const plan = visit.damage?.decks ?? flatRoofDecks(b);
      for (const deck of plan.decks) if (deck.floor <= view.maxFloor) this.pushDeck(visit, deck);
      for (const roof of plan.loose) if (roof.floor <= view.maxFloor) this.pushRoof(visit, roof);
      if (!storeys(b) && !utilities?.has(b) && !farms?.farm(b) && !estate?.style(b) && (b.features.chimney || (!b.roofForm && b.archetypeId === "side-by-side-duplex")) && lod !== "overview") this.pushChimney(visit);
    }
    // Gear still dropping through the floors stays drawn after the last roof panel has gone.
    if (view.gear) for (const fixture of b.rooftop) if (fixture.floor <= view.maxFloor) this.pushRooftopFixture(visit, fixture);
  }

  private pushDeck({ frame, b, live, needsDetails, fadeBox, damage }: BuildingVisit, deck: FlatDeck): void {
    const snow = frame.town.groundCondition === "snow";
    const w = deck.x1 - deck.x0, d = deck.y1 - deck.y0;
    const top = deck.z + ((b.placeRoof || b.archetypeId === "fire-station") && deck.floor === b.floors - 1 ? b.placeRoofHeight ?? 3.7 : civic(b)?.panel ? 4 : stationRoof(b,deck.floor) ? 2 : civic(b) ? .8 : .4);
    frame.total++;
    const cull = raisedSanctuary(b) && deck.floor === b.floors - 1
      ? sanctuaryBounds(b, deck.z)
      : { x: deck.x0, y: deck.y0, w, d, z0: deck.z - .2, z1: top };
    if (live && !this.cullBoxVisible(cull)) return;
    // A long deck's screen bounds span far more than the deck, so test only the part nearest the dozer.
    const reach = 1.4;
    const shift = Math.max(0, deck.z - (frame.dozer.elev ?? 0) - .6) * ISO_Z / (2 * ISO_H);
    const nx = Math.max(deck.x0, Math.min(deck.x1, frame.dozer.x + shift));
    const ny = Math.max(deck.y0, Math.min(deck.y1, frame.dozer.y + shift));
    const fx = Math.max(deck.x0, nx - reach), fy = Math.max(deck.y0, ny - reach);
    const cover = damage?.blocks(deck.x0, deck.y0, w, d, cull.z0, cull.z1) ? .16 : 1;
    const alpha = Math.min(cover, fadeBox(`deck:${deck.floor}:${deck.gx0}:${deck.gy0}`, fx, fy, Math.min(deck.x1, nx + reach) - fx, Math.min(deck.y1, ny + reach) - fy, cull.z0, cull.z1));
    const key = `building:${b.id}:deck:${deck.floor}:${deck.gx0}:${deck.gy0}`;
    const options = { alpha, detail: needsDetails, snow, gear: frame.view.gear };
    frame.visible++;
    // Painted as its front corner, like the panels it replaces: after the walls under its eave.
    const depth = depthKey(deck.x1, deck.y1, deck.z);
    const receiver = this.skyline?.cached(b);
    const moving = receiver?.moving && !b.openDecks;
    this.cmds.push({ key, depth, cull, paintAlpha: alpha, run: (g) => {
      drawFlatDeck(g, b, deck, options);
      if (options.gear && b.placeRoof) {
        const original = this.encore?.world?.sources.get(b);
        // Only reuse an identical intact deck. A split or missing deck must
        // never bring a sign back from the mission after the roof gives way.
        const match = original && b.roofs.every(r => r.state === "intact")
          ? flatRoofDecks(original).decks.find(s => s.floor === deck.floor && s.gx0 === deck.gx0 &&
              s.gy0 === deck.gy0 && s.gx1 === deck.gx1 && s.gy1 === deck.gy1)
          : undefined;
        b.placeRoof(g, match ?? deck, alpha, snow);
      }
      if (!moving) shadeDeck(g, deck, alpha, receiver);
    } });
    if (moving) this.cmds.push({ key: "shade:" + key, depth, cull, movingShade: true,
      run: g => shadeDeck(g, deck, alpha, receiver) });
    if (deckHasFrontParapet(b, deck)) this.cmds.push({ key: key + ":front", depth: depth + 12, cull, paintAlpha: alpha, run: (g) => drawDeckFrontParapet(g, b, deck, options) });
  }

  /** Rooftop gear rides its roof panel, fades with it, and drops through the floors when it lets go. */
  private pushRooftopFixture({ frame, b, live, needsDetails, fadeBox }: BuildingVisit, fixture: RooftopFixture): void {
    if (!rooftopVisibleAt(fixture.kind, needsDetails)) return;
    // The simulation credits light gear as soon as the deck tears. Keep its
    // casing on the moving support until the smaller fragments take over.
    const torn = fixture.state === "gone";
    if (torn) {
      if (fixture.heavy || !b.victoryReplay) return;
      const mounted = this.encore?.world?.sources.get(b)?.rooftop.find(f => f.id === fixture.id);
      if (mounted?.state !== "mounted") return;
      fixture = mounted;
    }
    const pose = gearPose(b, fixture);
    if (!pose || (torn && pose.riding?.state !== "falling")) return;
    const fade = torn ? Math.max(0, Math.min(1, (pose.riding!.fallT - .23) / .43)) : 0;
    if (fade >= 1) return;
    const { box } = pose, top = pose.z + (civicCrown(b, fixture) ? 3.65 : rooftopHeight(fixture.kind));
    frame.total++;
    if (live && !this.visibleBox(box.x, box.y, box.w, box.d, pose.z - .6, top)) return;
    const alpha = fadeBox(`gear:${fixture.id}`, box.x, box.y, box.w, box.d, pose.z, top) *
      (1 - fade*fade*(3-2*fade));
    const snow = frame.town.groundCondition === "snow";
    frame.visible++;
    const cs = b.cellSize, cells = rooftopCells(fixture), last = cells[cells.length - 1]!;
    this.cmds.push({
      key: `building:${b.id}:gear:${fixture.id}`, paintAlpha: alpha,
      activity: !pose.riding && fixture.state === "mounted" ? { b, fixture, z: pose.z } : undefined,
      // Just past the front corner of the cell it stands on: over its deck, under that deck's near parapet.
      depth: Math.max(storeys(b)?.mountDepth?.(b, fixture) ?? utilities?.mountDepth(b, fixture) ?? -Infinity, depthKey(b.x + (last.gx + 1) * cs, b.y + (last.gy + 1) * cs, pose.z) + 6),
      cull: { x: box.x, y: box.y, w: box.w, d: box.d, z0: pose.z - .6, z1: top },
      run: (g) => drawRooftopFixture(g, b, fixture, alpha, needsDetails, snow),
    });
  }

  private pushRoof({ frame, b, live, animating, needsDetails, fadeBox }: BuildingVisit, roof: RoofSection): void {
    const moved = displacedRoofVerts(roof);
    let rx = Infinity, ry = Infinity, rz0 = Infinity, right = -Infinity, bottom = -Infinity, top = -Infinity;
    for (const v of moved) {
      rx = Math.min(rx, v.x); ry = Math.min(ry, v.y); rz0 = Math.min(rz0, v.z);
      right = Math.max(right, v.x); bottom = Math.max(bottom, v.y); top = Math.max(top, v.z);
    }
    const rw = right - rx, rd = bottom - ry;
    const rz1 = top + (storeys(b) ? (b.floors > 12 ? 9 : 4.4) : utilities?.has(b) ? 3 : farms?.farm(b) ? 5 : estate?.style(b) ? 3.4 : civic(b) ? (civic(b)?.panel ? 4 : roof.style === "gable" ? 3 : stationRoof(b,roof.floor) ? 2 : .8) : needsDetails && roof.style === "gable" && elevation(b) ? 1.5 : .2);
    frame.total++;
    if (live && !this.visibleBox(rx, ry, rw, rd, rz0, rz1)) return;
    const finish = this.encore?.world && roof.state === "falling" ? landingOpacity(roof.fallT) : 1;
    const alpha = fadeBox(`roof:${roof.id}`, rx, ry, rw, rd, rz0, rz1) * finish;
    const pose = live && (this.batching || this.overviewMesh) ? moved : undefined;
    const mask = pose && !roof.neighbors && !roof.bay ? openBayMask(b, roof) : undefined;
    // Only animated buildings bypass both retained command caches.
    const prepared = pose && animating && frame.view.roofs &&
      (mask || roof.material === 'glass' || roof.state === "falling" || roof.state === "sagging")
      ? this.roofJobs?.queue(pose, !!roof.bay, !!roof.bay || b.construction.structure === "metal",
          alpha * .92, -this.base * ISO_Z) : undefined;
    const snow = frame.town.groundCondition === "snow";
    const depth = roofCommandDepth(b, roof, moved);
    // The front corner of a falling canopy panel sorts over the entire post.
    // Once the panel passes the top, expose the part of each surviving post above it.
    if (b.canopy && roof.state === 'falling' && frame.view.walls && frame.view.roofs) {
      const cut = Math.max(.1, (top + rz0) / 2);
      if (cut < FLOOR_Z) for (const { gx, gy } of roofCoverage(roof)) {
        const post = b.grid[roof.floor]?.[gx]?.[gy];
        if (!post || !cellPresent(post)) continue;
        const { x, y, w, d } = cellWorldBox(b, post);
        this.cmds.push({ depth: depth + 1, run: g => {
          if (b.archetypeId === 'service-station-canopy') canopyPost(g, x, y, cut);
          else drawIsoBox(g, x, y, w, d, cut, FLOOR_Z - cut, 0xb7bab0, 0x697a70, 0x8d9c91);
        } });
      }
    }
    const truss = !frame.view.roofs && storeys(b)?.frame;
    // Let the adjacent sheets finish before the ridge ventilator.
    const vent = frame.view.roofs && farms?.vent(b, roof, alpha, needsDetails, snow);
    if (vent) this.cmds.push({ depth: depth + 2 * b.cellSize * 1000, paintAlpha: alpha, run: vent,
      key: `building:${b.id}:vent:${roof.id}`, cull: { x: rx, y: ry, w: rw, d: rd, z0: rz0, z1: rz1 + 1.2 } });
    frame.visible++;
    this.cmds.push({
      key: `building:${b.id}:${truss ? "truss" : "roof"}:${roof.id}`, paintAlpha: alpha, ownPaint: true,
      depth,
      cull: { x: rx, y: ry, w: rw, d: rd, z0: rz0, z1: rz1 },
      run: frame.view.roofs ? g => drawRoofBay(g, b, roof, alpha, snow, needsDetails, pose, prepared, mask)
        : truss ? g => truss(g, b, roof, alpha, needsDetails)
        : g => farms!.panel(g, b, roof, alpha, snow, needsDetails, true),
    });
  }

  private pushChimney({ frame, b, fadeBox }: BuildingVisit): void {
    const ch = chimneyWorld(b);
    if (!ch) return;
    const home = elevation(b) && b.roof === "gable";
    if (home && frame.view.maxFloor < b.floors - 1) return;
    const top = ch.z + (home ? 1.68 : .85);
    // A merged wall can move a distant roof panel in front of a near flue.
    // Keep its true world location for the cutaway and the steam emitter.
    const depth = home ? depthKey(b.x + b.w * b.cellSize + .3, b.y + b.d * b.cellSize + .3, top)
      : depthKey(ch.x, ch.y, ch.z + .4);
    const pad = home ? .15 : 0, size = .32 + 2 * pad;
    const x = ch.x - pad, y = ch.y - pad;
    const alpha = home ? fadeBox("flue", x, y, size, size, ch.z, top) : 1;
    frame.visible++;
    this.cmds.push({
      depth, activity: { b, z: top }, paintAlpha: alpha,
      cull: { x, y, w: size, d: size, z0: ch.z, z1: top },
      run: (g) => drawChimney(g, ch, alpha, b),
    });
  }

  private bakeLiveDecks(commandStart: number): void {
    const decks = this.cmds.splice(commandStart).sort((a,c)=>(a.floor??-1)-(c.floor??-1)||a.depth-c.depth);
    if (decks.length) this.cmds.push({
      key: decks[0]!.chunk + ":deck", version: chunkVersion(decks),
      depth: Math.max(...decks.map(c => c.depth)), run: g => { for (const c of decks) c.run(g); },
    });
  }

  /**
   * Adjacent pieces can share one Graphics after the painter sort. Keep an
   * exact paint version on each faded piece, including when it stands alone.
   */
  private stampBuildingCmds(b: Building, commandStart: number, version: string, stable: boolean, paint: string): void {
    const chunk = `b${b.id}`;
    for (let j = commandStart; j < this.cmds.length; j++) {
      const cmd = this.cmds[j]!;
      if (cmd.projectedLayer) continue;
      if (!cmd.key) cmd.key = "building:" + b.id + ":" + (j - commandStart);
      if (cmd.movingShade) continue;
      // Interiors and glass panes do not use the trim flag. Preserve their
      // paint through a LOD change, including when a run contains both kinds.
      const still = stable || !!cmd.fixedPose || cmd.interiorPaint !== undefined;
      const v = cmd.interiorPaint !== undefined ? this.sunKey + ":" + cmd.interiorPaint :
        still && (cmd.fixedDetail || cmd.fixedPose) ? paint : version;
      cmd.version = cmd.paintAlpha === undefined || cmd.paintAlpha === 1 ? v : v + ":" + cmd.paintAlpha;
      cmd.retain = still && (cmd.paintAlpha === undefined || cmd.paintAlpha === 1);
      if (b.floors >= 3 && cmd.retain) cmd.fadeable = true;
      // During a zoom, revealing one sliver can repeatedly change an entire
      // merged run. Give newly prepared expensive pieces individual keys.
      // A stationary camera still gets the smaller batched display list.
      if (!this.zooming || !cmd.ownPaint || !cmd.retain || b.openDecks) cmd.chunk = chunk;
    }
  }

  private readonly propPaint = new PropPaintVersions();

  /** Catalog props. */
  private passProps(frame: RenderFrame): void {
    const { town, view } = frame;
    const equipment = frame.hideDressing && town.overviewProps;
    const visibleProps = equipment || (!frame.hideDressing || town.network.grade ? town.props : []);
    for (const p of view.props ? visibleProps : []) {
      // A felled tree is broken but still drawn until it lands.
      if (p.broken && p.tree?.fall === undefined) continue;
      const landing = p.broken ? this.encore?.world?.crownOpacity(p) ?? 1 : 1;
      if (landing <= 0) continue;
      if (frame.hideDressing && !equipment && !p.ridgePanel && !p.drawSiteProp && !p.crown && !p.tree && !["pine", "mature-tree", "oak", "sabal-palm"].includes(p.assetId)) continue;
      frame.total++;
      const height = p.ridgePanel ? p.ridgePanel === "mast" ? 11.2 : 3.8 : p.crown?.height ?? getAsset(p.assetId).footprint.h;
      const reach = p.crown ? p.crown.radius * 1.22 + (p.tree ? height : .25) : p.tree ? height : 0;
      const shown = this.visibleBox(p.x - reach, p.y - reach, p.w + reach * 2, p.d + reach * 2, p.elev, p.elev + Math.max(3.2, height));
      if (!shown && !this.shadows.visible(this, p.x - reach, p.y - reach, p.w + reach * 2, p.d + reach * 2, town.network.grade ? height : p.elev + height)) continue;
      const version = this.propPaint.version(p, town.look);
      this.shadows.prop(p, town.look, version);
      if (!shown) continue;
      frame.visible++;
      if (p.crown) {
        const tip = crownPlacement(p);
        const alpha = (frame.showPlayer && !view.overview ? crownAlpha(p, tip, frame.dozer) : 1)*landing;
        const detail = (this.encore?.start.zoom ?? this.zoom) >= .93;
        const treeVersion = version + ":" + +detail;
        this.cmds.push({
          key: "prop:" + p.id, version: treeVersion, retain: !p.broken,
          depth: depthKey(p.x + p.w / 2, p.y + p.d / 2, p.elev + .4),
          alpha: .54 * landing + .46 * alpha,
          run: g => drawResidentialTree(g, p, town.look, "wood", detail),
        }, {
          key: "crown:" + p.id, version: treeVersion, retain: !p.broken,
          depth: depthKey(tip.front, 0, tip.z), alpha,
          run: g => drawResidentialTree(g, p, town.look, "leaves", detail),
        });
        continue;
      }
      this.cmds.push({
        key: 'prop:' + p.id, version: p.ridgePanel ? version + ":" + town.network.grade?.revision : version, retain: !p.broken,
        activity: p.assetId === "foundation-bed" ? p : undefined,
        alpha: p.parcelAligned && height > 1.15 && pieceHidesDozer(frame.dozer, p.x, p.y, p.w, p.d, p.elev, p.elev + height)
          ? .37 * landing : landing,
        depth: p.siteFront == null
          ? depthKey(p.x + p.w / 2, p.y + p.d / 2, p.elev + 0.4)
          : depthKey(p.siteFront, 0, p.elev),
        run: (g) => { drawCatalogProp(g, p, town.look, town.network.grade); town.wreckage?.trim(g, p); },
      });
    }
  }

  /** Read the culled hosts before adding movers. Their paint versions stay static. */
  private passAmbient(frame: RenderFrame): void {
    this.ambient.draw(frame, this, this.cmds, this.groundOverlays);
  }

  /** Forest canopy garnish. */
  private passGarnish(frame: RenderFrame): void {
    const { view } = frame;
    if (!view.terrain) return;
    // Flat canopy slabs cut through folded slopes. Keep the edge and a
    // sparse, deterministic subset of crowns on their individual footings.
    estate?.borders(frame, tree => this.pushGarnishTree(frame, tree));
    const slope = frame.town.surface.geography || frame.town.network.grade?.stone || frame.town.estateApproach;
    if (frame.hideDressing && !slope) for (const mass of this.forestMasses) this.pushForestMass(frame, mass);
    const grade = frame.town.network.grade;
    const candidates = this.canopy && !frame.hideDressing ? this.canopy.query(grade?.low ?? 0, grade?.high ?? 0,
      (x,y,w,d,z0,z1) => this.visibleBox(x,y,w,d,z0,z1),
      (x,y,w,d,h) => this.shadows.visible(this,x,y,w,d,h)) : this.garnish;
    frame.total += this.garnish.length - candidates.length;
    for (const tree of candidates) {
      if (frame.hideDressing && tree.form !== "edge" && !(slope && tree.form === "interior" && tree.seed % 4 === 0)) continue;
      this.pushGarnishTree(frame, tree);
    }
  }

  /** Mesas, buttes and outcrops: cached strips in painter order, faded when one stands over the dozer. */
  private passLandforms(frame: RenderFrame): void {
    const { town, view, dozer } = frame;
    if (!view.terrain || town.network.grade?.stone) return;
    if (this.mesaSource !== town.features) {
      this.mesaSource = town.features;
      this.mesaSlices = planMesaSlices(town.features ?? []);
    }
    const snow = frame.condition === "snow";
    const detail = !frame.hideDressing;
    let faded: MesaSlice["feature"] | undefined;
    let alpha = 1;
    for (const slice of this.mesaSlices) {
      frame.total++;
      const relief = town.network.grade;
      if (!this.visibleBox(slice.x, slice.y, slice.w, slice.d, 0, slice.top + (relief?.high ?? 0))) continue;
      frame.visible++;
      const { feature } = slice;
      if (faded !== feature) {
        faded = feature;
        const top = mesaHeight(feature);
        // The talus margin is not rock: fade and occlusion read the cliff box inside it.
        alpha = objectOcclusionFade(dozer, feature.x + 1, feature.y + 1, feature.cols - 2, feature.rows - 2, 0, top) < 1 ? 0.45 : 1;
        if (alpha < 1 && pieceHidesDozer(dozer, feature.x + 1, feature.y + 1, feature.cols - 2, feature.rows - 2, 0, top)) frame.occluded = true;
      }
      const sliceAlpha = alpha;
      this.cmds.push({
        key: `mesa:${slice.key}`,
        version: `${snow}:${detail}:${sliceAlpha}`,
        depth: depthKey(slice.depthX, slice.depthY, slice.top * 0.5),
        run: (g) => {
          const paint = () => drawMesaSlice(g, slice, snow, detail, sliceAlpha);
          if (relief) onGround(relief, paint);
          else paint();
        },
      });
    }
  }

  private decorClock = 0;


  /** An authored city's fountain jets and street canopies. A frozen lake plays no fountain. */
  private passCityDecor(frame: RenderFrame): void {
    const { town, view, dozer } = frame;
    if (!view.terrain) return;
    this.decorClock += frame.dt;
    if (this.encore?.signal && this.encore.age < 1) {
      const start=this.decorClock-this.encore.age;
      this.encore.dispatchAt=Math.ceil(start+3.56)-start;
    }
    const visible = this.visibleBox.bind(this);
    const show = (commands: Cmd[]) => this.pushShown(frame, commands);
    cityArt?.submitMoonlight(frame, this.decorClock, visible, show);
    if (town.placeDecor) for (const piece of town.placeDecor(town, dozer, this.decorClock)) {
      frame.total++;
      if (this.visibleBox(piece.x, piece.y, piece.w, piece.d, 0, piece.h)) this.pushShown(frame, [piece.cmd]);
    }
    if (!frame.hideDressing) town.placeShade?.(this.shadows);
    if (town.cityDecor) cityArt?.submitDecor(frame, this.decorClock, visible, show);
  }

  private pushForestMass(frame: RenderFrame, mass: ForestMass): void {
    frame.total++;
    if (!this.visibleBox(mass.x, mass.y, mass.w, mass.d, 0, 2.2)) return;
    frame.visible++;
    this.cmds.push({
      key: `canopy:${mass.x}:${mass.y}:${mass.w}:${mass.d}`,
      version: `${frame.town.look}:${mass.species}`,
      depth: depthKey(mass.x + mass.w * 0.5, mass.y + mass.d * 0.5, 1.2),
      run: (g) => drawForestMass(g, mass, frame.town.look),
    });
  }

  // A tree's authored paint stays fixed for the life of this garnish plan.
  private readonly overviewTrees = new WeakMap<ForestGarnish, Cmd>();

  private pushGarnishTree(frame: RenderFrame, tree: ForestGarnish): void {
    frame.total++;
    const f = frame.town.network.grade;
    const z = f ? heightAt(f, tree.x, tree.y) : 0;
    const shown = this.visibleBox(tree.x - 1.1, tree.y - 1.1, 2.2, 2.2, z, z + 3.6 * tree.scale);
    if (shown || this.shadows.visible(this, tree.x - 1.6, tree.y - 1.6, 3.2, 3.2, 3.6 * tree.scale)) this.shadows.forest(tree, this.batching || !!this.overviewMesh);
    if (!shown) return;
    frame.visible++;
    const understory = tree.form === "understory";
    const alpha = objectOcclusionFade(frame.dozer, tree.x - 0.75, tree.y - 0.75, 1.5, 1.5, z, z + (understory ? 0.58 : 2.6));
    if (alpha === 1) {
      const previous = this.overviewTrees.get(tree);
      if (previous && previous.offsetY === -z * ISO_Z) {
        this.cmds.push(previous);
        return;
      }
    }
    const command: Cmd = {
      key: `garnish:${tree.seed}`, offsetY: -z * ISO_Z, retain: !!f, immutable: alpha === 1,
      version: `${tree.x}:${tree.y}:${tree.heading}:${tree.species}:${tree.form}:${tree.scale}:${tree.tint}:${tree.phenology}:${alpha.toFixed(2)}`,
      depth: depthKey(tree.x, tree.y, z + (understory ? 0.5 : 1.35)),
      run: (g) => drawForestGarnish(g, tree, alpha),
    };
    if (alpha === 1) this.overviewTrees.set(tree, command);
    this.cmds.push(command);
  }

  /** Debris, yard loads and traffic. */
  private passDynamics(frame: RenderFrame, cargo?: import('../vehicle/types').VehicleState): void {
    const { town, view } = frame;
    this.movingBodies = 0;
    if (this.overviewMesh && frame.hideDressing) {
      // Reuse the exact body-to-command association while it stays visible.
      // No clearing or reinserting a full map on each pose change.
      this.bodyFrame++;
      this.shownBodies = 0;
      if (view.debris) for (const r of town.rubble) this.pushDebris(frame,r,this.debrisPoses);
      if (this.shownBodies !== this.debrisPoses.size) {
        for (const [id,cmd] of this.debrisPoses) {
          if (!(cmd instanceof BodyDraw) || cmd.seen !== this.bodyFrame) this.debrisPoses.delete(id);
        }
      }
    } else {
      const debrisPoses = this.spareDebrisPoses;
      debrisPoses.clear();
      this.spareDebrisPoses = this.debrisPoses;
      if (view.debris) for (const r of town.rubble) this.pushDebris(frame,r,debrisPoses);
      this.debrisPoses = debrisPoses;
    }


    for(const load of town.yard?.loads??[]){const v=load.vehicle;this.cmds.push({key:'yard-load:'+v.id,mobile:true,version:[v.x,v.y,v.heading,load.z].join(':'),depth:depthKey(v.x,v.y,load.z)+3000,run:g=>drawOrientedIsoBox(g,v.x,v.y,v.heading,3.5,2.2,load.z,.25,0x9da5a0,0x565d5a,0x7c8580)});}
    for (const v of view.vehicles ? town.vehicles : []) {
      const fitted = this.vehicleSkins.has(v);
      if (town.countyWorks && !this.screened && cargo !== v && screensCab(frame.dozer,v,fitted)) this.screened = true;
      if (fitted) {
        // The caster follows the fitted hull, never the old truck canopy.
        const large = town.countyWorks?.command?.post?.guards.some(u => u.v === v && u.role === 'chief');
        const k = large ? ARMOR.chiefScale : 1;
        const z = v.elev - (town.network.grade ? heightAt(town.network.grade, v.x, v.y) : 0);
        this.shadows.batch('support:' + v.id, [v.x,v.y,z,v.heading,k].join(':'), g =>
          cast(g, sweep(v.x,v.y,ARMOR.length*k,ARMOR.width*k,v.heading,z,z + ARMOR.deck*k),.88));
        frame.total++;
        frame.visible++;
        continue;
      }
      let paint: ReturnType<typeof vehiclePaint> | undefined;
      for (const group of vehicleRenderGroups(v)) {
        frame.total++;
        if (!screenAabbVisible(group.bounds, this.viewW, this.viewH, this.camX, this.camY, this.zoom, 240)) continue;
        if (!paint) {
          paint = vehiclePaint(v, this.zoom, frame.dozer);
          if (town.network.grade && paint.model !== v) {
            // Body geometry is local. Cast against the receiver under the real vehicle.
            this.shadows.vehicle(v, [paint.version, v.x, v.y, v.elev, v.heading, v.steer, v.pitch, v.roll].join(':'));
          } else this.shadows.vehicle(paint.model, paint.version, paint.offsetX, paint.offsetY);
        }
        if (!screenAabbVisible(group.bounds, this.viewW, this.viewH, this.camX, this.camY, this.zoom)) continue;
        frame.visible++;
        // The lifted load sits under the hook, above roofs and plumes.
        // Keep detached pieces on their own physical plane.
        if (v === cargo && group.roots.includes(undefined)) {
          this.airspace.push({ key: 'sling-cargo', mobile: true, depth: 2.9e6,
            run: g => drawVehicleAssembly(g, v, group.roots) });
          continue;
        }
        const { model, version, offsetX, offsetY } = paint;
        this.cmds.push({ vehicle: v, key: 'vehicle:' + v.id + ':' + group.roots.join(','), mobile: true, retain: this.batching && !!v.residential && v.status === "operational", version, offsetX, offsetY,
          depth: group.depth + (v.deckId ? v.layer * 17000 + 4500 : 0), run: g => drawVehicleAssembly(g, model, group.roots, model !== v) });
      }
    }
  }

  private pushDebris(frame: RenderFrame, r: Rubble, debrisPoses: Map<number, string | BodyDraw>): void {
    if (r.siteMesh) return;
    frame.total++;
    const f = frame.town.network.grade, base = f ? heightAt(f, r.x, r.y) : 0;
    if (!this.visibleBox(r.x - r.w, r.y - r.d, r.w * 2, r.d * 2, base + r.elev, base + r.elev + r.thickness + 0.25)) return;
    frame.visible++;
    // A fragment that moved since last frame repaints anyway, so it rides in the
    // airborne fx batch instead of splitting it; at rest it keeps its own geometry.
    const burial = r.deckId ? 0 : (frame.town.loose?.height(r.x,r.y) ?? 0) - r.elev;
    if (burial > r.thickness + Math.abs(Math.sin(r.pitch ?? 0))*r.w + .08) return;
    // Keep buoyant wreckage on the local free surface. Debris contact
    // stays in the solver and the pass never mutates a sleeping body.
    if (!r.deckId && r.mass <= 2.8 && (r.material === 'wood' || r.skin === 'float')) {
      const flow = frame.town.water?.at(r.x,r.y);
      if (flow && flow.h > .028) {
        const lift = flow.z-base+Math.min(1.15,flow.h*.8)-r.thickness*.31;
        if (lift > r.elev) r = {...r, elev:lift};
      }
    }
    const opacity = this.encore?.world?.fragmentOpacity(r) ?? 1;
    if (this.overviewMesh && frame.hideDressing) {
      const prev = this.debrisPoses.get(r.id);
      const same = prev instanceof BodyDraw && prev.body === r && prev.wreckage === frame.town.wreckage;
      const body = same ? prev : this.strictOverview?.takeDraw(r,frame.town.wreckage) ?? new BodyDraw(r,frame.town.wreckage);
      body.assign(r,base,opacity,this.batching,same);
      if (!body.key) this.movingBodies++;
      body.seen = this.bodyFrame;
      this.shownBodies++;
      if (!same) debrisPoses.set(r.id,body);
      this.cmds.push(body);
      return;
    }
    this.pushDetailedDebris(frame,r,debrisPoses,base,opacity);
  }

  // Only detailed art needs a closure over this body's paint inputs.
  private pushDetailedDebris(frame: RenderFrame, r: Rubble, debrisPoses: Map<number, string | BodyDraw>, base:number, opacity:number) {
    const pose = cityArt?.debrisVersion(r) ?? '';
    const version = opacity < 1 ? pose + ':' + opacity : pose;
    const moved = this.debrisPoses.get(r.id) !== version;
    if (!frame.hideDressing && r.material !== "glass" && r.w * r.d >= .075) {
      this.shadows.batch("debris" + r.id, version, g => {
        const sin = Math.abs(Math.sin(r.pitch ?? 0)), cos = Math.abs(Math.cos(r.pitch ?? 0));
        const span = r.w*cos + r.thickness*sin, height = r.thickness*cos + r.w*sin;
        cast(g, sweep(r.x, r.y, span, r.d, r.heading, r.elev, r.elev + height), .74 * opacity);
      }, this.batching && !moved && r.sleeping);
    }
    debrisPoses.set(r.id, version);
    this.cmds.push({
      alpha: opacity < 1 ? opacity : undefined,
      ...(moved ? { chunk: FX_CHUNK } : { key: 'debris:' + r.id, version, retain: this.batching && r.sleeping }),
      mobile: true,
      depth: depthKey(r.x, r.y, base + r.elev + r.thickness * 0.5) + (r.binSheet ? 1700 : 0),
      run: lifted(base, g => frame.town.wreckage?.body(g, r) || cityArt?.drawDebris(g, r)),
    });
  }

  private pushPlayer(frame: RenderFrame): void {
    const { dozer } = frame;
    const field = frame.town.network.grade;
    const closing = frame.town.countyWorks?.siege?.end;
    const street = !!(frame.town.countyWorks || frame.town.works) && !this.divine?.rise && !this.encore;
    const lifting = closing?.won && closing.time >= 4.95;
    const rigged = !!this.encore?.flight || !!lifting;
    frame.total++;
    frame.visible++;
    const suspended = lifting ? suspendedPose(dozer,closing.time) : undefined;
    if (suspended) this.shadows.player(suspended,true,'player',1-.49*Math.min(1,(closing!.time-4.95)/2.85));
    else if (!dozer.deckId && !this.divine?.rise) this.shadows.player(dozer);
    // At the foot of a high-rise even a second street can be hidden by
    // the facade. Reuse the real track pose in a small locator above it.
    // Submit the vehicle only once, leaving its shadow on the road.
    const sheltered = frame.town.siteOccludes?.(dozer.x, dozer.y);
    const locator = !street && !lifting && !this.noHud && !dozer.fall && (sheltered || (frame.occluded && !!frame.town.perimeter) || frame.town.network.interchange?.obscures(dozer)) && !frame.view.overview;
    const emphasis = !street && !this.encore && !this.noHud && !locator && (frame.hideDressing || this.zoom < 0.7);
    const loose = dozer.deckId || dozer.fall || this.divine?.rise ? undefined : frame.town.loose;
    const bed = loose?.support(dozer);
    const paint = (g: Graphics) => {
        if (locator) {
          const p = worldToScreen(dozer.x, dozer.y, (dozer.elev ?? 0) + .65);
          g.ellipse(p.x, p.y, 57, 39).fill({ color: 0x101b22, alpha: .74 })
            .stroke({ color: 0xffda7c, width: 1.8 });
        }
        const bank = loose && bed && loose.bladeLoad && !emphasis && !locator && frame.view.debris;
        const facing = Math.cos(dozer.heading)+Math.sin(dozer.heading)>0;
        if(bank && !facing)cityArt?.drawBladeBank(g,loose,dozer,field,bed);
        if (suspended) onTracks(field, suspended, () => cityArt?.drawDozer(g, suspended, emphasis, 1, rigged));
        else if ((field || bed?.z) && !dozer.fall) onTracks(field, dozer, () => {
          if ((dozer.deckId || (bed?.z ?? 0) > .05) && !locator) dozerContact(g, dozer);
          cityArt?.drawDozer(g, dozer, emphasis, 1, rigged);
        }, bed);
        else cityArt?.drawDozer(g, dozer, emphasis, 1, rigged);
        if(bank && facing)cityArt?.drawBladeBank(g,loose,dozer,field,bed);
        if (loose && bed && (bed.z || loose.rearLoad) && !emphasis && !locator && frame.view.debris)
          cityArt?.drawLooseContact(g, loose, dozer, field, bed);
    };
    if (lifting) {
      this.airspace.push({ key: 'hoist', depth: 3e6, mobile: true, run: paint });
      return;
    }
    if (!street && this.ignition?.foreground && !frame.view.overview && !this.divine?.rise) {
      this.ignition.drawMachine(this.device && 'gl' in this.device && !this.meshFallback ? this.device : undefined, paint);
      return;
    }
    this.cmds.push({
      key: "dozer",
      offsetY: this.divine?.rise ? -ISO_Z * this.divine.rise : undefined,
      mobile: true,
      version: [dozer.x, dozer.y, dozer.heading, dozer.bladeDown, Math.floor(dozer.motorTime * 30), dozer.odo, dozer.elev, bed?.z, loose?.rearLoad, loose?.bladeLoad, bed?.pitch, bed?.roll, dozer.fall?.angle, Math.round(dozer.pitch * 400), Math.round(dozer.roll * 400), Math.round(dozer.lastImpact * 100), rigged, emphasis, locator, cityArt?.lookKey(dozer)].join(":"),
      // Use the same ground plane as vehicles. A blast cannot lift the driver
      // over another vehicle. Preserve the inset locator on complex interchanges.
      depth: (!street || locator) && !frame.view.overview && !(sheltered && this.noHud) ? 1e6 : depthKey(dozer.x, dozer.y, (dozer.elev ?? 0) + .4) + (dozer.fall ? 46000 : dozer.deckId ? dozer.layer! * 17000 + 4500 : 0),
      run: paint,
    });
  }

  /** Particles and birds. */
  private passEffects(frame: RenderFrame): void {
    const { particles, birds, view, dozer, town } = frame;
    this.weather.step({
      dt: frame.dt,
      kind: town.weather.kind,
      intensity: town.weather.intensity,
      detail: view.effects ? town.weatherDetail : "off",
      camX: dozer.x,
      camY: dozer.y,
      seed: town.seed,
    });
    for (const flake of this.weather.flakes) {
      // Dust sheets and heat bands run long, so their cull box grows with them.
      const reach = 0.2 + Math.max(0, flake.len - 1) * 0.5;
      this.pushFx(frame, flake.x - reach, flake.y - reach, reach * 2, reach * 2, 0, flake.z + 0.6, depthKey(flake.x, flake.y, flake.z), (g) => cityArt?.drawWeatherFlake(g, flake));
    }
    if (view.effects && town.yardBreaks) for (const e of town.yardBreaks) {
      // The wet ground goes beneath all depth-sorted bodies. Only the crest rises over them.
      this.pushFx(frame, e.x - 4, e.y - 4, 8, 8, 0, .1, Number.MIN_SAFE_INTEGER, g => cityArt?.drawYardFootprint(g, e));
      if (e.radius && e.age < .8) {
        this.pushFx(frame, e.x - 4, e.y - 4, 8, 8, 0, 2.4, depthKey(e.x, e.y, 1), g => cityArt?.drawYardSplash(g, e));
      }
    }
    const {items, ejecta, liveItems, liveEjecta} = particles;
    const capacity = this.overviewMesh && view.effects && frame.hideDressing ? items.length + ejecta.length : 0;
    const live = (liveItems?.count ?? items.length) + (liveEjecta?.count ?? ejecta.length);
    if (capacity && this.strictOverview?.primeBurst(this.overviewMesh!,particles.burstReserve,this.device!)) {
      this.stream.begin(particles.burstReserve);
      this.overviewGroups.prime(this.cmds.length + particles.burstReserve);
    }
    const packets = capacity && this.device && 'gl' in this.device
      ? this.overviewMesh?.preparePackets(capacity,live,this.movingBodies,this.device) : undefined;
    this.stream.begin(capacity,packets);
    if (view.effects) {
      for (let n=0, end=liveItems?.count ?? items.length; n<end; n++) {
        const i = liveItems ? liveItems.slots[n] : n;
        if (items[i].alive) this.pushParticle(frame,items[i],i);
      }
      for (let n=0, end=liveEjecta?.count ?? ejecta.length; n<end; n++) {
        const i = liveEjecta ? liveEjecta.slots[n] : n;
        if (ejecta[i].alive) this.pushParticle(frame,ejecta[i],items.length+i);
      }
    }
    for (const bird of view.effects ? birds : []) {
      this.pushFx(frame, bird.x - 0.4, bird.y - 0.4, 0.8, 0.8, bird.z, bird.z + 0.2, depthKey(bird.x, bird.y, bird.z), (g) => cityArt?.drawBird(g, bird));
    }
    if (frame.showPlayer && this.survival && !this.encore?.flight?.airborne && !town.countyWorks?.siege?.end) {
      this.response?.submitFleet(town, dozer, this.survival, this.encore, this.shadows, (depth, run) => {
        this.cmds.push({chunk:FX_CHUNK, mobile:true, depth, run});
      });
    }
    const spotter = this.spotter;
    // Sorted over everything: it flies above the roofs.
    if (spotter) this.pushFx(frame, spotter.x - 3, spotter.y - 3, 6, 6, 0, spotter.z + 1, depthKey(spotter.x, spotter.y, spotter.z) + 3000, (g) => cityArt?.drawSpotter(g, spotter));
  }

  /** One airborne effect in the shared fx batch, culled against its box. */
  private pushFx(frame: RenderFrame, x: number, y: number, w: number, d: number, z0: number, z1: number, depth: number, run: (g: Graphics) => void, key?: string, age?: number): void {
    frame.total++;
    const f = frame.town.network.grade, base = f ? heightAt(f, x + w / 2, y + d / 2) : 0;
    if (!this.visibleBox(x, y, w, d, z0 + base, z1 + base)) return;
    frame.visible++;
    if (this.overviewMesh) {
      this.cmds.push({ key, version:age, mobile:true, depth:depth + base*2, offsetY:-base*ISO_Z, run });
    } else this.cmds.push({ chunk: FX_CHUNK, mobile: true, depth: depth + base * 2, run: lifted(base, run) });
  }

  /**
   * Airborne effects move every frame, so painter-adjacent runs share one Graphics.
   * Settled chips only fade, and keep their own geometry between alpha steps.
   */
  private pushParticle(frame: RenderFrame, p: Particle, i: number): void {
    if (!preserveEffects && p.kind === 'flame' && this.ignition?.active) return;
    const speck = frame.hideDressing;
    frame.total++;
    if (!preserveEffects && speck && cityArt?.particleBelowSpeck(p)) return;
    const f = frame.town.network.grade, base = f ? heightAt(f, p.x, p.y) : 0;
    const pad = p.plume || p.shape === 'sheet' ? 2 : .3;
    if (!this.#visibleParticle(p, pad, base, base + p.z + pad)) return;
    frame.visible++;
    const depth = depthKey(p.x, p.y, base + p.z) + (frame.town.network.interchange && p.z > 1.2 &&
      (frame.dozer.deckId || frame.dozer.fall) && Math.hypot(frame.dozer.x-p.x,frame.dozer.y-p.y)<4
      ? (frame.dozer.layer ?? 0) * 17000 + 4600 : 0);
    const plain = this.stream.enabled && !p.shape && !p.paper && p.kind !== 'crop' &&
      p.kind !== 'flame' && p.kind !== 'steam' && p.kind !== 'soot';
    if (plain && p.settled && p.kind !== 'dust' && this.stream.packets && this.strictOverview) {
      this.strictOverview.landChip(this.stream,p,i,this.cmds.length,depth,-base*ISO_Z);
      return;
    }
    if (plain && !p.settled) {
      this.stream.append(p,this.cmds.length,depth,-base*ISO_Z);
      return;
    }
    if (this.overviewMesh) {
      const cmd = this.airborne[i] ??= new ParticleDraw(p);
      cmd.assign(p,i,depth,base,speck,plain);
      this.cmds.push(cmd);
      return;
    }
    this.pushVectorParticle(p,i,depth,base,speck);
  }

  // Keep captured variables off the streamed path. Otherwise a JS engine
  // can create a closure context even for particles that return above.
  private pushVectorParticle(p:Particle, i:number, depth:number, base:number, speck:boolean) {
    this.cmds.push({
      ...(p.settled ? { key: `particle:${i}`, version: `${cityArt?.settledParticleVersion(p)}:${speck ? 1 : 0}` } : { chunk: FX_CHUNK }),
      mobile: true, depth,
      offsetY: this.batching || this.overviewMesh ? -base * ISO_Z : undefined,
      run: lifted(this.batching || this.overviewMesh ? 0 : base, speck ? (g) => cityArt?.drawParticleSpeck(g, p) : (g) => cityArt?.drawParticle(g, p)),
    });
  }

  private expandEffects() {
    this.stream.restore(this.cmds,(p,depth,offsetY) => ({
      depth, offsetY, mobile:true, chunk: FX_CHUNK, run:g=>cityArt?.drawParticleSpeck(g,p),
    }));
  }

  /** Depth-sort, submit, player visibility, debug overlay, and stats. */
  private submitDraw(frame: RenderFrame): void {
    const { town, dozer, view } = frame;
    this.chunkSplits.next();
    // Keep the street view's individual, versioned spans. An airborne speck
    // changing depth must not split and repaint both halves of a facade.
    // The solid-color overview mesh cannot sample the authored vinyl atlas.
    const textured = town.vehicles.some(v => v.custom);
    if (textured && this.overviewMesh) this.releaseOverviewMesh();
    const mesh = !textured && cityArt && this.device && 'gl' in this.device && !this.meshFallback &&
      (this.batching || this.device.context.webGLVersion === 2);
    // Large street scenes can reuse the same stable index sort as the
    // overview. Keep the original order on depth ties for both fallbacks.
    if (this.stream.count && (!mesh || this.towerAlpha.has(FX_CHUNK))) this.expandEffects();
    const indexed = !!mesh && (this.batching || this.cmds.length >= 512 || this.stream.count > 0);
    if (!indexed && !this.batching) this.cmds.sort((a, b) => a.depth - b.depth);
    const submitted = this.batching || mesh ? this.cmds : coalesceStaticChunks(this.cmds, this.chunkSplits);
    if (mesh && cityArt && this.device && 'gl' in this.device) {
      if (!this.overviewMesh) {
        this.overviewMesh = new cityArt.OverviewMesh();
        this.roofJobs = cityArt.RoofJobs.create();
        this.root.addChildAt(this.overviewMesh.mesh, this.root.getChildIndex(this.drawing.root));
        this.drawing.clear();
        this.drawing.root.visible = false;
      }
      const ordered = this.stream.count ? this.overviewGroups.interleave(submitted,this.stream)
        : indexed ? this.overviewGroups.sort(submitted) : submitted;
      if (!this.overviewMesh.draw(this.device,ordered,undefined,this.towerAlpha,this.stream)) {
        if (this.stream.count) this.expandEffects();
        if (indexed && !this.batching) submitted.sort((a,b) => a.depth - b.depth);
        this.releaseOverviewMesh();
        this.meshFallback = true;
      }
    }
    if (!this.overviewMesh) {
      if (this.towerAlpha.size) for (let i = 0; i < submitted.length; i++) {
        const c = submitted[i];
        const alpha = c.chunk && this.towerAlpha.get(c.chunk);
        if (alpha) submitted[i] = { ...c, alpha: alpha * (c.alpha ?? 1) };
      }
      this.drawing.draw(this.batching ? this.overviewGroups.ordered(submitted) : submitted);
    }
    const hidden = frame.occluded && !view.overview;
    this.dozerHidden = hidden;
    cityArt?.drawDebugOverlay(this.debugOverlay, town, dozer, view);
    this.hudOverlay.visible = this.cashPopups.root.visible = this.bowlingStrikes.root.visible = !this.noHud && !town.countyWorks?.siege?.end;
    if (this.noHud) this.debugOverlay.clear();
    else this.drawLandmarkMarkers(town, dozer);
    this.fades.end();
    this.stats = {
      total: frame.total,
      visible: frame.visible,
      commands: submitted.length + this.stream.count,
      surfaceGeometry: frame.surfaceGeometry,
      cached: this.overviewMesh?.size ?? this.drawing.size,
      rebuilt: this.overviewMesh?.rebuilt ?? this.drawing.rebuilt,
      terrainChunks: frame.terrainCounts.chunks,
      terrainCells: frame.terrainCounts.cells,
      groundRebuilds: frame.groundRebuilds,
      terrainChunksRebuilt: this.terrainChunksRebuilt,
      terrainUploadBytes: this.terrainUploadBytes,
      roadQuadsRebuilt: this.groundDetails.roadQuadsRebuilt,
      fieldsRebuilt: this.groundDetails.fieldsRebuilt,
      pileTilesRebuilt: this.pileHints?.rebuilt ?? 0,
      markBucketsRebuilt: this.marks.rebuilt,
    };
  }

  private drawLandmarkMarkers(town: Town, dozer: Dozer): void {
    const alpha = this.airlift?.hudProgress ?? 1;
    const e = town.exhibit;
    const show = e && e.targets[0] === this.landmarkTarget && e.ages[0] < 0;
    const lift = show ? e.kind === 'cow' ? 193 : e.kind === 'fair' ? 231 : 0 : 0;
    const at = worldToScreen(dozer.x, dozer.y, dozer.elev);
    const draw = (g: Graphics, target: Building | WorldRenderer['noticeTarget'], primary: boolean) => {
      g.clear();
      // Hold back floating pins while a strike crosses the target.
      const passes = town.countyWorks?.command?.flights;
      g.alpha = passes?.some(a => a.age >= 45 && a.age <= 165) ? 0 : alpha;
      if (!g.alpha || this.encore || !target) return;
      if ('broken' in target ? target.broken : target.fullyDown && target.archetypeId !== 'uc-split') return;
      const size = 'cellSize' in target ? target.cellSize : 1;
      const base = worldToScreen(target.x + target.w * size / 2, target.y + target.d * size / 2, target.elev);
      const x = base.x * this.zoom + this.root.x, y = base.y * this.zoom + this.root.y;
      const rise = (('floors' in target ? target.floors * FLOOR_Z : 2.5) + 1.2) * ISO_Z + (primary ? lift : 0);
      const mark = markerPlacement(this.viewW, this.viewH, this.markerTop, this.touchMarkers,
        at.x * this.zoom + this.root.x, at.y * this.zoom + this.root.y, x, y, y - rise * this.zoom, this.markerFloor);
      // Reserve the short-lived task receipt, especially in landscape where
      // the notice shares the same narrow strip as the two bearings.
      if (this.noticeShowing && Math.abs(mark.x-this.viewW/2)<Math.min(215,this.viewW*.23)) {
        const minY = Math.min(this.markerTop + (this.touchMarkers ? 96 : 72), this.viewH*.48);
        if (mark.y < minY) mark.y = minY;
      }
      const aim = this.fireMark;
      if (aim) {
        if (Math.hypot(x - aim.x, y - aim.y) < 78 || Math.hypot(mark.x-aim.x,mark.y-aim.y)<78) return;
        g.alpha *= .44;
      }
      g.position.set(mark.x, mark.y);
      g.rotation = mark.angle ?? 0;
      const ink = 0x151c1b, color = primary ? 0xffd052 : 0xf47357;
      if (mark.angle === null) {
        const r = primary ? 11 : 8;
        g.moveTo(-r, 4).lineTo(0, r + 8).lineTo(r, 4).fill(ink);
        g.circle(0, 0, r + 2).fill(ink);
        g.moveTo(3 - r, 4).lineTo(0, r + 4).lineTo(r - 3, 4).fill(color);
        g.circle(0, 0, r - 1).fill(color).circle(0, 0, r * .42).fill(ink);
      } else {
        g.circle(0, 0, primary ? 15 : 12).fill(ink);
        const r = primary ? 10 : 8;
        g.moveTo(r, 0).lineTo(-r * .7, -r * .8).lineTo(-r * .4, 0).lineTo(-r * .7, r * .8).fill(color);
      }
      return mark;
    };
    const goal = draw(this.landmarkPin, this.noticeTarget ?? this.landmarkTarget, true);
    const hq = draw(this.hqPin, this.commandHq, false);
    if (goal && hq && Math.hypot(goal.x - hq.x, goal.y - hq.y) < 34) this.hqPin.clear();
  }
}

/** Keep the fade keys touched by one near building while its build is reused. */
class BuildingFades {
  readonly keys: string[] = [];
  settled = true;
  constructor(private readonly fades: VisibilityFades, private readonly id: number, private readonly dt: number) {}

  sample(key: string, target: number): number {
    const fadeKey = `${this.id}:${key}`;
    const alpha = this.fades.sample(fadeKey, target, this.dt);
    if (alpha !== 1) this.keys.push(fadeKey);
    if (alpha !== target) this.settled = false;
    return alpha;
  }
}

type FadeBox = (key: string, x: number, y: number, w: number, d: number, z: number, top: number) => number;

interface BuildingPlan {
  lod: BuildingLod;
  animating: boolean;
  live: boolean;
  needsInterior: boolean;
  needsDetails: boolean;
}

/** One standing building's draw state, shared by the piece builders. */
export interface BuildingVisit extends BuildingPlan {
  frame: RenderFrame;
  b: Building;
  bw: number;
  bd: number;
  fades: BuildingFades;
  cutaway: boolean;
  damage?: ReturnType<typeof import("./damageView").damageView>;
  /** Occlusion fade for a piece's box; a live piece that hides the dozer marks the frame occluded. */
  fadeBox: FadeBox;
}

function wallSpanBox(b: Building, s: WallSpan, z0: number, z1: number): CullBox {
  const cs = b.cellSize;
  return {
    x: b.x + (s.dir === "east" ? s.gx0 + 1 : s.gx0) * cs,
    y: b.y + (s.dir === "south" ? s.gy0 + 1 : s.gy0) * cs,
    w: s.dir === "east" ? .08 : (s.gx1 - s.gx0 + 1) * cs,
    d: s.dir === "south" ? .08 : (s.gy1 - s.gy0 + 1) * cs,
    z0,
    z1,
  };
}

/** Low barrier boxes along the outer edges a deck tile sits on. */
function deckBarriers(b: Building, gx: number, gy: number, x: number, y: number): number[][] {
  const cs = b.cellSize;
  return [
    ...(gx === 0 ? [[x, y, .12, cs]] : []), ...(gx === b.w - 1 ? [[x + cs - .12, y, .12, cs]] : []),
    ...(gy === 0 ? [[x, y, cs, .12]] : []), ...(gy === b.d - 1 ? [[x, y + cs - .12, cs, .12]] : []),
  ];
}

function groundKey({ town, view, condition, tone }: RenderFrame): string {
  return `${view.terrain}:${view.roads}:${town.district}:${town.seed}:${town.lots.length}:${town.ground.length}:${town.features?.length ?? 0}:${condition}:${town.look}:${tone.key}`;
}

/** Authored ground patches, or a plain lot cover per lot when a town has none. */
function groundCovers(town: Town): GroundPatch[] {
  if (town.ground.length) return town.ground;
  return town.lots.map((lot) => ({
    x: lot.x,
    y: lot.y,
    w: lot.w,
    d: lot.d,
    heading: 0,
    cover: "lot" as CoverKind,
    seed: town.seed,
    z: 0,
  }));
}
