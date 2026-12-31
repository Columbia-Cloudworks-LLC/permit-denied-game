import { gameUpdates } from '../pwa/update';
import { OTTAWA_ID, isNationalCapital } from '../game/nationalCapital';
import { cityContract } from '../game/cityContracts';
import { TRIP_LIGHT, tripLight } from './tripLight';
import { lastStop } from '../game/lastStop';
import './dispatchDesk.css';
import { mountTitleReel } from './titleReel';
import { clockValue } from './instrumentValues';
import { displayMode, type DisplayMode } from '../game/device';
import { isDensity, preferredTraffic, rememberTraffic, TRAFFIC } from '../game/trafficPreference';
import { TITLE } from '../game/constants';
import { PermitIntro, permitDocument, type PermitSound } from './permitIntro';
import { type CountyDeployment, type SessionKind } from '../game/session';
import type { CountyProgress } from '../game/countyProgress';
import { legalConditions } from '../world/climate';
import { isWeatherCondition, isWeatherDetail, SEASONS, type SeasonId, type WeatherConditionId, type WeatherDetail } from '../world/season';
import type { CountyViewState } from './overworldMap';
import type { AtlasData } from '../world/atlas';
import type { AtlasState, AtlasView } from './atlasView';
import { MENU_LABELS as L, MODE_LABELS } from '../game/menuLabels';
import { labeledMenuButton, MENU_ICONS, soundButtonContent } from './menuIcons';
import { glyph } from './glyph';

type MapMenu = typeof import('../game/mapMenu');
type Page = 'home' | 'overworld' | 'region' | 'controls' | 'about' | 'cities' | 'equipment' | 'settings' | 'reset';

/** The running game's setup, adopted when the pause menu opens. */
export interface MenuSetup {
  cloud?: import('../world/cloud/status').CloudHud;
  divine?: string;
  checklist?: import('../game/objectives').Checklist;
  session: SessionKind;
  season?: SeasonId;
  effects?: WeatherDetail;
  regionId?: string;
  /** The county being played, so the paused map can mark it and offer Resume. */
  countyIndex?: number;
  destinationId?: string;
  weather?: WeatherConditionId;
  mapSeed?: number;
  /** The Home Yard is running: the pause menu offers no bailout, dispatch replaces nothing. */
  home?: boolean;
  place?: string;
  clock?: number;
  elapsedClock?: boolean;
  escrow?: number;
}

/** The county run the pause menu was opened over. Browsing the map never ends it. */
interface RunningCounty {
  regionId: string;
  countyIndex: number;
  destinationId?: string;
  weather: WeatherConditionId;
  mapSeed: number;
}
export interface MenuActions {
  works?(): Promise<void> | void;
  cloud?(effects: WeatherDetail): Promise<void> | void;
  page?(page: Page | null, host?: HTMLElement): void;
  abortMap?(region: boolean): void;
  resume(): void;
  start(deploy: CountyDeployment): void;
  /** Weather roll for one overworld visit; defaults to a random draw. */
  mapSeed?(): number;
  restart(): void;
  debug?(): void;
  title(): void;
  mute(): void;
  click(): void;
  mixer?(host: HTMLElement): void;
  pageSound?(): void;
  unlockSound(): Promise<void>;
  titleSound(kind: PermitSound, index: number): void;
  /** Main menu → Clear Progress, after the player confirms: erase county clears and the career profile. */
  clearProgress?(): void | Promise<void>;
  /** Title: roll into the Home Yard. Pause during a run: bail out to it. */
  homeYard?(): void;
}

const publisher = '<a class="publisher-brand" href="https://columbiacloudworks.com/" target="_blank" rel="noopener noreferrer"><img src="/brand/Columbia-Cloudworks-Icon-Small.png" width="28" height="28" alt="" /><span>Columbia Cloudworks LLC</span></a>';
const facebookUrl = import.meta.env.VITE_FACEBOOK_PAGE_URL;
const facebookLink = facebookUrl ? '<a class="menu-social" data-facebook-link target="_blank" rel="noopener noreferrer" aria-label="PERMIT DENIED on Facebook (opens in a new tab)"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1877f2"/><path d="M13.6 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5H17V4.9c-.3 0-1.4-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.4V11H7.5v3h2.8v8z" fill="#fff"/></svg><span>Facebook</span></a>' : '';
const copyright = '<span>© 2026</span>' + publisher + '<span>All rights reserved.</span>';


/** Two clicks on the same map shape within this many milliseconds open it. */
const DOUBLE_MS = 450;

/** The confirmation behind the main menu's Clear Progress: what goes, what stays, and no way back. */
const RESET_HTML = `<p class="caution run-ends">${MENU_ICONS.caution}<span>This erases your saved progress in this browser. It cannot be undone.</span></p><dl class="reset-list"><div><dt>Erased</dt><dd>Every county you have cleared, your travel journal and favorites: the atlas goes back to unmarked and every capitol locks again.</dd></div><div><dt>Erased</dt><dd>Your career: banked cash, Heavy Shop upgrades, Skunkworks attachments, liveries and range tiers. The dozer goes back to stock.</dd></div><div><dt>Kept</dt><dd>Sound and privacy settings.</dd></div></dl><div class="reset-actions"><button class="primary" data-nav="back">Keep My Progress</button><button class="danger" data-menu-action="clear-progress">Erase Everything</button></div>`;

const dollars = (value = 0) => '$' + Math.floor(value).toLocaleString('en-US');

function preference(key: string): string | null {
  try { return localStorage.getItem('pd.' + key); } catch { return null; }
}

function remember(key: string, value: string): void {
  try { localStorage.setItem('pd.' + key, value); } catch { /* Keep in-session changes. */ }
}
function tile(attrs: string, icon: string, label: string, extra = ''): string {
  return `<button type="button" class="menu-tile" ${attrs}>${icon}<span>${label}</span>${extra}</button>`;
}

/** One navigation and focus owner for keyboard, mouse and touch menus. */
export class OperatorMenu {
  readonly root = document.createElement('section');
  private body: HTMLElement;
  private heading: HTMLElement;
  private mode: 'title' | 'pause' | null = null;
  private page: Page = 'home';

  get equipmentDetails(): HTMLElement | null {
    return this.page === 'equipment' ? this.body.querySelector<HTMLElement>('.equipment-details') : null;
  }

