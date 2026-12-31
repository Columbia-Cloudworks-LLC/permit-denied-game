import { isNationalCapital, OTTAWA_ID } from '../game/nationalCapital';
import './cockpit.css';
import { glyph } from './glyph';
import type { RampageHud, RampageState } from './rampageHud';
import { version as buildVersion } from '../../package.json';
import { clockValue } from './instrumentValues';
import { CashCounter } from './cashCounter';
import { EquipmentClock } from './equipmentClock';
import { MENU_LABELS as L, MODE_LABELS, BRICK_DESCRIPTION } from '../game/menuLabels';
import { MENU_ICONS, WEATHER_ICONS } from './menuIcons';
import { COPY, CASH_TARGET, MATCH_SECONDS } from "../game/constants";
import type { ResponseLevel } from "../game/authority";
import { type CampaignLevelId } from "../game/campaign";
import { campaignLevelButtons, debugMapLabel, debugSessionFacts, debugSessionPanels } from "../game/debugSession";
import { PermitLogo } from './permitLogo';
import { OperatorMenu } from './operatorMenu';
import type { PermitSound } from './permitIntro';
import { DEBUG_GROUPS, type DebugView, type DebugToggle } from "../debug/view";
import { type CountyDeployment, type DistrictId, type SessionKind } from "../game/session";
import { climateById, type ClimateId } from "../world/climate";
import type { SeasonId, WeatherConditionId, WeatherDetail } from "../world/season";
import { weatherBadge, type WeatherBadge } from "./weatherBadge";
import { createDebugBinderState, type BinderTab } from '../debug/binderState';

export type OverlayMode = "none" | "title" | "pause" | "results";

export interface CampaignHud {
  levelIndex: number;
  levelName: string;
  landmarkName: string;
  dollarTarget: number;
  levelEarned: number;
  campaignEarned: number;
  landmarkProgress: number;
  landmarkReady: boolean;
  dollarsReady: boolean;
  checklist?: import('../game/objectives').Checklist;
  publicWorks?: string;
  rehearsal?: boolean;
  raid?: number;
  battle?: boolean;
  ottawaWon?: boolean;
  exercise?: boolean;
  medals?: [boolean, boolean, boolean];
  unlock?: string;
  commissioned?: boolean;
  siege?: string;
  victory: boolean;
  complete: boolean;
  levelId?: CampaignLevelId;
  buildingCount?: number;
  timeLimit?: number;
}

export interface HudState extends RampageState {
  hasYard: boolean;
  testMapName?: string;
  focusedTest?: boolean;
  developmentScenario?: boolean;
  pileResistance?: number;
  job?: { works?: import('../game/publicWorks').PublicWorks; progress: number; remaining: number; instruction: string; paid: boolean; payout: number };
  cash: number;
  resubmitted: boolean;
  timeLeft: number;
  elapsed: number;
  session: SessionKind;
  district: DistrictId;
  seed?: number;
  levelId?: CampaignLevelId;
  levelCard?: {
    levelIndex: number;
    levelName: string;
    levelId: CampaignLevelId;
    buildingCount: number;
    landmarkName: string;
    dollarTarget: number;
    timeLimit: number;
  };
  bladeDown: boolean;
  muted: boolean;
  heat: number;
  track: number;
  overlay: OverlayMode;
  divineResult?: string | false;
  pauseRun?: { cloud?: import('../world/cloud/status').CloudHud; escrow: number; place?: string; divine?: string };
  death: string | null;
  won: boolean;
  campaign?: CampaignHud;
  cloud?: import('../world/cloud/status').CloudHud;
  fieldNotice?: string;
  /** The county's authority response: which Command HQ, and whether dispatch is still up. */
  authority?: { level: ResponseLevel; text: string };
  season?: SeasonId;
  /** Climate zone of the running map: decides how its sky is named and drawn. */
  climateId?: ClimateId;
  weatherDetail?: WeatherDetail;
  /** Overworld region of the running county, so New Game reopens near it. */
  regionId?: string;
  route?: { finished: boolean; cleared: boolean[]; next?: { name: string; index: number; src: string; fallback: string } };
  countyIndex?: number;
  destinationId?: string;
  weather?: WeatherConditionId;
  mapSeed?: number;
  /** The Home Yard is running. */
  home?: boolean;
}

const TAB_ICONS = {
  assets: MENU_ICONS.cube,
  atlas: MENU_ICONS.map,
  inspector: MENU_ICONS.eye,
  session: MENU_ICONS.clipboard,
} as const;
/** Overlay line colors, matching `debugOverlay.ts`. */
const DEBUG_LEGEND: readonly (readonly [string, string])[] = [
  ['#7ec8ff', 'Paths'], ['#ffd24a', 'Car route'], ['#ffb347', 'Driveways, props, contents'], ['#5ad68a', 'Lots'], ['#e07cff', 'Buildable'],
  ['#f6d677', 'Rooms'], ['#ff697c', 'Walls, failing supports'], ['#53efb2', 'Live supports'], ['#ffffff', 'Dozer'],
];

export class Hud {
  markerTop = 0;
  get noticeShowing() { return !this.displays.task.hidden; }
  /** Measured once per layout, never in the simulation or pointer path. */
  controlFloor = 0;
  private trackedList?: CampaignHud['checklist'];
  private readonly announced = new Set<object>();
  private noticeUntil = 0;
  report?: (panel: HTMLElement) => void;
  readonly root: HTMLElement;
  readonly assetsHost: HTMLElement;
  readonly permitLogo: PermitLogo;
  onResubmit?: () => number | null;
  readonly binder = createDebugBinderState();
  private binderBlocked = false;
  private renderedModal?: boolean;
  private readonly gauges = { armor: NaN, engine: NaN, heat: NaN, track: NaN };
  private binderWidth = 0;
  private binderVisible = false;
  private binderWasCollapsed = false;
  private lastOverlay: OverlayMode | null = null;
  private lastDeath: string | null = null;
  private lastWon = false;
  private readonly cashCounter: CashCounter;
  private readonly cashTarget: HTMLElement;
  private readonly clock: EquipmentClock;
  private readonly bladeEl: HTMLElement;
  private readonly displays: ReturnType<typeof bindDisplays>;
  private markedSession?: SessionKind;
  private markedLevel?: CampaignLevelId;
  readonly menu: OperatorMenu;
  private readonly overlay: HTMLElement;
  private readonly panel: HTMLElement;
  private rampage?: RampageHud;
  private ledger?: (state: RampageState) => string;
  installResponse(kit: typeof import('../game/responseKit')) {
    this.ledger = kit.ledger;
    this.rampage ??= new kit.RampageHud(this.root,{ skip: () => this.onSkip?.() });
  }
  onSkip?: () => void;
  onResultMap?: (region: boolean) => void;
  onMute?: () => void;
  onMenu?: () => void;
  onTitle?: () => void;
  onStart?: (deploy: CountyDeployment) => void | Promise<void>;
  onCloud?: (effects: WeatherDetail) => Promise<void>;
  onHomeYard?: () => void;
  /** Main menu → Clear Progress, confirmed: erase county clears and the career profile. */
  onClearProgress?: () => void | Promise<void>;
  onNextLevel?: () => void;
  onRetryLevel?: () => void;
  onRaid?: () => void;
  onClick?: () => void;
  onMixer?: (host: HTMLElement) => void;
  onPage?: () => void;
  onUnlockSound?: () => Promise<void>;
  onTitleSound?: (kind: PermitSound, index: number) => void;
  onResume?: () => void;
  onRestart?: () => void;
  onNewSeed?: () => void;
  onSession?: (kind: SessionKind) => void;
  onDistrict?: (id: DistrictId) => void;
  onCampaignLevel?: (id: CampaignLevelId) => void;
  onJob?: () => void;
  onPublicWorks?: () => Promise<void>;
  onDebugToggle?: (key: DebugToggle, value: boolean) => void;
  onDebugFloor?: (floor: number) => void;
  onDebugReset?: () => void;
  onDebugStep?: () => void;
  onDebugOpen?: () => void;
  onDebugStart?: () => void;
  onTestYard?: () => void;
  onResetTest?: () => void;

