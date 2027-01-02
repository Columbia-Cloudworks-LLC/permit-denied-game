import { isNationalCapital, OTTAWA_ID } from './nationalCapital';
import type { PerformanceReports } from '../privacy/performance';
import { cityContract } from './cityContracts';
import type { CityProjects } from './cityProjects';
import type { MapObjectives } from './objectives';
import type { ChicagoMission } from './chicagoMission';
import type { ChicagoSigns } from '../render/chicagoSigns';
import { mosqueHeadroom } from "../render/mosqueRegistry";
import { churchHeadroom } from "../churches/registry";
import type { Survival } from '../sim/survival';
import type { Encore, Show } from '../fx/encore';
import { startsAtTitle } from './session';
import type { Rampage, Checkout } from './rampage';
import { ArcadeRun, mapJob, JOB_NAMES, type JobKind } from './arcade';
import { ensureTerms, privacyOpen, termsAccepted, setAnalyticsTestSession, RunAnalytics } from '../privacy/privacy';
import { testMapSearch, type TestMapRequest } from '../world/testMapRequest';
import { boxBounds, vehicleBoxes } from '../vehicle/world';
import { Resubmission } from './resubmission';
import { bayBuildings, type YardBay } from '../world/yardCatalog';
import type { YardPanel } from '../render/yardPanel';
import { propertyStudy } from "../world/household";
import { defaultDebugView } from "../debug/view";
import {
  createDebugBridge,
  exposeDebugBridge,
  shouldInstallDebugBridge,
  carryDebugQuery,
  type DebugHost,
  type GameSnapshot,
} from "../debug/bridge";
import { heightAt } from "../world/elevation";
import { cameraFocus } from "./camera";
import type { TouchControls } from '../render/touchControls';
import { DemolitionJob } from "./job";
import { advanceSimulation, sweepSubsteps } from "./fixedStep";
import { Application } from "pixi.js";
import { AudioBus } from "../audio/synth";
import { emptyPerfSnapshot, formatPerfOverlay, PerfCollector } from "../debug/perf";
import { CameraShake } from "../fx/cameraShake";
import { ParticlePool } from "../fx/particles";
import { Hud, type CampaignHud, type HudState } from "../render/hud";
import { WorldRenderer } from "../render/WorldRenderer";
import { cashAnchor } from "../render/cashPopups";
import { lastDebrisStats, obstructionAt } from "../sim/debris";
import type { Bird, BirdFlush, WorldEvent } from "../structure/types";
import { batFromFlush, weaveBat } from "../fx/bats";
import { createDozer, dozerForward, dozerSpeed, stepDozer, type Dozer } from "../vehicle/dozer";
import { createRoadVehicle, replaceRoadVehicle } from "../vehicle/roadVehicle";
import { trafficDemand } from "./trafficPreference";
import { createTraffic, requestPolice, trafficConfigFor } from "../vehicle/traffic";
import { createAuthority, towAuthorityWrecks } from "../sim/authority";
import { AUTHORITY_NOTICE_SECONDS, authorityNotice, authorityProfile, authorityReadout } from "./authority";
import { roadSurfaceAt } from "../world/roads";
import { surfaceAt } from "../world/terrain";
import { weatherRisk, type WeatherRisk } from "./weatherRisk";
import { pickVerificationRoute } from "../world/routing";
import { worldBoundsToScreen, worldToScreen } from "../world/iso";
import { createTown, type Town } from "../world/town";
import { biomeById } from "../world/biomes";
import { climateById, isClimateId } from "../world/climate";
import { BACKDROP_GREEN, backdropColor } from "../render/coverPalette";
import { isSeasonId, resolveSeason } from "../world/season";
import {
  FIELD_CLEARED_SECONDS,
  FIELD_NOTICE_SECONDS,
  fieldDamagedCount,
  fieldNoticeText,
} from "../world/fields";
import type { FieldFeature } from "../world/terrainFeatures";
import {
  applyCampaignOutcome,
  advanceCampaignLevel,
  creditCampaignEarnings,
  currentLevel,
  dollarsReady,
  evaluateCampaignStep,
  landmarkDemolitionStatus,
  retryCampaignLevel,
  spendCampaignCash,
  startCampaign,
  type CampaignRun,
} from "./campaignRun";
import { CAMPAIGN_LEVELS, type CampaignLevelDef, type CampaignLevelId } from "./campaign";
import { frameTownOverview } from "./overviewFrame";
import { generationLevel, rulesForTestMap, showCampaignHud } from "./sessionTransition";
import { urbanDebugDump } from "../world/urbanGeography";
import { ARCHETYPES } from "../world/archetypes";
import {
  CASH_TARGET,
  CELL,
  COPY,
  CRUISER_BOUNTY,
  DOZER,
  MATCH_SECONDS,
  SIM_DT,
  SIM_MAX_STEPS,
  SIM_STEP_BUDGET_MS,
  TITLE,
  FIREBALL,
} from "./constants";
import { Input } from "./input";
import { lerp } from "./math";
import {
  DEFAULT_DISTRICT_SEEDS,
  gameSetupRules,
  playableDistrict,
  nextSeed,
  parseSessionFromSearch,
  sessionFailsOn,
  type DistrictId,
  type DemoAsset,
  type PlayMode,
  type SessionKind,
  type SessionRules,
} from "./session";
import { bindHudSession } from "./hudBindings";
import { DISPLAY, Haptics, ScreenAwake } from './device';
import { startRuntimeTicker } from "./runtime";
import { bootOpenedSession } from "./sessionBoot";
import { PlaythroughRun, playthroughDigest } from "./playthroughRun";
import type { Playthrough, PlaythroughAction } from "../debug/playthrough";
import type { PlaythroughPanel } from "../render/playthroughPanel";
import { version as buildVersion } from "../../package.json";
import { regionalLevel, SIGNATURE_BONUS, type RegionalPlacement } from "../world/regionalPlacement";
import { loadOverworld, type OverworldModule } from "./overworldLoader";
import type { CountyProgress } from "./countyProgress";
import type { CountyDeployment } from "./session";
import { homeYardRules, type HomeYardLayoutInputs } from "./session";
import { playerPaint } from "../vehicle/playerPaint";
import { sharedCareer, settleRun, SalvageCombo, STOCK_LOADOUT, type DozerLoadout, type Settlement, type SettlementOutcome } from "./career";
import type { AttachmentRig } from "../vehicle/attachments";
import type { CareerStrip, CareerStripState } from "../render/careerStrip";
import type { HomeHost, HomeYardController } from "./homeController";

type HomeBaseModule = typeof import("./homeBase");
type AttachmentKit = typeof import("./attachmentKit");
/** County 7 of every region is its capitol. */
const CAPITOL_INDEX = 7;
const SIGNATURE_CASH = "$" + SIGNATURE_BONUS.toLocaleString("en-US");

function trackSurface(town: Town, d: Dozer) {
  return { road: roadSurfaceAt(town.network, d.x, d.y).on, surface: surfaceAt(town.surface, d.x, d.y) };
}

/** Only a first visit from the menu has a destination before the game exists. */
export type FirstTrip =
  | { kind: 'county'; deployment: CountyDeployment }
  | { kind: 'yard' }
  | { kind: 'cloud'; effects: SessionRules['weatherDetail'] };

class Game {
  private frameSteps = 0;
  private frameDropped = 0;
  private reports?: PerformanceReports;
  private readonly analytics = new RunAnalytics();
  private app!: Application;
  private readonly input = new Input();
  private touch?: TouchControls;
  private viewport?: ResizeObserver;

  /** Mouse-only desktops need canvas resizing, but can defer the joystick until a touch device connects. */
  private async bindControls(root: HTMLElement): Promise<void> {
    this.viewport = new ResizeObserver(() => {
      this.consentFrame = undefined;
      this.app.resize();
    });
    this.viewport.observe(root);
    const coarse = window.matchMedia('(any-pointer: coarse)');
    const signal = this.deviceEvents.signal;
    const mount = async () => {
      const { TouchControls } = await import('../render/touchControls');
      if (signal.aborted) return;
      this.touch = new TouchControls(this.hudRoot, {
        change: state => this.input.setTouch(state),
        toggleOverview: () => this.toggleOverview(),
        release: () => this.input.reset(),
        interact: () => { void this.audio.unlock(); },
      });
    };
    if (coarse.matches || new URLSearchParams(location.search).get('controls') === '1') await mount();
    else coarse.addEventListener('change', () => { void mount(); }, { signal, once: true });
  }

  private releaseControls(): void {
    this.input.reset();
    this.touch?.reset();
  }
  constructor(private readonly audio = new AudioBus()) {}
  private readonly deviceEvents = new AbortController();
  private readonly awake = new ScreenAwake();
  private readonly haptics = new Haptics();
  private playing = false;

  private syncDevice(active: boolean): void {
    if (active !== this.playing) {
      this.playing = active;
      document.documentElement.classList.toggle('game-playing', active);
    }
    this.awake.set(active && this.hud.menu.keepAwake);
  }

  private readonly interrupt = (): void => {
    this.syncDevice(false);
    this.releaseControls();
    this.abilityQueue.length = 0;
    this.acc = 0;
    this.audio.hush(true);
    if (this.mode !== 'play') return;
    if (this.playthrough.replaying) {
      if (!this.playthrough.status().paused) this.playthrough.togglePause();
    } else {
      this.mode = 'pause';
    }
  };

  private consentFrame?: { width: number; height: number; resolution: number; mode: PlayMode; noHud: boolean };