  private session: SessionKind = 'sandbox';
  private contract?: CountyDeployment['contract'];
  private light = tripLight(new URLSearchParams(location.search).get('daylight') ?? preference('daylight'));
  private season: SeasonId = 'summer';
  private traffic = preferredTraffic();
  private legendSite?: string;
  display = displayMode(preference('display'));
  haptics = preference('haptics') === 'on';
  keepAwake = preference('keepAwake') !== 'off';
  onDisplay?: (mode: DisplayMode) => void;
  private effects: WeatherDetail = 'on';
  /** One overworld visit: weather is rolled per county on map load; overrides live only here. */
  private mapSeed = 0;
  private readonly weatherOverrides = new Map<string, WeatherConditionId>();
  /** Atlas UI and district summaries, prefetched on intent to play. */
  private ow?: MapMenu;
  private progress?: CountyProgress;
  private atlas?: AtlasData;
  /** The state or province picked on the continental atlas; none until the player picks one. */
  private regionId?: string;
  /** The county picked on the state sheet; none until the player picks one. */
  private countyIndex?: number;
  private destinationId?: string;
  /** The atlas DOM, from the overworld chunk. */
  private atlasView?: AtlasView;
  /** Bumped by every map-open request, so a late load cannot clobber a newer one. */
  private mapRequest = 0;
  /** Last map pick, so a second click on the same shape within DOUBLE_MS opens it. */
  private lastPick?: { key: string; at: number };
  private running?: RunningCounty;
  /**
   * The paused game's mode, season and effects. New Game edits a draft in `session`/`season`/
   * `effects`; the run maps restore from this copy so a canceled draft never leaks into them.
   */
  private runningSetup?: { session: SessionKind; season: SeasonId; effects: WeatherDetail };
  /** The map was opened over a paused run (World Map, State Map), not as a fresh New Game. */
  private runMap = false;
  private muted = false;
  private home = false;
  private readonly intro = new PermitIntro();
  private stopReel?: () => void;
  private introVersion = 0;

  private paused?: MenuSetup;
  private confirm?: { action: () => void; focus: Element | null };
  private introduced = false;
  private skipStamp = preference('skipStamp') === 'true';
  private defaultEffects = preference('weatherDetail') ?? 'on';

