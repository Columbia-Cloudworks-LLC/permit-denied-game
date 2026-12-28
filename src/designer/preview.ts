import '../render/farms/install';
import '../render/installCityArt';
import { Application } from 'pixi.js';
import { SIM_DT } from '../game/constants';
import { ParticlePool } from '../fx/particles';
import { WorldRenderer } from '../render/WorldRenderer';
import { defaultDebugView } from '../debug/view';
import { CATALOG_CAPTURE_DOZER } from '../debug/catalogCaptureDozer';
import type { IsolateLot } from '../debug/isolateLot';
import { stampRegionalExterior } from '../structure/regionalExterior';
import { dozerSpeed } from '../vehicle/dozer';
import { climateById } from '../world/climate';
import { townSeasonState } from '../world/groundCondition';
import { worldToScreen } from '../world/iso';
import type { SeasonId } from '../world/season';
import { bayVehicles } from '../world/yardCatalog';
import { Keys } from './keys';
import { advanceLot, applyDamageStage, lotStatus, type DamageStage } from './damage';
import type { Subject } from './package';
import { createSmash, createSubjectLot, lotBounds, stepSmash, type SmashSession } from './smash';

/** Render layers the inspector can switch off. They never change simulation state. */
export const VIEW_LAYERS = ['walls', 'floors', 'contents', 'details', 'gear', 'debris', 'effects'] as const;
export const VIEW_OVERLAYS = ['rooms', 'supports', 'collision'] as const;
export type ViewLayer = (typeof VIEW_LAYERS)[number];
export type ViewOverlay = (typeof VIEW_OVERLAYS)[number];

/** Everything about how the subject is shown; none of it is part of the exported package. */
export interface ViewState {
  /** A `ClimateId`, or empty for the package exactly as authored. */
  climateId: string;
  season: SeasonId;
  /** Fade walls and roofs away to show intact interiors. */
  reveal: boolean;
  roofs: boolean;
  /** Highest floor drawn; floors above it are peeled off. */
  maxFloor: number;
  layers: Record<ViewLayer, boolean>;
  overlays: Record<ViewOverlay, boolean>;
  damage: DamageStage;
  /** Fixed steps run after the damage stage, from the "advance" control. */
  extraSteps: number;
  /** Vehicle heading in quarter turns. Buildings have one drawn facing. */
  facing: number;
  /** Vehicle paint variant, 0 or 1. */
  variant: number;
  /** Draw a vehicle's part mounts and parent links. */
  parts: boolean;
}

export function defaultViewState(): ViewState {
  return {
    climateId: '',
    season: 'summer',
    reveal: false,
    roofs: true,
    maxFloor: 99,
    layers: { walls: true, floors: true, contents: true, details: true, gear: true, debris: true, effects: true },
    overlays: { rooms: false, supports: false, collision: false },
    damage: 'intact',
    extraSteps: 0,
    facing: 0,
    variant: 0,
    parts: false,
  };
}

/** Changing any of these means the lot is built again; the rest only redraw. */
const REBUILD_KEYS: readonly (keyof ViewState)[] = ['climateId', 'season', 'damage', 'extraSteps', 'variant'];

/** Apply a preview's climate preset to an isolated lot; an empty preset leaves it as authored. */
export function dressIsolateLot(lot: IsolateLot, dress: Pick<ViewState, 'climateId' | 'season'>): void {
  const climate = climateById(dress.climateId);
  if (!climate) return;
  Object.assign(lot.town, { climate, ...townSeasonState(dress.season, climate) });
  stampRegionalExterior(lot.town.buildings, climate, lot.town.seed);
  lot.town.visualRevision++;
}

/** Build a subject's lot as a view state asks: dressed for its climate, then taken to its damage stage. */
export function buildViewLot(subject: Subject, view: ViewState, particles: ParticlePool): IsolateLot {
  const lot = createSubjectLot(subject, { variant: view.variant });
  dressIsolateLot(lot, view);
  particles.ownerAt = lot.town.debrisOwnerAt;
  particles.reseed(4517);
  applyDamageStage(lot, view.damage, particles);
  advanceLot(lot, particles, view.extraSteps);
  // Stepping clamps the parked dozer onto the lot; move it back so it never ghosts the walls.
  Object.assign(lot.dozer, CATALOG_CAPTURE_DOZER, { vx: 0, vy: 0 });
  return lot;
}