  private bindDevice(): void {
    const signal = this.deviceEvents.signal;
    this.app.canvas.addEventListener('webglcontextrestored', () => { this.consentFrame = undefined; }, { signal });
    const recover = () => { if (!document.hidden) void this.audio.recover(); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.reports?.pause(); this.interrupt(); }
      else recover();
    }, { signal });
    window.addEventListener('blur', this.interrupt, { signal });
    window.addEventListener('focus', recover, { signal });
    window.addEventListener('pointerup', recover, { signal, capture: true });
    window.addEventListener('keydown', e => { if (!e.repeat) recover(); }, { signal, capture: true });
    this.hud.menu.onDisplay = mode => {
      const { density, fps } = DISPLAY[mode];
      this.app.ticker.maxFPS = fps;
      const { width, height } = this.app.screen;
      this.app.renderer.resize(width, height, Math.min(window.devicePixelRatio || 1, density));
    };
    if (this.hud.menu.display !== 'standard') this.hud.menu.onDisplay(this.hud.menu.display);
  }
  private readonly particles = new ParticlePool();
  private readonly shake = new CameraShake();
  private readonly renderer = new WorldRenderer();
  private readonly perf = new PerfCollector();
  private hud!: Hud;
  private lightCounterOnArrival = false;
  private impactsPrepared = false;
  private hudRoot!: HTMLElement;
  private noHud = false;
  private debugYard = false;
  private toggleHud = (event: KeyboardEvent) => {
    if (!this.rules.testMap || event.code !== 'F8' || event.repeat) return;
    event.preventDefault();
    this.noHud = !this.noHud;
  };
  private yardPanel?: YardPanel;
  private yardPanelInit?: Promise<void>;
  private followRoadCamera = true;
  private followZoom = 1.15;
  private collapseView?: "manual" | { overview: boolean; zoom: number };
  private studies?: typeof import("../world/terrainStudies");

  private ground(x: number, y: number): number {
    const f = this.town.network.grade;
    return f ? heightAt(f, x, y) : 0;
  }
  private towerOverview = true;
  private yardFocus?: YardBay;
  private refreshGeography?: () => void;
  private meter?: ReturnType<typeof import("../debug/fieldMeter").mountMeter>;
  private diagnostics = false;
  private perfEl: HTMLElement | null = null;
  private perfExportAt = 0;
  private rules: SessionRules = parseSessionFromSearch(
    typeof window === "undefined" ? "" : window.location.search,
  );
  // reset() populates both from the actual destination before the ticker starts.
  private town!: Town;
  private dozer!: Dozer;
  private birds: Bird[] = [];
  private cash = 0;
  private campaign: CampaignRun | null = null;
  /** Lazily loaded overworld: present once the map opened, a county deployed, or a county link booted. */
  private overworld?: OverworldModule;
  /** The rules and county whose environment is already applied; see `followCountyEnvironment`. */
  private countyEnvironmentFor?: { rules: SessionRules; county: string };
  private countyProgress?: CountyProgress;
  private resubmission = new Resubmission();
  private timeLeft = MATCH_SECONDS;
  private elapsed = 0;
  private hint = 1;
  private mode: PlayMode = "play";
  private death: string | null = null;
  private job: DemolitionJob | undefined;
  private acc = 0;
  private grindAud = 0;
  private droppedSimSec = 0;
  private detachInput: (() => void) | null = null;
  private objectives?: MapObjectives;
  private worksDesk?: import('../render/worksDesk').WorksDesk;
  private projects?: CityProjects;
  private chicago?: ChicagoMission;
  private chicagoSigns?: ChicagoSigns;
  private nextEnclave = -1;
  private fieldNotice = "";
  private fieldNoticeUntil = 0;
  private readonly playthrough = new PlaythroughRun();
  private playthroughPanel?: PlaythroughPanel;
  /** Career: the persistent wallet and Heavy Shop purchases, this run's loadout, and its escrow. */
  private readonly career = sharedCareer();
  private loadout: DozerLoadout = STOCK_LOADOUT;
  /** A replay's recorded loadout, used by the next run reset instead of the live career. */
  private pendingLoadout?: DozerLoadout;
  /** Present only when the loadout carries an attachment and the Skunkworks chunk has loaded. */
  private rig: AttachmentRig | null = null;
  private kit?: AttachmentKit;
  private readonly labParams = import.meta.env.DEV && new URLSearchParams(location.search).has('lab') ? new URLSearchParams(location.search) : undefined;
  private arcade?: ArcadeRun;
  private divine?: import('../sim/retribution').Retribution;
  private divineHud?: import('../render/divine').DivineHud;
  private recordedWorks = false;
  private recordedDetail = false;
  private recordedWildlife = false;
  private recordedSiege = false;
  private recordedAlly = false;
  private recordedTracks = false;
  private recordedRank = 0;
  private recordedCanada = 0;
  private recordedDivine?: import('./retribution').DivineSave;
  private response?: typeof import('./responseKit');
  private survival?: Survival;
  private encore?: Encore;
  private lastShow?: Show;
  private rampage?: Rampage;
  private cashHold = 0;
  private contract: JobKind = 'standard';
  private unranked = shouldInstallDebugBridge(location.search, false);
  private chimeAt = 0;
  private finaleSeconds = 0;
  private readonly combo = new SalvageCombo();
  private cashCarry = 0;
  private escrow = 0;
  private runCells = 0;
  /** Code Enforcement cruisers wrecked this run; each paid `CRUISER_BOUNTY` into escrow. */
  private runCruisers = 0;
  private spotterOrbit = 0;
  /** Weather stakes for a Time Challenge county whose weather was set on the state sheet. */
  private risk: WeatherRisk | null = null;
  private runCountyCleared = false;
  private settled = true;
  /** This run was rebuilt from a recording; it stays non-paying for its whole life. */
  private replayRun = false;
  /** Real play (not the yard, a test map, a demo, the tower test, or the brick job), fixed at run start. */
  private runEligible = false;
  private settlement: Settlement | null = null;
  private bankedUntil = 0;
  /** Step-level presses: attachment slots, and the yard's T range reset. */
  private tapBlade=false;
  private abilityQueue: ("blade" | "aux" | "range" | "arm")[] = [];
  private bladeFlash = 0;
  private cloud?: typeof import("../world/cloud/campus");
  private campus?: ReturnType<typeof import("../world/cloud/campus").dispatch>;
  private homeBase?: HomeBaseModule;
  private homeYard?: HomeYardController;
  /** Loaded beside the boot; presentation only, so a frame without it changes nothing. */
  private careerStrip?: CareerStrip;

  async start(root: HTMLElement, hudRoot: HTMLElement, trip?: FirstTrip): Promise<void> {
    document.title = TITLE;
    this.app = new Application();
    await this.app.init({
      resizeTo: root,
      background: BACKDROP_GREEN,
      antialias: false,
      roundPixels: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: "webgl",
    });
    this.renderer.device = this.app.renderer;
    root.appendChild(this.app.canvas);
    this.app.canvas.tabIndex = 0;
    this.app.canvas.setAttribute('aria-label', 'Demolition site. W and S drive, A and D steer, Space powers the blade, Escape opens the menu.');
    this.app.stage.addChild(this.renderer.root, this.renderer.hudOverlay);
    this.hudRoot = hudRoot;
    this.noHud = new URLSearchParams(location.search).get('noHud') === '1';
    // Hide the empty dashboard while the county and its assets are loading.
    this.setHudHidden(this.noHud);
    window.addEventListener('keydown', this.toggleHud);
    this.hud = new Hud(hudRoot, () => this.touch?.blade);
    // A test-map link's climate preset carries into the binder, so the next asset keeps it.
    if (this.rules.testMap && this.rules.climateId) Object.assign(this.hud.binder, { climateId: this.rules.climateId, season: this.rules.season });
    this.bindHud();
    void import("../render/careerStrip").then(({ CareerStrip }) => {
      this.careerStrip = new CareerStrip(hudRoot);
      this.careerStrip.onBlade = () => this.queueAbility("arm");
      this.careerStrip.onAux = () => this.queueAbility("aux");
      this.careerStrip.onRange = () => this.queueAbility("range");
      this.careerStrip.onShop = () => {
        if (this.mode === 'play' && this.rules.home && !this.playthrough.replaying && !this.replayRun)
          this.homeYard?.openShop();
      };
    });
    const { downloadPlaythrough, PlaythroughPanel } = await import("../render/playthroughPanel");
    this.playthroughPanel = new PlaythroughPanel(hudRoot, {
      record: () => this.startRecording(),
      stop: () => { this.stopPlaythrough(); },
      replayLast: () => this.playthroughControl("replay"),
      load: (text) => this.loadReplay(text),
      save: () => { if (this.playthrough.last) downloadPlaythrough(this.playthrough.last); },
      togglePause: () => this.playthrough.togglePause(),
      restart: () => this.playthroughControl("restart"),
      perf: () => { this.renderer.debug.perf = !this.renderer.debug.perf; this.syncDebug(); },
    });
    this.detachInput = this.input.attach();
    window.addEventListener('pagehide', this.flushOnExit);
    await this.bindControls(root);
    this.perf.enabled = new URLSearchParams(window.location.search).get("perf") === "1";
    if (this.perf.enabled) this.ensurePerfOverlay();
    const params = new URLSearchParams(window.location.search);
    this.diagnostics = params.get("diagnostics") === "1";
    this.unranked ||= this.diagnostics;
    if (this.rules.terrainStudy) this.studies = await import("../world/terrainStudies");
    this.app.canvas.addEventListener("wheel", event => {
      const largeTown = this.town?.batchOverview;
      if ((!this.rules.terrainStudy && !largeTown) || !this.town?.network.grade || this.mode !== "play" || this.renderer.showNhood) return;
      event.preventDefault();
      if (this.collapseView) this.collapseView = "manual";
      const ratio = Math.exp(-Math.sign(event.deltaY) * .12);
      this.followZoom = Math.max(largeTown ? .20 : .42, Math.min(3.2, this.followZoom * ratio));
    }, { passive: false });
    const graph = params.get("nhood") === "1";
    this.renderer.showNhood = graph;
    this.renderer.debug.graph = graph;
    this.renderer.debug.perf = this.perf.enabled;
    this.syncDebug();
    let application: Pick<SessionRules,'regionId'|'countyIndex'|'destinationId'> | undefined;
    // A county link needs the overworld manifest before the first town is built.
    if (this.rules.regionId || this.rules.destinationId !== undefined) {
      const world = await this.ensureOverworld();
      const requested = this.rules.destinationId && world.destinationById(this.rules.destinationId);
      const requestedRegion = requested ? requested.regionId : this.rules.regionId;
      if (requestedRegion) await world.prepareCountyArt(requestedRegion, this.rules.destinationId);
      world.resolveCountyLink(this.rules, this.rules.battle ? '' : window.location.search);
      if (this.rules.battle && !this.countyProgress?.clearance) this.rules.practice = true;
      const { regionId, countyIndex, kind } = this.rules;
      const destinationId = this.rules.destinationId;
      const practice = params.get('siege');
      const drill = !this.rules.battle && (practice === '1' || practice === 'full') && kind === 'challenge' &&
        !!regionId && (countyIndex === 7 || isNationalCapital(regionId, destinationId));
      if (drill) this.rules.siege = practice === 'full' ? 'full' : true;
      if (!this.rules.battle && !drill && regionId && countyIndex && isNationalCapital(regionId,destinationId) && !this.countyProgress!.isUnlocked(kind, regionId, countyIndex, destinationId)) {
        application = { regionId, countyIndex, destinationId };
        delete this.rules.regionId;
        delete this.rules.countyIndex;
        delete this.rules.destinationId;
        delete this.rules.level;
      }
      // A locked capital link remains explorable but cannot grant a challenge clear.
      if (!this.rules.battle && !drill && !application && regionId && countyIndex && !this.countyProgress!.isUnlocked(kind, regionId, countyIndex, destinationId)) {
        this.rules.kind = "sandbox";
        this.syncSessionUrl();
      }
      this.settleCountyEnvironment();
    }
    if (this.rules.raid) {
      await this.ensureOverworld();
      if (!this.countyProgress?.canRaid(this.rules.raid)) this.rules.practice = true;
    }
    if (!startsAtTitle(location.search)) {
      await this.ensureResponse();
      // Old level links need their commissions, but still load the world map only on demand.
      if (!this.countyProgress && (this.rules.level || this.rules.kind === 'challenge') &&
          !this.rules.home && !this.rules.job && !this.rules.testMap) {
        this.countyProgress = (await import('./countyProgress')).sharedCountyProgress();
      }
    }
    if (this.rules.home) await this.ensureHomeBase();
    const startLoadout = this.career.loadout();
    if (startLoadout.blade || startLoadout.aux) await this.ensureKit();
    if (trip) {
      this.mode = 'title';
      if (trip.kind === 'county') await this.deployCounty(trip.deployment);
      else if (trip.kind === 'yard') await this.goHome();
      else await this.enterCloud(trip.effects);
      if (!this.town) throw new Error('Destination unavailable');
    } else bootOpenedSession({
      rules: this.rules,
      applyCampaign: (run) => {
        const { regionId, countyIndex } = this.rules;
        if (run && regionId && countyIndex) run.county = { regionId, index: countyIndex, destinationId: this.rules.destinationId, weather: this.rules.weather ?? "clear", mapSeed: this.rules.mapSeed ?? this.rules.seed };
        if (run?.county) this.rules.weather = run.county.weather;
        this.campaign = run;
      },
      applyMode: (mode) => { this.mode = mode; },
      openDebug: () => this.hud.openDebug(),
      reset: (kind) => this.reset(kind),
    }, application ? '' : window.location.search);
    // YardPanel.reset reads the selected town, which now exists only after reset().
    if (this.rules.testMap) await this.ensureYardPanel();
    if (application) this.hud.menu.openResultsMap({
      ...application, session: this.rules.kind,
      season: this.rules.season, effects: this.rules.weatherDetail,
    });
    await this.attachDebugBridge();
    if (params.get("debug") === "1" && params.has("geo")) {
      const { mountGeography } = await import("../debug/geography");
      this.refreshGeography = mountGeography(() => this.town, params.get("geo")!, () => ({
        run: this.arcade, blade: this.dozer.bladeWidthMul, standard: this.rules.kind !== "sandbox",
      }));
    }
    if (import.meta.env.DEV && params.get('lab') === 'villa' && this.rules.home) {
      const { mountVillaLab } = await import('../debug/villaLab');
      mountVillaLab(params, {
        jump: (x,y,heading,zoom) => { this.lookAtWorld(x,y,heading,zoom); this.applyLoadout(); },
        overview: () => this.lookAtTown(),
        visit: this.rules.homeYard?.visit,
        town: () => this.town,
        state: () => this.rules.homeYard?.renewal ?? { lots:{}, level:1, key:false },
        restore: () => this.homeYard?.restore(),
        returnHome: () => this.goHome(),
        demolish: (id,partial) => this.homeYard?.testImpact(id,partial),
        reloadState: state => this.homeYard?.fixture(state),
        open: section => this.homeYard?.read(section),
        sample: () => ({x:this.dozer.x,y:this.dozer.y,heading:this.dozer.heading,mode:this.mode,elapsed:this.elapsed,
          home:!!this.town.home, wallet:this.career.profile.walletBalance, escrow:this.escrow, stage:this.rules.homeYard?.stage}),
        advance: frames => {
          for (let i=0; i<frames && this.mode === 'play'; i++) this.step(SIM_DT);
        },
      });
    } else if (import.meta.env.DEV && params.has('lab')) {
      const { mountLab } = await import('../debug/countyLab');
      mountLab(() => ({
        seed: this.rules.seed, mode: this.mode, elapsed: this.elapsed, remaining: this.timeLeft,
        job: this.arcade?.job, lastEvent: this.arcade?.lastEvent, status: this.arcade?.status, score: this.arcade?.score,
        multiplier: this.arcade?.multiplier, peak: this.arcade?.bestMultiplier,
        streak: this.arcade?.bestStreak, chains: this.arcade?.chains, structures: this.arcade?.structures,
        escrow: this.escrow, payout: this.settlement?.payout, death: this.death,
        exhibit: this.town.exhibit?.kind, discovered: this.town.exhibit?.discovered,
        target: this.renderer.landmarkTarget, buildings: this.town.buildings, dozer: this.dozer,
      }), frames => {
        for (let i = 0; i < frames && this.mode === 'play'; i++) this.step(SIM_DT);
      });
    }
    if (this.diagnostics) {
      const { mountMeter } = await import("../debug/fieldMeter");
      this.meter = mountMeter(this.app,this.renderer,()=>({
        town:this.town, dropped:this.droppedSimSec,
        map:this.rules.terrainStudy ?? (this.rules.regionId
          ? this.rules.regionId + " / " + this.rules.countyIndex : this.rules.level ?? this.rules.district),
        traffic:this.rules.traffic ?? "default",
      }));
    }
    this.bindDevice();
    startRuntimeTicker(this.app, (dt) => this.frame(dt), () => this.town?.works?.capture(this.app.canvas));
  }

  snapshot(): GameSnapshot {
    return {
      cash: this.cash,
      timeLeft: this.timeLeft,
      elapsed: this.elapsed,
      mode: this.mode,
      session: this.rules.kind,
      district: this.rules.district,
      seed: this.rules.seed,
      dozer: { x: this.dozer.x, y: this.dozer.y, heading: this.dozer.heading },
      rubble: this.town.rubble.length,
      marks: this.town.marks.length,
      roadCar: this.town.roadCar
        ? { x: this.town.roadCar.x, y: this.town.roadCar.y }
        : null,
      buildings: this.town.buildings.map((b) => {
        const states: Record<string, number> = {};
        for (const c of b.cells) states[c.state] = (states[c.state] ?? 0) + 1;
        return { name: b.name, states, ...(b.monument ? { monument: b.monument.phase } : {}) };
      }),
    };
  }

  setSession(kind: SessionKind): void {
    delete this.rules.battle;
    delete this.rules.raid;
    delete this.rules.jointExercise;
    delete this.rules.practice;
    delete this.rules.cloud;
    if (kind !== "sandbox") delete this.rules.terrainStudy;
    this.settleOpenRun("bailout");
    this.rules.home = false;
    this.rules.testMap = undefined;
    this.rules.towerTest = false;
    this.rules.job = false;
    this.rules.demo = undefined;
    this.rules.kind = kind;
    this.rules.district = playableDistrict(kind, this.rules.district);
    this.rules.level ??= "county";
    this.rules.ranchFocus = false;
    this.campaign = kind === 'challenge' ? startCampaign(this.rules.seed) : null;
    if (this.campaign && this.rules.level) {
      this.campaign.levelIndex = CAMPAIGN_LEVELS.findIndex((level) => level.id === this.rules.level);
    }
    if (this.campaign) {
      if (this.rules.seasonExplicit) this.campaign.season = this.rules.season;
      if (this.rules.biomeId) this.campaign.biomeId = this.rules.biomeId;
      this.rules.season = this.campaign.season;
      this.rules.biomeId = this.campaign.biomeId;
      this.carryCounty(this.campaign);
    }
    this.reset("same");
    this.syncSessionUrl();
  }

  /**
   * A Debug → Mode switch keeps an overworld county a county: the new campaign takes its identity,
   * current weather and map roll, and plays the county's own seed (Sandbox's New Layout may have
   * rerolled it), so a win records the county being played and Next Level stays in the region.
   */
  private carryCounty(campaign: CampaignRun): void {
    const { regionId, countyIndex } = this.rules;
    const county = regionId && countyIndex ? this.overworld?.countyAt(regionId, countyIndex, this.rules.destinationId) : undefined;
    if (!regionId || !countyIndex || !county) return;
    const weather = this.rules.weather ?? this.town.weather.condition;
    const mapSeed = this.rules.mapSeed ?? county.seed;
    Object.assign(this.rules, { seed: county.seed, weather, mapSeed });
    campaign.levelIndex = CAMPAIGN_LEVELS.findIndex(level => level.id === county.level.id);
    campaign.levelSeed = county.seed;
    campaign.county = { regionId, index: countyIndex, destinationId: county.destinationId, weather, mapSeed };
  }

  setDistrict(district: DistrictId): void {
    delete this.rules.battle;
    delete this.rules.raid;
    delete this.rules.jointExercise;
    delete this.rules.practice;
    delete this.rules.terrainStudy;
    delete this.rules.cloud;
    this.rules.testMap = undefined;
    this.rules.towerTest = false;
    this.rules.job = false;
    this.rules.demo = undefined;
    this.rules.district = playableDistrict(this.rules.kind, district);
    this.rules.ranchFocus = false;
    this.rules.seed = DEFAULT_DISTRICT_SEEDS[this.rules.district];
    this.reset("same");
    this.syncSessionUrl();
  }

  reset(kind: "same" | "new" = "same", replay = false): void {
    this.consentFrame = undefined;
    this.reports?.finish();
    const setupStart = performance.now();
    this.homeBase?.flushRenewal();
    this.meter?.stopOnReset();
    this.settleOpenRun("bailout");
    this.stopPlaythrough();
    setAnalyticsTestSession(!!this.labParams || this.diagnostics || !!this.rules.testMap || !!this.rules.towerTest || this.perf.enabled);
    this.analytics.reset(this.elapsed > 0);
    this.towerOverview = true;
    if(!this.rules.testMap && this.debugYard) {
      this.hud.closeDebug();
      this.debugYard=false;
      this.noHud=false;
      Object.assign(this.renderer.debug,defaultDebugView());
      this.syncDebug();
      this.unranked=shouldInstallDebugBridge(location.search,false);
    }
    if(this.rules.testMap)this.debugYard=true;
    const keepSetup = !!this.rules.testMap || !!this.rules.cloud;
    const frameKey = this.yardFocus?.key;
    const followKey = this.followRoadCamera ? this.town?.roadCar?.yardOwner : undefined;
    this.releaseControls();
    this.followRoadCamera = true;
    this.restoreCollapseView();
    this.followZoom = 1.15;
    this.resolveResetSetup(kind, keepSetup);
    this.replayRun = replay;
    const ranch = this.rebuildTown();
    this.hud.preserveBinderScroll(() => this.yardPanel?.reset());
    this.yardFocus = this.town.yard?.bays.find(b => b.key === frameKey);
    const followed = this.town.yard?.bays.find(b => b.key === followKey)?.vehicle;
    this.town.roadCar = followed ?? null;
    this.followRoadCamera = !!followed;
    // Direct asset links and binder selections share the same roof-aware framing.
    if (this.rules.testMap?.kind === "asset" && !this.yardFocus && !followed) this.yardFocus = this.town.yard?.bays[0];
    this.shake.reset();
    this.renderer.bowlingStrikes.clear();
    this.renderer.cashPopups.clear();
    this.renderer.invalidate(this.app.renderer.limits?.maxBatchableTextures);
    this.birds = [];
    this.resetRun(ranch, replay);
    this.refreshGeography?.();
    // Build the same contact indices used by the first drive before the
    // player gains control. No inputs, time or random numbers are consumed.
    this.renderer.strictOverview?.prepareTown(this.town, this.particles, this.renderer.preset, this.app.renderer);
    this.response?.prepareWorld(this.town, this.dozer, this.renderer.preset, this.app.renderer, this.rules.mapSeed);
    this.reports?.reset(performance.now() - setupStart);
    this.perf.reset();
    const spawn = cameraFocus(this.dozer.x, this.dozer.y, (this.dozer.elev ?? this.ground(this.dozer.x, this.dozer.y)) + .4, this.renderer.zoom);
    this.renderer.camX = spawn.x;
    this.renderer.camY = spawn.y;
    if (kind === 'new') this.syncSessionUrl();
  }

  /** A new layout reseeds a free map, or retries the campaign level; a campaign fixes seed, season and biome. */
  private resolveResetSetup(kind: "same" | "new", keepSetup: boolean): void {
    if (!showCampaignHud(this.rules, this.campaign)) this.campaign = null;
    if (kind === "new" && !keepSetup && !this.campaign) {
      this.rules.seed = nextSeed(this.rules.seed);
      if (this.rules.seasonSelection === "random") this.rules.season = resolveSeason(this.rules.seed);
    }
    if (this.campaign && kind === "new") this.campaign = retryCampaignLevel(this.campaign);
    if (this.campaign) {
      this.rules.seed = this.campaign.levelSeed;
      this.rules.season = this.campaign.season;
      this.rules.biomeId = this.campaign.biomeId;
      const county = this.campaign.county;
      if (county) {
        this.rules.regionId = county.regionId;
        this.rules.countyIndex = county.index;
        this.rules.destinationId = county.destinationId;
        this.rules.weather = county.weather;
        this.rules.level = currentLevel(this.campaign).id;
      }
    }
    this.followCountyEnvironment();
  }

  /**
   * A county plays its own biome and climate zone, so a run that moves county moves both.
   * Rebuilding the same county on the same rules keeps what is there, so a link's explicit
   * `biome=` / `climate=` and a replay's recorded environment survive every restart.
   */
  private followCountyEnvironment(): void {
    const { regionId, countyIndex } = this.rules;
    const region = regionId && countyIndex ? this.overworld?.regionById(regionId) : undefined;
    if (!region || !countyIndex) return;
    if (this.environmentSettled()) return;
    Object.assign(this.rules, this.overworld!.countyEnvironment(region, countyIndex, this.rules.destinationId));
    if (this.campaign) this.campaign.biomeId = this.rules.biomeId!;
    this.settleCountyEnvironment();
  }

  /** Record that these rules already carry their county's environment (defaults or overrides). */
  private settleCountyEnvironment(): void {
    const { regionId, countyIndex } = this.rules;
    this.countyEnvironmentFor = { rules: this.rules, county: `${regionId}#${countyIndex}#${this.rules.destinationId}` };
  }

  private environmentSettled(): boolean {
    const settled = this.countyEnvironmentFor;
    return !!settled && settled.rules === this.rules && settled.county === `${this.rules.regionId}#${this.rules.countyIndex}#${this.rules.destinationId}`;
  }

  /** Generate the town for the current rules and place the dozer; returns the focused ranch, if any. */
  private rebuildTown(): Town["buildings"][number] | undefined {
    const level = generationLevel(this.rules, this.campaign);
    const name = this.rules.terrainStudy;
    const study = name && this.rules.kind === "sandbox" && level && this.studies && Object.hasOwn(this.studies.studies, name)
      ? this.studies.studies[name] : undefined;
    if (study) {
      this.rules.biomeId = study.biomeId;
      this.rules.climateId = study.climateId;
    }
    const homeBase = this.homeBase;
    if (this.rules.home && !homeBase) throw new Error("Home Yard built before its chunk loaded");
    if (this.rules.home) this.rules.homeYard ??= this.replayRun
      ? {yardTier:0,countiesCleared:0,lifetimeEarned:0}
      : this.liveHomeOptions();
    this.placement = level && !this.rules.home ? (study ? this.studies!.terrainPlacement(study) : this.regionalPlacement()) : undefined;
    // This touches shared simulation counters. Always reset them with createTown immediately afterwards.
    if (!this.impactsPrepared && this.response) {
      this.impactsPrepared = true;
      try {
        this.response.prepareImpacts(this.app.renderer, !!this.overworld);
        this.lightCounterOnArrival = true;
      } catch (error) {
        console.warn("Starting town without impact preparation", error);
      }
    }
    const base = this.rules.raid && this.response?.operation(this.rules.raid);
    this.town = base ? createTown({ seed:this.rules.seed, populate:t => this.response!.buildPost(t,base) })
      : this.rules.job === 'public-works' ? createTown({ seed: this.rules.seed, populate: this.response!.populatePublicWorks })
      : this.rules.home && homeBase ? createTown({ seed: this.rules.seed, populate: town => homeBase.populateHomeYard(town, this.homeOptions()) }) : createTown({
      towerTest: this.rules.towerTest,
      district: this.rules.district,
      seed: this.rules.seed,
      showcase: !!this.rules.demo,
      testMap: this.rules.testMap,
      topology: this.rules.topology,
      campaign: level && regionalLevel(level, this.placement),
      season: this.rules.season,
      biome: biomeById(this.rules.biomeId),
      climate: climateById(this.rules.climateId),
      weatherDetail: this.rules.weatherDetail,
      weather: this.rules.weather,
      regional: this.placement,
      deferConfluence: true,
      study: this.rules.kind === "sandbox" ? propertyStudy(window.location.search) : undefined,
    });
    if (base) this.town.campaignLevel='governors-mansion';
    const site = this.campaign?.county?.destinationId;
    const params = this.labParams;
    if (!site) this.contract = 'standard';
    else if (!this.replayRun && !params?.has('contract')) {
      this.contract = this.rules.kind === 'challenge' && cityContract(this.rules.contract, site)
        ? this.rules.contract : mapJob(site);
    }
    if (site && params && !this.replayRun && !this.arcade && Object.hasOwn(JOB_NAMES, params.get('contract') ?? '')) {
      // Validate lab links before refitting any lot. An unsupported preset must
      // leave Standard geometry, spawn and landmarks untouched.
      const preview = new ArcadeRun(this.town, 'standard', site);
      const requested = params.get('contract') as JobKind;
      this.contract = preview.available.includes(requested) ? requested : 'standard';
    }
    if (site === 'gn-6172763' && this.contract === 'shutdown') {
      this.town.spawnX = 192;
      this.town.spawnY = 99;
      this.town.spawnHeading = -Math.PI / 2;
    } else if (site === 'gn-6172763' && this.contract === 'water') {
      this.town.spawnX = 131;
      this.town.spawnY = 62;
      this.town.spawnHeading = 0;
    } else if (site === 'gn-6172763' && this.contract === 'deposit') {
      this.town.spawnX = 66;
      this.town.spawnY = 26;
      this.town.spawnHeading = -Math.PI / 2;
    } else if (site && this.contract !== 'standard' && !cityContract(this.contract, site)) {
      this.overworld?.installExhibit(this.town, site, this.contract);
      if (!this.town.exhibit && !params?.has('contract') && !this.replayRun) this.contract = 'standard';
    }
    if (this.rules.cloud) this.followZoom = this.renderer.zoom = Math.min(.76, Math.max(.56, this.app.renderer.height / 1170));
    if (study) {
      this.studies!.fitStudy(this.town, study);
      this.followZoom = this.renderer.zoom = .88;
    }
    if (!this.rules.job && !this.rules.demo && !this.rules.towerTest && !this.rules.testMap && !study && !base) {
      this.response?.planConfluence(this.town);
    }
    const ranch = this.rules.demo || this.rules.ranchFocus
      ? this.town.buildings.find((b) => b.archetypeId === (this.rules.demo ?? "ranch"))
      : undefined;
    this.dozer = ranch
      ? createDozer(
          ranch.x + ranch.w * ranch.cellSize * 0.5,
          ranch.y + ranch.d * ranch.cellSize + 3.5,
          -Math.PI / 2,
        )
      : createDozer(this.town.spawnX, this.town.spawnY, this.town.spawnHeading);
    if (this.town.network.grade) this.dozer.elev = this.ground(this.dozer.x, this.dozer.y);
    this.finishEffects?.();
    this.finishEffects = undefined;
    this.app.renderer.background.color = backdropColor(this.town);
    this.particles.reseed(this.rules.seed ^ 0x51f00d);
    this.particles.ownerAt = this.town.debrisOwnerAt;
    this.attachTraffic();
    return ranch;
  }

  /**
   * Regional flavor for an overworld county; legacy level links have none. A county town must
   * never be built without it: the bias and signature tags change the layout, so skipping them
   * would quietly build a different town (and drift any replay). Every path that sets county
   * rules loads the overworld first.
   */
  /** The built town's regional placement, and the level as that county plays it (regional landmark included). */
  private placement: RegionalPlacement | undefined;
  private countyLevel: CampaignLevelDef | undefined;

  private levelOf(campaign: CampaignRun): CampaignLevelDef {
    const base = currentLevel(campaign), landmark = this.placement?.landmark;
    if (this.placement?.cityPlan || this.placement?.estate) return regionalLevel(base, this.placement);
    if (!landmark) return base;
    if (this.countyLevel?.id !== base.id || this.countyLevel.landmark !== landmark) this.countyLevel = regionalLevel(base, this.placement);
    return this.countyLevel;
  }

  private regionalPlacement(): RegionalPlacement | undefined {
    if (this.rules.cloud) return this.cloud!.placement;
    if (!this.rules.regionId || !this.rules.countyIndex) return undefined;
    if (!this.overworld) throw new Error(`County ${this.rules.regionId}#${this.rules.countyIndex} built before the overworld loaded`);
    return this.overworld.placementForRules(this.rules);
  }

  private async ensureOverworld(): Promise<OverworldModule> {
    this.overworld ??= await loadOverworld();
    this.countyProgress ??= this.overworld.sharedCountyProgress();
    return this.overworld;
  }

  /**
   * County N always runs level N, so a level jump in an overworld run moves to that level's county
   * in the same region: its index, seed and rolled weather. Progress, Next Level and the pause map
   * then follow the county actually being played. Legacy level runs have no county to move.
   */
  private retargetCounty(id: CampaignLevelId): void {
    const regionId = this.rules.regionId;
    const overworld = this.overworld;
    if (!regionId || !overworld) return;
    const index = CAMPAIGN_LEVELS.findIndex(level => level.id === id) + 1;
    const county = overworld.countyAt(regionId, index, index === this.rules.countyIndex ? this.rules.destinationId : undefined);
    if (!county) return;
    const mapSeed = this.campaign?.county?.mapSeed ?? this.rules.mapSeed ?? this.rules.seed;
    const weather = overworld.countyWeather(mapSeed, this.rules.season, regionId, index, county.destinationId);
    Object.assign(this.rules, { countyIndex: index, destinationId: county.destinationId, seed: county.seed, weather, mapSeed });
    if (!this.campaign) return;
    this.campaign.levelSeed = county.seed;
    this.campaign.county = { regionId, index, destinationId: county.destinationId, weather, mapSeed };
  }

  private async enterCloud(effects: SessionRules["weatherDetail"]): Promise<void> {
    if (this.mode !== 'title') return;
    const [cloud] = await Promise.all([import("../world/cloud/campus"), this.ensureResponse()]);
    this.cloud = cloud;
    this.settleOpenRun("bailout");
    this.campaign = null;
    this.rules = cloud.rules(effects);
    this.reset();
    this.syncSessionUrl();
  }

  /** Start the county the map's detail card deployed, in Sandbox or as a Time Challenge run. */
  private async deployCounty(deploy: CountyDeployment): Promise<void> {
    const world = await this.ensureOverworld();
    const { countyAt, countyEnvironment, regionById } = world;
    const site = world.destinationFor(deploy.regionId, deploy.countyIndex, deploy.destinationId);
    // Only procedural farmsteads exclude every high-rise and estate archetype.
    const farm = site?.index === 1 && !site.planId;
    await Promise.all([world.prepareCountyArt(deploy.regionId, deploy.destinationId), this.ensureResponse(farm)]);
    const county = countyAt(deploy.regionId, deploy.countyIndex, deploy.destinationId);
    const region = regionById(deploy.regionId);
    if (!county || !region || !this.countyProgress!.isUnlocked(deploy.kind, region.id, county.index, county.destinationId)) return;
    this.settleOpenRun("bailout");
    this.contract = mapJob(county.destinationId);
    if (deploy.daylight) this.renderer.preset = deploy.daylight;
    this.rules = gameSetupRules(deploy.kind, "d10", this.rules.seed, county.level.id);
    Object.assign(this.rules, {
      contract: deploy.contract, seed: county.seed, season: deploy.season, seasonSelection: deploy.season, seasonExplicit: true,
      traffic: deploy.kind === "sandbox" ? deploy.traffic : undefined,
      legends: deploy.kind === "sandbox" ? deploy.legends : undefined,
      weatherDetail: deploy.effects, weather: deploy.weather, mapSeed: deploy.mapSeed,
      regionId: region.id, countyIndex: county.index, destinationId: county.destinationId, ...countyEnvironment(region, county.index, county.destinationId),
    });
    this.campaign = null;
    if (deploy.kind === "challenge") {
      const run = startCampaign(county.seed);
      run.levelIndex = county.level.index - 1;
      run.season = deploy.season;
      run.biomeId = this.rules.biomeId!;
      run.county = { regionId: region.id, index: county.index, destinationId: county.destinationId, weather: deploy.weather, mapSeed: deploy.mapSeed };
      this.campaign = run;
    }
    this.reset("same");
    this.syncSessionUrl();
  }

  /** Next Level on an overworld run: the next open county in the region. */
  private advanceCounty(campaign: CampaignRun): CampaignRun {
    const county = campaign.county;
    const overworld = this.overworld;
    if (!county || !overworld || !this.countyProgress) return advanceCampaignLevel(campaign, nextSeed(campaign.levelSeed));
    const nextIndex = this.countyProgress.nextChallengeCounty(county.regionId, county.index);
    const next = nextIndex ? overworld.countyAt(county.regionId, nextIndex) : undefined;
    if (!next) return advanceCampaignLevel(campaign, nextSeed(campaign.levelSeed));
    const weather = overworld.countyWeather(county.mapSeed, campaign.season, county.regionId, next.index);
    return advanceCampaignLevel(campaign, next.seed, { levelIndex: next.level.index - 1, county: { ...county, index: next.index, destinationId: next.destinationId, weather } });
  }