  private playIntro(skip = false): void {
    const paper = this.body.querySelector<HTMLElement>('.permit-paper');
    if (paper) this.intro.play(paper, (kind, index) => {
      if (!document.hidden) this.actions.titleSound(kind, index);
    }, skip || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  private replayIntro(): void {
    if (!this.body.querySelector('.permit-ready')) {
      this.playIntro(true);
      return;
    }
    const version = ++this.introVersion;
    const play = () => { if (version === this.introVersion && this.mode === 'title' && this.page === 'home') this.playIntro(); };
    void this.actions.unlockSound().then(play, play);
  }

  constructor(parent: HTMLElement, private actions: MenuActions) {
    if (preference('instruments') === 'detailed') parent.classList.add('field-labels');
    this.root.className = 'operator-menu';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'operator-heading');
    this.root.innerHTML = `<div class="console-panel"><div class="menu-heading"><div><h1 id="operator-heading" tabindex="-1"></h1></div><button data-nav="back" aria-label="Back">← Back</button></div><div class="menu-body"></div><footer class="nameplate"><div class="copyright">${copyright}</div><nav class="legal-links" aria-label="Legal and privacy"><a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a><a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Use</a><a href="/privacy#settings" data-privacy-settings>Privacy Settings</a></nav></footer></div>`;
    this.body = this.root.querySelector('.menu-body')!;
    this.heading = this.root.querySelector('#operator-heading')!;
    parent.append(this.root);
    this.root.addEventListener('click', e => this.onClick(e));
    this.body.addEventListener('change', e => {
      const input = e.target as HTMLSelectElement;
      if (input.name === 'siege-route') {
        for (const a of this.body.querySelectorAll<HTMLAnchorElement>('.drill-list a')) {
          const params = new URLSearchParams(a.search);
          params.set('siege', input.value);
          a.search = params.toString();
        }
        return;
      }
      if (input.name === 'uc-job') {
        const id = input.value;
        this.contract = cityContract(id, this.destinationId) ? id : undefined;
      }
      this.setupFields[input.id]?.(input.value);
    });
    for (const type of ['pointerover', 'focusin'] as const) this.root.addEventListener(type, e => {
      // Warm the atlas before the click lands, so Play unfolds it without a pause.
      if ((e.target as Element).closest?.('[data-menu-action="open-map"]')) void this.loadMap().catch(() => undefined);
    });
    // Handle menu navigation before focused controls consume the key.
    this.root.addEventListener('keydown', e => this.onKey(e), true);
  }

  private onClick(e: MouseEvent): void {
    if (this.leaving || (this.confirm && !(e.target as Element).closest('.exit-slip'))) return;
    if ((e.target as Element).closest('[data-replay-permit]')) { this.replayIntro(); return; }
    if (this.pickMapTarget(e.target as Element, 'click')) { this.actions.click(); return; }
    const button = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    this.actions.click();
    const nav = button.dataset.nav;
    if (nav) this.actions.pageSound?.();
    if (nav === 'back') this.back();
    else if (nav) this.navigate(nav as Page);
    const action = button.dataset.menuAction;
    if (action) this.menuActs[action]?.();
    const pick = button.dataset.pick;
    if (pick && button.dataset.value) this.setupFields[pick]?.(button.dataset.value);
  }

  private readonly menuActs: Record<string, () => void> = {
    raids: () => {
      const panel=this.body.querySelector<HTMLDialogElement>('.raids');
      if (!panel) return;
      panel.showModal();
      void import('./raidRoom').then(({fillRoom})=>{if(panel.isConnected)fillRoom(panel);},()=>{
        panel.querySelector('p')!.textContent='Command could not load. Reopen this panel to try again.';
      });
    },
    'close-raids': () => this.body.querySelector<HTMLDialogElement>('.raids')?.close(),
    sieges: () => this.body.querySelector<HTMLDialogElement>('.drill-list')?.showModal(),
    'close-sieges': () => this.body.querySelector<HTMLDialogElement>('.drill-list')?.close(),
    works: () => {
      if (this.mode === 'title' && this.page === 'home') void this.openSpecial(true);
    },
    cloud: () => {
      if (this.mode === 'title' && this.page === 'home') void this.openSpecial();
    },
    resume: () => this.actions.resume(),
    'abort-world': () => this.checkOut('Abort mission and return to World Map?', 'Abort Mission', () => this.actions.abortMap?.(false)),
    'abort-state': () => this.checkOut(`Abort mission and return to ${this.destinationId === OTTAWA_ID ? 'Ontario' : 'State Map'}?`, 'Abort Mission', () => this.actions.abortMap?.(true)),
    'abort-yard': () => this.checkOut('Abort mission and return to Home Yard?', 'Abort Mission', () => this.actions.homeYard?.()),
    restart: () => this.checkOut('Restart this site?', 'Restart', () => this.actions.restart()),
    stay: () => this.dismiss(),
    leave: () => {
      const pending = this.confirm;
      this.dismiss();
      pending?.action();
    },
    debug: () => this.actions.debug?.(),
    title: () => this.checkOut('Return to main menu?', 'Leave', () => this.actions.title()),
    mute: () => this.actions.mute(),
    revisit: () => this.openMap(true),
    gazetteer: () => this.world.findPlace(this.world.sharedCountyProgress(), this.session, place => {
      this.regionId = place.regionId;
      this.countyIndex = place.index;
      this.destinationId = place.id;
      this.lastPick = undefined;
      this.navigate('region');
      this.body.querySelector<HTMLElement>(`.atlas-sheet [data-stop-id="${place.id}"]`)?.focus({ preventScroll: true });
    }, () => this.menuActs['home-yard']()),
    'open-map': () => this.openMap(),
    'world-map': () => this.openRunMap('overworld'),
    'state-map': () => this.openRunMap('region'),
    'open-region': () => this.openRegion(),
    'clear-stop': () => {
      const target = this.body.querySelector<HTMLElement>('.stop-target[aria-pressed=true]');
      this.lastPick = undefined;
      this.countyIndex = undefined;
      this.destinationId = undefined;
      this.atlasView?.selectCounty(this.atlasState());
      target?.focus();
    },
    'shuffle-trip': () => {
      if (!this.regionId || !this.countyIndex) return;
      const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
      this.season = pick(SEASONS);
      this.light = tripLight(pick(Object.keys(TRIP_LIGHT)));
      this.weatherOverrides.set(this.world.countyId(this.regionId, this.countyIndex), pick(this.legalWeather(this.countyIndex)));
      this.refreshSheet('[data-menu-action=shuffle-trip]');
    },
    'cycle-weather': () => this.cycleWeather(),
    deploy: () => this.deploy(),
    'home-yard': () => this.home ? this.actions.resume() : this.checkOut('Return to Home Yard?', 'Leave', () => this.actions.homeYard?.()),
    'clear-progress': async () => {
      const button = this.body.querySelector<HTMLButtonElement>('[data-menu-action="clear-progress"]')!;
      button.disabled = true;
      try {
        await this.actions.clearProgress?.();
      } catch {
        if (!button.isConnected) return;
        button.disabled = false;
        button.textContent = 'Could not clear progress. Try again';
        return;
      }
      if (!button.isConnected) return;
      this.body.innerHTML = '<p class="reset-done" role="status">Progress cleared. The atlas is unmarked and the dozer is stock again.</p><button class="primary" data-nav="home">Back to the Main Menu</button>';
      this.body.querySelector<HTMLElement>('button')?.focus();
    },
  };

  /**
   * Region and county shapes are SVG paths, so clicks and Enter route here, not through buttons.
   * A second click on the same shape within DOUBLE_MS (or Enter on the selected one) opens it:
   * a region opens its state sheet, an unlocked county deploys.
   */
  private pickMapTarget(target: Element, via: 'click' | 'key'): boolean {
    if (this.page === 'overworld' && target.closest('[data-capital]')) {
      this.lastPick = undefined;
      const ottawa = target.closest('[data-capital="ottawa"]');
      this.regionId = ottawa ? 'CA-ON' : 'US-DC';
      this.countyIndex = ottawa ? 7 : 6;
      this.destinationId = ottawa ? OTTAWA_ID : 'gn-4140963';
      this.navigate('region');
      return true;
    }
    if (this.page === 'overworld' && target.closest('[data-atlas-home]')) {
      this.lastPick = undefined;
      this.menuActs['home-yard']();
      return true;
    }
    const stop = target.closest<HTMLElement>('[data-stop-id]');
    if (stop && this.page === 'region') {
      const index = Number(stop.dataset.index);
      const now = performance.now();
      const key = stop.dataset.stopId!;
      const double = this.lastPick?.key === key && now - this.lastPick.at < DOUBLE_MS;
      this.lastPick = double ? undefined : { key, at: now };
      this.selectCounty(index, key);
      if (double) this.isRunningCounty(index) ? this.actions.resume() : this.deploy();
      return true;
    }
    const region = target.closest<SVGElement>('[data-region-id]');
    const county = target.closest<SVGElement>('[data-county-index]');
    const key = this.page === 'overworld' && region?.dataset.regionId ? `r:${region.dataset.regionId}`
      : this.page === 'region' && county?.dataset.countyIndex ? `c:${county.dataset.countyIndex}` : '';
    if (!key) return false;
    const now = performance.now();
    const selected = key === (this.page === 'overworld' ? `r:${this.regionId}` : `c:${this.countyIndex}`);
    const double = via === 'key' ? selected : !!this.lastPick && this.lastPick.key === key && now - this.lastPick.at < DOUBLE_MS;
    this.lastPick = double ? undefined : { key, at: now };
    if (this.page === 'overworld') {
      if (!this.world.regionById(region!.dataset.regionId)) return false;
      this.selectRegion(region!.dataset.regionId!);
      if (double) this.openRegion();
    } else {
      this.selectCounty(Number(county!.dataset.countyIndex));
      if (double) this.isRunningCounty(this.countyIndex) ? this.actions.resume() : this.deploy();
    }
    return true;
  }

  /** The map UI and road atlas, with a schematic fallback when the map data is unavailable. */
  private async loadMap(): Promise<MapMenu> {
    const ow = this.ow ?? await import('../game/mapMenu');
    this.ow = ow;
    this.atlas = await ow.loadAtlas();
    return ow;
  }

  /** A slow import should leave the menu usable. Navigation cancels its status too. */
  private requestMap(show: (world: MapMenu) => void): void {
    const request = ++this.mapRequest;
    const status = this.body.querySelector<HTMLElement>('.cloud-status, .map-error');
    const timer = setTimeout(() => {
      if (status && request === this.mapRequest) status.textContent = 'Opening the atlas…';
    }, 200);
    void this.loadMap().then(world => {
      clearTimeout(timer);
      if (request === this.mapRequest && this.mode && this.page === 'home') show(world);
    }, () => {
      clearTimeout(timer);
      if (request !== this.mapRequest) return;
      const error = status ?? this.body.appendChild(document.createElement('p'));
      error.classList.add('map-error');
      error.setAttribute('role', 'alert');
      error.textContent = 'Could not open the atlas. Check your connection and try again.';
    });
  }

  /** A fresh map visit forgets the previous view and picks. */
  private resetMapView(): void {
    this.atlasView?.reset();
    this.lastPick = undefined;
  }

  /** Leave the receipt for the completed region or the world overview. */
  openResultsMap(setup: MenuSetup): void {
    this.show('title');
    this.adoptSetup(setup, false);
    this.openMap(false, setup);
  }

  private openMap(revisit = false, finished?: MenuSetup): void {
    this.requestMap(() => {
      this.mapSeed = (this.actions.mapSeed?.() ?? Math.floor(Math.random() * 0x100000000)) >>> 0;
      this.weatherOverrides.clear();
      const last = preference('season');
      if (!finished && last && (SEASONS as readonly string[]).includes(last)) this.season = last as SeasonId;
      this.resetMapView();
      this.regionId = undefined;
      this.countyIndex = undefined;
      this.destinationId = undefined;
      this.runMap = false;
      this.effects = isWeatherDetail(this.defaultEffects) ? this.defaultEffects : 'on';
      if (finished?.regionId && this.world.regionById(finished.regionId)) {
        this.regionId = finished.regionId;
        this.countyIndex = finished.countyIndex;
        this.destinationId = finished.destinationId;
        this.navigate('region');
        if (isNationalCapital(this.regionId,this.destinationId)) this.atlasView?.showDistrictRequirements();
        return;
      }
      const stop = revisit && this.world.recentPlaces()[0];
      if (stop) {
        this.regionId = stop.regionId;
        this.countyIndex = stop.index;
        this.destinationId = stop.id;
      }
      this.navigate(stop ? 'region' : 'overworld');
    });
  }

  /**
   * Pause → World Map or State Map. The run stays paused underneath; the map keeps the run's
   * mode, season and weather roll, and the running county shows its actual weather.
   */
  private openRunMap(target: 'overworld' | 'region'): void {
    this.requestMap(ow => {
      if (this.mode !== 'pause') return;
      const run = this.running;
      if (this.runningSetup) ({ session: this.session, season: this.season, effects: this.effects } = this.runningSetup);
      this.weatherOverrides.clear();
      this.resetMapView();
      if (run) {
        this.mapSeed = run.mapSeed;
        this.regionId = run.regionId;
        this.countyIndex = run.countyIndex;
        this.destinationId = run.destinationId;
        this.weatherOverrides.set(ow.countyId(run.regionId, run.countyIndex), run.weather);
      } else {
        this.mapSeed = (this.actions.mapSeed?.() ?? Math.floor(Math.random() * 0x100000000)) >>> 0;
        this.regionId = undefined;
        this.countyIndex = undefined;
        this.destinationId = undefined;
      }
      this.runMap = true;
      this.navigate(run && target === 'region' ? 'region' : 'overworld');
    });
  }

  /**
   * The paused run's county, but only on the run's own maps (from the pause menu). A New Game
   * map is a fresh setup: its counties can only be deployed, never resumed.
   */
  private runCountyHere(): number | undefined {
    const run = this.running;
    return this.mode === 'pause' && this.runMap && run && run.regionId === this.regionId ? run.countyIndex : undefined;
  }

  /**
   * Resume and Restart belong to the paused run, so they apply only while the sheet shows the
   * run's own mode. Switched to the other mode, the run's county is a fresh deployment like any
   * other: it deploys, warns that it ends the run, or stays locked as that mode decides. The
   * county keeps its "playing now" outline either way.
   */
  private isRunningCounty(index: number | undefined): boolean {
    return index !== undefined && this.runCountyHere() === index && this.session === this.runningSetup?.session &&
      this.world.destinationFor(this.regionId!, index, this.running?.destinationId)?.id ===
      this.world.destinationFor(this.regionId!, index, this.destinationId)?.id;
  }

  /** Only the map pages read this; they render after the chunk has loaded. */
  private get world(): MapMenu {
    if (!this.ow) throw new Error('Overworld map used before its chunk loaded');
    return this.ow;
  }

  /** Skies the county's climate can roll in the map's season: a desert winter offers no snow, a northern one no haboob. */
  private legalWeather(index: number): WeatherConditionId[] {
    return legalConditions(this.world.countyClimate(this.regionId ?? '', index, this.destinationId), this.season);
  }

  /**
   * The county's sky: this visit's pick while its climate still allows it in the season, else
   * the map-load roll. The county being played keeps the weather it is running.
   */
  private countyWeather(index: number): WeatherConditionId {
    const regionId = this.regionId ?? '';
    const picked = this.weatherOverrides.get(this.world.countyId(regionId, index));
    if (picked && ((this.isRunningCounty(index) && this.runningSetup?.season === this.season) || this.legalWeather(index).includes(picked))) return picked;
    const prior = preference('sky.' + regionId + '.' + index);
    if (!picked && prior && isWeatherCondition(prior) && this.legalWeather(index).includes(prior)) return prior;
    return this.world.countyWeather(this.mapSeed, this.season, regionId, index, this.destinationId);
  }

  private countyView(): CountyViewState {
    const current = this.runCountyHere();
    return { light: this.light, contract: this.contract, kind: this.session, traffic: this.traffic,
      legends: !!this.legendSite && this.legendSite === this.destinationId, season: this.season, selected: this.countyIndex, destinationId: this.destinationId, current, weather: index => this.countyWeather(index) };
  }

  /** Keep the paused atlas mounted so cancel restores the same view, selection and focus. */
  private checkOut(question: string, label: string, action: () => void): void {
    if (!this.paused || this.home) { action(); return; }
    if (this.confirm) return;
    this.confirm = { action, focus: document.activeElement };
    const dialog = document.createElement('div');
    dialog.className = 'exit-slip';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'exit-title');
    dialog.setAttribute('aria-describedby', 'exit-message');
    dialog.innerHTML = `<section><h2 id="exit-title">${question}</h2>
      <p id="exit-message">${this.paused.session === 'sandbox' ? 'Leave Sandbox? This score is for this session only.' :
        `Leave before completing every required objective? You’ll lose <b>${dollars(this.paused.escrow)}</b> in pending earnings. Your wallet stays unchanged.`}</p>
      <div><button class="primary" data-menu-action="stay">Stay</button><button data-menu-action="leave">${label}</button></div></section>`;
    this.mapRequest++;
    this.root.querySelector('.console-panel')!.setAttribute('inert', '');
    this.root.append(dialog);
    dialog.querySelector('button')!.focus();
  }