  // Game owns the optional touch deck. Hosts that mount controls directly
  // can still insert or replace a blade after the HUD has started.
  constructor(root: HTMLElement, private readonly touchBlade?: () => HTMLButtonElement | undefined) {
    this.root = root;
    root.classList.add('field');
    root.innerHTML = `
      <div class="top">
        <div id="hud-permit" hidden></div>
        <div class="field-bank">
          <div class="cash-stat"><div id="hud-cash"></div><span id="cash-target" class="cash-target">Target $${CASH_TARGET.toLocaleString('en-US')}</span></div>
          <div class="clock-stat"><span class="sr-only" id="hud-clock-label">County Clock</span>${glyph('timer')}<div id="hud-time"></div></div>
        </div>
        <div class="hud-actions"><button type="button" id="hud-menu" class="hud-icon-btn" aria-label="${L.pause}" title="${L.pause} (Esc)">${MENU_ICONS.pause}</button></div>
      </div>
      <div class="mobile-hud"><div class="mobile-readouts"><div><strong id="mobile-cash"></strong><small id="mobile-target"></small></div><div><strong id="mobile-clock"></strong><small id="mobile-clock-label"></small></div><button type="button" id="mobile-pause" aria-label="Pause">${MENU_ICONS.pause}</button></div><div class="mobile-meters">${['heat', 'track'].map(id => `<div id="mobile-${id}" role="meter" aria-label="${id === 'heat' ? 'Engine heat' : 'Track stress'}" aria-valuemin="0" aria-valuemax="100"><span>${id === 'heat' ? 'Heat' : 'Track'} <output>0%</output></span><i></i></div>`).join('')}</div><div class="mobile-notices"><div id="mobile-warning" role="status" hidden></div><div id="mobile-authority" hidden></div><div id="mobile-job" hidden></div></div></div>
      <div id="simulation-frozen" role="status" hidden><span>Simulation frozen</span><button type="button" id="resume-simulation">Resume</button></div>
      <div class="session" id="hud-session"></div>
      <div id="hud-job" class="job" hidden></div>
      <div class="debug-menu">
        <section id="debug-panel" aria-label="${L.debug}" tabindex="-1" hidden>
          <div class="binder-hardware" aria-hidden="true"><i></i><i></i><i></i></div><div class="debug-heading"><div><h2>Field manual</h2><small>PD–01 · Rev ${buildVersion}</small></div><button type="button" id="debug-collapse" aria-label="Collapse binder" title="Fold" aria-expanded="true">${MENU_ICONS.fold}<span class="sr-only">Fold</span></button><button type="button" id="debug-close" aria-label="Close Debug" title="Close">${MENU_ICONS.close}</button></div>
          <div class="debug-map"><span id="debug-map-name"></span><button type="button" id="debug-open-yard">Open All-Assets Test Map</button><button type="button" id="debug-reset-test" hidden>Reset Test</button></div>
          <div class="debug-toolbar"><label><input type="checkbox" data-debug="freeze"> Freeze Simulation</label><button type="button" id="debug-run" hidden>Run Simulation</button><button type="button" id="debug-step" disabled>Step One Frame</button></div>
          <div class="debug-tabs" role="tablist" aria-label="Debug tools">
            ${(['assets', 'inspector', 'atlas', 'session'] as const).map(tab => `<button type="button" role="tab" id="debug-tab-${tab}" aria-controls="debug-${tab}" aria-selected="${tab === 'assets'}" tabindex="${tab === 'assets' ? 0 : -1}" data-debug-tab="${tab}">${TAB_ICONS[tab]}${tab[0].toUpperCase() + tab.slice(1)}</button>`).join('')}
          </div>
          <h3 id="binder-subsection">Asset catalog</h3>
          <div class="debug-pages">
          <section id="debug-atlas" role="tabpanel" aria-labelledby="debug-tab-atlas" hidden></section>
          <section id="debug-inspector" role="tabpanel" aria-labelledby="debug-tab-inspector" hidden>
          <p>Hidden objects still collide and simulate.</p>
          <label class="debug-floor">Show floors <select id="debug-floor" aria-label="Show floors">
            <option value="99">All floors</option><option value="0">Ground floor only</option>
            <option value="1">Through second floor</option><option value="2">Through third floor</option>
          </select></label>
          ${DEBUG_GROUPS.map(group => `<fieldset><legend>${group.label}</legend>${group.options.filter(([key]) => key !== 'freeze').map(([key, label, checked]) =>
            `<label><input type="checkbox" data-debug="${key}" ${checked ? "checked" : ""}> ${label}</label>`).join("")}</fieldset>`).join("")}
          <button type="button" id="debug-reset">Reset Debug Options</button>
          <ul class="debug-legend" aria-label="Overlay colors">${DEBUG_LEGEND.map(([color, label]) => `<li><i style="background:${color}"></i>${label}</li>`).join('')}</ul>
          </section>
          <section id="debug-session" role="tabpanel" aria-labelledby="debug-tab-session" hidden></section>
          <section id="debug-assets" role="tabpanel" aria-labelledby="debug-tab-assets"><div id="debug-asset-host"></div></section>
          </div>
        </section>
      </div>
      <div class="field-cluster">
        <div class="field-dials">
          <div class="health-dials" hidden>${gauge('armor','Armor')}${gauge('engine','Engine')}</div>
          ${gauge('heat', 'Heat')}${gauge('track', 'Tracks')}
          <div class="blade-state">${glyph('blade')}<span id="hud-blade" class="sr-only"></span></div>
          <div class="field-beacon">${glyph('beacon')}<span id="hud-authority" class="sr-only" hidden></span></div>
        </div>
        <div id="hud-campaign" hidden>
          ${glyph('target')}
          <span id="hud-level-name" class="sr-only"></span>
          <strong id="hud-campaign-dollars"></strong>
          <span id="hud-landmark"></span>
        </div>
      </div>
      <div id="hud-advisory" role="status"></div>
      <div id="task-notice" role="status" aria-live="polite" hidden></div>
      <div class="overlay" id="hud-overlay" role="dialog" aria-modal="true" aria-labelledby="result-heading"><div class="panel" id="hud-panel" tabindex="-1"></div></div>
    `;
    this.cashCounter = new CashCounter(root.querySelector("#hud-cash")!);
    this.cashTarget = root.querySelector("#cash-target")!;
    this.clock = new EquipmentClock(root.querySelector("#hud-time")!);
    this.bladeEl = root.querySelector("#hud-blade")!;
    this.overlay = root.querySelector("#hud-overlay")!;
    this.panel = root.querySelector("#hud-panel")!;
    this.assetsHost = root.querySelector('#debug-asset-host')!;
    this.permitLogo = new PermitLogo(() => this.onResubmit?.() ?? null,
      (kind, index) => this.onTitleSound?.(kind, index),
      () => this.onUnlockSound?.() ?? Promise.resolve());
    root.querySelector('#hud-permit')!.append(this.permitLogo.root);
    this.permitLogo.root.addEventListener('click', () => {
      if (this.permitLogo.root.classList.contains('resubmitting')) {
        this.permitLogo.root.closest('.menu-permit-host')?.scrollIntoView({ block: 'start' });
      }
    });

    root.querySelector('#hud-menu')!.addEventListener('click', () => { this.onClick?.(); this.onMenu?.(); });
    root.querySelector('#mobile-pause')!.addEventListener('click', () => { this.onClick?.(); this.onMenu?.(); });
    this.menu = new OperatorMenu(root, {
      page: (page, host) => {
        if (!page && this.permitLogo.root.closest('.menu-permit-host')) this.permitLogo.reset();
        root.querySelector('#hud-permit')!.append(this.permitLogo.root);
        if (page === 'equipment') host!.querySelector('.menu-permit-host')!.append(this.permitLogo.root);
      },
      resume: () => this.onResume?.(), start: (deploy) => { void this.onStart?.(deploy); },
      restart: () => this.onRestart?.(),
      debug: () => this.onDebugStart?.(),
      title: () => this.onTitle?.(), mute: () => this.onMute?.(), click: () => this.onClick?.(),
      mixer: host => this.onMixer?.(host), pageSound: () => this.onPage?.(),
      unlockSound: () => this.onUnlockSound?.() ?? Promise.resolve(),
      titleSound: (kind, index) => this.onTitleSound?.(kind, index),
      abortMap: region => this.onResultMap?.(region),
      cloud: effects => this.onCloud?.(effects),
      works: () => this.onPublicWorks?.(),
      homeYard: () => this.onHomeYard?.(),
      clearProgress: () => this.onClearProgress?.(),
    });
    root.querySelector('#debug-session')!.append(root.querySelector('#hud-session')!);
    this.overlay.addEventListener('keydown', e => {
      this.overlayShortcut(e);
      if (e.key === 'Tab') this.trapPanelFocus(e);
    });
    this.bindSessionBar();
    this.displays = bindDisplays(root);
    this.bindDebugMenu();
    const top = root.querySelector<HTMLElement>('.top')!;

    const mobile = root.querySelector<HTMLElement>('.mobile-hud')!;
    const cluster = root.querySelector<HTMLElement>('.field-dials')!;
    let weapons: HTMLElement | null = null;
    const measure = () => {
      const rail = root.dataset.hudMode === 'text' ? mobile : top;
      this.markerTop = Math.max(rail.offsetTop + rail.offsetHeight, cluster.parentElement!.offsetTop + cluster.offsetHeight);
      root.style.setProperty('--top-panel-height', rail.offsetHeight + 'px');
      root.style.setProperty('--hud-bottom', this.markerTop + 'px');
      this.controlFloor = weapons?.offsetHeight ? Math.max(0, innerHeight - weapons.getBoundingClientRect().top) : 0;
      root.style.setProperty('--support-height', this.controlFloor + 'px');
    };
    const resize = new ResizeObserver(measure);
    const dock = () => {
      if (top.parentElement !== root) return;
      const wide = innerWidth >= 960 && !document.querySelector('.touch-ui');
      root.classList.toggle('cockpit', wide);
      const mode = innerWidth < 560 ? 'text' : innerWidth < 925 ? 'compact' : 'full';
      if (root.dataset.hudMode !== mode) root.dataset.hudMode = mode;
      const next = root.querySelector<HTMLElement>('.fire-dock');
      if (next !== weapons) {
        if (weapons) resize.unobserve(weapons);
        if (next) resize.observe(next);
        weapons = next;
      }
      measure();
    };
    const changes = new MutationObserver(dock);
    changes.observe(root, { childList: true });
    changes.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', dock);
    for (const el of [mobile, top, cluster, root]) resize.observe(el);
    dock();
    this.destroy = () => {
      changes.disconnect();
      resize.disconnect();
      window.removeEventListener('resize', dock);
    };
  }