/**
   * Through traffic on real maps, and on campaign maps the county's authority response. Both
   * modes field the same response; only Time Challenge runs the Guard relief clock at the capitol.
   */
  private attachTraffic(): void {
    if (this.rules.testMap || this.rules.towerTest || this.rules.demo || this.rules.job || this.rules.home) return;
    const traffic = trafficConfigFor(this.town);
    if (this.placement?.trafficScale) traffic.civilians = Math.round(traffic.civilians * this.placement.trafficScale);
    traffic.civilians = trafficDemand(traffic.civilians, this.rules.kind, this.rules.traffic);
    if (this.rules.raid) traffic.civilians = 0;
    if (this.rules.kind === "sandbox" && this.rules.traffic === "maximum") traffic.maximumOccupancy = true;
    if (this.rules.kind === "sandbox" && this.rules.legends && traffic.civilians) traffic.legends = true;
    // Local streets still host walkers and patrols on a closed road network.
    this.town.traffic = createTraffic(this.town, traffic, this.town.network.segments.length > 0);
    const level = CAMPAIGN_LEVELS.find(entry => entry.id === this.town.campaignLevel);
    if (!level) return;
    const profile = authorityProfile(level.index, { metro: !!this.town.cityDecor && level.id === "city-downtown", challenge: this.rules.kind === "challenge" });
    this.town.authority = createAuthority(this.town, profile);
  }

  /** Dispatch's radio traffic becomes the advisory line and a squelch. */
  private consumeAuthorityCues(): void {
    const authority = this.town.authority;
    if (!authority) return;
    for (const cue of authority.cues.splice(0)) {
      this.fieldNotice = authorityNotice(cue, authority.profile);
      this.fieldNoticeUntil = AUTHORITY_NOTICE_SECONDS;
      this.audio.radio(cue === "offline" || cue === "spotter-down" || cue === "relief-beaten" || cue === "line-breach" || cue === "mountie-beaten" ? "clear" : cue === "wave" || cue === "roadblock" ? "dispatch" : "alert", cue);
    }
  }

  /** Cash, clock, job and landmark for a fresh run. */
  private resetRun(ranch: Town["buildings"][number] | undefined, replay: boolean): void {
    const campaign = this.campaign;
    this.cash = campaign?.spendable ?? 0;
    this.resubmission = new Resubmission();
    this.hud.permitLogo.reset();
    this.hud.resetCash();
    this.chimeAt = 0;
    this.hud.report = undefined;
    const site = campaign?.county?.destinationId;
    const params = this.labParams;
    this.arcade = this.rules.home || this.rules.testMap || this.rules.job ? undefined :
      new ArcadeRun(this.town, this.contract, site, Math.min(20, Math.max(2, Number(params?.get('window')) || 7)));
    this.contract = this.arcade?.job ?? 'standard';
    this.timeLeft = campaign ? this.arcade?.timeLimit(this.levelOf(campaign).timeLimit) ?? this.levelOf(campaign).timeLimit : MATCH_SECONDS;
    if (!replay) this.finaleSeconds = site && campaign?.county?.regionId === 'US-IL' ? this.overworld?.finaleBonus('US-IL') ?? 0 : 0;
    if (this.contract === 'finale') this.timeLeft += this.finaleSeconds;
    this.elapsed = 0;
    this.hint = 1;
    this.campus?.stop();
    this.campus = this.rules.cloud ? this.cloud!.dispatch(this.town) : undefined;
    this.nextEnclave = (this.town.estateApproach?.villages.length ?? 0) - 1;
    this.fieldNotice = this.campus?.next() ?? "";
    this.fieldNoticeUntil = this.fieldNotice ? 6 : 0;
    if (campaign) campaign.briefing = false;
    this.mode = "play";
    this.death = null;
    this.job = this.town.works ?? (this.rules.job && ranch ? new DemolitionJob(ranch) : undefined);
    this.town.works?.bind(lane => this.pickApproach(lane), () => this.reset("same"));
    this.renderer.jobTarget = this.job?.target;
    this.chicagoSigns?.remove();
    // City campaigns and their shared radio load with the county map.
    const cities = this.overworld;
    const city = campaign && !this.rules.battle && this.rules.siege !== true && this.rules.kind === 'challenge' && (this.contract === 'standard' || cityContract(this.contract))
      ? this.placement?.cityPlan?.id : undefined;
    this.chicago = cities && city === 'chicago' ? new cities.ChicagoMission(this.town.buildings) : undefined;
    this.projects = cities?.projectsForCity(city, this.town, this.contract);
    const radio = this.projects ?? this.chicago;
    this.chicagoSigns = cities && radio ? new cities.ChicagoSigns(this.hud.root, radio) : undefined;
    this.objectives = campaign && this.arcade && this.response
      ? new this.response.MapObjectives(this.town, this.arcade, this.levelOf(campaign), this.placement?.cityPlan?.id, this.chicago, this.projects, this.rules.siege === true || !!this.rules.raid || !!this.rules.battle)
      : undefined;
    this.worksDesk?.destroy();
    this.worksDesk = undefined;
    if ((!replay || this.recordedWorks) && this.town.authority && this.arcade && this.response && !this.rules.cloud && !this.rules.terrainStudy) {
      const county = campaign?.county;
      const place = county && this.overworld?.countyAt(county.regionId, county.index, county.destinationId);
      const tier = this.town.authority.profile.county;
      const base = this.rules.raid && this.response.operation(this.rules.raid);
      if(base && this.objectives) this.response.raidObjectives(this.town,this.objectives,base);
      const works = new this.response.CountyWorks(this.town, tier, this.objectives,
        replay && !this.recordedDetail ? undefined : base?.region ?? county?.regionId ?? this.rules.regionId ?? '',
        !replay || this.recordedWildlife);
      works.trackedArmor = !replay || this.recordedTracks;
      // Both commissions follow the driver. Old recordings get exactly their original roster.
      const exercise = !!this.rules.practice;
      const full = exercise && (this.rules.jointExercise || (!base && !this.rules.battle));
      const rank = replay ? this.recordedRank : full ? 5 : exercise ?
        (base && base.id<=4 ? base.id : this.rules.battle ? 5 : 0) : this.countyProgress?.clearance ?? 0;
      const canada = replay ? this.recordedCanada : full ? 5 : exercise ?
        (base && base.id>4 ? base.id-4 : 0) : this.countyProgress?.canadaRank ?? 0;
      if (!this.rules.siege && (rank || canada))
        works.command = new this.response.Command(works,this.objectives,rank,base,exercise,canada);
      if (this.objectives && (!replay || this.recordedSiege) &&
          (tier === 7 || county?.index === 7 || isNationalCapital(county?.regionId, site))) {
        const allied = site === OTTAWA_ID && this.rules.siege !== true &&
          (replay ? this.recordedAlly : !!this.countyProgress?.isCleared('US-DC',6));
        const siege = works.mobilize(this.objectives, base?.region ?? county?.regionId ?? '', site, this.rules.siege ?? false, this.timeLeft, allied);
        this.timeLeft = siege.limit;
      }
      this.worksDesk = new this.response.WorksDesk(this.hudRoot, works, this.dozer,
        base?.name ?? place?.shortName ?? CAMPAIGN_LEVELS[tier-1].name, () => this.releaseControls(), () => this.hookRecovery(), order => {
          if (this.playthrough.replaying || this.mode !== 'play' || this.rampage || !works.order(order)) return false;
          this.playthrough.noteAction({kind:'dispatch', order});
          this.renderer.showNhood = this.followRoadCamera = false;
          return true;
        }, aim => {
          if (this.playthrough.replaying || this.mode !== 'play' || this.rampage || !works.wildlife?.launch(aim)) return false;
          this.playthrough.noteAction({kind:'flare', aim});
          this.renderer.showNhood = this.followRoadCamera = false;
          return true;
        }, (beacon,mark) => {
          if (this.playthrough.replaying || this.mode !== 'play' || this.rampage || !works.siege?.redirect(beacon,mark)) return false;
          this.playthrough.noteAction({kind:'divert', beacon,...(mark&&{mark})});
          this.renderer.showNhood = this.followRoadCamera = false;
          return true;
        }, order => {
          if(this.playthrough.replaying || this.mode !== 'play' || this.rampage || !works.command?.issue(order)) return false;
          this.playthrough.noteAction({kind:'command',order});
          this.renderer.showNhood = this.followRoadCamera = false;
          return true;
        },()=>({canvas:this.app.canvas as HTMLCanvasElement,zoom:this.renderer.zoom,left:this.renderer.root.x,top:this.renderer.root.y,
          width:this.app.renderer.width,height:this.app.renderer.height,ground:(x,y)=>this.ground(x,y)}));
    }
    this.renderer.noticeTarget = undefined;
    this.renderer.landmarkTarget = this.objectives?.next?.target;
    this.renderer.commandHq = this.town.authority?.hq ?? undefined;
    this.renderer.spotter = undefined;
    this.acc = 0;
    this.grindAud = 0;
    this.droppedSimSec = 0;
    this.loadout = this.pendingLoadout ?? this.career.loadout();
    this.pendingLoadout = undefined;
    this.encore = this.rampage = undefined;
    this.cashHold = 0;
    this.survival = this.town.authority && this.response ? new this.response.Survival(this.town.seed, this.dozer, this.loadout.survival) : undefined;
    this.applyLoadout();
    this.combo.reset();
    this.cashCarry = 0;
    this.escrow = 0;
    this.runCells = 0;
    this.runCruisers = 0;
    this.risk = this.rules.weather && showCampaignHud(this.rules, campaign) ? weatherRisk(this.town.season, this.rules.weather, this.town.climate) : null;
    this.settled = false;
    if (!this.rules.home) this.settlement = null;
    this.replayRun = replay;
    this.runEligible = !this.rules.practice && (!this.rules.raid || (!!this.countyProgress?.canRaid(this.rules.raid) && !this.unranked)) && !this.rules.siege && !this.rules.home && !this.rules.testMap && !this.rules.job && !this.rules.towerTest && !this.rules.demo;
    this.abilityQueue = [];
    this.tapBlade=false;
    this.bladeFlash = 0;
    this.homeYard?.reset();
    const county = campaign?.county;
    if (this.rules.battle) {
      this.runEligible = this.runEligible && !!this.countyProgress?.clearance && !this.unranked && county?.destinationId === OTTAWA_ID;
    } else if (county && !this.countyProgress?.isUnlocked('challenge', county.regionId, county.index, county.destinationId)) this.runEligible = false;
    const { regionId, countyIndex, destinationId } = this.rules;
    if (!this.rules.battle && regionId && countyIndex && this.runPays()) this.overworld?.recordVisit(regionId, countyIndex, destinationId);
    this.renderer.airlift?.discard();
    this.renderer.airlift = this.survival && this.response && this.runPays()
      ? new this.response.Airlift(this.town, this.dozer) : undefined;
    this.runCountyCleared = !!county && !!this.countyProgress?.isCleared(county.regionId, county.index, county.destinationId);
    this.divine = this.renderer.divine = undefined;
    if (!this.rules.battle && !this.rules.raid && this.response && this.arcade && (replay ? this.recordedDivine : this.runEligible)) {
      const destination = regionId && countyIndex ? this.overworld?.destinationFor(regionId, countyIndex, destinationId) : undefined;
      const origin = destination ? destination.name + ', ' + destination.regionId.slice(3) : '';
      const required = this.objectives?.required.flatMap(t => t.target ? [t.target] : []) ?? [];
      const sandbox = !campaign;
      const save = replay ? this.recordedDivine : sandbox ? undefined : this.career.profile.retribution;
      const run = new this.response.Retribution(save, this.town, origin, sandbox, required,
        replay || sandbox ? undefined : state => this.career.update(profile => { profile.retribution = state; }));
      this.divine = this.renderer.divine = run;
      this.divineHud ??= new this.response.DivineHud(this.hudRoot);
      this.arcade.onDown = b => run.down(b);
    }
    this.recordedDivine = undefined;
  }

  /** Put this run's career stats and attachments on the machine. */
  private applyLoadout(): void {
    const loadout = this.loadout;
    this.dozer.bladeWidthMul = loadout.bladeWidthMul;
    this.dozer.resistanceCut = loadout.resistanceCut;
    const armed = !!(loadout.blade || loadout.aux);
    this.rig = armed && this.kit ? this.kit.createRig(loadout) : null;
    // A first attachment bought in the shop loads its chunk; the rig fits on as soon as it lands.
    if (armed && !this.kit) void this.ensureKit().then(kit => { if (this.loadout === loadout) this.rig = kit.createRig(loadout); });
    this.syncLook();
  }

  /** A plain title visit has no playable county. Load before dispatch or a direct link,
   * so the response always starts on the first fixed tick, including in replays. */
  private finishEffects?: () => void;
  private urbanDeferred = false;
  private async ensureUrbanArt() {
    await import('../render/installUrban');
    this.urbanDeferred = false;
  }
  private async ensureResponse(farm = false) {
    if (farm && !this.response) this.urbanDeferred = true;
    const [kit, , strict] = await Promise.all([
      this.response ?? import('./responseKit'), farm ? undefined : this.ensureUrbanArt(),
      this.particles.preserve ? import('../render/strictOverview') : undefined,
    ]);
    this.renderer.strictOverview = strict;
    this.response = kit;
    this.reports ??= this.response.createReports(this.app, this.renderer, this.hud, this.deviceEvents.signal,
      () => this.rules, () => this.town, () => this.overworld);
    this.finishEffects ??= this.response.prepareEffects(this.app.renderer);
    this.renderer.response = this.response;
    this.hud.installResponse(this.response);
  }

  private async ensureKit(): Promise<AttachmentKit> {
    this.kit ??= await import("./attachmentKit");
    return this.kit;
  }

  private syncLook(): void {
    const aux = this.rig?.aux;
    const tether = aux?.tether;
    const readout = this.rig && this.kit?.rigReadout(this.rig);
    const health = this.survival ? this.survival.engine / this.survival.maxEngine : 1;
    this.dozer.look = {
      upgrades: this.loadout.upgrades,
      engineDamage: health <= .10 ? 4 : health <= .25 ? 3 : health <= .5 ? 2 : health <= .75 ? 1 : health < 1 ? .5 : 0,
      bladePucks: readout?.blade && (this.rig?.blade?.state === 'armed'
        ? Math.ceil(5 * readout.blade.fill) : Math.floor(5 * readout.blade.fill)),
      reload: aux && aux.cooldown > 0 && !tether ? Math.floor(5 * (readout?.aux?.fill ?? 0)) : undefined,
      plates: this.survival && Math.ceil(4 * this.survival.armor / this.survival.maxArmor),
      dentedPlate: this.survival && (4 * this.survival.armor) % this.survival.maxArmor !== 0,
      reinforced: (this.loadout.survival?.armor ?? 0) >= 5,
      paint: playerPaint(this.loadout.livery),
      livery: this.loadout.livery,
      outfit: this.loadout.outfit,
      wear: this.rules.home ? this.career.profile.wearLevel : Math.min(1, this.runCells / 600),
      blade: this.rig?.blade?.state,
      aux: aux?.id,
      auxActive: !!aux && (aux.burn > 0 || aux.deployed || !!tether),
      cable: tether ? { x: tether.x, y: tether.y, z: tether.z } : undefined,
      flicker: Math.floor(this.elapsed * 12) % 2 === 0,
    };
  }

  /** A run pays into the career only when it is real play: not the yard, a test map, or a replay. */
  /**
   * Whether this run pays is fixed when it starts. Settlement can run after the next session's
   * rules are already in place (setSession, deployCounty, a replay), so it must never re-read them.
   */
  private runPays(): boolean {
    return this.runEligible && !this.replayRun;
  }

  /** The campaign record and wallet must quote the same final objective tick. */
  private quoteSettlement(outcome: SettlementOutcome): Settlement {
    const challenge = !!this.campaign && showCampaignHud(this.rules, this.campaign);
    const county = this.campaign?.county;
    return settleRun({
      mode: challenge ? "challenge" : "sandbox",
      outcome,
      escrow: this.escrow,
      timeRemaining: this.timeLeft,
      specialty: this.contract !== 'standard',
      fullClear: !!this.arcade?.properties.length && !this.arcade.remaining,
      replay: this.runCountyCleared,
      capitolFirstClear: outcome === "win" && !!county && county.index === CAPITOL_INDEX && county.destinationId !== OTTAWA_ID && !this.runCountyCleared,
      hazardPay: this.risk?.hazardPay,
      guardRelief: this.town.authority?.relief === "beaten",
    });
  }

  /** Settle escrow into the wallet once per run, whichever way the run ends. */
  private settleOpenRun(outcome: SettlementOutcome): void {
    if (this.divine && (!this.settled || this.rampage)) this.arcade?.flushDamage();
    if (this.rampage && !this.rampage.outcome) this.settleOvertime('cash');
    if (this.settled || !this.runPays()) return;
    if (outcome === 'bailout' && this.divine) this.divineHud?.leave(this.divine);
    this.settled = true;
    if (this.escrow <= 0 && outcome !== "win") return;
    const settlement = this.quoteSettlement(outcome);
    this.settlement = settlement;
    this.bankedUntil = performance.now() + 6000;
    const brands = this.town.buildings.filter(b => b.brandId && b.collapseBonusPaid).map(b => b.brandId!);
    this.career.bank(settlement.payout, this.runCells, Math.min(1, this.runCells / 600), this.runCruisers, brands,
      outcome === 'win' && this.divine?.run.won ? this.divine.run.snapshot() : undefined);
  }

  /** The yard's layout inputs: the snapshot taken on entry (and recorded with it), else the live career. */
  private homeOptions(): HomeYardLayoutInputs {
    return this.rules.homeYard ?? this.liveHomeOptions();
  }

  private liveHomeOptions(advance=false): HomeYardLayoutInputs {
    const profile = this.career.profile;
    return { ...this.homeBase?.arriveHome(this.labParams,advance), yardTier: profile.cosmetics.yardTier, countiesCleared: this.countyProgress?.totalCleared() ?? 0, lifetimeEarned: profile.lifetimeEarnedCash, brands: [...profile.brandTrophies] };
  }

  private async ensureHomeBase(): Promise<HomeBaseModule> {
    const [module] = await Promise.all([import("./homeBase"), this.ensureOverworld()]);
    this.homeBase = module;
    this.homeYard ??= new module.HomeYardController(this.homeHost());
    return module;
  }

  /** Title, results, or a bailout: bank what the run is owed and roll into the Home Yard. */
  private enteringHome = false;
  private async goHome(): Promise<void> {
    if (this.enteringHome) return;
    this.enteringHome = true;
    try {
      await this.enterYard();
    } finally {
      this.enteringHome = false;
    }
  }

  private async enterYard(): Promise<void> {
    this.releaseControls();
    this.settleOpenRun("bailout");
    await Promise.all([this.ensureHomeBase(), this.ensureResponse()]);
    this.campaign = null;
    this.rules = homeYardRules(this.rules.seed, this.liveHomeOptions(true));
    this.reset("same");
    this.syncSessionUrl();
  }

  private queueAbility(slot: "blade" | "aux" | "range" | "arm"): void {
    if (this.mode === "play" && !this.playthrough.replaying) this.abilityQueue.push(slot);
  }

  /** Ability presses and range resets land at the start of a fixed step, so a recording replays them exactly. */
  private useAbilities(): void {
    for (const slot of this.abilityQueue.splice(0)) {
      if (slot === "range") {
        if (!this.rules.home) continue;
        this.homeYard?.resetRange();
        this.playthrough.noteAction({ kind: "range-reset" });
        continue;
      }
      if(slot==='arm') {
        if(this.rig?.blade?.state==='ready'){
          this.applyAbility('blade',true);
          this.playthrough.noteAction({kind:'ability',slot:'blade',tap:true});
        }
        continue;
      }
      this.applyAbility(slot);
      this.playthrough.noteAction({ kind: "ability", slot });
    }
  }

  private applyAbility(slot: "blade" | "aux",tap=false): void {
    const { rig, kit } = this;
    if (!rig || !kit) return;
    if (slot === "blade") {
      kit.pressBladeAbility(rig,tap||this.dozer.bladeDown);
      if (tap && rig.blade?.state==='armed') this.tapBlade=true;
      return;
    }
    if (kit.pressAuxAbility(rig) === "harpoon-fire") kit.fireHarpoon(this.town, this.dozer, rig);
  }

  /** One-shot attachment cues become sound and HUD flashes. */
  private consumeRigCues(): void {
    for (const cue of this.rig?.cues.splice(0) ?? []) {
      if (cue === "blade-ready") this.audio.permitStamp();
      else if (cue === "blade-armed") this.audio.bladeThud(1.2);
      else if (cue === "blade-rejected") { this.bladeFlash = 0.8; this.audio.trackBind(0.7); }
      else if (cue === "aux-fired") this.audio.impact(0.9);
      else if (cue === "aux-rejected") this.audio.switchClick();
      else if (cue === "harpoon-hit") this.audio.clatter(1, "metal");
      else if (cue === "harpoon-snap") this.audio.breakMat(1);
    }
  }

  private wreckCount(police = false): number {
    let n = 0;
    for (const v of this.town.vehicles) if (!v.residential && v.status === "wreck" && (!police || v.traffic?.role === "police")) n++;
    return n;
  }

  private homeHost(): HomeHost {
    return {
      town: () => this.town,
      dozer: () => this.dozer,
      career: this.career,
      audio: this.audio,
      hudRoot: this.hudRoot,
      previewRenderer: this.app.renderer,
      particles: this.particles,
      options: () => this.homeOptions(),
      rebuild: renewal => {
        if (!this.rules.homeYard || this.replayRun) return;
        this.rules.homeYard.renewal=renewal;
        this.mode='play';
        this.reset('same');
      },
      // The shop and dispatch change the run outside recorded input: they end a recording, and a
      // replay never opens them.
      interactive: () => !this.replayRun && !this.playthrough.replaying,
      enterShop: () => {
        this.stopPlaythrough();
        this.dozer.vx = 0;
        this.dozer.vy = 0;
        this.releaseControls();
        this.mode = "shop";
      },
      leaveShop: (exit) => {
        if (exit) this.dozer = createDozer(exit.x, exit.y, exit.heading);
        this.loadout = this.career.loadout();
        this.applyLoadout();
        this.mode = "play";
        this.releaseControls();
        document.querySelector<HTMLCanvasElement>("#game-root canvas")?.focus();
      },
      dispatch: () => {
        this.stopPlaythrough();
        this.dozer.vx = 0;
        this.dozer.vy = 0;
        this.releaseControls();
        this.mode = "pause";
        this.hud.openDispatch();
      },
      sound: (kind) => {
        if (kind === "click") void this.audio.unlock().then(() => this.audio.switchClick());
        else if (kind === "rumble") this.audio.collapse(0.5);
        else void this.audio.unlock().then(() => this.audio.install(kind));
      },
      invalidate: () => this.renderer.invalidate(),
    };
  }

  private careerStripState(): CareerStripState | null {
    if ((this.encore && !this.encore.done) || (this.rampage && this.mode === 'results')) return null;
    if (this.campaign?.county && this.mode === "results") return null;
    if (this.mode === "title" || this.mode === "shop" || this.rules.testMap || this.rules.job || this.rules.towerTest) return null;
    const rig = this.rig && this.kit ? this.kit.rigReadout(this.rig) : {};
    const s = this.settlement;
    const banked = s && (this.mode === "results" || performance.now() < this.bankedUntil)
      ? { payout: s.payout, label: s.label, wallet: this.career.profile.walletBalance } : undefined;
    if (this.rules.home) return { home: { wallet: this.career.profile.walletBalance, hint: this.homeYard?.hint() ?? "" }, rig, banked, bladeFlash: this.bladeFlash > 0 };
    const window = this.loadout.comboWindow;
    return {
      arcade: this.mode === 'play' ? this.arcade : undefined,
      run: { scoreOnly: this.rules.kind === 'sandbox', escrow: this.rampage?.gross ?? this.escrow, multiplier: this.combo.multiplier(this.loadout.salvageMul) * (this.rampage?.rate ?? 1), comboCells: this.combo.cells, comboFill: window ? this.combo.timer / window : 0 },
      rig, banked: this.rampage ? undefined : banked, bladeFlash: this.bladeFlash > 0,
    };
  }

  setDemo(demo: DemoAsset): void {
    this.loadTestMap({ kind: 'asset', assetId: 'building:' + demo, variant: 0 });
  }

  loadTestMap(testMap: TestMapRequest): void {
    this.settleOpenRun("bailout");
    this.campaign = null;
    this.rules = rulesForTestMap(this.rules.seed, testMap);
    // The binder's climate preset dresses the test map: regional roofs, walls, rooftop kits, snow.
    const { climateId, season } = this.hud.binder;
    if (isClimateId(climateId)) Object.assign(this.rules, { climateId, season: isSeasonId(season) ? season : "summer" });
    this.reset('same');
    this.syncSessionUrl();
  }

  private syncSessionUrl(): void {
    if (this.labParams) return;
    if (this.rules.cloud) {
      // A bookmark or a refresh must lead back to the title, even after a county run.
      history.replaceState(null, "", location.pathname);
      return;
    }
    if (this.rules.home) {
      const params = new URLSearchParams({ home: "1" });
      carryDebugQuery(new URLSearchParams(location.search), params);
      history.replaceState(null, "", "?" + params);
      return;
    }
    // Replace the map link without a reload; reload reconstructs this map with fresh UI defaults.
    const params = this.rules.testMap ? new URLSearchParams(testMapSearch(this.rules.testMap, this.rules.seed))
      : new URLSearchParams(this.rules.job ? { job: this.rules.job === 'public-works' ? this.rules.job : 'brick', seed: String(this.rules.seed) }
        : this.rules.level
          ? { mode: this.rules.kind, level: this.rules.level, seed: String(this.rules.seed) }
          : { mode: this.rules.kind, district: this.rules.district, seed: String(this.rules.seed) });
    if (this.renderer.preset !== 'default') params.set('daylight', this.renderer.preset);
    if (this.rules.terrainStudy && this.rules.kind === "sandbox") params.set("terrain", this.rules.terrainStudy);
    if (this.rules.topology) params.set('topology', this.rules.topology);
    // A test map keeps its climate preset across a reload.
    if (this.rules.testMap && this.rules.climateId) {
      params.set('climate', this.rules.climateId);
      params.set('season', this.rules.season);
    }
    if (!this.rules.testMap && !this.rules.job) {
      params.set('season', this.rules.season);
      if (this.rules.biomeId) params.set('biome', this.rules.biomeId);
      if (this.rules.climateId) params.set('climate', this.rules.climateId);
      if (this.rules.kind === 'sandbox' && this.rules.traffic) params.set('traffic', this.rules.traffic);
      if (this.rules.kind === 'sandbox' && this.rules.legends) params.set('legends', '1');
      if (this.rules.weatherDetail !== 'on') params.set('effects', this.rules.weatherDetail);
      if (this.rules.weather) params.set('weather', this.rules.weather);
      if (this.rules.regionId && this.rules.countyIndex) {
        params.set('region', this.rules.regionId);
        params.set('county', String(this.rules.countyIndex));
        if (this.rules.mapSeed !== undefined) params.set('mapSeed', String(this.rules.mapSeed));
        if (cityContract(this.contract)) params.set('contract', this.contract);
        if (this.rules.destinationId) params.set('destination', this.rules.destinationId);
        if (this.rules.siege) params.set('siege', this.rules.siege === 'full' ? 'full' : '1');
      }
    }
    if (this.rules.practice && (this.rules.jointExercise || (!this.rules.battle && !this.rules.raid))) params.set('joint','1');
    if (this.rules.battle) {
      params.set('battle', 'ottawa');
      if (this.rules.practice) params.set('practice', '1');
    }
    if (this.rules.raid) {
      params.set('raid',String(this.rules.raid));
      if (this.rules.practice) params.set('practice','1');
    }
    const previous = new URLSearchParams(location.search);
    carryDebugQuery(previous, params);
    if (this.diagnostics) params.set("diagnostics","1");
    history.replaceState(null, '', '?' + params);
  }

  startJob(works = false): void {
    this.settleOpenRun("bailout");
    this.campaign = null;
    this.rules = { kind: "challenge", district: "classic", seed: DEFAULT_DISTRICT_SEEDS.classic,
      ranchFocus: false, demo: works ? undefined : "rivertown", job: works ? 'public-works' : true, season: "summer", seasonExplicit: false, weatherDetail: "on" };
    this.reset("same");
    this.syncSessionUrl();
  }

  private syncDebug(): void {
    this.perf.enabled = this.renderer.debug.perf;
    if (this.perf.enabled) this.ensurePerfOverlay(); else this.hidePerfOverlay();
    this.hud.syncDebug(this.renderer.debug);
  }

  private frame(realDt: number): void | false {
    if (document.hidden) {
      if (this.mode === 'play') this.interrupt();
      return;
    }
    if (this.blockedByTerms()) {
      this.reports?.pause();
      this.syncDevice(false);
      this.meter?.interrupt();
      // The dialog is HTML. Present the frozen world once and keep polling
      // the gate, including keyboard release, on every real ticker update.
      const { width, height, resolution } = this.app.renderer;
      const last = this.consentFrame;
      if (last && last.width === width && last.height === height && last.resolution === resolution &&
          last.mode === this.mode && last.noHud === this.noHud) return false;
      const map = this.hud.root.getElementsByClassName('map-open').length > 0;
      this.draw(0);
      // The initial pass can queue terrain uploads. Wait for a settled
      // pass before holding the canvas. The atlas owns its own backdrop.
      const { groundRebuilds, terrainChunksRebuilt } = this.renderer.stats;
      this.consentFrame = map || groundRebuilds || terrainChunksRebuilt
        ? undefined : { width, height, resolution, mode: this.mode, noHud: this.noHud };
      return;
    }
    this.consentFrame = undefined;
    this.syncDevice(this.mode === 'play' && !this.renderer.debug.freeze && !this.playthrough.holds);
    const flight = this.renderer.airlift;
    if (flight?.playing(this.mode, this.elapsed)) {
      this.reports?.pause();
      this.touch?.setBlocked(true);
      // Airlift draws the world directly, bypassing the regular draw pass.
      this.syncHudVisibility();
      this.paintHud();
      const skip = this.input.consume('Escape') || this.input.consume('Enter') || this.input.consume(' ');
      this.releaseControls();
      flight.frame(realDt, skip, this.app, this.hudRoot, this.renderer, this.audio, this.followZoom, this.survival);
      if (!flight.active) this.touch?.setBlocked(this.mode !== 'play' || this.renderer.debug.freeze);
      return;
    }
    if (this.touch?.enabled) this.touch.setOverview(!!this.town?.batchOverview, this.renderer.showNhood);
    this.touch?.setBlocked(this.mode !== 'play' || this.renderer.debug.freeze || !!this.town?.countyWorks?.siege?.end);
    const now = performance.now();
    const frameMs = this.perf.markFrameStart(now);
    if (this.mode === 'results' && this.encore?.done) this.encore.world?.step(realDt);
    if (this.mode === 'results' && this.encore && !this.encore.done) {
      this.encore.step(realDt, this.audio);
      if (this.input.consume('Escape') || this.input.consume('Enter') || this.input.consume(' ')) this.skipShow();
    }
    const desk = this.worksDesk;
    if (desk?.open && this.mode === 'play') desk.keys(this.input);
    else if (!this.encore || this.encore.done) this.handleFrameKeys();
    if (desk?.open && this.mode === 'play') {
      this.reports?.pause();
      this.acc = 0;
      this.touch?.setBlocked(true);
      this.audio.hush();
      this.input.flush();
      return false;
    }
    if (desk && (this.input.axis().throttle || this.input.axis().steer || this.input.blade())) desk.leaveCamera();
    if (this.input.pressed.size > 0) void this.audio.unlock();
    // Do not carry a stale Enter, arrow or debug key into the next aim.
    this.input.flush();
    this.touch?.setBlocked(this.mode !== 'play' || this.renderer.debug.freeze);
    const simCpuMs = this.advance(realDt);
    if (this.town.batchOverview && simCpuMs > 0) this.checkCollapseView();
    this.playthrough.settle(() => this.playthroughDigest());
    const prepStart = performance.now();
    this.touch?.setBlocked(this.mode !== 'play' || this.renderer.debug.freeze);
    this.draw(realDt);
    const prepMs = performance.now() - prepStart;
    this.recordPerf(frameMs, simCpuMs, prepMs);
    if (this.mode === 'play' && !this.renderer.debug.freeze && !this.playthrough.holds && !this.playthrough.replaying
        && !this.perf.enabled && !this.rampage && !this.rules.home && !this.rules.testMap && !this.rules.towerTest
        && !this.labParams && !this.diagnostics && this.response) {
      this.reports?.observe(now, simCpuMs, prepMs, this.frameSteps, this.frameDropped, this.town, this.renderer);
    } else this.reports?.pause();
    this.paintPerf();
    this.meter?.frame(now, this.elapsed, this.mode === "play" && !this.renderer.debug.freeze);
  }

  /** Until the terms are accepted, or while the privacy dialog is open, hold everything and only draw. */
  private blockedByTerms(): boolean {
    if (!termsAccepted() && this.mode !== 'title' && !privacyOpen()) {
      void ensureTerms().then(yes => { if (!yes) this.mode = 'title'; });
    }
    if (!privacyOpen() && (termsAccepted() || this.mode === 'title')) return false;
    this.releaseControls(); this.touch?.setBlocked(true); this.audio.hush(); this.acc = 0;
    return true;
  }

  private consumeKey(key: string): boolean {
    return this.input.consume(key) || this.input.consume(key.toUpperCase());
  }

  private handleFrameKeys(): void {
    if (this.consumeKey("m")) {
      void this.audio.unlock();
      this.audio.toggleMute();
    }
    if (this.mode === "play" && !this.playthrough.replaying && !this.rampage && !this.noHud &&
        !this.town.countyWorks?.siege?.end && this.worksDesk?.liveKeys(this.input)) return;
    if ((this.mode === "play" && !this.town.countyWorks?.siege?.end) || this.mode === "results") this.handleRunKeys();
    if (this.mode === "play") {
      if (this.town.countyWorks?.siege?.end) {
        if (this.input.consume('Escape')) this.escape();
        return;
      }
      if (!this.rampage && this.worksDesk && !this.playthrough.replaying && !this.noHud &&
          this.town.countyWorks?.command && (this.consumeKey('f') || (this.rules.raid && this.consumeKey('b')))) {
        this.worksDesk.orders();
        return;
      }
      if (!this.rampage && this.worksDesk && !this.playthrough.replaying && !this.noHud && this.consumeKey("b")) {
        this.worksDesk.brief();
        return;
      }
      if (!this.rampage && this.worksDesk && !this.playthrough.replaying && !this.noHud && this.consumeKey("c")) {
        if (this.town.countyWorks?.busy) this.worksDesk.leaveCamera();
        else this.worksDesk.toggle();
        return;
      }
      if (this.worksDesk && !this.rampage && !this.playthrough.replaying && !this.noHud && this.consumeKey("h")) {
        if (this.town.countyWorks?.busy && !this.town.countyWorks.wildlife?.watching) this.worksDesk.leaveCamera();
        else this.worksDesk.toggle(false, true);
        return;
      }
      if (this.consumeKey("e")) this.hookRecovery();
      if (this.consumeKey("q")) this.queueAbility("blade");
      if (this.input.consume("Shift")) this.queueAbility("aux");
      if (this.rules.home && this.consumeKey("j")) this.homeYard?.read();
      if (this.rules.home && this.consumeKey("t")) this.queueAbility("range");
    }
    if (this.input.consume("Escape")) this.escape();
  }

  // Confine drawing to the cab's surroundings during town-wide failures.
  // Never throttle the simulation or override a deliberate camera change.
  private checkCollapseView(): void {
    const active = this.lastMetrics.buildingsStepped;
    if (this.collapseView) {
      if (active <= 12 || this.mode !== "play") this.restoreCollapseView();
      return;
    }
    if (active < 40 || this.mode !== "play" || (this.followRoadCamera && this.town.roadCar) || this.yardFocus) return;
    // Initial structural settlement can also step every building.
    let damaged = 0;
    for (const b of this.town.buildings) {
      if (b.cells.some(c => c.hp <= 0) && ++damaged >= 24) break;
    }
    if (damaged < 24) return;
    const zoom = Math.max(2.1, Math.min(3.2, this.app.renderer.width / 760));
    if (!this.renderer.showNhood && this.followZoom >= zoom) return;
    this.collapseView = { overview: this.renderer.showNhood, zoom: this.followZoom };
    this.frameDozer(zoom);
  }

  private restoreCollapseView(): void {
    const view = this.collapseView;
    if (view && view !== "manual") {
      this.renderer.showNhood = view.overview;
      this.followZoom = view.zoom;
    }
    this.collapseView = undefined;
  }

  private toggleOverview() {
    if (this.collapseView && this.collapseView !== "manual") {
      this.followZoom = this.collapseView.zoom;
      this.collapseView = "manual";
    }
    this.renderer.showNhood = !this.renderer.showNhood;
    if (this.renderer.showNhood) this.followRoadCamera = false;
    this.syncDebug();
  }

  private hookRecovery() {
    if (this.mode !== 'play' || this.rampage || this.playthrough.replaying || this.worksDesk?.open) return;
    this.worksDesk?.leaveCamera();
    if (this.town.countyWorks?.hook(this.dozer)) this.playthrough.noteAction({kind:'tow'});
  }

  private pickApproach(lane: number) {
    if (!this.town.works || this.town.works.started || this.playthrough.replaying || this.mode !== 'play') return;
    this.town.works.stage(this.dozer, lane);
    this.playthrough.noteAction({ kind: 'approach', lane });
  }

  /** Restart, new layout, road car, neighborhood overview and perf overlay. */
  private handleRunKeys(): void {
    if (this.mode === "results" && this.campaign?.complete) return;
    if (this.consumeKey("r")) {
      if (this.campaign) this.campaign = retryCampaignLevel(this.campaign);
      this.reset("same");
    }
    if (this.consumeKey("n")) this.reset("new");
    if (this.town.works) for (let i = 0; i < 3; i++) {
      if (this.input.consume(String(i + 1))) this.pickApproach(i);
    }
    if (this.consumeKey("g")) this.toggleOverview();
    // Only the sandbox entered through Settings accepts debug hotkeys.
    if (!this.rules.testMap || this.playthrough.replaying || this.mode !== 'play') return;
    if (this.consumeKey("v")) this.spawnRoadVehicle();
    if (this.consumeKey("p")) this.spawnPolice();
    if (this.input.consume("`")) {
      this.renderer.debug.perf = !this.renderer.debug.perf;
      this.syncDebug();
    }
  }

  /** Escape closes the debug binder first, then toggles pause. */
  private escape(): void {
    this.releaseControls();
    if (this.mode === "shop") { this.homeYard?.closeShop(); return; }
    if (this.hud.closeDebug(true)) return;
    if (this.mode === "play") this.mode = "pause";
    else if (this.mode === "pause") this.mode = "play";
  }

  /** Run fixed steps for this frame's time while playing; returns the CPU time spent. */
  private advance(realDt: number): number {
    this.applyReplayActions();
    if (this.mode !== "play" || this.renderer.debug.freeze || this.playthrough.holds) {
      this.acc = 0;
      this.input.flush();
      this.audio.hush();
      return 0;
    }
    this.acc += realDt;
    const simStart = performance.now();
    const advanced = advanceSimulation(this.acc, SIM_DT, SIM_MAX_STEPS,
      () => this.mode === "play" && !this.renderer.airlift?.active && !this.playthrough.holds,
      () => this.step(SIM_DT), SIM_STEP_BUDGET_MS);
    this.frameSteps = advanced.steps;
    this.frameDropped = advanced.dropped;
    this.acc = advanced.acc;
    this.droppedSimSec += advanced.dropped;
    return performance.now() - simStart;
  }

  private recordPerf(frameMs: number, simCpuMs: number, renderPrepMs: number): void {
    const debris = lastDebrisStats();
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    this.perf.record({
      ...emptyPerfSnapshot(),
      frameMs,
      simCpuMs,
      renderPrepMs,
      droppedSimSec: this.droppedSimSec,
      budgetConversions: debris.conversions,
      distanceCleanups: debris.distanceCleanups,
      emergencyCleanups: debris.emergencyCleanups,
      debrisActive: debris.active,
      debrisSleeping: debris.sleeping,
      contactPairs: debris.contactPairs,
      buildingsStepped: this.lastMetrics.buildingsStepped,
      buildingsSkipped: this.lastMetrics.buildingsSkipped,
      collisionRebuilds: this.lastMetrics.collisionRebuilds,
      renderVisible: this.renderer.stats.visible,
      renderTotal: this.renderer.stats.total,
      bodyMass: debris.bodyMass,
      pileMass: debris.pileMass,
      heapMB: memory?.usedJSHeapSize !== undefined ? memory.usedJSHeapSize / 1048576 : null,
      runtimeObjects: this.perf.enabled ? this.runtimeObjectCount() : 0,
      retiredBuildings: this.town.buildings.filter(b => b.retired).length,
      drawCached: this.renderer.stats.cached,
      drawRebuilt: this.renderer.stats.rebuilt,
    });
  }

  private runtimeObjectCount(): number {
    return this.town.buildings.reduce((n, b) => n + b.cells.length + b.fixtures.length + b.floorTiles.length + b.roofs.length, this.town.rubble.length + this.town.props.length);
  }

  private lastMetrics = { buildingsStepped: 0, buildingsSkipped: 0, collisionRebuilds: 0 };

  private step(dt: number): void {
    if (!this.response || this.mode === "results" || this.playthrough.exhausted || !termsAccepted() || privacyOpen()) return;
    setAnalyticsTestSession(!!this.labParams || this.diagnostics || !!this.rules.testMap || !!this.rules.towerTest || this.perf.enabled || this.renderer.debug.freeze || this.playthrough.replaying);
    if (!this.rampage) this.analytics.step(dt, this.town.works ? 'public-works' : this.rules.job ? 'brick-job' : this.rules.kind, this.rules.district);
    this.applyReplayActions();
    const siege = this.town.countyWorks?.siege;
    if (siege?.end && this.campaign) {
      this.playthrough.control({throttle:0,steer:0,blade:false});
      const done = siege.ending(this.dozer,dt);
      if (siege.cue) {
        if (siege.cue === 'boom') this.shake.punch(.65);
        this.audio.siege(siege.cue);
        siege.cue = undefined;
      }
      if (done) this.conclude(this.campaign, siege.end.won ? 'win' : 'clock');
      return;
    }
    this.useAbilities();
    if (this.rig?.blade?.state!=='armed') this.tapBlade=false;
    const drive = this.playthrough.control({ ...this.input.axis(), blade: this.input.blade() || this.tapBlade });
    const { rig, kit } = this;
    const aux = rig?.aux;
    const burning = !!kit && aux?.id === "jato_thrusters" && aux.burn > 0;
    const slow = kit && aux?.id === "seismic_ripper" && aux.deployed ? kit.RIPPER_TIERS[aux.tier].slow : 0;
    const snared = !!this.town.authority?.mounted?.bound;
    const detail = this.town.countyWorks?.detail;
    const surface = detail?.terrain;
    const jam = burning || drive.blade || this.dozer.pushT > 0 ? 0 : this.town.pedestrians?.crowd?.load ?? 0;
    const driveInput = {
      throttle: drive.throttle,
      steer: drive.steer,
      blade: drive.blade,
      topSpeed: this.loadout.topSpeed * (1 - slow) * (snared ? .72 : 1) * (1 - jam * .28) * (burning ? 1 : 1 - (surface?.load ?? 0)),
      accel: this.loadout.accel,
      turnMul: this.loadout.turnMul,
      boost: burning && aux && kit ? { speed: kit.JATO_TIERS[aux.tier].speed, turn: kit.JATO_TURN } : undefined,
      // Rain, snow and storms slick the lots and fields; pavement keeps its grip.
      grip: (surface?.grip ?? 1) * (this.risk?.slip && !roadSurfaceAt(this.town.network, this.dozer.x, this.dozer.y).on ? 1 - this.risk.slip : 1),
    };

    const divine = this.divine;
    if (divine) {
      divine.step(this.dozer, driveInput, dt, !!this.survival?.attacks.some(a => a.delay > 0), this.runCells > 0);
      this.divineHud?.sound(divine, this.audio);
    }
    const beforeHeat = this.dozer.heat, beforeTrack = this.dozer.track;
    const tier = this.arcade?.multiplier ?? 1;
    const discovered = this.town.exhibit?.discovered;
    const wrecksBefore = rig && kit ? this.wreckCount() : 0, cruisersBefore = this.wreckCount(true);
    // Anti-tunneling: a step that would carry the hull more than 0.45 of a cell is split, so the
    // blade sweep never skips a thin wall at Drivetrain or rocket speed.
    const pace = Math.max(dozerSpeed(this.dozer), driveInput.boost?.speed ?? 0) + this.loadout.accel * dt;
    const subSteps = sweepSubsteps(pace, dt, CELL);
    const h = dt / subSteps;
    let cash = 0, debrisLoad = 0;
    const events: WorldEvent[] = [], birds: BirdFlush[] = [];
    for (let i = 0; i < subSteps; i++) {
      stepDozer(this.dozer, driveInput, h);
      const out = this.response.stepWorld(this.town, this.dozer, this.particles, h, {
        hitMul: burning && kit ? kit.JATO_HIT_MUL : 1, divine: divine?.active ? divine : undefined,
      });
      cash += out.cash;
      debrisLoad = Math.max(debrisLoad, out.debrisLoad);
      for (const e of out.events) events.push(e);
      for (const b of out.birds) birds.push(b);
      this.lastMetrics = out.metrics;
    }
    // A packed Halloween horde makes the tracks work harder. Clear it
    // with a blade push. It cannot overheat the engine on its own.
    if (jam && drive.throttle && this.dozer.heat < 80) this.dozer.heat = Math.min(80, this.dozer.heat + 10 * jam * dt);
    if (rig && kit) cash += kit.stepAttachmentEffects(this.town, this.dozer, this.particles, events, rig, dt);
    const risk = this.risk, dz = this.dozer;
    if (risk) {
      // Summer sun cooks a loaded engine; storm-soaked rubble chews the tracks.
      if (dz.heat > beforeHeat) dz.heat += (dz.heat - beforeHeat) * risk.heat;
      if (dz.track > beforeTrack && this.town.pile.heightAt(dz.x, dz.y) > 0.05) dz.track += (dz.track - beforeTrack) * risk.track;
    }
    const cruisers = this.wreckCount(true) - cruisersBefore;
    if (cruisers > 0) {
      this.runCruisers += cruisers;
      cash += cruisers * CRUISER_BOUNTY;
    }
    if (this.survival) this.stepSurvival(this.survival, events, beforeHeat, dt);
    towAuthorityWrecks(this.town, this.dozer);
    let cells = 0;
    for (const e of events) if (e.kind === "breach") cells++;
    if (rig && kit) kit.stepRig(rig, dt, { cellsDestroyed: cells, vehiclesWrecked: Math.max(0, this.wreckCount() - wrecksBefore) });
    this.combo.hit(cells, this.loadout.comboWindow);
    this.combo.step(dt);
    this.runCells += cells;
    const credited = this.earn(cash);
    this.popCash(credited, events);
    // Include destruction from attachments and survival after all sweep substeps.
    if (events.length) this.town.pedestrians?.react(events);
    // Count field orders once per fixed tick, after the entire blade sweep.
    const bounty = this.town.pedestrians?.legend?.step(this.town, this.dozer, events, dt);
    if (bounty && this.rules.kind === "sandbox") {
      this.cash += bounty;
      this.audio.milestone(8);
    }
    this.react(events);
    this.consumeRigCues();
    this.syncFieldNotice(dt);
    this.consumeAuthorityCues();
    this.stepBirds(birds, dt);
    if (!this.town.works || this.town.works.started) {
      this.elapsed += dt;
      if (!this.rampage) this.timeLeft -= dt;
    }
    const arcade = this.arcade;
    if (arcade) {
      const earnedTime = arcade.step(dt, !this.rampage && this.timeLeft <= dt);
      if (!this.rampage) this.timeLeft += earnedTime;
      if (!discovered && this.town.exhibit?.discovered) {
        this.audio.milestone(20);
        this.chimeAt = this.elapsed + .45;
      } else if (arcade.multiplier > tier && this.elapsed >= this.chimeAt) {
        this.audio.milestone(arcade.multiplier);
        this.chimeAt = this.elapsed + .45;
      }
    }
    this.hint = Math.max(0, this.hint - dt * 0.12);
    this.syncMachineAudio(debrisLoad, beforeHeat, dt);
    this.bladeFlash = Math.max(0, this.bladeFlash - dt);
    this.syncLook();
    if (this.rules.home) {
      this.homeYard?.step();
      return;
    }
    if (this.rampage) {
      this.stepOvertime(this.rampage, dt);
      return;
    }
    if (detail?.clockCost) {
      if (this.campaign) this.timeLeft -= detail.clockCost;
      detail.clockCost = 0;
    }
    const wildlife = this.town.countyWorks?.wildlife;
    if (wildlife?.sound) {
      this.audio.wildlife(wildlife.sound);
      wildlife.sound = undefined;
    }
    if (this.town.countyWorks?.cue) {
      this.audio.radio(this.town.countyWorks.cue);
      this.town.countyWorks.cue = undefined;
    }
    if (this.town.works?.cue) {
      this.audio.radio(this.town.works.cue);
      this.town.works.cue = undefined;
    }
    if (siege?.cue) {
      this.audio.siege(siege.cue);
      siege.cue = undefined;
    }
    const command = this.town.countyWorks?.command;
    if (siege?.battle?.passes.some(p => p.age === 61)) this.audio.flypast('strafe');
    if (command?.post?.aircraft?.age === 86) this.audio.flypast('hornet');
    for (const pass of command?.flights ?? []) {
      if (!pass.onFoot && pass.age === (pass.kind === 'marine' || pass.kind === 'hook' ? 11 : 67))
        this.audio.flypast(pass.kind);
    }
    if (this.settleJob()) return;
    if (this.campaign) this.judgeCampaign(this.campaign);
    else this.judgeSession();
  }

  /** Float the step's earnings over the damage that paid them, or the blade when nothing says where. */
  private popCash(amount: number, events: WorldEvent[]): void {
    if (!(amount > 0)) return;
    // Scrap from wrecked machines floats under its own copper or steel label, out of the same credit.
    const rate = this.combo.multiplier(this.loadout.salvageMul) * (this.rampage?.rate ?? 1);
    for (const e of events) {
      if (!e.salvage || !(e.cash! > 0)) continue;
      const scrap = Math.min(amount, Math.floor(e.cash! * rate));
      this.renderer.cashPopups.credit(scrap, e.x, e.y, e.z, e.salvage);
      amount -= scrap;
    }
    if (!(amount > 0)) return;
    const at = cashAnchor(events);
    if (at) this.renderer.cashPopups.credit(amount, at.x, at.y, at.z);
    else {
      const f = dozerForward(this.dozer);
      this.renderer.cashPopups.credit(amount, this.dozer.x + f.x * DOZER.bladeReach, this.dozer.y + f.y * DOZER.bladeReach, 1);
    }
  }

  /**
   * Credit demolition cash to this run's escrow, multiplied live by Salvage Magnetics and the
   * combo chain. Whole dollars only; the fraction carries to the next credit. The yard pays $0.
   */
  private earn(amount: number): number {
    const refund = this.divine?.refund ?? 0;
    if ((!(amount > 0) && !refund) || this.rules.home) return 0;
    if (this.rampage?.outcome || (!this.rampage && this.campaign && (this.campaign.expired || this.campaign.complete))) return 0;
    const total = amount * this.combo.multiplier(this.loadout.salvageMul) * (this.rampage?.rate ?? 1) + this.cashCarry;
    const credited = Math.floor(total);
    this.cashCarry = total - credited;
    if (credited <= 0 && !refund) return 0;
    if (this.rampage) {
      this.rampage.gross += credited;
      this.cash = this.rampage.gross;
      return credited;
    }
    // County purchasing orders cover at most two ordinary targets in salvage.
    // Excess demolition still advances score and spendable in-run cash.
    const ceiling = this.campaign && this.contract !== 'standard' ? 2 * this.levelOf(this.campaign).dollarTarget : Infinity;
    const gross = (this.campaign?.levelEarned ?? 0) - (this.objectives?.bonusPaid ?? 0);
    const brackets = (this.chicago || this.projects) && this.overworld?.chicagoSalvage;
    const salvage = brackets ? brackets(gross + credited) - brackets(gross) : credited;
    const cut = this.divine?.salvage(salvage, amount * this.combo.bonus()) ?? salvage;
    if (this.divine) this.divine.refund = 0;
    this.escrow = Math.min(ceiling + (this.objectives?.bonusPaid ?? 0), this.escrow + cut + refund);
    if (this.campaign) {
      creditCampaignEarnings(this.campaign, credited);
      this.cash = this.campaign.spendable;
    } else this.cash += credited;
    return credited;
  }

  /** Birds flushed by demolition fly off up and to the right, then expire. */
  private stepBirds(flushed: BirdFlush[], dt: number): void {
    for (const b of flushed) {
      if (b.bat !== undefined) {
        this.birds.push(batFromFlush(b.x, b.y, b.bat));
        continue;
      }
      this.birds.push({
        x: b.x,
        y: b.y,
        z: 2.4,
        vx: 3.8,
        vy: -2.2,
        vz: 2.4,
        life: 2.8,
      });
    }
    for (const bird of this.birds) {
      bird.x += bird.vx * dt;
      bird.y += bird.vy * dt;
      bird.z += bird.vz * dt;
      // A bat keeps climbing and weaves; a bird arcs over and drops away.
      if (bird.bat) weaveBat(bird, dt);
      else bird.vz -= 1.2 * dt;
      bird.life -= dt;
    }
    this.birds = this.birds.filter((b) => b.life > 0);
  }

  /** Engine pitch follows speed and heat; the blade grinds while pushing or heating up. */
  private syncMachineAudio(debrisLoad: number, beforeHeat: number, dt: number): void {
    const pushing = this.dozer.bladeDown && debrisLoad > 0.2;
    const grinding = this.dozer.bladeDown && (this.dozer.heat > beforeHeat - 0.01 || pushing);
    this.grindAud = lerp(
      this.grindAud,
      grinding ? 0.14 + Math.min(0.1, debrisLoad * 0.04) : 0,
      1 - Math.pow(0.001, dt),
    );
    const stage = this.audio.live;
    if (stage && (stage.ready('idle') || stage.ready('rain'))) {
      stage.step(this.town, this.dozer, this.renderer, debrisLoad,
        !this.rampage && (this.campaign || sessionFailsOn(this.rules).clock) ? this.timeLeft : Infinity,
        this.placement?.cityPlan?.id ?? '', !!this.campus, trackSurface);
    }
    this.audio.engineLevel(dozerSpeed(this.dozer), this.dozer.heat, Math.min(1, debrisLoad * .45));
    this.audio.grindLevel(this.dozer.bladeDown ? 0.08 + this.grindAud : 0);
    this.audio.syncAmbient(this.town.weather.kind, this.town.weatherDetail);
    this.campus?.listen(this.audio, this.dozer);
    if (!stage?.ready('fire') && (this.town.hazards || this.town.loose || this.town.water))
      this.audio.debrisBed(this.town, this.dozer);
  }

  /** Demolition contracts pay once their target settles. */
  private settleJob(): boolean {
    const payout = this.job?.settle() ?? 0;
    if (!payout) return false;
    this.earn(payout);
    this.audio.cash();
    this.finish("", true);
    return true;
  }

  private stepSurvival(s: Survival, events: WorldEvent[], beforeHeat: number, dt: number) {
    const d = this.dozer, armor = s.armor;
    if (d.heat > beforeHeat) d.heat -= (d.heat - beforeHeat) * s.kit.engine * .03;
    const engine = s.engine;
    s.step(this.town, d, events, dt);
    if (this.divine?.armored) {
      s.armor = Math.max(s.armor, armor);
      s.engine = Math.max(s.engine, engine);
    }
    if (!this.campaign) s.engine = Math.max(1, s.engine); // Sandbox stays open-ended.
    if (this.rampage && d.track >= 100) {
      // Track overload in overtime strains the engine instead of ending the run.
      d.track = 65;
      d.heat += 12;
    }
    const restarted = !!this.campaign && (s.engine <= 0 || d.heat >= 100) && s.restart();
    if (restarted) {
      d.heat = 35;
      this.fieldNotice = 'EMERGENCY RESTART · LAST CHANCE';
      this.fieldNoticeUntil = 3;
    }
    this.response?.playSurvivalFeedback(s, d, armor, restarted, dt, this.audio, this.particles);
  }

  private beginShow(show: Show) {
    this.releaseControls();
    this.dozer.vx = this.dozer.vy = this.dozer.throttle = 0;
    this.audio.hush();
    this.renderer.landmarkTarget = undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!this.response) return;
    this.encore = new this.response.Encore(show, this.town, this.dozer, this.renderer, this.particles, reduced,
      this.app.renderer.width - this.hud.debugDockWidth, this.app.renderer.height);
  }

  private skipShow() {
    if (this.encore?.skippable) this.encore.skip();
  }

  // Pre-retirement recordings may contain this action. Never enter it in live play.
  private startOvertime() {
    if (!this.playthrough.replaying) return;
    if (this.mode !== 'results' || !this.campaign?.complete || this.rampage || !this.arcade || !this.response) return;
    this.releaseControls();
    this.encore = undefined;
    this.rampage = new this.response.Rampage(this.runCells, this.runCruisers, this.survival?.kit.recovery ?? 0, this.arcade.remaining);
    this.cash = this.cashCarry = this.acc = 0;
    this.renderer.landmarkTarget = undefined;
    this.mode = 'play';
    this.audio.milestone(8);
  }

  private stepOvertime(run: Rampage, dt: number) {
    const rate = run.rate;
    ++run.ticks;
    if (this.town.authority) this.town.authority.overtime = run.seconds;
    if (rate !== run.rate) this.audio.milestone(12);
    if (this.dozer.heat >= 100 || this.survival?.engine === 0) return this.endOvertime('cooked');
    if (run.ticks % 15 === 0 && run.cleared(this.arcade)) return this.endOvertime('clear');
    this.cashHold = this.input.down.has('c') ? this.cashHold + dt : 0;
    if (this.cashHold >= .8) this.endOvertime('cash');
  }

  private readonly flushOnExit = (event: PageTransitionEvent) => {
    // A back/forward-cache entry resumes this same live run.
    if (!event.persisted && !this.settled && this.divine && this.runPays()) this.arcade?.flushDamage();
  };

  private settleOvertime(outcome: Checkout) {
    const run = this.rampage;
    if (run && !run.outcome) this.arcade?.flushDamage();
    run?.close(outcome, this.arcade);
  }

  private endOvertime(outcome: Checkout) {
    if (!this.rampage || this.rampage.outcome) return;
    this.settleOvertime(outcome);
    this.releaseControls();
    this.mode = 'results';
    this.death = outcome === 'cooked' ? COPY.engineCooked : null;
    if (outcome !== 'cash') this.beginShow(this.death ? 'Engine Cooked' : 'Full Clear');
    else this.audio.cash();
  }

  private judgeCampaign(campaign: CampaignRun): void {
    const level = this.levelOf(campaign);
    if (this.projects && !campaign.complete && !campaign.expired) {
      if (this.projects.step(this.elapsed, this.dozer)) this.audio.radio('dispatch');
      if (this.projects.failure) {
        this.finish(this.projects.failure, false);
        return;
      }
    }
    if (this.chicago) {
      const before = this.chicago.down;
      this.chicago.step(this.elapsed, this.town.authority);
      if (this.chicago.down > before) this.audio.radio('dispatch');
    }
    const list = this.objectives;
    if (list && !campaign.complete && !campaign.expired) {
      const current = list.next;
      const award = list.step(campaign.levelEarned);
      this.renderer.landmarkTarget = list.next?.target;
      this.renderer.noticeTarget = this.projects?.noticeTarget;
      this.timeLeft += award.seconds;
      if (award.cash) {
        creditCampaignEarnings(campaign, award.cash);
        this.escrow += award.cash;
        this.cash = campaign.spendable;
      }
      if (current?.done && !list.ready) this.audio.milestone(12);
      else if (award.seconds || award.cash) this.audio.cash();
    }
    const siege = this.town.countyWorks?.siege;
    if (siege) {
      // The federal airlift has a fixed departure, even if the local work
      // order would normally buy overtime.
      if (siege.dc) this.timeLeft = Math.min(this.timeLeft, siege.limit - this.elapsed);
      siege.left = Math.max(0, this.timeLeft);
    }
    const ready = list?.ready ?? landmarkDemolitionStatus(this.town.buildings, level).ready;
    const outcome = evaluateCampaignStep({
      timeLeft: this.timeLeft,
      heat: this.survival?.engine === 0 ? 100 : this.dozer.heat,
      track: this.dozer.track,
      landmarkReady: ready,
      dollarsReady: list ? ready : dollarsReady(campaign, level),
      expired: campaign.expired,
      alreadyComplete: campaign.complete,
    });
    if (siege && (outcome === 'win' || outcome === 'clock')) {
      this.releaseControls();
      this.audio.live?.shutdown();
      this.renderer.showNhood = this.followRoadCamera = false;
      siege.close(outcome === 'win', this.dozer);
      return;
    }
    this.conclude(campaign,outcome);
  }

  private conclude(campaign: CampaignRun, outcome: ReturnType<typeof evaluateCampaignStep>): void {
    const death = applyCampaignOutcome(campaign, outcome);
    let validWin = !campaign.county;
    if (outcome==='win' && this.rules.raid && this.runPays() && !this.unranked) {
      const command=this.town.countyWorks?.command;
      if(command?.captured) this.countyProgress?.recordRaid(this.rules.raid,command.medal);
    }
    const battle = this.town.countyWorks?.siege?.battle;
    if (outcome === 'win' && battle && this.runPays() && !this.unranked)
      this.countyProgress?.recordExpedition(battle.medals);
    if (outcome === 'win' && campaign.county && !this.rules.battle && this.runPays()) {
      this.arcade?.flushDamage();
      const clear = this.countyProgress?.markCleared(campaign.county.regionId, campaign.county.index, campaign.county.destinationId, {
        structures: this.arcade?.structures ?? 0, seconds: this.elapsed, payout: this.quoteSettlement('win').payout,
      });
      if (clear === 'repeat') this.runCountyCleared = true;
      validWin = !!clear;
    }
    if (outcome === 'win' && this.divine && (this.replayRun || (validWin && this.runPays()))) {
      this.arcade?.flushDamage();
      this.divine.win();
    }
    if (outcome !== 'continue') this.finish(death ?? '', outcome === 'win');
  }

  /** Free play ends on whichever failure the session enforces: heat, track, or the clock. */
  private judgeSession(): void {
    const fail = sessionFailsOn(this.rules);
    if (fail.heat && this.dozer.heat >= 100) this.finish(COPY.engineCooked, false);
    else if (fail.track && this.dozer.track >= 100) this.finish(COPY.trackThrown, false);
    else if (fail.clock && this.timeLeft <= 0) this.finish(COPY.countyClock, this.cash >= CASH_TARGET);
  }

  private finish(death: string, won: boolean): void {
    if (this.mode === "results") return;
    this.audio.live?.shutdown();
    this.arcade?.flushDamage();
    if (this.campaign) this.settleOpenRun(won ? "win" : "fail");
    if (won && this.campaign) this.audio.milestone(this.campaign.victory ? 50 : 12);
    if (!this.rules.battle && !this.rules.siege && this.campaign?.county && this.arcade) {
      this.hud.report = this.overworld?.finishRewards({
        county: this.campaign.county, season: this.campaign.season, won, elapsed: this.elapsed,
        payout: this.settlement?.payout ?? 0, eligible: this.runPays() && !this.unranked,
        arcade: this.arcade, exhibit: this.town.exhibit, streetPlate: this.projects?.streetPlate,
        sound: kind => this.audio.milestone(kind === 'delivery' ? 20 : 8),
      });
    }
    this.reports?.finish();
    this.analytics.finish(won);
    this.mode = "results";
    this.death = won ? null : death;
    if (this.town.countyWorks?.siege?.end) return;
    if (won && this.campaign && this.response) {
      const clear = this.arcade?.properties.length && !this.arcade.remaining;
      this.beginShow(this.lastShow = clear ? 'Full Clear' : this.response.pickShow(this.lastShow, Math.random(), this.town));
    } else if (!won && this.campaign && death === COPY.engineCooked) this.beginShow('Engine Cooked');
  }

  private syncFieldNotice(dt: number): void {
    this.fieldNoticeUntil = Math.max(0, this.fieldNoticeUntil - dt);
    for (const feature of this.town.features) if (feature.kind === "field") this.noticeField(feature as FieldFeature);
    for (const building of this.town.buildings) {
      if (building.regionalSignature) this.noticeSignature(building);
      else if (building.brandId && building.collapseBonusPaid && !building.signatureNoticed) {
        // An ordinary branded establishment: its sign goes home to the Trophy Lot.
        building.signatureNoticed = "down";
        this.fieldNotice = `${building.name} DOWN · SIGN SALVAGED`;
        this.fieldNoticeUntil = FIELD_CLEARED_SECONDS;
      }
    }
    const bulletin = this.campus?.bulletin();
    if (bulletin) {
      this.fieldNotice = bulletin;
      this.fieldNoticeUntil = 4;
    }
    if (this.fieldNoticeUntil <= 0) {
      this.fieldNotice = "";
      const route = this.town.estateApproach;
      if (!route || this.nextEnclave < -1) return;
      const village = route.villages[this.nextEnclave];
      if (this.dozer.y > (village ? village.south + 12 : route.gate.y + 22)) return;
      this.fieldNotice = village ? village.name.toUpperCase() + " · NATIONAL GUARD" : "PRIVATE ROAD · SECURITY CHECKPOINT";
      this.fieldNoticeUntil = 3;
      this.nextEnclave--;
    }
  }

  /** Call out a regional signature on its first hit, and its bonus when it comes down. */
  private noticeSignature(building: Town["buildings"][number]): void {
    const label = building.regionalSignature!;
    if (building.collapseBonusPaid && building.signatureNoticed !== "down") {
      building.signatureNoticed = "down";
      this.fieldNotice = `${label.toUpperCase()} DOWN · SIGNATURE BONUS +${SIGNATURE_CASH}`;
      this.fieldNoticeUntil = FIELD_CLEARED_SECONDS;
      return;
    }
    if (!building.signatureNoticed && building.cells.some(cell => cell.state !== "intact")) {
      building.signatureNoticed = "hit";
      this.fieldNotice = `REGIONAL SIGNATURE · ${label} · +${SIGNATURE_CASH} when it falls`;
      this.fieldNoticeUntil = FIELD_NOTICE_SECONDS;
    }
  }

  /** Announce a field once when it is first damaged, and once more when it is cleared. */
  private noticeField(field: FieldFeature): void {
    if (field.cleared && !field.clearedAnnounced) {
      field.clearedAnnounced = true;
      field.noticed = true;
      this.fieldNotice = COPY.fieldCleared;
      this.fieldNoticeUntil = FIELD_CLEARED_SECONDS;
      return;
    }
    if (fieldDamagedCount(field) > 0 && !field.noticed) {
      field.noticed = true;
      this.fieldNotice = fieldNoticeText(field, true);
      this.fieldNoticeUntil = FIELD_NOTICE_SECONDS;
    }
  }

  private lastRubbleSound = -1;
  private react(events: WorldEvent[]): void {
    this.audio.events(events, this.dozer, this.renderer, FIREBALL.fuse);
    for (const e of events) this.reactions[e.kind]?.(e);
  }

  /** Camera shake, haptics and field notices for each kind of world event. */
  private readonly reactions: Partial<Record<WorldEvent["kind"], (e: WorldEvent) => void>> = {
    "bowling-strike": () => { this.renderer.bowlingStrikes.add(); this.audio.bowlingPins(); },
    impact: (e) => {
      // The screen lurches along the dozer's travel, projected into screen space.
      const dir = worldToScreen(e.dirX ?? 0, e.dirY ?? 0);
      this.shake.punch(e.mag, dir.x, dir.y, e.heft);
      if (e.mag >= 1.2 && this.hud.menu.haptics && !this.playthrough.replaying) this.haptics.pulse('impact');
    },
    "rubble-hit": (e) => {
      if (this.elapsed >= this.lastRubbleSound && this.elapsed - this.lastRubbleSound < .09) return;
      if (Math.hypot(e.x-this.dozer.x,e.y-this.dozer.y) > 14) return;
      this.lastRubbleSound = this.elapsed;
      if (e.mag > 1.6) this.shake.punch(.16*e.mag,0,1);
    },
    touchdown: (e) => {
      this.shake.punch(e.mag, 0, 1, 1.85);
    },
    // The blade landing is a small downward thud on the camera.
    "blade-drop": (e) => {
      this.shake.punch(e.mag, 0, 1, 1.45);
      if (this.hud.menu.haptics && !this.playthrough.replaying) this.haptics.pulse('blade');
    },
    breach: (e) => this.shake.punch(e.mag),
    collapse: (e) => this.shake.punch(e.mag * 1.4),
    cash: () => this.audio.cash(),
    crush: (e) => {
      if (e.mag > 0.9) this.shake.punch(e.mag * 0.45);
    },
    blast: (e) => {
      this.shake.punch(e.mag);
    },
    blackout: (e) => {
      this.shake.punch(e.mag * 0.6);
      this.fieldNotice = "TRANSFORMER DOWN · GRID DARK";
      this.fieldNoticeUntil = FIELD_NOTICE_SECONDS;
    },
    fireball: (e) => {
      // The fireball heaves the camera the way it vents.
      const dir = worldToScreen(e.dirX ?? 0, e.dirY ?? 0);
      this.shake.punch(e.mag, dir.x, dir.y, 1.5);
    },
  };

  spawnRoadVehicle(): void {
    if (this.playthrough.replaying || !this.placeRoadVehicle()) return;
    this.unranked = true;
    this.playthrough.noteAction({ kind: "road-vehicle" });
  }

  /** Sandbox: send one police car in from an edge. */
  spawnPolice(): void {
    if (this.playthrough.replaying || !this.placePolice()) return;
    this.unranked = true;
    this.playthrough.noteAction({ kind: "police" });
  }

  private placePolice(): boolean {
    if (this.rules.kind !== 'sandbox') return false;
    if(this.rules.testMap && !this.town.traffic) {
      this.town.traffic = createTraffic(this.town,{...trafficConfigFor(this.town),civilians:0},true);
    }
    if(!this.town.traffic)return false;
    requestPolice(this.town.traffic);
    return true;
  }

  private placeRoadVehicle(): boolean {
    if (this.rules.kind !== "sandbox") return false;
    this.followRoadCamera = true;
    const route = pickVerificationRoute(this.town.network) ?? [];
    replaceRoadVehicle(this.town, createRoadVehicle(
      this.town.roadSpawnX,
      this.town.roadSpawnY,
      this.town.roadSpawnHeading,
      route,
    ));
    return true;
  }

  /** Recorded actions due before the next replayed step. */
  private applyReplayActions(): void {
    for (const action of this.playthrough.due()) this.replayAction(action);
  }

  private replayAction(action: PlaythroughAction): void {
    if (action.kind === "resubmit") this.spendResubmission(action.fee);
    else if (action.kind === 'rampage') this.startOvertime();
    else if (action.kind === 'dispatch') {
      if (action.order && !this.rampage && this.town.countyWorks?.order(action.order)) this.worksDesk?.replayCamera(action.order);
    }
    else if (action.kind === 'command') {
      if (!this.rampage && this.town.countyWorks?.command?.issue(action.order) && (!action.order.live || action.order.follow)) this.worksDesk?.replayCamera();
    }
    else if (action.kind === 'divert') {
      if (!this.rampage && this.town.countyWorks?.siege?.redirect(action.beacon,action.mark) && !action.mark) this.worksDesk?.replayCamera();
    }
    else if (action.kind === 'flare') {
      if (action.aim && !this.rampage && this.town.countyWorks?.wildlife?.launch(action.aim)) this.worksDesk?.replayCamera();
    }
    else if (action.kind === 'tow') this.town.countyWorks?.hook(this.dozer);
    else if (action.kind === 'approach') this.town.works?.stage(this.dozer, action.lane);
    else if (action.kind === 'rooftop') this.response?.Airlift.replayStrike(this.town, this.dozer);
    else if (action.kind === "police") this.placePolice();
    else if (action.kind === "ability") this.applyAbility(action.slot,action.tap);
    else if (action.kind === "range-reset") this.homeYard?.resetRange();
    else this.placeRoadVehicle();
  }

  private spendResubmission(fee: number): void {
    this.resubmission.used = true;
    if (this.campaign) spendCampaignCash(this.campaign, fee);
    this.cash -= fee;
    this.escrow = Math.max(0, this.escrow - fee);
  }

  /** Restart the current site and capture every fixed step from its first frame. */
  startRecording(): void {
    if (this.mode === "title") return;
    this.prepareCleanRun();
    if (this.campaign) {
      this.campaign = { ...retryCampaignLevel(this.campaign), briefing: false };
      this.rules.seed = this.campaign.levelSeed;
    }
    const setup = structuredClone({ rules: this.rules, campaign: this.campaign, loadout: this.career.loadout(),
      contract: this.contract, finaleSeconds: this.finaleSeconds });
    this.reset("same");
    this.renderer.airlift?.landForRecording();
    this.playthrough.record({ ...setup, trackedArmor: this.town.countyWorks?.trackedArmor, ignitionImpacts: this.town.countyWorks?.ignitionImpacts, countyWorks: !!this.town.countyWorks, commander:this.town.countyWorks?.command?.rank, canadaRank:this.town.countyWorks?.command?.canada, countyDetail: !!this.town.countyWorks?.detail, wildlife: !!this.town.countyWorks?.wildlife, siege: !!this.town.countyWorks?.siege, allied: this.town.countyWorks?.siege?.allied, retribution: this.divine?.run.start }, buildVersion);
  }

  /** Rebuild a recording's site and drive it from the recorded steps; no live input reaches the dozer. */
  /**
   * A county recording needs the overworld's regional placement to rebuild the recorded town,
   * so it waits for that chunk first. Other recordings start at once, as before.
   */
  startReplay(playthrough: Playthrough): Promise<void> | void {
    if (playthrough.rules.cloud && (!this.rules.cloud || this.mode === "title" || playthrough.campaign || playthrough.rules.kind !== "sandbox")) {
      this.playthrough.note = "Enter The Cloud from the main menu to replay this recording.";
      return;
    }
    // Rebuilding the recorded site may need lazy chunks: the attachment kit for its loadout, the
    // Home Yard for a yard recording, the overworld for a county's regional placement.
    const loads: Promise<unknown>[] = [];
    if (playthrough.rules.battle) loads.push(this.ensureOverworld());
    if ((playthrough.loadout?.blade || playthrough.loadout?.aux) && !this.kit) loads.push(this.ensureKit());
    if (playthrough.rules.terrainStudy && !this.studies) {
      loads.push(import("../world/terrainStudies").then(module => { this.studies = module; }));
    }
    if (!this.response || this.urbanDeferred) loads.push(this.ensureResponse());
    if (playthrough.rules.home && !this.homeBase) loads.push(this.ensureHomeBase());
    else if ((playthrough.rules.regionId || playthrough.rules.destinationId || playthrough.campaign?.county) && !this.overworld) loads.push(this.ensureOverworld());
    const region = playthrough.rules.regionId ?? playthrough.campaign?.county?.regionId;
    if (region) loads.push(this.ensureOverworld().then(world =>
      world.prepareCountyArt(region, playthrough.rules.destinationId ?? playthrough.campaign?.county?.destinationId)));
    if (!loads.length) return this.beginReplay(playthrough);
    this.playthrough.note = "Loading map data for the replay…";
    return Promise.all(loads).then(
      () => { this.playthrough.note = ""; this.beginReplay(playthrough); },
      (error: unknown) => { this.playthrough.note = `Could not load replay: ${error instanceof Error ? error.message : String(error)}`; },
    );
  }

  private beginReplay(playthrough: Playthrough): void {
    if (this.overworld && !this.overworld.validReplaySite(playthrough)) {
      this.playthrough.note = "This recording names an unavailable or mismatched destination.";
      return;
    }
    this.settleOpenRun("bailout");
    this.prepareCleanRun();
    const setup = structuredClone({ rules: playthrough.rules, campaign: playthrough.campaign });
    this.contract = playthrough.contract && Object.hasOwn(JOB_NAMES, playthrough.contract) ? playthrough.contract : 'standard';
    this.finaleSeconds = Math.max(0, Math.min(30, Number(playthrough.finaleSeconds) || 0));
    this.rules = setup.rules;
    this.campaign = setup.campaign;
    // The recording carries the environment it was played in; replay that, not the county default.
    this.settleCountyEnvironment();
    this.pendingLoadout = playthrough.loadout ?? STOCK_LOADOUT;
    this.recordedWorks = !!playthrough.countyWorks;
    this.recordedDetail = !!playthrough.countyDetail;
    this.recordedWildlife = !!playthrough.wildlife;
    this.recordedSiege = !!playthrough.siege;
    this.recordedAlly = !!playthrough.allied;
    this.recordedTracks = playthrough.trackedArmor === true;
    const id = playthrough.rules.raid ?? 0;
    const clearance = (n?: number) => Number.isInteger(n) && n!>0 && n!<=5 ? n! : 0;
    this.recordedRank = Math.max(id<=4 ? id : 0, clearance(playthrough.commander));
    this.recordedCanada = Math.max(id>4 ? id-4 : 0,clearance(playthrough.canadaRank));
    this.recordedDivine = playthrough.retribution;
    // Replay does not grant visits, clears or earnings, even after stopping playback.
    this.reset("same", true);
    this.syncSessionUrl();
    if (this.town.countyWorks) this.town.countyWorks.ignitionImpacts = playthrough.ignitionImpacts === true;
    this.playthrough.replay(playthrough);
  }

  /** Recording and replay start in active play: binder closed, simulation running. */
  private prepareCleanRun(): void {
    this.hud.closeDebug();
    this.renderer.debug.freeze = false;
    this.syncDebug();
  }

  /** Finish a recording (returned and kept as the last playthrough) or leave a replay. */
  stopPlaythrough(): Playthrough | null {
    return this.playthrough.stop(() => this.playthroughDigest());
  }

  private loadReplay(text: string): void {
    try {
      void this.startReplay(this.playthrough.load(text));
    } catch (error) {
      this.playthrough.note = `Could not load replay: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private playthroughDigest() {
    return playthroughDigest(this.town, this.dozer, this.cash, this.elapsed, this.playthrough.status().step);
  }

  /** Replay the last recording again from its first step, or pause, resume or leave the current replay. */
  private playthroughControl(command: "replay" | "play" | "pause" | "restart" | "exit"): void {
    const target = command === "restart" ? this.playthrough.replayed ?? this.playthrough.last : this.playthrough.last;
    if (command === "exit") this.stopPlaythrough();
    else if (command === "replay" || command === "restart") { if (target) void this.startReplay(target); }
    else if (this.playthrough.replaying && this.playthrough.status().paused !== (command === "pause")) this.playthrough.togglePause();
  }

  obstructionAt(x: number, y: number, radius = 0.7) {
    return obstructionAt(this.town, x, y, radius);
  }

  perfSnapshot() {
    return this.perf.summary();
  }

  jumpCampaignLevel(id: CampaignLevelId): void {
    if (this.urbanDeferred) {
      const before = this.rules;
      void this.ensureUrbanArt().then(() => { if (this.rules === before) this.jumpCampaignLevel(id); });
      return;
    }
    delete this.rules.battle;
    delete this.rules.raid;
    delete this.rules.jointExercise;
    delete this.rules.practice;
    delete this.rules.terrainStudy;
    delete this.rules.cloud;
    this.rules.testMap = undefined;
    this.rules.job = false;
    this.rules.level = id;
    this.retargetCounty(id);
    if (this.rules.kind === "sandbox") {
      this.campaign = null;
      this.reset("same");
      this.syncSessionUrl();
      return;
    }
    this.rules.kind = "challenge";
    if (!this.campaign) this.campaign = startCampaign(this.rules.seed);
    const index = CAMPAIGN_LEVELS.findIndex(level => level.id === id);
    if (index < 0) return;
    this.campaign.levelIndex = index;
    this.campaign.briefing = false;
    this.retargetCounty(id);
    this.reset('same');
    this.syncSessionUrl();
  }

  urbanSnapshot(): Record<string, unknown> | undefined {
    if (!this.campaign) return undefined;
    const level = currentLevel(this.campaign);
    const geography = this.town.nhood.urban;
    if (!geography) return undefined;
    return urbanDebugDump(level, this.town.seed, this.town.buildings, this.town.lots, geography, ARCHETYPES);
  }

  lookAtWorld(x: number, y: number, heading = 0, zoom = 1.15): void {
    this.followRoadCamera = false;
    this.followZoom = zoom;
    this.yardFocus = undefined;
    this.renderer.showNhood = false;
    this.dozer = createDozer(x, y, heading);
    this.renderer.zoom = zoom;
    const focus = cameraFocus(x, y, this.ground(x, y) + .4, this.renderer.zoom);
    this.renderer.camX = focus.x;
    this.renderer.camY = focus.y;
  }

  frameDozer(zoom = this.followZoom): void {
    this.followRoadCamera = false;
    this.followZoom = zoom;
    this.yardFocus = undefined;
    this.renderer.showNhood = false;
    this.renderer.zoom = zoom;
    const focus = cameraFocus(this.dozer.x, this.dozer.y, (this.dozer.elev ?? this.ground(this.dozer.x, this.dozer.y)) + .4, zoom);
    this.renderer.camX = focus.x;
    this.renderer.camY = focus.y;
  }

  lookAtTown(mode: 'overview' | 'street' | 'open' = 'overview'): void {
    this.followRoadCamera = false;
    this.yardFocus = undefined;
    if (mode === 'street') {
      this.renderer.showNhood = false;
      const target = [...this.town.buildings]
        .filter(building => !building.campaignLandmark)
        .sort((a, b) => b.floors - a.floors)[0] ?? this.town.buildings[0];
      if (!target) return;
      this.dozer = createDozer(
        target.x + target.w * target.cellSize * 0.55,
        target.y + 1.1,
        Math.PI / 2,
      );
      return;
    }
    if (mode === 'open') {
      this.renderer.showNhood = false;
      const buildings = this.town.buildings;
      if (!buildings.length) return;
      const maxX = Math.max(...buildings.map(building => building.x + building.w * building.cellSize));
      const maxY = Math.max(...buildings.map(building => building.y + building.d * building.cellSize));
      this.dozer = createDozer(maxX + 6, maxY + 6, -Math.PI / 2);
      return;
    }
    this.renderer.showNhood = true;
  }

  get dozerHidden(): boolean {
    return this.renderer.dozerHidden;
  }

  private frameNhood(dt: number): void {
    void dt;
    const framed = frameTownOverview(this.town, this.app.renderer.width - this.hud.debugDockWidth, this.app.renderer.height);
    this.renderer.zoom = framed.zoom;
    this.renderer.camX = framed.camX;
    this.renderer.camY = framed.camY;
  }

  /** Centre the camera on a screen-space box, zoomed so it fills `fill` of the view. */
  private frameScreenBox(box: { minX: number; minY: number; maxX: number; maxY: number }, fill: number, viewW: number): void {
    const zoom = Math.min(1.15, fill * Math.min(viewW / (box.maxX - box.minX), this.app.renderer.height / (box.maxY - box.minY)));
    this.renderer.zoom = zoom;
    this.renderer.camX = (box.minX + box.maxX) / 2 * zoom;
    this.renderer.camY = (box.minY + box.maxY) / 2 * zoom;
  }

  private setHudHidden(hidden: boolean): void {
    if (this.hudRoot.classList.contains('no-hud') === hidden) return;
    this.hudRoot.classList.toggle('no-hud', hidden);
    this.hudRoot.inert = hidden;
    this.app.canvas.parentElement?.classList.toggle('full-map', hidden);
    this.app.resize();
  }

  private syncHudVisibility(): void {
    const hidden = this.noHud && this.mode === 'play' && !this.hud.root.querySelector('.map-open');
    this.setHudHidden(hidden);
    this.renderer.noHud = hidden;
  }

  private draw(dt: number): void {
    this.syncHudVisibility();
    this.renderer.tasks = this.mode === 'play' && !this.rampage ? this.objectives : undefined;
    // The opaque atlas owns the frame. Keep HUD state fresh for departure.
    if (this.hud.root.getElementsByClassName("map-open").length) {
      this.divineHud?.hide();
      this.response?.legendHud(this.hudRoot, undefined, 0);
      this.campus?.record.hide();
      this.homeYard?.hideGuide();
      this.hud.render(this.hudState());
      return;
    }
    const dock = this.hud.debugDockWidth, viewW = Math.max(160, this.app.renderer.width - dock);
    if (this.yardFocus) {
      const axis = this.input.axis();
      if (axis.throttle || axis.steer || !this.town.yard?.bays.includes(this.yardFocus)) this.yardFocus = undefined;
    }
    const wide = this.mode === 'results' && !!this.encore;
    const root = this.app.canvas.parentElement;
    if (root && wide !== root.classList.contains('wide-shot')) {
      root.classList.toggle('wide-shot', wide);
      this.app.resize();
    }
    if (this.mode === 'results' && this.encore) this.encore.frame(this.renderer, viewW, this.app.renderer.height);
    else this.aimCamera(dt, viewW);
    const shake = this.mode === "play" ? this.shake.step(dt) : { x: 0, y: 0 };
    // Use the same shifted camera for projection and offscreen culling, without
    // feeding the temporary dock offset back into camera-follow interpolation.
    this.renderer.touchMarkers = !!this.touch?.enabled;
    this.renderer.markerFloor = this.hud.controlFloor;
    this.renderer.noticeShowing = this.hud.noticeShowing;
    this.renderer.markerTop = Math.max(this.hud.markerTop, this.divineHud?.markerTop ?? 0);
    this.renderer.camX += dock / 2;
    this.renderer.layout(this.app.renderer.width, this.app.renderer.height, shake.x, shake.y);
    this.flySpotter(this.mode === "play" ? dt : 0);
    const view = this.town.home && this.homeBase ? this.homeBase.communityView(this.town) : this.town;
    const show = this.mode === 'results' ? this.encore : undefined;
    this.renderer.encore = show;
    this.renderer.survival = this.survival;
    this.renderer.draw(show?.world?.view ?? view, show?.world?.driver ?? this.dozer, show?.particles ?? this.particles, this.birds, dt);
    if (this.town.home) this.homeYard?.present(view, this.renderer, this.mode === "play" && !dock);
    this.renderer.camX -= dock / 2;
    this.yardPanel?.tick(dt);
    this.paintHud();
  }

  private paintHud(): void {
    this.hud.render(this.hudState());
    const { markerTop } = this.hud;
    const landing = !!this.renderer.airlift?.active;
    this.worksDesk?.draw(this.mode === 'play' && !landing && !this.noHud && !this.rampage &&
      (!this.playthrough.replaying || !!this.town.countyWorks?.siege?.end) && !this.renderer.debug.freeze && !this.hud.debugDockWidth);
    this.divineHud?.render(this.mode === 'play' && !landing ? this.divine : undefined, markerTop);
    this.campus?.record.render(this.hudRoot, this.mode, markerTop, this.noHud || landing);
    this.response?.legendHud(this.hudRoot, this.mode === 'play' && !landing && !this.noHud ? this.town.pedestrians?.legend : undefined, markerTop);
    this.chicagoSigns?.render(markerTop, this.mode === 'play' && !this.rampage);
    // Wait for the dashboard to appear. At zero opacity the compositor
    // skips the blur and brightness filters until the first real payout.
    if (this.lightCounterOnArrival && (this.renderer.airlift?.hudProgress ?? 1) > .25) {
      this.lightCounterOnArrival = false;
      this.hud.lightCashCounter();
    }
    this.careerStrip?.update(this.careerStripState());
    this.playthroughPanel?.render(this.playthrough.status());
  }

/**
   * The spotter helicopter circles the dozer while its ground station stands, and flies off the map
   * once it is crushed. Drawn only: nothing in the simulation reads where it is.
   */
  private flySpotter(dt: number): void {
    const up = !!this.town.authority?.spotterUp, town = this.town;
    let s = this.renderer.spotter;
    if (!s) {
      if (!up) return;
      s = this.renderer.spotter = { x: town.minX - 14, y: town.minY - 14, z: 9, heading: 0, rotor: 0 };
    }
    this.spotterOrbit += dt * 0.7;
    const tx = up ? this.dozer.x + Math.cos(this.spotterOrbit) * 6 : town.minX - 40;
    const ty = up ? this.dozer.y + Math.sin(this.spotterOrbit) * 6 : town.minY - 40;
    const k = 1 - Math.exp(-dt * (up ? 1.4 : 0.5));
    const dx = (tx - s.x) * k, dy = (ty - s.y) * k;
    if (Math.hypot(dx, dy) > 1e-4) s.heading = Math.atan2(dy, dx);
    s.x += dx;
    s.y += dy;
    s.rotor += dt * 28;
    if (!up && s.x < town.minX - 24) this.renderer.spotter = undefined;
  }

  /** Tower test overview, a framed yard bay, the followed road car, the town overview, or the dozer. */
  private aimCamera(dt: number, viewW: number): void {
    const extracting = this.mode === 'results' && this.town.countyWorks?.siege?.end?.won;
    if ((this.mode === 'play' || extracting) && !this.renderer.showNhood &&
        this.worksDesk?.follow(this.renderer, viewW, this.app.renderer.height)) return;
    if (this.rules.towerTest && (this.towerOverview || this.town.buildings[0]?.coreCollapse?.phase === 'falling')) {
      const b = this.town.buildings[0]!;
      this.frameScreenBox(worldBoundsToScreen(b.x - 7, b.y - 7, b.w * b.cellSize + 14, b.d * b.cellSize + 14, 0, b.floors * 2.35 + 1), .72, this.app.renderer.width);
    } else if (this.yardFocus) this.frameYardBay(this.yardFocus, viewW);
    else if (this.town.roadCar && this.followRoadCamera) this.followCar(this.town.roadCar, dt);
    else if (this.renderer.showNhood) this.frameNhood(dt);
    else {
      if (this.town.works) this.followZoom = this.town.works.fit(viewW, this.app.renderer.height, this.followZoom);
      // In a short touch viewport, leave approach room on both sides of
      // the cab between the instruments and two rows of weapons.
      const edge = Math.min(viewW, this.app.renderer.height);
      const zoom = this.followZoom * (this.town.countyWorks && this.touch?.enabled ?
        Math.min(1, Math.max(.67, edge/464)) : 1);
      if (this.renderer.zoom !== zoom) {
        const scale = zoom / this.renderer.zoom;
        this.renderer.camX *= scale;
        this.renderer.camY *= scale;
      }
      this.renderer.zoom = zoom;
      const focus = cameraFocus(this.dozer.x, this.dozer.y, (this.dozer.elev ?? this.ground(this.dozer.x, this.dozer.y)) + .4, this.renderer.zoom);
      this.town.works?.frame(focus, this.renderer.zoom, viewW, this.app.renderer.height);
      if (this.rules.cloud) this.cloud!.approach(focus, this.dozer.x, this.dozer.y, this.renderer.zoom, viewW, this.app.renderer.height);
      // Limit follow lag on a narrow viewport, including vertical launch velocity.
      const lag = this.town.works && !this.town.works.started ? 0 : Math.exp(-(this.dozer.fall ? 10 : 6) * dt);
      const follow = (at: number, target: number, size: number) => {
        const limit = Math.max(1, size * .28 - 64 * this.renderer.zoom);
        return target + Math.max(-limit, Math.min(limit, (at - target) * lag));
      };
      this.renderer.camX = follow(this.renderer.camX, focus.x, viewW);
      const height = this.app.renderer.height;
      // Keep the blade clear of wrapped ability rows. Limit lag against the
      // exposed map, including when a touch player turns with a full loadout.
      const floor = this.town.countyWorks ? this.hud.controlFloor : 0;
      const ceiling = floor ? this.hud.markerTop : 0;
      const open = Math.max(1, height - floor - ceiling);
      const lift = floor ? (floor - ceiling) / 2 : 0;
      this.renderer.camY = follow(this.renderer.camY, focus.y + lift, open);
      if (this.town.home) this.homeYard?.frameRamp(this.renderer, viewW, this.app.renderer.height);
    }
  }

  /** Frame a bay's asset; a vehicle is framed by its current boxes so a wreck stays in view. */
  private frameYardBay(bay: YardBay, viewW: number): void {
    const asset = bay.asset;
    const height = Math.max(asset.vehicle?.height ?? 1, ...bayBuildings(bay).map(b => churchHeadroom.get(b.archetypeId)?.() ?? b.floors * 2.35 + Math.max(.8, mosqueHeadroom(b.archetypeId))));
    let x = bay.x + asset.clearance, y = bay.y + asset.clearance, w = asset.w, d = asset.d;
    const bounds = bay.vehicle ? vehicleBoxes(bay.vehicle).map(boxBounds) : [];
    if (bounds.length) {
      x = Math.min(...bounds.map(b => b.x)); y = Math.min(...bounds.map(b => b.y));
      w = Math.max(...bounds.map(b => b.x + b.w)) - x; d = Math.max(...bounds.map(b => b.y + b.d)) - y;
    }
    this.frameScreenBox(worldBoundsToScreen(x - 2, y - 2, w + 4, d + 4, 0, height), .78, viewW);
  }

  private followCar(car: { x: number; y: number }, dt: number): void {
    const focus = worldToScreen(car.x, car.y, this.ground(car.x, car.y) + .3);
    const zoom = 0.62;
    this.renderer.zoom = zoom;
    const k = 1 - Math.exp(-8 * dt);
    this.renderer.camX += (focus.x * zoom - this.renderer.camX) * k;
    this.renderer.camY += (focus.y * zoom - this.renderer.camY) * k;
  }

private authorityHud(): HudState["authority"] {
    const authority = this.town.authority;
    if (!authority) return undefined;
    const siege = this.town.countyWorks?.siege;
    if (siege?.locked || siege?.cut) return { level:'offline',text: siege.locked ? 'Command severed' : 'Reinforcements cut' };
    return {
      level: authority.level,
      text: authorityReadout(authority.profile, authority.level, authority.relief === "pending" ? authority.reliefT : undefined),
    };
  }

  private resultRoute() {
    const county = this.campaign?.county;
    if (this.rules.battle || this.rules.siege || this.mode !== 'results' || !this.campaign?.complete || !county || !this.overworld || !this.countyProgress) return;
    const { regionId, index } = county;
    if (isNationalCapital(regionId,county.destinationId)) return { finished: true, cleared: [true] };
    const next = this.countyProgress.nextChallengeCounty(regionId, index);
    const town = next && this.overworld.destinationFor(regionId, next);
    const cleared = Array.from({ length: 7 }, (_, i) => this.countyProgress!.isCleared(regionId, i + 1));
    return {
      finished: cleared.every(Boolean),
      next: town ? { name: town.name, index: town.index, ...this.overworld.postcard(town) } : undefined,
      cleared,
    };
  }

  private hudState(): HudState {
    const route = this.resultRoute();
    return {
      divineResult: this.mode === 'results' && this.divine?.summary(),
      route,
      resubmitted: !!this.rampage || this.resubmission.used,
      survival: this.survival,
      show: this.mode === 'results' && !this.encore?.done ? this.encore : undefined,
      secured: this.settlement?.payout,
      fullClear: this.encore?.show === 'Full Clear',
      forfeited: this.mode === 'results' && !!this.campaign && !this.campaign.complete,
      rampage: this.rampage,
      hasYard: !!this.town.yard,
      focusedTest: this.rules.testMap?.kind === 'asset',
      testMapName: this.testMapName(),
      developmentScenario: !!(this.rules.demo || this.rules.towerTest || this.rules.job || this.rules.ranchFocus || this.town.yard),
      pileResistance: this.dozer.pileResistance,
      job: this.job ? { ...this.job.status(), works: this.town.works, paid: this.job.paid, payout: this.job.payout } : undefined,
      cash: this.cash,
      timeLeft: this.timeLeft,
      elapsed: this.rampage?.seconds ?? this.elapsed,
      session: this.rules.kind,
      district: this.rules.district,
      bladeDown: this.dozer.bladeDown,
      muted: this.audio.muted,
      heat: this.dozer.heat,
      track: this.dozer.track,
      pauseRun: this.mode === "pause" ? {
        cloud: this.campus?.hud,
        divine: this.divine?.balance(),
        escrow: this.rampage?.gross ?? this.escrow,
        place: this.rules.cloud ? "The Cloud" : this.rules.regionId && this.rules.countyIndex
          ? this.overworld?.destinationFor(this.rules.regionId, this.rules.countyIndex, this.rules.destinationId)?.name : undefined,
      } : undefined,
      overlay: this.mode === "play" || this.mode === "shop" ? "none" : this.mode,
      home: !!this.rules.home,
      death: this.death,
      won: this.mode === "results" && (this.campaign ? this.campaign.complete : this.cash >= CASH_TARGET && !this.death),
      cloud: this.campus?.hud,
      fieldNotice: this.fieldNotice,
      authority: this.authorityHud(),
      season: this.town.season,
      climateId: this.town.climate.id,
      weatherDetail: this.town.weatherDetail,
      regionId: this.rules.regionId,
      countyIndex: this.rules.countyIndex,
      destinationId: this.rules.destinationId,
      weather: this.town.weather.condition,
      mapSeed: this.campaign?.county?.mapSeed ?? this.rules.mapSeed ?? this.rules.seed,
      seed: this.rules.seed,
      levelId: this.rules.level,
      levelCard: this.levelCard(),
      campaign: showCampaignHud(this.rules, this.campaign) && this.campaign ? this.campaignHud(this.campaign) : undefined,
    };
  }

  private testMapName(): string | undefined {
    const testMap = this.rules.testMap;
    if (!testMap) return undefined;
    return testMap.kind === 'yard' ? 'All Assets Sandbox' : this.town.yard?.bays[0]?.asset.name ?? 'Asset link needs attention';
  }

  /** The level the menu would generate, for the debug session facts. */
  private levelCard(): HudState["levelCard"] {
    const base = generationLevel(this.rules, this.campaign);
    const level = base && (this.rules.regionId || this.rules.cloud) && (this.placement?.cityPlan || this.placement?.estate) ? regionalLevel(base, this.placement) : base;
    return level ? {
      levelIndex: level.index,
      levelName: ((this.rules.regionId || this.rules.cloud) && this.placement?.cityPlan?.name) || level.name,
      levelId: level.id,
      buildingCount: level.generation.buildingCount,
      landmarkName: level.landmark.label,
      dollarTarget: level.dollarTarget,
      timeLimit: level.timeLimit,
    } : undefined;
  }

  private campaignHud(campaign: CampaignRun): CampaignHud {
    const level = this.levelOf(campaign);
    const command=this.town.countyWorks?.command;
    const base=command?.base;
    const battle = this.town.countyWorks?.siege?.battle;
    const landmark = this.objectives ?? landmarkDemolitionStatus(this.town.buildings, level);
    const county = campaign.county ? this.overworld?.countyAt(campaign.county.regionId, campaign.county.index, campaign.county.destinationId) : undefined;
    return {
      levelIndex: level.index,
      levelName: battle ? 'Battle of Ottawa' : base?.name ?? county?.shortName ?? level.name,
      levelId: level.id,
      landmarkName: base?.call ?? level.landmark.label,
      dollarTarget: level.dollarTarget,
      levelEarned: campaign.levelEarned,
      campaignEarned: campaign.campaignEarned,
      landmarkProgress: landmark.progress,
      landmarkReady: landmark.ready,
      dollarsReady: this.objectives ? this.objectives.salvage >= level.dollarTarget : dollarsReady(campaign, level),
      checklist: this.objectives,
      rehearsal: !!this.rules.siege || !!this.rules.practice || (!!(battle || base) && !this.runPays()),
      battle: !!battle, ottawaWon: county?.destinationId === OTTAWA_ID && !!this.countyProgress?.canadaRank && this.runPays(),
      exercise: !!this.rules.practice && !battle && !base,
      raid: base?.id, unlock: base?.reward,
      medals: battle && this.mode === 'results' ? [battle.order.captured, battle.preserved, battle.isolated] : base && command && this.mode === 'results' ? [command.captured, command.safe, command.joint] : undefined,
      commissioned: county?.regionId==='US-DC' && !!this.countyProgress?.clearance && this.runPays(),
      siege: this.mode === 'results' ? this.town.countyWorks?.siege?.receipt() : undefined,
      publicWorks: this.mode === 'results' ? [this.town.countyWorks?.receipt(),!battle && !base && command?.orders ? command.receipt() : undefined].filter(Boolean).join(' · ') || undefined : undefined,
      victory: campaign.victory,
      complete: campaign.complete,
      buildingCount: level.generation.buildingCount,
      timeLimit: this.town.countyWorks?.siege?.limit ?? level.timeLimit,
    };
  }

  private ensurePerfOverlay(): void {
    if (this.perfEl) {
      this.perfEl.hidden = false;
      return;
    }
    const el = document.createElement("pre");
    el.id = "perf-root";
    document.body.appendChild(el);
    this.perfEl = el;
  }

  private hidePerfOverlay(): void {
    if (this.perfEl) this.perfEl.hidden = true;
  }

  private paintPerf(): void {
    if (!this.perf.enabled || !this.perfEl) return;
    const fps = this.perf.last.frameMs > 0 ? 1000 / this.perf.last.frameMs : 0;
    this.perfEl.textContent = formatPerfOverlay(this.perf.last, fps);
    // Read-only browser inspection bridge; export at 1 Hz, never scan/sort history every frame.
    if (performance.now() - this.perfExportAt > 1000) {
      this.perfEl.dataset.summary = JSON.stringify(this.perf.summary());
      this.perfExportAt = performance.now();
    }
  }

  destroy(): void {
    this.campus?.stop();
    this.worksDesk?.destroy();
    this.divineHud?.destroy();
    this.hud.destroy();
    this.deviceEvents.abort();
    this.syncDevice(false);
    this.meter?.destroy();
    this.homeYard?.destroy();
    this.viewport?.disconnect();
    this.touch?.destroy();
    this.renderer.airlift?.discard();
    window.removeEventListener('keydown', this.toggleHud);
    this.setHudHidden(false);
    window.removeEventListener('pagehide', this.flushOnExit);
    this.detachInput?.();
    this.app.destroy();
  }

  /** UI map changes must disclose that they replace the current run. */
  private confirmReplacement(action: string): boolean {
    this.releaseControls();
    const hasProgress = this.elapsed > 0 || this.cash > 0 || this.campaign !== null || !!this.rules.testMap;
    return !hasProgress || window.confirm(`${action}? This replaces your current run, including its demolition and escrow. You cannot undo this. Cancel to keep playing.`);
  }

  private bindHud(): void {
    this.hud.onDebugStart = async () => {
      if (!this.rules.testMap || this.mode === 'title') {
        if (this.mode !== "title" && !this.confirmReplacement("Enter debug mode on the test map")) return;
        await this.openTestYard();
      } else if (this.mode === 'pause') this.mode = 'play';
      this.releaseControls();
      this.hud.openDebug();
    };
    this.hud.onSkip = () => this.skipShow();
    this.hud.onResultMap = region => {
      const county = this.campaign?.county;
      this.releaseControls();
      this.settleOpenRun('bailout');
      this.encore = undefined;
      this.mode = 'title';
      this.campaign = null;
      this.hud.menu.openResultsMap({ session: this.rules.kind, season: this.town.season, effects: this.rules.weatherDetail,
        regionId: region ? county?.regionId ?? this.rules.regionId : undefined, countyIndex: county?.index ?? this.rules.countyIndex, destinationId: county?.destinationId ?? this.rules.destinationId });
    };
    this.hud.onMixer = host => { void this.audio.mixer(host); };
    this.hud.onPage = () => this.audio.page();
    bindHudSession(this.hud, {
      onMute: () => {
        void this.audio.unlock();
        this.audio.toggleMute();
      },
      onClick: () => { void this.audio.unlock().then(() => this.audio.switchClick()); },
      onUnlockSound: () => this.audio.unlock(),
      onResubmit: () => {
        if (this.rampage || (this.mode !== "play" && this.mode !== "pause") || this.playthrough.replaying) return null;
        const fee = this.resubmission.charge(this.campaign?.spendable ?? this.cash);
        if (fee !== null) {
          this.spendResubmission(fee);
          this.playthrough.noteAction({ kind: "resubmit", fee });
          this.releaseControls();
        }
        return fee;
      },
      onTitleSound: (kind, index) => {
        if (kind === "stamp") this.audio.permitStamp();
        else this.audio.typewriterKey(index);
      },
      onMenu: () => { this.releaseControls(); if (this.mode === "play") this.mode = "pause"; },
      onTitle: () => { this.reports?.finish(); this.releaseControls(); this.settleOpenRun("bailout"); this.campaign = null; this.encore = undefined; this.mode = "title"; },
      onCloud: effects => this.enterCloud(effects),
      onHomeYard: () => this.goHome(),
      onStart: (deploy) => this.deployCounty(deploy),
      onClearProgress: async () => {
        (await this.ensureOverworld()).clearRewards();
        this.career.reset();
        (await this.ensureOverworld()).sharedCountyProgress().clearAll();
      },
      onRaid: () => {
        if(this.mode!=='results' || !this.campaign?.complete || this.playthrough.replaying) return;
        const id=(this.rules.raid??0)+1;
        if(id===5 || id>8)return;
        const practice=!!this.rules.practice || !this.runPays() || !this.countyProgress?.canRaid(id);
        this.rules=parseSessionFromSearch('?raid='+id+(practice?'&practice=1':'')+(this.rules.jointExercise?'&joint=1':''));
        this.campaign=startCampaign(this.rules.seed);
        this.campaign.levelIndex=6;
        this.campaign.season=this.rules.season;
        this.reset('same');
        this.syncSessionUrl();
      },
      onNextLevel: async () => {
        if (!this.campaign || !this.campaign.complete || this.resultRoute()?.finished || this.campaign.victory) return;
        if (this.urbanDeferred) {
          const previous = this.campaign;
          await this.ensureUrbanArt();
          if (this.campaign !== previous || this.mode !== 'results') return;
        }
        this.campaign = this.advanceCounty(this.campaign);
        this.contract = mapJob(this.campaign.county?.destinationId);
        this.rules.seed = this.campaign.levelSeed;
        this.reset("same");
        this.syncSessionUrl();
      },
      onRetryLevel: () => {
        if (!this.campaign) return;
        this.campaign = retryCampaignLevel(this.campaign);
        this.rules.seed = this.campaign.levelSeed;
        this.reset("same");
      },
      onTestYard: () => { if (this.confirmReplacement("Open All-Assets Test Map")) void this.openTestYard(); },
      onResetTest: () => this.reset("same"),
      onResume: () => {
        this.releaseControls();
        if (this.mode === "pause") this.mode = "play";
      },
      onRestart: () => {
        if (this.mode === 'results' && this.resultRoute()?.finished) return;
        if (this.campaign) {
          this.campaign = retryCampaignLevel(this.campaign);
          this.rules.seed = this.campaign.levelSeed;
        }
        this.reset("same");
      },
      onNewSeed: () => this.reset("new"),
      onSession: (kind) => { if (this.confirmReplacement(`Start ${kind === "sandbox" ? "Sandbox" : "Time Challenge"}`)) this.setSession(kind); },
      onDistrict: (id) => this.setDistrict(id),
      onCampaignLevel: (id) => { if (this.confirmReplacement(`Start ${CAMPAIGN_LEVELS.find(level => level.id === id)!.name}`)) this.jumpCampaignLevel(id); },
      onJob: () => { if (this.confirmReplacement("Start Brick Building Demolition")) this.startJob(); },
      onDebugOpen: () => {
        this.unranked = true;
        this.releaseControls();
        void this.ensureYardPanel();
      },
      onDebugToggle: (key, value) => { this.renderer.debug[key] = value; this.syncDebug(); },
      onDebugFloor: (floor) => { this.renderer.debug.maxFloor = floor; this.syncDebug(); },
      onDebugReset: () => { Object.assign(this.renderer.debug, defaultDebugView()); this.syncDebug(); },
      onDebugStep: () => {
        if (this.renderer.debug.freeze && this.mode !== "results" && !this.playthrough.exhausted) this.step(SIM_DT);
      },
    });
  }

  private async openTestYard(): Promise<void> {
    await this.ensureYardPanel();
    this.loadTestMap({ kind: "yard" });
  }

  private async ensureYardPanel(): Promise<void> {
    if (!this.response || this.urbanDeferred) await this.ensureResponse();
    if (this.yardPanel) return;
    this.yardPanelInit ??= this.attachYardPanelOnce();
    await this.yardPanelInit;
  }

  private async attachYardPanelOnce(): Promise<void> {
    try {
      // Test-yard UI stays out of the ordinary player startup chunk.
      const { attachYardPanel } = await import("./yardBindings");
      if (this.yardPanel) return;
      this.yardPanel = attachYardPanel(this.hudRoot, {
        town: () => this.town,
        particles: this.particles,
        dozer: () => this.dozer,
        jump: (x, y) => {
          this.yardFocus = undefined;
          this.followRoadCamera = false;
          this.dozer = createDozer(x, y, -Math.PI / 2);
          this.renderer.showNhood = false;
        },
        frame: (bay) => { this.yardFocus = bay; this.followRoadCamera = false; this.renderer.showNhood = false; },
        followVehicle: (bay) => { if (bay.vehicle) { this.town.roadCar = bay.vehicle; this.followRoadCamera = true; this.yardFocus = undefined; } },
        testAsset: (assetId, variant) => { if (this.confirmReplacement("Open focused asset test map")) this.loadTestMap({ kind: "asset", assetId, variant }); },
        releaseInput: () => this.releaseControls(),
        preview: (bays, valid) => { this.renderer.yardPreview = bays; this.renderer.yardPreviewValid = valid; },
        changed: () => this.renderer.invalidate(),
      }, this.hud.binder);
      this.hud.assetsHost.append(this.yardPanel.root);
      this.yardPanel.root.open = true;
      this.yardPanel.reset();
    } catch (error) {
      this.yardPanelInit = undefined;
      throw error;
    }
  }

  private async attachDebugBridge(): Promise<void> {
    if (!shouldInstallDebugBridge(window.location.search, import.meta.env.DEV)) return;
    const { sceneInspection } = await import("../debug/sceneInspection");
    const inspection = sceneInspection(() => this.town, this.renderer, () => this.dozer, () => this.followRoadCamera, () => ({
      mode: this.mode, seed: this.rules.seed, request: this.rules.testMap, destinationId: this.rules.destinationId,
      binder: structuredClone(this.hud.binder), elapsed: this.elapsed, job: !!this.job,
    }), {
      app: this.app, particles: this.particles, playthrough: this.playthrough,
      control: command => this.playthroughControl(command),
      pause: () => { this.mode = 'pause'; }, edited: () => { this.unranked = true; },
    });
    exposeDebugBridge(createDebugBridge(this.debugHost(inspection)));
  }

  private debugHost(inspection: import("../debug/sceneInspection").SceneInspection): DebugHost {
    return {
      ready: () => !!this.town,
      snapshot: () => this.snapshot(),
      ...inspection,
      urbanSnapshot: () => this.urbanSnapshot(),
      obstructionAt: (x, y, radius) => this.obstructionAt(x, y, radius),
      lookAtWorld: (x, y, heading, zoom) => this.lookAtWorld(x, y, heading, zoom),
      frameDozer: (zoom) => this.frameDozer(zoom),
      lookAtTown: (mode) => this.lookAtTown(mode),
      step: (dt) => { this.unranked = true; this.step(dt); },
      reset: (kind) => this.reset(kind),
      spawnRoadVehicle: () => this.spawnRoadVehicle(),
      spawnPolice: () => this.spawnPolice(),
      jumpCampaignLevel: (id) => this.jumpCampaignLevel(id),
      analyticsStep: (seconds, mode, district) => this.analytics.step(seconds, mode, district),
      finish: (death, won) => { this.unranked = true; this.finish(death, won); },
      inputAxis: () => this.input.axis(),
      startRecording: () => this.startRecording(),
      stopRecording: () => this.stopPlaythrough(),
    };
  }

}

export async function boot(trip?: FirstTrip, audio?: AudioBus): Promise<Game> {
  const root = document.querySelector<HTMLElement>("#game-root");
  const hud = document.querySelector<HTMLElement>("#hud-root");
  if (!root || !hud) throw new Error("Missing #game-root or #hud-root");
  const game = new Game(audio);
  await game.start(root, hud, trip);
  return game;
}