  private dismiss(): void {
    const focus = this.confirm?.focus;
    this.confirm = undefined;
    this.root.querySelector('.exit-slip')?.remove();
    this.root.querySelector('.console-panel')!.removeAttribute('inert');
    if (focus instanceof HTMLElement || focus instanceof SVGElement) focus.focus();
  }

  private deploy(): void {
    if (!this.regionId || !this.countyIndex) return;
    if (!this.progress?.isUnlocked(this.session, this.regionId, this.countyIndex, this.destinationId)) {
      if (isNationalCapital(this.regionId,this.destinationId)) this.atlasView?.showDistrictRequirements();
      return;
    }
    const deployment: CountyDeployment = {
      contract: this.session === 'challenge' && cityContract(this.contract, this.destinationId) ? this.contract : undefined,
      daylight: this.light,
      kind: this.session, season: this.season, regionId: this.regionId, countyIndex: this.countyIndex, destinationId: this.destinationId,
      ...(this.session === 'sandbox' && this.traffic !== 'normal' ? { traffic: this.traffic } : {}),
      ...(this.session === 'sandbox' && this.traffic !== 'deserted' && this.legendSite && this.legendSite === this.destinationId ? { legends: true as const } : {}),
      weather: this.countyWeather(this.countyIndex), effects: this.effects, mapSeed: this.mapSeed,
    };
    // The maps slide away and a loading card holds the screen until the level takes over.
    const start = () => {
      remember('season', deployment.season);
      remember('daylight', this.light);
      remember('sky.' + deployment.regionId + '.' + deployment.countyIndex, deployment.weather);
      this.actions.start(deployment);
    };
    this.checkOut('Start a new run?', 'Start', () => {
      if (this.atlasView) this.atlasView.depart(this.atlasState(), deployment.weather, start);
      else start();
    });
  }