  readonly destroy: () => void;

  /** R restarts from the results card. */
  private overlayShortcut(e: KeyboardEvent): void {
    if (e.repeat) return;
    if (this.lastOverlay === 'results' && this.panel.querySelector('[data-act=restart],[data-act=retry]') && e.key.toLowerCase() === 'r' && !this.root.querySelector('.airlift')) this.onRestart?.();
  }

  /** Tab wraps between the first and last enabled panel buttons. */
  private trapPanelFocus(e: KeyboardEvent): void {
    const buttons = [...this.panel.querySelectorAll<HTMLElement>('button:not(:disabled),select:not(:disabled),summary')];
    const first = buttons[0], last = buttons.at(-1);
    const from = document.activeElement;
    const edge = e.shiftKey ? first : last;
    if (from !== edge && from !== this.panel) return;
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }

  private renderMobile(s: HudState, elapsedClock: boolean, advisory: string): void {
    const mobile = this.displays.mobile;
    const cash = '$' + Math.max(0, Math.floor(s.rampage?.gross ?? s.campaign?.levelEarned ?? s.cash)).toLocaleString('en-US');
    setText(mobile.cash, cash);
    mobile.cash.classList.toggle('long-value', cash.length > 10);
    setText(mobile.target, mobileTarget(s, elapsedClock));
    const time = clockValue(elapsedClock ? s.elapsed : s.timeLeft, elapsedClock);
    setText(mobile.clock, time.display);
    if (mobile.clock.getAttribute('aria-label') !== time.accessible) mobile.clock.setAttribute('aria-label', time.accessible);
    setText(mobile.label, s.rampage ? 'Overtime' : elapsedClock ? 'Elapsed' : 'Remaining');
    this.renderMobileMeter('heat', s.heat);
    this.renderMobileMeter('track', s.track);
    this.setNotice(mobile.warning, advisory);
    this.renderAuthority(mobile.authority, s);
    this.setNotice(mobile.job, mobileJob(s));
    const blade = this.touchBlade ? this.touchBlade()
      : this.root.getElementsByClassName('touch-blade')[0] as HTMLButtonElement | undefined;
    if (blade) {
      blade.classList.toggle('engaged', s.bladeDown);
      blade.setAttribute('aria-label', s.bladeDown ? 'Powered blade engaged; release to finish push' : 'Hold powered blade');
      if (!blade.querySelector('svg')) setText(blade, s.bladeDown ? 'BLADE DOWN' : 'POWER BLADE');
    }
    const details = this.menu.equipmentDetails;
    if (details instanceof HTMLElement) setText(details, equipmentDetails(s));
  }

  private renderMobileMeter(id: 'heat' | 'track', value: number): void {
    const { el: meter, output } = this.displays.mobile[id];
    const percent = Math.round(Math.max(0, Math.min(100, value)));
    if (meter.getAttribute('aria-valuenow') !== String(percent)) {
      meter.style.setProperty('--level', percent + '%');
      meter.setAttribute('aria-valuenow', String(percent));
      setText(output, percent + '%');
    }
    meter.classList.toggle('warning', value > 65);
  }