export interface ViewportStatus {
  mode: 'edit' | 'smash';
  standing: number;
  total: number;
  notes: string[];
  zoom: number;
  cash?: number;
  speed?: number;
  seconds?: number;
  rubble?: number;
}

/**
 * The editor's live view: one subject on an isolated lot, drawn by the game's `WorldRenderer`.
 * In edit mode it draws on demand and the author pans and zooms. In smash mode it runs the
 * fixed-step simulation with the dozer under keyboard control.
 */
export class Viewport {
  readonly view = defaultViewState();
  replay?: import('./wreckReplay').Replay;
  mode: 'edit' | 'smash' = 'edit';
  lot: IsolateLot | undefined;
  onStatus: ((status: ViewportStatus) => void) | undefined;
  private subject: Subject | undefined;
  readonly renderer = new WorldRenderer();
  private readonly particles = new ParticlePool();
  readonly input = new Keys();
  /** Camera centre in unscaled screen units, and zoom. */
  frozen = false;
  private queuedSteps = 0;
  private before?: { x: number; y: number; zoom: number };
  camera = { x: 0, y: 0, zoom: 1 };
  private framed = false;
  private smash: SmashSession | undefined;
  private detachInput: (() => void) | undefined;
  private frame = 0;
  private last = 0;
  private owed = 0;

  private constructor(
    private readonly host: HTMLElement,
    private readonly app: Application,
  ) {
    host.replaceChildren(app.canvas);
    this.renderer.isolatedPreview = true;
    app.stage.addChild(this.renderer.root);
    app.canvas.setAttribute('aria-label', 'Asset canvas');
    new ResizeObserver(() => {
      if (this.mode !== 'edit' || !host.isConnected || !host.clientWidth) return;
      // On phones opening a garage panel changes the canvas height, even
      // though the browser viewport itself has not resized.
      if (this.lot?.bay.vehicle && !this.replay && window.innerWidth <= 760) this.fit();
      else this.render();
    }).observe(host);
  }

  static async boot(host: HTMLElement): Promise<Viewport> {
    const app = new Application();
    // The drawing buffer is kept so a snapshot can read the frame that is on screen.
    await app.init({
      width: 640,
      height: 480,
      resolution: 1,
      antialias: false,
      autoStart: false,
      backgroundAlpha: 0,
      preference: 'webgl',
      preserveDrawingBuffer: true,
    });
    app.canvas.tabIndex = 0;
    return new Viewport(host, app);
  }

  size(): { width: number; height: number } {
    return {
      width: Math.max(1, Math.floor(this.host.clientWidth) || 640),
      height: Math.max(1, Math.floor(this.host.clientHeight) || 480),
    };
  }

  /** Show a new subject. The camera is kept when it is the same package being edited. */
  setSubject(subject: Subject | undefined, reframe: boolean): void {
    this.subject = subject;
    if (reframe) this.framed = false;
    if (this.mode === 'smash') this.resetSmash();
    else this.rebuild();
  }

  update(change: Partial<ViewState>): void {
    const rebuild = REBUILD_KEYS.some((key) => key in change && change[key] !== this.view[key]);
    Object.assign(this.view, change);
    if (this.mode === 'smash') {
      this.applyDebug();
      this.renderer.invalidate();
      return;
    }
    if (rebuild) this.rebuild();
    else this.render();
  }

  /** Run the damaged lot on by this many fixed steps. */
  advance(steps: number): void {
    this.update({ extraSteps: this.view.extraSteps + steps });
  }

  private rebuild(): void {
    this.lot = undefined;
    if (this.subject) {
      try {
        this.lot = buildViewLot(this.subject, this.view, this.particles);
      } catch (error) {
        this.lot = undefined;
        this.render();
        throw error;
      }
    }
    this.render();
  }