  /** The maps are leaving for a county: nothing on them should answer any more. */
  private get leaving(): boolean {
    return !!this.body.querySelector('.atlas.leaving');
  }

  /** New-game fields by select id; the mode also reshapes the season fields. */
  private readonly setupFields: Record<string, (value: string) => void> = {
    /** The season keys on the world atlas. Weather labels follow the season, so the open sheet refreshes too. */
    season: value => {
      if (!(SEASONS as readonly string[]).includes(value)) return;
      this.season = value as SeasonId;
      remember('season', value);
      this.refreshSheet('[data-pick=season][aria-pressed=true]');
    },
    'trip-light': value => {
      this.light = tripLight(value);
      remember('daylight', this.light);
      this.refreshSheet('[data-pick=trip-light][aria-pressed=true]');
    },
    /** Time Challenge or Sandbox, on the state sheet: locks, objectives and the Go button follow. */
    mode: value => {
      if (value !== 'challenge' && value !== 'sandbox') return;
      this.session = value;
      if (this.page === 'region') this.atlasView?.setMode(this.atlasState());
    },
    'county-weather': value => {
      if (isWeatherCondition(value) && this.regionId && this.countyIndex && this.legalWeather(this.countyIndex).includes(value)) this.weatherOverrides.set(this.world.countyId(this.regionId, this.countyIndex), value);
      this.refreshSheet('#county-weather');
    },
    'county-legends': value => {
      if (this.session !== 'sandbox' || this.traffic === 'deserted') return;
      this.legendSite = value === '1' ? this.destinationId : undefined;
      this.refreshSheet('#county-legends');
    },
    'county-traffic': value => {
      if ((this.page !== 'settings' && this.session !== 'sandbox') || !isDensity(value)) return;
      const availabilityChanged = (this.traffic === 'deserted') !== (value === 'deserted');
      this.traffic = value;
      rememberTraffic(value);
      if (value === 'deserted') this.legendSite = undefined;
      if (availabilityChanged) this.refreshSheet('#county-traffic');
      const note = this.body.querySelector('#traffic-hint');
      if (note) note.textContent = TRAFFIC[value][2];
    },
    'display-mode': value => {
      this.display = displayMode(value);
      remember('display', this.display);
      this.onDisplay?.(this.display);
    },
    haptics: value => {
      this.haptics = value === 'on';
      remember('haptics', value);
    },
    'keep-awake': value => {
      this.keepAwake = value === 'on';
      remember('keepAwake', value);
    },
    'default-effects': value => {
      if (!isWeatherDetail(value)) return;
      this.defaultEffects = value;
      if (this.mode === 'title' || this.home) this.effects = value;
      remember('weatherDetail', value);
    },
    'skip-stamp': value => {
      this.skipStamp = value === 'skip';
      remember('skipStamp', String(this.skipStamp));
    },
  };

  private onKey(e: KeyboardEvent): void {
    if (this.body.querySelector('.drill-list[open],.raids[open]')) return;
    const target = e.target as Element;
    if (['Enter', ' '].includes(e.key) && target.closest('[data-replay-permit]')) {
      e.preventDefault();
      if (!e.repeat) this.replayIntro();
      return;
    }
    if (['Enter', ' '].includes(e.key) && target.matches('[data-region-id], [data-county-index], [data-atlas-home], [data-capital]')) {
      e.preventDefault();
      if (!e.repeat && this.pickMapTarget(target, 'key')) this.actions.click();
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.back(); }
    if (e.key.toLowerCase() === 'm' && !e.repeat && !target.closest('input, select, textarea')) this.actions.mute();
    if (e.key === 'Tab') this.trapFocus(e);
  }

  /** Tab wraps within the visible, enabled controls; with none, focus stays on the heading. */
  private trapFocus(e: KeyboardEvent): void {
    const nodes = [...this.root.querySelectorAll<HTMLElement>('button, a[href], input, select, summary, [tabindex="0"]')]
      .filter(el => !el.closest('[hidden], [inert]') && !el.matches(':disabled, [tabindex="-1"]') && el.getClientRects().length);
    const first = nodes[0], last = nodes.at(-1);
    if (!first) { e.preventDefault(); this.heading.focus(); return; }
    const from = document.activeElement;
    const edge = e.shiftKey ? first : last;
    if (from !== edge && from !== this.heading) return;
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }

  show(mode: 'title' | 'pause' | null, setup: MenuSetup = { session: 'sandbox' }): void {
    // A resubmission on the Equipment page may spend escrow while time is stopped.
    this.paused = mode === 'pause' ? setup : undefined;
    if (this.mode === mode) return;
    this.mapRequest++;
    if (this.confirm) this.dismiss();
    // Pause opens on the running game's setup; the title menu starts from the defaults.
    if (mode === 'pause') this.adoptSetup(setup, true);
    if (mode === 'title') this.adoptSetup({ session: 'challenge', season: 'summer', effects: isWeatherDetail(this.defaultEffects) ? this.defaultEffects : 'on' }, false);
    this.runMap = false;
    this.mode = mode;
    this.root.hidden = !mode;
    if (mode) this.navigate('home');
    else this.close();
  }