  private bindDebugMenu(): void {
    const panel = this.root.querySelector<HTMLElement>("#debug-panel")!;

    for (const id of ['#debug-run', '#resume-simulation']) this.root.querySelector(id)!.addEventListener('click', () => {
      this.onDebugToggle?.('freeze', false);
      if (id === '#resume-simulation') document.querySelector<HTMLCanvasElement>('#game-root canvas')?.focus();
      else this.root.querySelector<HTMLInputElement>('[data-debug=freeze]')!.focus();
    });
    this.root.querySelector('#debug-close')!.addEventListener('click', () => this.closeDebug(true));
    this.root.querySelector('#debug-collapse')!.addEventListener('click', () => {
      this.binder.collapsed = !this.binder.collapsed; this.syncBinder(); this.onDebugOpen?.();
    });
    for (const event of ['pointerdown', 'keydown', 'keyup', 'wheel']) panel.addEventListener(event, e => { e.stopPropagation(); this.onDebugOpen?.(); });
    const pages = this.root.querySelector<HTMLElement>('.debug-pages')!;
    const rememberScroll = (event: Event) => {
      const scroller = this.binderScroller;
      if (event.target === scroller && !panel.hidden && !this.binder.collapsed) this.binder.scroll[this.binder.tab] = scroller.scrollTop;
    };
    pages.addEventListener('scroll', rememberScroll);
    panel.addEventListener('scroll', rememberScroll);
    new ResizeObserver(() => { this.binderWidth = panel.offsetWidth; }).observe(panel);
    this.root.querySelector('.debug-menu')!.addEventListener('keydown', event => {
      const e = event as KeyboardEvent;
      if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); e.stopPropagation(); this.closeDebug(true); return; }
    }, true);
    const tabs = [...panel.querySelectorAll<HTMLButtonElement>('[data-debug-tab]')];
    tabs.forEach((button, index) => {
      button.addEventListener('click', () => this.selectDebugTab(button.dataset.debugTab as BinderTab));
      button.addEventListener('keydown', e => {
        const step = TAB_KEYS[e.key];
        if (!step) return;
        const next = step(index, tabs.length);
        e.preventDefault(); e.stopPropagation();
        this.selectDebugTab(tabs[next].dataset.debugTab as BinderTab);
        tabs[next].focus();
      });
    });
    this.root.querySelector('#debug-open-yard')!.addEventListener('click', () => {
      this.onTestYard?.();
    });
    this.displays.reset.addEventListener('click', () => this.onResetTest?.());
    panel.querySelectorAll<HTMLInputElement>("[data-debug]").forEach(input => {
      input.addEventListener("change", () => this.onDebugToggle?.(input.dataset.debug as DebugToggle, input.checked));
    });
    this.root.querySelector<HTMLSelectElement>("#debug-floor")!.addEventListener("change", event => {
      this.onDebugFloor?.(Number((event.target as HTMLSelectElement).value));
    });
    this.root.querySelector("#debug-reset")!.addEventListener("click", () => this.onDebugReset?.());
    this.root.querySelector("#debug-step")!.addEventListener("click", () => this.onDebugStep?.());
  }

  private selectDebugTab(tab: BinderTab): void {
    const pages = this.binderScroller;
    this.binder.scroll[this.binder.tab] = pages.scrollTop;
    this.binder.tab = tab;
    this.root.querySelectorAll<HTMLButtonElement>('[data-debug-tab]').forEach(button => {
      const selected = button.dataset.debugTab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      this.root.querySelector<HTMLElement>('#debug-' + button.dataset.debugTab)!.hidden = !selected;
    });
    if (tab === 'atlas') {
      const host = this.root.querySelector<HTMLElement>('#debug-atlas')!;
      if (!host.childElementCount) {
        host.textContent = 'Loading index…';
        void import('../debug/atlasInspector').then(({ mountInspector }) => {
          if (!host.childElementCount) mountInspector(host);
        }).catch(() => { host.textContent = 'Index unavailable. Reopen Atlas to retry.'; });
      }
    }
    pages.scrollTop = this.binder.scroll[tab];
    this.root.querySelector('#binder-subsection')!.textContent = { assets: 'Asset catalog', inspector: 'Visibility and diagnostics', atlas: 'Geographic index', session: 'Operating session' }[tab];
    this.onDebugOpen?.();
  }

  openDebug(): void {
    const panel = this.root.querySelector<HTMLElement>('#debug-panel')!;
    this.binder.open = true;
    this.syncBinder();
    panel.setAttribute('role', 'region');
    this.onDebugOpen?.();
    this.onClick?.();
    panel.focus({ preventScroll: true });
  }

  closeDebug(restoreFocus = false): boolean {
    const panel = this.root.querySelector<HTMLElement>('#debug-panel')!;
    if (panel.hidden) return false;
    this.binder.open = false; this.syncBinder();
    if (restoreFocus) document.querySelector<HTMLCanvasElement>('#game-root canvas')?.focus();
    return true;
  }

  private syncBinder(): void {
    const panel = this.root.querySelector<HTMLElement>('#debug-panel')!;
    panel.hidden = !this.binder.open || this.binderBlocked;
    panel.classList.toggle('binder-collapsed', this.binder.collapsed);

    this.syncCollapseButton();
    // Restore the tab's scroll when the binder opens or unfolds onto it.
    const opening = !this.binderVisible || this.binderWasCollapsed;
    if (!panel.hidden && !this.binder.collapsed && opening) {
      this.binderScroller.scrollTop = this.binder.scroll[this.binder.tab];
    }
    this.binderVisible = !panel.hidden;
    this.binderWasCollapsed = this.binder.collapsed;
  }

  private syncCollapseButton(): void {
    const collapsed = this.binder.collapsed;
    const collapse = this.root.querySelector<HTMLButtonElement>('#debug-collapse')!;
    collapse.querySelector('.sr-only')!.textContent = collapsed ? 'Unfold' : 'Fold';
    collapse.title = collapsed ? 'Unfold' : 'Fold';
    collapse.setAttribute('aria-label', collapsed ? 'Expand binder' : 'Collapse binder');
    collapse.setAttribute('aria-expanded', String(!collapsed));
  }

  private get binderScroller(): HTMLElement {
    const pages = this.root.querySelector<HTMLElement>('.debug-pages')!;
    return getComputedStyle(pages).overflowY === 'visible' ? this.root.querySelector<HTMLElement>('#debug-panel')! : pages;
  }

  /** Keep camera targets in the unobscured desktop play area. */
  get debugDockWidth(): number {
    return this.binder.open && !this.binder.collapsed && !this.binderBlocked && !document.documentElement.classList.contains('touch-ui') ? this.binderWidth + 30 : 0;
  }

  preserveBinderScroll<T>(update: () => T): T {
    const pages = this.binderScroller;
    const scroll = this.binder.scroll[this.binder.tab];
    const result = update();
    pages.scrollTop = scroll;
    return result;
  }

  syncDebug(view: DebugView): void {
    this.root.querySelectorAll<HTMLInputElement>("[data-debug]").forEach(input => {
      input.checked = view[input.dataset.debug as DebugToggle];
    });
    this.root.querySelector<HTMLSelectElement>("#debug-floor")!.value = String(view.maxFloor);
    this.root.querySelector<HTMLButtonElement>("#debug-step")!.disabled = !view.freeze;
    this.root.querySelector<HTMLElement>("#simulation-frozen")!.hidden = !view.freeze;
    this.root.querySelector<HTMLElement>("#debug-run")!.hidden = !view.freeze;
  }

  private bindSessionBar(): void {
    const levels = campaignLevelButtons().map((level) =>
      `<button type="button" data-level="${level.id}">${level.label}</button>`,
    ).join("");
    const bar = this.root.querySelector("#hud-session")!;
    bar.innerHTML = `
      <h3>Mode</h3>
      <button type="button" data-session="sandbox">${MODE_LABELS.sandbox}</button>
      <button type="button" data-session="challenge">${MODE_LABELS.challenge}</button>
      <section data-panel="levels">
        <h3>Campaign Level</h3>
        ${levels}
        <p id="debug-campaign-facts" class="fine-print"></p>
      </section>
      <section data-panel="job">
        <h3>Demolition Objective</h3>
        <button type="button" data-act="job">${L.brick}</button><p class="fine-print">${BRICK_DESCRIPTION}</p>
      </section>
      <button type="button" data-act="restart">${L.restart}</button>
      <button type="button" data-act="newseed">${L.newLayout}</button>
    `;
    bar.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => this.onSessionButton(btn)));
  }

  private onSessionButton(btn: HTMLButtonElement): void {
    const { session, level, act } = btn.dataset;
    if (session) this.onSession?.(session as SessionKind);
    if (level) this.onCampaignLevel?.(level as CampaignLevelId);
    if (act) this.sessionActs[act]?.();
  }

  private readonly sessionActs: Record<string, () => void> = {
    newseed: () => this.onNewSeed?.(),
    restart: () => this.onRestart?.(),
    job: () => this.onJob?.(),
  };

  resetCash(): void { this.cashCounter.reset(); }
  lightCashCounter(): void { requestAnimationFrame(() => this.cashCounter.light()); }

  render(s: HudState): void {
    const permitInMenu = !!this.permitLogo.root.closest('.menu-permit-host');
    this.permitLogo.render(s.resubmitted, s.cash, s.overlay !== 'none' && !(s.overlay === 'pause' && permitInMenu));
    this.renderJob(s.job);
    this.rampage?.update(s, s.overlay === 'none');
    const elapsedClock = s.session === 'sandbox' || !!s.job || !!s.rampage;
    this.renderCash(s, elapsedClock);
    this.clock.update(elapsedClock ? s.elapsed : s.timeLeft, elapsedClock);
    this.paintSessionBar(s);
    const blade = s.bladeDown ? COPY.bladeDown : COPY.bladeUp;
    if (this.bladeEl.textContent !== blade) this.bladeEl.textContent = blade;
    this.bladeEl.classList.toggle('engaged', s.bladeDown);
    this.root.classList.toggle('blade-live', s.bladeDown);
    this.root.classList.toggle('clock-urgent', !elapsedClock && s.timeLeft <= 15);
    this.root.classList.toggle('field-goal', !!s.campaign?.checklist);
    this.root.classList.toggle('field-danger', !!s.survival && (s.survival.engine <= 0.25 * s.survival.maxEngine || !s.survival.armor) || s.heat > 65 || s.track > 65);
    const rig = s.survival;
    show(this.displays.health, !!rig);
    if (rig) {
      this.renderGauge('armor', 100 * rig.armor / rig.maxArmor);
      this.renderGauge('engine', 100 * rig.engine / rig.maxEngine);
    }
    const degraded = rig && rig.engine / rig.maxEngine <= .15 ? 'Engine critical' :
      rig && rig.armor <= 0 ? 'Armor depleted' : '';
    this.root.classList.toggle('in-yard', !!s.home);
    this.root.classList.toggle('free-drive', s.session === 'sandbox' && !s.job);
    this.renderGauge('heat', s.heat);
    this.renderGauge('track', s.track);
    this.taskFeedback(s);
    const advisory = hudAdvisory(s);
    this.setNotice(this.displays.advisory, advisory || degraded);
    this.renderAuthority(this.displays.authority, s);
    setText(this.displays.clockLabel, s.rampage ? 'Overtime' : elapsedClock ? 'Elapsed' : s.destinationId === OTTAWA_ID ? 'Ottawa Clock' : s.regionId === 'US-DC' ? 'District Clock' : 'County Clock');
    const modal = s.overlay !== 'none';
    // Opening, closing and folding the binder already sync it at the event.
    if (this.renderedModal !== modal) {
      this.binderBlocked = modal;
      this.syncBinder();
      this.setModal(modal);
      this.renderedModal = modal;
    }
    this.renderTestControls(s);
    this.menu.show(s.overlay === 'title' || s.overlay === 'pause' ? s.overlay : null, { session: s.session, season: s.season, effects: s.weatherDetail, regionId: s.regionId, countyIndex: s.countyIndex, destinationId: s.destinationId, weather: s.weather, mapSeed: s.mapSeed, home: s.home,
      ...s.pauseRun, checklist: s.campaign?.checklist, place: s.pauseRun?.place ?? s.testMapName ?? s.campaign?.levelName ?? s.levelCard?.levelName,
      clock: elapsedClock ? s.elapsed : s.timeLeft, elapsedClock,
    });
    this.menu.syncMuted(s.muted);
    this.renderMobile(s, elapsedClock, advisory);
    this.renderOverlay(s);
  }

  private renderJob(job: HudState['job']): void {
    const el = this.displays.job;
    show(el, !!job);
    el.classList.toggle('works', !!job?.works);
    if (job?.works) {
      job.works.paint(el, job.progress);
      return;
    }
    if (!job && el.childElementCount) el.replaceChildren();
    if (job) el.textContent = job.paid
      ? `Demolition Complete · +$${job.payout}`
      : `${L.brick} · ${Math.floor(job.progress * 100)}%\n${job.instruction}\nRemove 90% of the structure.`;
  }

  private renderCash(s: HudState, elapsedClock: boolean): void {
    const campaign = s.campaign;
    if (s.rampage) {
      this.cashCounter.update(s.rampage.gross);
      this.cashTarget.hidden = false;
      this.cashTarget.textContent = 'EXTRA CASH';
      this.displays.campaign.hidden = false;
      this.levelLine = '';
      this.displays.dollars.hidden = false;
      setText(this.displays.levelName,'OVERTIME · '+s.rampage.rate+'× PAY');
      setText(this.displays.dollars,s.rampage.remaining+' properties left');
      setText(this.displays.landmark,'Overtime replay');
      return;
    }
    this.cashCounter.update(campaign ? Math.floor(campaign.levelEarned) : s.cash);
    show(this.cashTarget, !elapsedClock || !!campaign);
    show(this.displays.campaign, !!campaign || !!s.cloud);
    if (s.cloud) {
      this.levelLine = '';
      s.cloud.paint(this.root);
    } else if (campaign) this.renderCampaign(campaign, s.season, hudWeather(s), isNationalCapital(s.regionId,s.destinationId));
    else if (!elapsedClock) this.cashTarget.textContent = `Target $${CASH_TARGET.toLocaleString('en-US')}`;
  }

  private levelLine = '';

  /** County, season and sky on one line: the sky's label and glyph follow the county's climate. */
  private renderCampaign(campaign: CampaignHud, season: SeasonId | undefined, weather: WeatherBadge | undefined, capital:boolean): void {
    setText(this.cashTarget, campaign.checklist ? 'Pause for list' :
      `of $${campaign.dollarTarget.toLocaleString('en-US')} ${campaign.dollarsReady ? 'DONE' : ''}`);
    const seasonName = season ? ` · ${season[0]!.toUpperCase()}${season.slice(1)}` : '';
    const line = `${campaign.battle ? 'III / ' : campaign.raid ? (campaign.raid>4 ? 'IV / 0'+(campaign.raid-4) : 'II / 0'+campaign.raid)+' · ' : capital ? '' : campaign.levelIndex + '/7 '}${campaign.levelName}${seasonName}${weather ? ` · ${weather.label}` : ''}`;
    if (line !== this.levelLine) {
      this.levelLine = line;
      const label = this.displays.levelName;
      label.textContent = line;
      label.dataset.weather = weather?.icon ?? '';
      if (weather) label.insertAdjacentHTML('beforeend', WEATHER_ICONS[weather.icon]);
    }
    show(this.displays.dollars, false);
    setText(this.displays.dollars, `$${Math.floor(campaign.levelEarned).toLocaleString('en-US')}`);
    setText(this.displays.landmark, landmarkText(campaign));
  }

  private renderGauge(id: 'armor' | 'engine' | 'heat' | 'track', value: number): void {
    if (this.gauges[id] === value) return;
    this.gauges[id] = value;
    const { el, output } = this.displays[id];
    const clamped = Math.max(0, Math.min(100, value));
    el.style.setProperty('--level', String(clamped));
    el.style.setProperty('--needle', (clamped * 2.6 - 130) + 'deg');
    const risk = id === 'engine' || id === 'armor' ? 100 - clamped : clamped;
    el.classList.toggle('quiet', risk < 1);
    el.classList.toggle('warning', risk > GAUGE_WARNING);
    el.classList.toggle('critical', risk >= GAUGE_CRITICAL);
    el.setAttribute('aria-valuenow', String(Math.round(clamped)));
    setText(output, Math.round(clamped) + '%');
  }

  /** Map name and the test-yard reset controls in the debug binder and session bar. */
  private renderTestControls(s: HudState): void {
    const mapName = debugMapLabel({
      testMapName: s.testMapName,
      job: !!s.job,
      session: s.session,
      district: s.district,
      levelId: levelField(s, 'levelId') ?? s.levelId,
      levelIndex: levelField(s, 'levelIndex'),
      levelName: levelField(s, 'levelName'),
    });
    setText(this.displays.mapName, mapName);
    const resetTest = this.displays.reset;
    show(resetTest, s.hasYard);
    const label = s.focusedTest ? 'Reset Test' : 'Reset Entire Yard';
    if (resetTest.textContent !== label) resetTest.textContent = label;
    setText(this.displays.restart, s.hasYard ? label : L.restart);
    show(this.displays.newSeed, !s.hasYard && !s.campaign);
  }

  /** A modal overlay makes the play surface and the instruments inert. */
  private setModal(modal: boolean): void {
    this.root.classList.toggle('modal-open', modal);
    document.querySelector<HTMLElement>('#game-root')!.inert = modal;
    for (const selector of ['.top', '.mobile-hud', '.field-cluster', '#touch-controls', '#simulation-frozen']) {
      const el = this.root.querySelector<HTMLElement>(selector);
      if (el) el.inert = modal;
    }
  }

  /** The standing dispatch readout, coloured by response level. */
  private renderAuthority(el: HTMLElement, s: HudState): void {
    this.setNotice(el, s.authority?.text ?? '');
    const level = s.authority?.level ?? '';
    if (el.dataset.level !== level) el.dataset.level = level;
    if (el === this.displays.authority && el.parentElement?.title !== (s.authority?.text ?? ''))
      el.parentElement!.title = s.authority?.text ?? '';
  }

  /** A status line that hides while it has nothing to say. */
  private taskFeedback(s: HudState) {
    const list = s.campaign?.checklist;
    const el = this.displays.task;
    if (this.trackedList !== list) {
      // A fast replay can finish between paints. Two successive wins may
      // display different rewards even if the overlay never closed.
      if (s.overlay === 'results') this.lastOverlay = null;
      this.trackedList = list;
      this.announced.clear();
      this.noticeUntil = 0;
      el.textContent = '';
      el.removeAttribute('aria-label');
    }
    const expired = s.elapsed >= this.noticeUntil;
    show(el, !!list && !expired && !s.rampage && !s.show && s.overlay === 'none');
    if (!list || s.rampage || s.show || s.overlay !== 'none') return;
    // More than one objective can finish between rendered frames.
    let done = '', count = 0, delay = '', cash = 0, seconds = 0;
    for (const task of list.required) {
      if (!task.done || this.announced.has(task)) continue;
      this.announced.add(task);
      done = task.short;
      count++;
      if (task.reward) delay = task.reward;
    }
    for (const task of list.extras) {
      if (!task.done || this.announced.has(task)) continue;
      this.announced.add(task);
      cash += task.cash ?? 0;
      seconds += task.seconds ?? 0;
    }
    if (!count && !cash && !seconds) return;
    const title = count > 1 ? count + ' complete' : done;
    const bonus = [cash && '+$' + cash.toLocaleString('en-US'), seconds && '+' + seconds + 's'].filter(Boolean).join(' · ');
    const label = [title, delay].filter(Boolean).join(' · ');
    const detail = document.createElement('span');
    if (bonus) detail.className = 'bonus-detail';
    detail.textContent = label + (label && bonus ? ' · ' : '');
    el.replaceChildren('✓ ', detail, bonus);
    el.setAttribute('aria-label', el.textContent ?? '');
    show(el, true);
    this.noticeUntil = s.elapsed + 3;
  }

  private setNotice(el: HTMLElement, value: string): void {
    setText(el, value);
    show(el, !!value);
  }

  private renderOverlay(s: HudState): void {
    if (s.show) { this.hideOverlay('none'); return; }
    if (s.overlay === "none" || s.overlay === "pause" || s.overlay === "title") {
      this.hideOverlay(s.overlay);
      return;
    }
    this.overlay.classList.add("show");
    const unchanged = s.overlay === this.lastOverlay && s.death === this.lastDeath && s.won === this.lastWon;
    if (unchanged && this.panel.querySelector("button")) return;
    this.lastOverlay = s.overlay;
    this.lastDeath = s.death;
    this.lastWon = s.won;
    this.panel.innerHTML = overlayPanelHtml(s, this.ledger?.(s) ?? '');
    if (s.divineResult) {
      const note = document.createElement('div');
      note.className = 'divine-summary';
      note.textContent = s.divineResult;
      this.panel.querySelector('.choices')?.before(note);
    }
    this.panel.scrollTop = 0;
    this.panel.focus();
    this.panel.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => this.onPanelButton(btn));
    });
    if (s.overlay === "results" && this.report) {
      this.report(this.panel);
      this.report = undefined;
    }
    if (s.overlay === 'results') {
      const primary = this.panel.querySelector<HTMLButtonElement>('.choices .primary')!;
      const next = s.route?.next;
      if (next && primary.dataset.act === 'next') {
        primary.querySelector('span')!.textContent = 'Continue to ' + next.name + ' (' + next.index + '/7)';
        const photo = new Image();
        photo.alt = next.name;
        photo.className = 'route-photo';
        photo.onerror = () => { photo.onerror = null; photo.src = next.fallback; };
        photo.src = next.src;
        const card = document.createElement('div');
        card.className = 'route-card';
        const caption = document.createElement('span');
        caption.textContent = 'Next stop · ' + next.name;
        card.append(photo,caption);
        this.panel.querySelector('.route-track')!.before(card);
      }
      primary.focus({ preventScroll: true });
    }
  }

  private hideOverlay(overlay: OverlayMode): void {
    this.overlay.classList.remove("show");
    if (overlay === 'none' && this.lastOverlay === 'results') {
      document.querySelector<HTMLCanvasElement>('#game-root canvas')?.focus();
    }
    this.lastOverlay = "none";
  }

  private onPanelButton(btn: HTMLButtonElement): void {
    this.onClick?.();
    const act = btn.dataset.act;
    if (act) this.panelActs[act]?.();
  }

  private readonly panelActs: Record<string, () => void> = {
    title: () => this.onTitle?.(),
    resume: () => this.onResume?.(),
    restart: () => this.onRestart?.(),
    newseed: () => this.onNewSeed?.(),
    region: () => this.onResultMap?.(true),
    world: () => this.onResultMap?.(false),
    next: () => this.onNextLevel?.(),
    retry: () => this.onRetryLevel?.(),
    raid: () => this.onRaid?.(),
    canada: () => location.assign('?raid=5'),
    canadaPractice: () => location.assign('?raid=5&practice=1'),
    jointTrial: () => location.assign('?mode=challenge&region=US-WI&county=1&joint=1'),
    expedition: () => location.assign('?battle=ottawa'),
    rehearse: () => location.assign('?battle=ottawa&practice=1'),
    home: () => this.onHomeYard?.(),
  };

  /** Spruce Moose ramp: pause over the yard and unfold the atlas. */
  openDispatch(): void {
    this.menu.openDispatch({ session: 'challenge', season: 'summer', effects: 'on', home: true });
  }

  private paintSessionBar(s: HudState): void {
    const bar = this.displays;
    const levelId = levelField(s, 'levelId') ?? s.levelId;
    const panels = debugSessionPanels({
      testMapName: s.testMapName,
      job: !!s.job,
      session: s.session,
      district: s.district,
      levelId,
      levelName: levelField(s, 'levelName'),
    });
    show(bar.levels, panels.levels);
    show(bar.objective, panels.job);
    const text = debugSessionFacts({
      testMapName: s.testMapName,
      session: s.session,
      district: s.district,
      levelName: levelField(s, 'levelName'),
      levelIndex: levelField(s, 'levelIndex'),
      seed: s.seed,
      buildingCount: levelField(s, 'buildingCount'),
      landmarkName: levelField(s, 'landmarkName'),
      dollarTarget: levelField(s, 'dollarTarget'),
      timeLimit: levelField(s, 'timeLimit'),
    });
    setText(bar.facts, text);
    if (this.markedSession !== s.session || this.markedLevel !== levelId) {
      this.markedSession = s.session;
      this.markedLevel = levelId;
      bar.buttons.forEach(btn => markSessionButton(btn, s.session, levelId));
    }
  }
}