  fit(): void {
    if (!this.lot) return;
    const box = lotBounds(this.lot),
      { width, height } = this.size();
    this.camera = {
      x: (box.minX + box.maxX) / 2,
      y: (box.minY + box.maxY) / 2,
      zoom: Math.min(
        4,
        0.91 * Math.min((width - 32) / (box.maxX - box.minX), Math.max(100, height - 155) / (box.maxY - box.minY)),
      ),
    };
    const car = this.lot.bay.vehicle, model = this.lot.bay.asset.vehicle;
    let offset = 14;
    if (car && model && !this.replay) {
      const centre = worldToScreen(car.x, car.y, model.height * .42);
      const span = model.length + model.width;
      const sheet = window.matchMedia('(max-width: 760px) and (min-height: 521px)').matches &&
        this.host.closest('.ad-open')?.querySelector('.vg-panel');
      // On a short canvas reserve the two tool rows above the model.
      if (sheet) offset = -52;
      const available = Math.max(65, height - (sheet ? 124 : 190));
      const zoom = Math.min(8, (width - (sheet ? 40 : 96)) / (span * 24), available / (span * 12 + model.height * 15));
      this.camera = { ...centre, zoom: Math.max(0.25, zoom) };
    }
    this.camera.y += offset / this.camera.zoom;
    this.framed = true;
    if (this.mode === 'edit') this.render();
  }

  private applyDebug(): void {
    const { view, renderer } = this;
    if (this.mode === 'smash') {
      Object.assign(renderer.debug, defaultDebugView(), { vehicles: true });
      return;
    }
    Object.assign(renderer.debug, defaultDebugView(), view.layers, view.overlays, {
      reveal: view.reveal,
      roofs: view.roofs,
      maxFloor: view.maxFloor,
      vehicles: true,
      terrain: false,
      roads: false,
    });
  }

  private applyCamera(): void {
    this.renderer.zoom = this.camera.zoom;
    this.renderer.camX = this.camera.x * this.camera.zoom;
    this.renderer.camY = this.camera.y * this.camera.zoom;
  }

  /** Draw the edit view once. Fades are given a long step so they arrive settled. */
  render(): void {
    const { width, height } = this.size();
    if (this.app.renderer.width !== width || this.app.renderer.height !== height)
      this.app.renderer.resize(width, height);
    const lot = this.replay?.lot ?? this.lot;
    if (!lot) {
      this.renderer.root.visible = false;
      this.app.render();
      return;
    }
    this.renderer.root.visible = true;
    if (!this.framed) {
      this.fit();
      return;
    }
    if (!this.replay) for (const vehicle of bayVehicles(lot.bay)) {
      const heading = (this.view.facing * Math.PI) / 2;
      if (vehicle.heading !== heading || vehicle.debugParts !== this.view.parts) {
        vehicle.heading = heading;
        vehicle.debugParts = this.view.parts;
        vehicle.revision++;
      }
    }
    this.applyDebug();
    this.applyCamera();
    this.renderer.invalidate();
    if(this.replay?.lot.bay.vehicle?.custom){
      const event=this.replay.lastCue();
      if(event&&this.replay.frame-event.frame<10){
        const cue=this.replay.run.plan.cues.find(c=>c.id===event.cue);
        this.renderer.camX+= (cue?.shake??0)*Math.sin(this.replay.frame*2.4)*(10-this.replay.frame+event.frame);
      }
    }
    this.renderer.layout(width, height, 0, 0);
    this.renderer.draw(lot.town, lot.dozer, this.replay?.fx ?? this.particles, [], 10, !!this.replay && !this.replay.trial.parked);
    this.app.render();
    this.report();
  }

  private report(): void {
    const lot = this.lot;
    if (!lot || !this.onStatus) return;
    const status: ViewportStatus = { mode: this.mode, ...lotStatus(lot), zoom: this.camera.zoom };
    if (this.smash)
      Object.assign(status, {
        cash: this.smash.cash,
        speed: dozerSpeed(lot.dozer),
        seconds: this.smash.ticks * SIM_DT,
        rubble: lot.town.rubble.length,
      });
    this.onStatus(status);
  }