  private adoptSetup(setup: MenuSetup, running: boolean): void {
    this.home = !!setup.home;
    this.session = setup.session;
    if (setup.season) this.season = setup.season;
    if (setup.effects) this.effects = setup.effects;
    if (setup.regionId) this.regionId = setup.regionId;
    this.runningSetup = running ? { session: this.session, season: this.season, effects: this.effects } : undefined;
    this.running = running && setup.regionId && setup.countyIndex && setup.weather
      ? { regionId: setup.regionId, countyIndex: setup.countyIndex, destinationId: setup.destinationId, weather: setup.weather, mapSeed: setup.mapSeed ?? 0 }
      : undefined;
  }

  /** Hand focus back to an open debug binder, else to the game canvas. */
  private close(): void {
    this.setTitlePage(false);
    this.root.classList.remove('map-open');
    this.actions.page?.(null);
    this.atlasView?.reset();
    this.introVersion++;
    this.intro.stop();
    const debug = document.querySelector<HTMLElement>('#debug-panel:not([hidden])');
    (debug ?? document.querySelector<HTMLCanvasElement>('#game-root canvas'))?.focus();
  }

  /** The Spruce Moose ramp: unfold the atlas straight over the paused yard. */
  openDispatch(setup: MenuSetup): void {
    this.show('pause', setup);
    if (this.mode === 'pause') this.openMap();
  }

  back(): void {
    if (this.leaving) return;
    if (this.confirm) { this.dismiss(); return; }
    const parent: Partial<Record<Page, Page>> = { region: 'overworld', reset: 'settings', cities: 'about' };
    if (this.page !== 'home') this.navigate(parent[this.page] ?? 'home');
    else if (this.mode === 'pause') this.actions.resume();
  }

  syncMuted(muted: boolean): void {
    this.muted = muted;
    const button = this.root.querySelector<HTMLButtonElement>('[data-menu-action="mute"]');
    if (button && button.getAttribute('aria-pressed') !== String(!muted)) {
      button.innerHTML = soundButtonContent(muted);
      button.setAttribute('aria-pressed', String(!muted));
      button.setAttribute('aria-label', muted ? L.soundOff : L.soundOn);
    }
  }

  private atlasState(): AtlasState {
    return {
      atlas: this.atlas!, progress: this.progress!, kind: this.session, season: this.season,
      effects: this.effects, regionId: this.regionId, view: this.countyView(),
      run: { current: this.isRunningCounty(this.countyIndex), replacing: this.mode === 'pause' && !this.home },
    };
  }

  /** Mount the continental atlas (kept across sheet visits) and, for the region page, the sheet over it. */
  private showAtlas(sheet: boolean): void {
    this.atlasView ??= new this.world.AtlasView(this.body);
    this.atlasView.show(sheet, this.atlasState());
  }

  private selectRegion(id: string): void {
    if (this.regionId !== id) { this.countyIndex = undefined; this.destinationId = undefined; }
    this.regionId = id;
    this.atlasView?.selectRegion(this.atlasState());
  }

  private openRegion(): void {
    if (this.page === 'overworld' && this.world.regionById(this.regionId)) this.navigate('region');
  }

  private selectCounty(index: number, id?: string): void {
    const place = this.world.destinationFor(this.regionId!, index, id);
    if (!place) return;
    this.destinationId = place.id;
    this.countyIndex = index;
    this.atlasView?.selectCounty(this.atlasState());
  }

  private cycleWeather(): void {
    if (!this.regionId || !this.countyIndex) return;
    // An unlisted running sky sits at -1, so the cycle steps onto the first legal one.
    const legal = this.legalWeather(this.countyIndex);
    const next = legal[(legal.indexOf(this.countyWeather(this.countyIndex)) + 1) % legal.length]!;
    this.weatherOverrides.set(this.world.countyId(this.regionId, this.countyIndex), next);
    this.refreshSheet('[data-weather-cycle]');
  }

  private refreshSheet(focusSelector?: string): void {
    if (this.page === 'region') this.atlasView?.refreshSheet(this.atlasState(), focusSelector);
  }

  private setTitlePage(active: boolean): void {
    this.root.classList.toggle('title-open', active);
    this.stopReel?.();
    this.stopReel = active ? mountTitleReel(this.root) : undefined;
    gameUpdates?.setTitle(active);
  }

  private navigate(page: Page): void {
    this.introVersion++;
    this.intro.stop();
    this.actions.page?.(null);
    this.mapRequest++;
    this.page = page;
    const titlePage = this.mode === 'title' && page === 'home';
    this.setTitlePage(titlePage);
    const mapPage = page === 'overworld' || page === 'region';
    // Map pages carry their own Back in the bottom action bar.
    this.root.querySelector<HTMLButtonElement>('.menu-heading [data-nav="back"]')!.hidden = page === 'home' || mapPage;
    this.root.classList.toggle('map-open', mapPage);
    this.root.classList.toggle('pause-open', this.mode === 'pause' && page === 'home');
    // Any other page replaces the body: let go of the detached map and its pan/zoom listeners.
    if (!mapPage) this.atlasView?.reset();
    if (mapPage) this.progress = this.world.sharedCountyProgress();
    const titles = { home: this.mode === 'title' ? TITLE : 'Paused', overworld: 'North America', region: page === 'region' ? this.world.regionById(this.regionId)!.name : '', controls: L.controls, about: L.about, cities: L.cities, equipment: 'Equipment & Objective', settings: 'Settings', reset: 'Clear Progress' };
    this.heading.textContent = titles[page];
    this.root.querySelector<HTMLElement>('.nameplate')!.hidden = !titlePage && page !== 'about';
    this.pages[page]();
    this.body.querySelector<HTMLAnchorElement>('[data-facebook-link]')?.setAttribute("href", facebookUrl);
    this.actions.page?.(page, this.body);
    this.syncMuted(this.muted);
    this.heading.focus();
    this.root.querySelector('.console-panel')!.scrollTop = 0;
    if (titlePage) {
      this.playIntro(this.introduced || this.skipStamp);
      this.introduced = true;
    }
  }