// These nodes belong to the HUD shell for its lifetime. The touch controls
// and menu pages mount separately, so resolve those from their live hosts.
function bindDisplays(root: HTMLElement) {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const gauge = (selector: string) => {
    const el = find(selector);
    return { el, output: el.querySelector('output')! };
  };
  const bar = find('#hud-session');
  return {
    job: find('#hud-job'), health: find('.health-dials'), task: find('#task-notice'),
    advisory: find('#hud-advisory'), authority: find('#hud-authority'), clockLabel: find('#hud-clock-label'),
    campaign: find('#hud-campaign'), dollars: find('#hud-campaign-dollars'),
    levelName: find('#hud-level-name'), landmark: find('#hud-landmark'),
    armor: gauge('#gauge-armor'), engine: gauge('#gauge-engine'),
    heat: gauge('#gauge-heat'), track: gauge('#gauge-track'),
    mobile: {
      heat: gauge('#mobile-heat'), track: gauge('#mobile-track'),
      cash: find('#mobile-cash'), target: find('#mobile-target'), clock: find('#mobile-clock'),
      label: find('#mobile-clock-label'), warning: find('#mobile-warning'),
      authority: find('#mobile-authority'), job: find('#mobile-job'),
    },
    mapName: find('#debug-map-name'), reset: find('#debug-reset-test'),
    restart: find('[data-act="restart"]'), newSeed: find('[data-act="newseed"]'),
    levels: find('[data-panel="levels"]'), objective: find('[data-panel="job"]'),
    facts: find('#debug-campaign-facts'), buttons: bar.querySelectorAll('button'),
  };
}