  /** Enter the sandbox: a larger lot, the dozer south of the subject, and the simulation running. */
  startSmash(): void {
    if (!this.subject || this.mode === 'smash') return;
    this.before = { ...this.camera };
    this.mode = 'smash';
    this.detachInput = this.input.attach(window);
    this.resetSmash();
    this.app.canvas.focus();
    this.last = performance.now();
    this.owed = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Rebuild the sandbox lot from the current draft: every wall, the dozer and the cash back to the start. */
  resetSmash(): void {
    if (!this.subject || this.mode !== 'smash') return;
    this.owed = 0;
    this.frozen = false;
    this.queuedSteps = 0;
    this.smash = createSmash(this.subject, this.view.variant);
    this.lot = this.smash.lot;
    dressIsolateLot(this.lot, this.view);
    this.particles.clear();
    this.particles.ownerAt = this.lot.town.debrisOwnerAt;
    this.particles.reseed(4517);
    this.input.reset();
    const at = worldToScreen(this.lot.dozer.x, this.lot.dozer.y - 5);
    this.camera = { x: at.x, y: at.y, zoom: Math.max(0.7, Math.min(1.9, this.size().width / 430, this.camera.zoom)) };
    this.applyDebug();
    this.renderer.invalidate();
    this.report();
  }

  /** Leave the sandbox and go back to the edit view of the same draft. */
  stopSmash(): void {
    if (this.mode !== 'smash') return;
    cancelAnimationFrame(this.frame);
    this.detachInput?.();
    this.detachInput = undefined;
    this.smash = undefined;
    this.mode = 'edit';
    this.particles.clear();
    if (this.before) this.camera = this.before;
    this.before = undefined;
    this.rebuild();
  }

  step() {
    this.frozen = true;
    this.queuedSteps++;
  }
  private readonly tick = (now: number): void => {
    const session = this.smash;
    if (this.mode !== 'smash' || !session) return;
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.frozen && !this.queuedSteps) return;
    if (this.queuedSteps) {
      this.owed = SIM_DT;
      this.queuedSteps--;
    } else this.owed += dt;
    // A slow display may advance four ticks per frame. It can skip every exact
    // multiple of six, so report whenever we cross a tenth of a second.
    const before = Math.floor(session.ticks / 6);
    for (let steps = 0; this.owed >= SIM_DT && steps < 4; steps++) {
      const axis = this.input.axis();
      stepSmash(session, { throttle: axis.throttle, steer: axis.steer, blade: this.input.blade() }, this.particles);
      this.owed -= SIM_DT;
    }
    if (this.owed > SIM_DT * 4) this.owed = 0;
    const { width, height } = this.size();
    if (this.app.renderer.width !== width || this.app.renderer.height !== height)
      this.app.renderer.resize(width, height);
    // Ease the camera after the dozer, looking a little ahead of it.
    const dozer = session.lot.dozer,
      target = worldToScreen(dozer.x + Math.cos(dozer.heading) * 2, dozer.y + Math.sin(dozer.heading) * 2);
    const ease = 1 - Math.exp(-dt * 5);
    this.camera.x += (target.x - this.camera.x) * ease;
    this.camera.y += (target.y - this.camera.y) * ease;
    this.applyCamera();
    this.renderer.layout(width, height, 0, 0);
    this.renderer.draw(session.lot.town, dozer, this.particles, [], dt, true);
    this.app.render();
    if (this.frozen || Math.floor(session.ticks / 6) !== before) this.report();
  };

  /** Scale the view about a point given in pixels from the canvas centre. */
  zoomBy(factor: number, ox = 0, oy = 0): void {
    const zoom = Math.min(8, Math.max(0.25, this.camera.zoom * factor));
    this.camera.x += ox / this.camera.zoom - ox / zoom;
    this.camera.y += oy / this.camera.zoom - oy / zoom;
    this.camera.zoom = zoom;
    if (this.mode === 'edit') this.render();
  }

  /** Review contact sheet, read from the isolated renderer with no editor overlays. */
  testPicture(): string {
    const capture = document.createElement('canvas');
    capture.width = 384;
    capture.height = Math.round((384 * this.app.canvas.height) / this.app.canvas.width);
    capture.getContext('2d')!.drawImage(this.app.canvas, 0, 0, capture.width, capture.height);
    return capture.toDataURL();
  }

  /** The view as it is drawn now, as a PNG. */
  snapshot(): Promise<Blob> {
    if (this.mode === 'edit') this.render();
    return new Promise((resolve, reject) =>
      this.app.canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('The canvas could not be read'))),
        'image/png',
      ),
    );
  }
}