  private readonly pages: Record<Page, () => void> = {
    home: () => {
      this.body.innerHTML = this.homeHtml();
      const revisit = this.body.querySelector<HTMLButtonElement>('.menu-recent');
      if (revisit) {
        const stop = lastStop();
        if (stop) {
          revisit.textContent = 'Revisit ' + stop.name + ' · ' + stop.regionId.slice(3);
          revisit.hidden = false;
        }
      }
      const place = this.body.querySelector('.pause-place');
      if (place) place.textContent = this.home ? 'Home Yard' : this.paused?.place && this.paused.place !== 'County' ? this.paused.place : 'Demolition site';
    },
    settings: () => {
      this.body.innerHTML = `<div class="desk-settings">
        <button data-menu-action="mute"></button>
        <details class="sound-desk"><summary>Sound mixer</summary><div data-mix></div></details>
        <label>${glyph('screen')}<span>Graphics</span><select id="display-mode"><option value="standard">Standard</option><option value="balanced">Balanced</option><option value="saver">Battery saver</option></select></label>
        ${navigator.wakeLock ? `<label>${glyph('sun')}<span>Keep awake</span><select id="keep-awake"><option value="on">On</option><option value="off" ${this.keepAwake ? '' : 'selected'}>Off</option></select></label>` : ''}
        ${typeof navigator.vibrate === 'function' ? `<label>${glyph('blade')}<span>Vibration</span><select id="haptics"><option value="off">Off</option><option value="on" ${this.haptics ? 'selected' : ''}>On</option></select></label>` : ''}
        <label>${glyph('timer')}<span>Instruments</span><select id="field-density"><option value="auto">Adaptive</option><option value="detailed">Labels &amp; values</option></select></label>
        <label>${glyph('sweep')}<span>Title animation</span><select id="skip-stamp"><option value="show">Play once</option><option value="skip">Skip</option></select></label>
        <label>${glyph('weather')}<span>Weather FX</span><select id="default-effects"><option value="on">Full</option><option value="reduced">Reduced</option><option value="off">Off</option></select></label>
        <button type="button" class="desk-debug" data-menu-action="debug">${MENU_ICONS.wrench}Debug tools · Test map</button>
        ${this.mode === 'title' ? '<button data-nav="reset">'+MENU_ICONS.caution+' Clear progress…</button>' : ''}
      </div>`;
      const panel = this.body.querySelector<HTMLDetailsElement>('.sound-desk')!;
      panel.ontoggle = () => {
        const host = panel.querySelector<HTMLElement>('[data-mix]')!;
        if (panel.open && !host.childElementCount) this.actions.mixer?.(host);
      };
      const density = this.body.querySelector<HTMLSelectElement>('#field-density')!;
      const hud = this.root.parentElement;
      if (hud?.classList.contains('field-labels')) density.value = 'detailed';
      density.onchange = () => {
        hud?.classList.toggle('field-labels', density.value === 'detailed');
        remember('instruments', density.value);
      };
      this.body.querySelector<HTMLSelectElement>('#default-effects')!.value = isWeatherDetail(this.defaultEffects) ? this.defaultEffects : 'on';
      this.body.querySelector<HTMLSelectElement>('#display-mode')!.value = this.display;
      this.body.querySelector<HTMLSelectElement>('#skip-stamp')!.value = this.skipStamp ? 'skip' : 'show';
    },
    reset: () => { this.body.innerHTML = RESET_HTML; },
    equipment: () => { this.body.innerHTML = '<div class="equipment-details"></div><h2>Permit Application</h2><p class="fine-print">Resubmitting spends cash on a county processing fee.</p><div class="menu-permit-host"></div>'; },
    overworld: () => this.showAtlas(false),
    region: () => this.showAtlas(true),
    controls: () => this.infoPage('controls', pages => pages.CONTROLS_HTML),
    cities: () => {
      const host = document.createElement('div');
      host.className = 'city-index';
      host.textContent = 'Loading city index…';
      this.body.replaceChildren(host);
      void import('./cityIndex').then(({ showCityIndex }) => {
        if (this.mode && host.parentNode === this.body) showCityIndex(host);
      }, () => {
        host.innerHTML = '<p role="alert">Could not load the city index.</p><button data-nav="cities">Try again</button>';
      });
    },
    about: () => this.infoPage('about', pages => pages.aboutHtml(publisher) + facebookLink, () => {
      this.body.querySelector<HTMLAnchorElement>('[data-facebook-link]')?.setAttribute('href', facebookUrl);
      // The notices are 16 kB of licence text behind a collapsed disclosure; they load with the page, not at startup.
      const pre = this.body.querySelector('pre')!;
      void import('./thirdPartyNotices.txt?raw').then((notices) => { pre.textContent = notices.default; });
    }),
  };

  /** Controls and About are static text nobody needs at startup, so their markup loads on first visit. */
  private infoPage(page: Page, html: (pages: typeof import('./menuPages')) => string, then?: () => void): void {
    this.body.innerHTML = '';
    void import('./menuPages').then(pages => {
      if (!this.mode || this.page !== page) return;
      this.body.innerHTML = html(pages);
      then?.();
    });
  }

  private async openSpecial(works = false): Promise<void> {
    const keys = this.body.querySelector<HTMLElement>('.desk-keys')!;
    if (keys.inert) return;
    keys.inert = true;
    const status = keys.querySelector<HTMLElement>('.cloud-status')!;
    const name = works ? 'Public Works' : 'The Cloud';
    status.textContent = 'Opening ' + name + '…';
    try {
      if (works) await this.actions.works?.();
      else await this.actions.cloud?.(this.effects);
      status.textContent = '';
    } catch (error) {
      console.error(error);
      status.textContent = name + ' could not load. Try again.';
    } finally {
      keys.inert = false;
    }
  }