function setText(el: HTMLElement, value: string) {
  if (el.textContent !== value) el.textContent = value;
}

function show(el: HTMLElement, visible: boolean) {
  const hidden = !visible;
  if (el.hidden !== hidden) el.hidden = hidden;
}

type LevelFacts = NonNullable<HudState['levelCard']>;

/** A level fact from the running campaign, else from the level card the menu previews. */
function levelField<K extends keyof LevelFacts>(s: HudState, key: K): LevelFacts[K] | undefined {
  return (s.campaign?.[key] ?? s.levelCard?.[key]) as LevelFacts[K] | undefined;
}

function markSessionButton(el: HTMLButtonElement, session: SessionKind, levelId: CampaignLevelId | undefined): void {
  const pressed = el.dataset.session === session || (!!levelId && el.dataset.level === levelId);
  el.classList.toggle("on", pressed);
  if (el.dataset.session || el.dataset.level) el.setAttribute("aria-pressed", String(pressed));
}

function landmarkText(campaign: CampaignHud): string {
  if (campaign.checklist) {
    const rows = campaign.checklist.required;
    const next = rows.find(t => !t.done);
    return next ? rows.filter(t => t.done).length + '/' + rows.length + ' · ' + next.short +
      (next.detail && next.detail !== '0%' ? ' · ' + next.detail : '') : 'List complete';
  }
  return `${campaign.landmarkName} ${Math.floor(campaign.landmarkProgress * 100)}%${campaign.landmarkReady ? ' DOWN' : ''}`;
}