  private homeHtml(): string {
    const tools = `<nav class="desk-tools" aria-label="Game menu">
      <button data-nav="settings">${MENU_ICONS.wrench}Settings</button>
      <button data-nav="controls">${labeledMenuButton(MENU_ICONS.gamepad, L.controls)}</button>
      <button data-nav="about">${MENU_ICONS.about}${L.about}</button>
      <button data-menu-action="mute" title="Sound"></button>
    </nav>`;
    if (this.mode === 'title') {
      return `${permitDocument()}<div class="desk-keys">
        <button class="ignition primary" data-menu-action="open-map">${MENU_ICONS.map}<span>${L.play}</span><span aria-hidden="true">↗</span></button>
        <button hidden class="menu-recent" data-menu-action="revisit"></button>
        <div class="desk-jobs">
          <button class="yard-key" data-menu-action="home-yard">${MENU_ICONS.yard} Home Yard</button>
          <button class="yard-key" data-menu-action="works">${MENU_ICONS.wrench} Public Works</button>
          <button class="yard-key" data-menu-action="sieges">${MENU_ICONS.globe}Sieges</button>
          <button class="yard-key" data-menu-action="raids"><svg class="menu-icon" width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11 2h2l2 8 8 4v2l-9-2v5l3 2v2l-5-1-5 1v-2l3-2v-5l-9 2v-2l8-4z"/></svg>Acts II–IV</button>
          <dialog class="raids" aria-label="Commander-in-Chief">
            <button aria-label="Close command" data-menu-action="close-raids">×</button>
            <section><p>Opening command…</p></section>
          </dialog>
          <dialog class="drill-list" aria-label="Siege rehearsals">
            <button data-menu-action="close-sieges" aria-label="Close rehearsals">×</button>
            <strong>Siege rehearsals</strong>
            <p>Practice without changing your career. Clear the defenses for a quick extraction or take on every city work order.</p>
            <label>Objectives<select name="siege-route" aria-label="Rehearsal objectives">
              <option value="1">Break the cordon</option>
              <option value="full">Full city checklist</option>
            </select></label>
            <a href="?mode=challenge&amp;region=US-DC&amp;county=6&amp;season=summer&amp;siege=1">Washington, D.C.<small>Executive motorcade</small></a>
            <a href="?mode=challenge&amp;region=CA-ON&amp;county=7&amp;destination=${OTTAWA_ID}&amp;season=summer&amp;siege=1">Ottawa<small>River defenses</small></a>
            <a href="?mode=challenge&amp;region=US-WI&amp;county=7&amp;season=summer&amp;siege=1">Madison<small>State capitol</small></a>
            <a href="?mode=challenge&amp;region=CA-QC&amp;county=7&amp;season=winter&amp;siege=1">Québec<small>Winter cordon</small></a>
          </dialog>
        </div>
        ${tools}
        <div class="slop-stamp"><span>Warning: This Game is <button type="button" data-menu-action="cloud">A.I. Slop</button>!</span></div>
        <div role="status" class="cloud-status"></div></div>`;
    }
    const setup = this.paused!;
    const clock = clockValue(setup.clock ?? 0, !!setup.elapsedClock);
    if (!this.home) return `<header class="pause-ledger"><strong class="pause-place"></strong>
      <div><strong>${clock.display}</strong>${setup.elapsedClock ? 'Elapsed' : 'Remaining'}</div>
      <div><strong>${dollars(setup.escrow)}</strong>${setup.session === 'sandbox' ? 'Score' : 'Pending'}</div></header>
      <button class="primary menu-resume" data-menu-action="resume">${MENU_ICONS.play} Resume</button>
      ${setup.checklist ? checklistHtml(setup.checklist) : ''}
      ${setup.divine ? '<div class="divine-summary">' + setup.divine + '</div>' : ''}
      ${setup.cloud?.report() ?? ''}
      <div class="desk-actions mission-exits">${setup.cloud?.exits ?? `${setup.checklist ? '<button data-menu-action="restart">' + MENU_ICONS.restart + 'Restart</button>' : ''}<button data-menu-action="abort-yard">${MENU_ICONS.yard}<span class="sr-only">Abort Mission – Return to </span>Home Yard</button>
         <button data-menu-action="abort-world">${MENU_ICONS.globe}<span class="sr-only">Abort Mission – Return to </span>World Map</button>
         ${setup.regionId ? '<button data-menu-action="abort-state">'+MENU_ICONS.map+'<span class="sr-only">Abort Mission – Return to </span>'+(setup.destinationId === OTTAWA_ID ? 'Ontario' : 'State Map')+'</button>' : ''}`}
      </div>
      <nav class="desk-tools">${setup.checklist ? '' : '<button data-nav="equipment">'+MENU_ICONS.clipboard+'Equipment &amp; Objective</button>'}<button data-nav="settings">${MENU_ICONS.wrench}Settings</button><button data-nav="controls">${MENU_ICONS.gamepad}Controls</button><button data-nav="about">${MENU_ICONS.about}About</button></nav>`;
    return `<header class="pause-ledger">
      <div><strong class="pause-place"></strong>${this.home ? '' : MODE_LABELS[setup.session]}</div>
      ${this.home ? '' : `<div><strong aria-label="${clock.accessible}">${clock.display}</strong>${setup.elapsedClock ? 'Elapsed' : 'Remaining'}</div>
      <div><strong>${dollars(setup.escrow)}</strong>${setup.session === 'sandbox' ? 'Score' : 'Pending'}</div>`}
    </header>
    <button class="primary menu-resume" data-menu-action="resume">${MENU_ICONS.play}<span>${L.resume}</span></button>
    <div class="desk-actions">
      ${this.running ? tile('data-menu-action="state-map"', MENU_ICONS.map, L.stateMap) : ''}
      ${!this.running ? tile('data-menu-action="world-map"', MENU_ICONS.globe, L.worldMap) : ''}
      ${this.home ? tile('data-menu-action="open-map"', MENU_ICONS.map, 'Dispatch') : tile('data-menu-action="home-yard"', MENU_ICONS.yard, 'Home Yard')}
      ${tile('data-menu-action="restart"', MENU_ICONS.restart, L.restart)}
      ${tile('data-menu-action="title"', MENU_ICONS.exit, L.mainMenu)}
    </div>
    <div class="desk-extras">${this.running ? tile('data-menu-action="world-map"', MENU_ICONS.globe, L.worldMap) : ''}<button data-nav="equipment" aria-label="Equipment & Objective">${MENU_ICONS.clipboard}<span>Equipment &amp; Objective</span></button></div>
    ${tools}`;
  }
}

function checklistHtml(list: import('../game/objectives').Checklist) {
  const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const current = list.required.find(t => !t.done);
  function group(rows: typeof list.required) {
    return `
      <ul>${rows.map(t => {
        const reward = t.cash ? '+$' + t.cash.toLocaleString('en-US') : t.seconds ? '+' + t.seconds + 's' : escape(t.reward ?? '');
        return `<li class="${t.done ? 'checked' : t === current ? 'current' : ''}">
          <b aria-label="${t.done ? 'Completed' : 'Pending'}">${t.done ? '✓' : '□'}</b>
          <span>${escape(t.short || t.text)}${!t.done && t.detail && t.detail !== '0%' ? ' <em>' + escape(t.detail) + '</em>' : ''}</span>
          <strong>${reward}</strong></li>`;
      }).join('')}</ul>`;
  }
  const tally = (rows: typeof list.required) => rows.filter(t => t.done).length + '/' + rows.length;
  const optional = list.extras.length ? '<details><summary>Optional <span>' + tally(list.extras) + '</span></summary>' + group(list.extras) + '</details>' : '';
  const notes = [...list.required, ...list.extras].map(t => '<li>' + escape(t.text) + '</li>').join('');
  return `<section class="my-list" aria-label="My checklist">
    <h3>Required <span>${tally(list.required)}</span></h3>${group(list.required)}${optional}
    <details class="case-notes"><summary>Field notes</summary><ul>${notes}</ul></details></section>`;
}