/** The most urgent operating warning, else any field notice. */
function hudAdvisory(s: HudState): string {
  if (s.survival?.engine !== undefined && s.survival.engine <= s.survival.maxEngine*.25) return 'ENGINE CRITICAL';
  if (s.survival?.armor === 0) return 'ARMOR DOWN · BREAK WALLS FOR SCRAP';
  if (s.heat > 65) return 'HIGH HEAT · RELEASE BLADE';
  if (s.track > 65) return 'TRACK STRESS · BACK OFF';
  if ((s.pileResistance ?? 0) > .4) return 'DENSE RUBBLE · CLEAR A PATH';
  return s.fieldNotice ?? (s.campaign ? hudWeather(s)?.advisory : undefined) ?? '';
}

/** The running county's sky, read through its climate zone. */
function hudWeather(s: HudState): WeatherBadge | undefined {
  return s.season && s.weather ? weatherBadge(s.season, s.weather, climateById(s.climateId)) : undefined;
}

function mobileTarget(s: HudState, elapsedClock: boolean): string {
  if (s.rampage) return 'Overtime · ' + s.rampage.rate + '×';
  const campaign = s.campaign;
  if (campaign?.checklist) return 'Pause for list';
  if (campaign) return `${campaign.levelIndex}/7 ${campaign.dollarsReady ? 'CASH DONE' : `of $${campaign.dollarTarget.toLocaleString('en-US')}`}`;
  return elapsedClock ? 'Cash' : `of $${CASH_TARGET.toLocaleString('en-US')}`;
}

function mobileJob(s: HudState): string {
  if (s.cloud) return s.cloud.mobileJob;
  if (s.rampage) return s.rampage.remaining + ' left · Keep ' + s.rampage.keep + '% if cooked';
  if (s.campaign) return landmarkText(s.campaign);
  if (!s.job || s.job.works) return '';
  return s.job.paid ? `Demolition complete · +$${s.job.payout}` : `Demolition · ${Math.floor(s.job.progress * 100)}% / 90%`;
}

function objectiveText(s: HudState): string {
  if (s.cloud) return s.cloud.objective;
  if (s.job?.works) return 'Remove the permit booth. Spare the pie shop. ' + s.job.works.instruction;
  if (s.job) return s.job.instruction + '\nRemove 90% of the structure.';
  if (s.campaign?.checklist) return s.campaign.checklist.required.find(t => !t.done)?.text ?? 'List complete';
  if (s.campaign) return `${s.campaign.levelName}: demolish ${s.campaign.landmarkName} and earn $${s.campaign.dollarTarget.toLocaleString('en-US')}.`;
  return s.session === 'challenge' ? `Earn $${CASH_TARGET.toLocaleString('en-US')} before the county clock expires.` : 'Sandbox · demolish freely.';
}

function equipmentDetails(s: HudState): string {
  return objectiveText(s);
}

function overlayPanelHtml(s: HudState, receipt: string): string {
  const c = s.campaign;
  const fieldLog = c?.checklist && !s.rampage && (c.publicWorks || c.siege);
  const notes = fieldLog ? '<details class="field-log"><summary>After-action report</summary>' +
    [c.siege, c.publicWorks].filter(Boolean).map(row => '<div>' + row + '</div>').join('') + '</details>' : '';
  const mark = s.won ? glyph('trophy') : s.timeLeft <= 0 ? glyph('timer') :
    s.death === COPY.trackThrown ? glyph('track') : s.death === COPY.engineCooked ? glyph('heat') : glyph('target');
  return `
        <h2 id="result-heading">${mark}${resultHeadline(s)}</h2>
        <p${s.campaign?.checklist && !s.rampage ? ' class="list-summary"' : ''}>${resultBody(s)}</p>
        ${receipt}
        ${notes}
         ${s.route?.next ? '<div class="route-track" aria-label="District progress">' + s.route.cleared.map((done,i) =>
          '<span class="' + (done ? 'done' : s.route?.next?.index === i+1 ? 'next' : '') + '">' + (done ? '✓' : i+1) + '</span>').join('') + '</div>' : ''}
        <div class="choices result-actions">${resultActions(s)}</div>`;
}

function resultHeadline(s: HudState): string {
  if (s.campaign?.exercise && s.won) return 'JOINT EXERCISE COMPLETE';
  if (s.campaign?.battle && s.won) return s.campaign.rehearsal ? 'OTTAWA · EXTRACTED' : 'OTTAWA · MISSION COMPLETE';
  if (s.campaign?.raid && s.won) return s.campaign.rehearsal ? 'PRACTICE COMPLETE' :
    s.campaign.raid === 8 ? 'CANADIAN COMMAND' : s.campaign.raid === 4 ? 'ACT II COMPLETE' : 'POST CAPTURED';
  if(s.campaign?.commissioned && s.won)return 'COMMANDER-IN-CHIEF';
  if (s.campaign?.rehearsal && s.won) return 'EXTRACTED';
  if (s.campaign?.siege && !s.won && s.timeLeft <= 0) return 'RELIEF ARRIVED';
  if (s.job?.works) return s.job.works.county ? 'COUNTY EXPENSE' : 'BOOTH REMOVED';
  if (isNationalCapital(s.regionId,s.destinationId) && s.won) return 'PERMIT APPROVED';
  if (s.rampage && !s.route?.finished && !s.campaign?.victory) return s.death ?? (s.rampage.outcome === 'clear' ? 'FULL CLEAR' : 'CASHED OUT');
  if (s.won && (s.route?.finished || s.campaign?.victory)) {
    if (['CA-YT','CA-NT','CA-NU'].includes(s.regionId ?? '')) return 'TERRITORY CONDEMNED';
    return s.regionId?.startsWith('CA-') ? 'PROVINCE CONDEMNED' : 'STATE CONDEMNED';
  }
  return s.won ? 'CITY CONDEMNED' : (s.death ?? 'COUNTY CLOCK');
}

function resultBody(s: HudState): string {
  if (s.job?.works) return s.job.works.receipt(s.elapsed, s.cash);
  const campaign = s.campaign;
  if (!campaign) return `CASH $${Math.floor(s.cash)} &nbsp; TIME ${formatTime(MATCH_SECONDS - s.timeLeft)}`;
  if (campaign.checklist && !s.rampage) {
    const { required, extras } = campaign.checklist;
    const earned = extras.filter(t => t.done);
    const cash = earned.reduce((n, t) => n + (t.cash ?? 0), 0);
    const seconds = earned.reduce((n, t) => n + (t.seconds ?? 0), 0);
    const status = (campaign.raid || campaign.battle) && s.won ? campaign.levelName : campaign.rehearsal ? (s.won ? 'Rehearsal complete' : 'Rehearsal ended') : !s.won ? 'Map incomplete' : earned.length === extras.length ? 'Perfect clear' : 'Map cleared';
    const rewards = [cash && '+$' + cash.toLocaleString('en-US') + ' escrow', seconds && '+' + seconds + 's',
      required.find(t => t.done && t.reward)?.reward].filter(Boolean);
    let ribbons = '';
    if (s.won && (campaign.raid || campaign.battle) && campaign.medals) {
      const labels = campaign.battle ? ['Extracted', 'Tower safe', 'Reserves cut'] : ['Post captured', 'Archives safe', 'Joint operation'];
      const medals = campaign.medals.map((won, i) =>
        '<span class="' + (won ? 'earned' : '') + '"><b aria-label="' + (won ? 'Earned' : 'Missed') + '">' +
          (won ? '★' : '☆') + '</b>' + labels[i] + '</span>').join('');
      ribbons = '<span class="op-ribbons">' + medals + '</span>';
    }
    const line = s.won && (campaign.battle ? (campaign.rehearsal ? 'Practice · No career credit' : 'Operation Northbound · Icebreaker authorized · Available countywide') : campaign.raid ?
      (campaign.rehearsal ? 'Practice · No career credit' : 'Authorized · ' + campaign.unlock) :
      campaign.ottawaWon ? 'Act IV · Icebreaker ready in every county.' :
      campaign.exercise ? 'Two Flags · Practice only' :
      campaign.commissioned ? 'Act II · Marine demolition ready in every county.' : campaign.checklist.victoryLine);
    return '<strong>' + status + '</strong>' + (line ? '<span>' + line + '</span>' : '') + ribbons + '<span>' + required.filter(t => t.done).length + '/' +
      required.length + ' required · ' + earned.length + '/' + extras.length + ' bonuses</span>' +
      (!campaign.rehearsal && s.won && rewards.length ? '<small>' + rewards.join(' · ') + '</small>' : '');
  }
  return `${campaign.levelName} · $${Math.floor(campaign.levelEarned).toLocaleString('en-US')} / $${campaign.dollarTarget.toLocaleString('en-US')}<br>${campaign.landmarkName} ${campaign.landmarkReady ? 'DOWN' : `${Math.floor(campaign.landmarkProgress * 100)}%`}${campaign.victory ? `<br>Campaign total $${Math.floor(campaign.campaignEarned).toLocaleString('en-US')}` : ''}`;
}

function resultActions(s: HudState): string {
  const icons: Record<string,string> = {
    retry: MENU_ICONS.restart, restart: MENU_ICONS.restart, title: MENU_ICONS.exit,
    world: MENU_ICONS.globe, region: MENU_ICONS.map, home: MENU_ICONS.yard,
    raid:glyph('wings'), canada:glyph('wings'), canadaPractice:glyph('wings'), jointTrial:glyph('link'),
  };
  const button = (act: string, label: string, primary = false) =>
    `<button type="button" class="${primary ? 'primary' : ''}" data-act="${act}">${icons[act] ?? MENU_ICONS.play}<span>${label}</span></button>`;
  if (s.campaign?.battle || (s.won && s.campaign?.ottawaWon)) return (s.won ? button(s.campaign.rehearsal ? 'canadaPractice':'canada',s.campaign.rehearsal?'Practice Canadian Raids':'Act IV · Canadian Raids',true):'')+
    button('retry', 'Replay Battle', !s.won) + button('world', 'World Map') + button('title', 'Main Menu');
  if (s.campaign?.raid) {
    const last = s.campaign.raid === 4 || s.campaign.raid===8;
    const advance = s.won && !last
      ? button('raid', s.campaign.rehearsal ? 'Practice Next Raid' : 'Deploy to Next Base', true) : '';
    const north = s.won && last ? s.campaign.raid===8 ? button('jointTrial','Full Arsenal · Practice ↗') : button(s.campaign.rehearsal ? 'rehearse' : 'expedition', 'Battle of Ottawa ↗') : '';
    return advance + north + button('retry', 'Replay Raid', !s.won) + button('title', 'Main Menu') +
      button('world', s.won && last && !s.campaign.rehearsal ? 'Take Command on the World Map' : 'World Map', s.won && last);
  }
  if(s.campaign?.exercise) return button('retry','Replay Exercise',true)+button('world','World Map')+button('title','Main Menu');
  if(s.won && s.campaign?.commissioned) return button('raid','Act II · Take Command',true)+button('world','World Map')+button('title','Main Menu');
  if (s.campaign?.rehearsal) return button('retry', 'Replay Siege', true) + button('world', 'World Map') + button('title', L.mainMenu);
  const map = s.destinationId === OTTAWA_ID ? 'Ontario Map' : s.regionId === 'US-DC' ? 'District Map' : undefined;
  if (s.won && (s.route?.finished || s.campaign?.victory)) {
    if (map) return button('world','World Map',true) + button('region',map) + button('home','Home Yard');
    return button('world', 'Choose Another State / Province', true) + button('home', 'Return to Home Yard');
  }
  if (!s.campaign) return button('restart', L.restart, true) + button('home', 'Home Yard') + button('title', L.mainMenu);
  const primary = s.won ? button('next', L.nextLevel, true) : button('retry', 'Retry Map', true);
  return primary + button('world', 'World Map') + (s.regionId ? button('region', map ?? 'State Map') : '') +
    button('home', 'Home Yard');
}

function formatTime(used: number): string {
  const t = Math.max(0, used);
  return `${Math.floor(t / 60)}:${Math.floor(t % 60)
    .toString()
    .padStart(2, "0")}`;
}

/** Binder tab keys, as the tab index each one moves focus to. */
const TAB_KEYS: Partial<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index + count - 1) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/** Gauge rim thresholds: amber caution, then red critical. */
const GAUGE_WARNING = 65;
const GAUGE_CRITICAL = 85;

function gauge(id: 'armor' | 'engine' | 'heat' | 'track', label: string): string {
  const arc = 'M8.38 37.5a20.4 20.4 0 1 1 31.24 0';
  return `<div class="meter-pod" id="gauge-${id}" title="${label}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
    <svg class="meter-face" viewBox="0 0 48 48" aria-hidden="true">
      <path d="${arc}" stroke="#49605b" opacity=".65" stroke-width="3.2"/>
      <path d="${arc}" class="meter-fill" pathLength="100" stroke="currentColor" stroke-width="3.2"/>
      <path d="${arc}" transform="translate(3 3) scale(.875)" pathLength="100" stroke="#deeee1" opacity=".56" stroke-dasharray="1 9" stroke-width="2"/>
      <path class="meter-hand" fill="#fff8d7" d="M24 0 21 6h6z"/>
    </svg>${glyph(id)}<output>0%</output><small>${label}</small></div>`;
}
