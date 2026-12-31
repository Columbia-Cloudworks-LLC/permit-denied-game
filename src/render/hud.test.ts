// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CASH_TARGET, COPY, TITLE } from '../game/constants';
import { MENU_LABELS as L } from '../game/menuLabels';
import './domTestShims';
import { Survival } from '../sim/survival';
import { Hud, type CampaignHud, type HudState } from './hud';


function state(overrides: Partial<HudState> = {}): HudState {
  return {
    hasYard: false,
    cash: 0, resubmitted: false, timeLeft: 300, elapsed: 0, session: 'challenge', district: 'classic',
    bladeDown: false, muted: false, heat: 0, track: 0, overlay: 'none', death: null, won: false,
    ...overrides,
  };
}

function campaign(overrides: Partial<CampaignHud> = {}): CampaignHud {
  return {
    levelIndex: 2, levelName: 'Borough', landmarkName: 'Grain Elevator', dollarTarget: 12000,
    levelEarned: 4500.7, campaignEarned: 20000, landmarkProgress: 0.42, landmarkReady: false,
    dollarsReady: false, victory: false, complete: false,
    levelId: 'city-borough', buildingCount: 40, timeLimit: 420,
    ...overrides,
  };
}

let root: HTMLElement;
let hud: Hud;
const text = (selector: string) => root.querySelector(selector)!.textContent;
const hidden = (selector: string) => root.querySelector<HTMLElement>(selector)!.hidden;
const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();
const key = (target: Element, init: KeyboardEventInit) => target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

beforeEach(() => {
  document.body.innerHTML = '<div id="game-root"><canvas></canvas></div><div id="hud"></div>';
  root = document.querySelector<HTMLElement>('#hud')!;
  hud = new Hud(root);
});

describe('play readouts', () => {
  it('shows the risky gauge and keeps one field objective', () => {
    const run = campaign({ checklist:{ required:[{text:'Level the tower',short:'Tower',done:false}], extras:[] } });
    hud.render(state({campaign:run, heat:0, track:94}));
    expect(root.querySelector('#gauge-heat.quiet')).toBeTruthy();
    expect(root.querySelector<HTMLElement>('#gauge-track.critical')!.style.getPropertyValue('--level')).toBe('94');
    expect(root.querySelectorAll('.field-cluster #hud-landmark')).toHaveLength(1);
    expect(text('#hud-landmark')).toBe('0/1 · Tower');
    expect(root.classList.contains('field-danger')).toBe(true);
    hud.render(state({campaign:run, heat:0, track:0}));
    expect(root.classList.contains('field-danger')).toBe(false);
    expect(root.querySelector('#gauge-track.quiet')).toBeTruthy();
  });
  it('keeps the full destruction report one disclosure away', () => {
    hud.render(state({overlay:'results', won:true, campaign:campaign({
      checklist:{required:[{text:'Target',short:'Target',done:true}], extras:[]}, publicWorks:'4 wall sections'
    })}));
    expect(text('.list-summary')).not.toContain('4 wall sections');
    expect(text('.field-log')).toContain('4 wall sections');
    expect(root.querySelector('details.field-log')?.hasAttribute('open')).toBe(false);
  });
  it('normalizes condition against upgraded capacity and warns at the low end', () => {
    const survival = new Survival(12, { x: 1, y: 1 });
    survival.armor = survival.maxArmor * .25;
    survival.engine = survival.maxEngine * .1;
    hud.render(state({ survival }));
    expect(text('#gauge-engine output')).toBe('10%');
    expect(text('#gauge-armor output')).toBe('25%');
    expect(root.querySelector('#gauge-armor.warning:not(.critical)')).not.toBeNull();
    expect(root.querySelector('#gauge-engine.critical')).not.toBeNull();
    hud.render(state());
    expect(hidden('.health-dials')).toBe(true);
  });

  it('preserves unchanged instrument nodes while responding to value and modal changes', () => {
    hud.render(state({ heat: 22 }));
    const needle = root.querySelector('#gauge-heat output')!.firstChild;
    const fold = root.querySelector('#debug-collapse .sr-only')!.firstChild;
    expect(needle?.textContent).toBe('22%');
    expect(fold).toBeTruthy();
    hud.render(state({ heat: 22, elapsed: 1 }));
    expect(root.querySelector('#gauge-heat output')!.firstChild).toBe(needle);
    expect(root.querySelector('#debug-collapse .sr-only')!.firstChild).toBe(fold);
    hud.render(state({ heat: 22.4, overlay: 'pause' }));
    expect(document.querySelector<HTMLElement>('#game-root')!.inert).toBe(true);
    hud.render(state({ heat: 36 }));
    expect(text('#gauge-heat output')).toBe('36%');
    expect(document.querySelector<HTMLElement>('#game-root')!.inert).toBe(false);
  });

  it('updates the live readouts without searching the binder or rebuilding an unchanged campaign', () => {
    const run = campaign();
    hud.render(state({ campaign: run }));
    const dollars = root.querySelector('#hud-campaign-dollars')!.firstChild;
    const target = root.querySelector('#cash-target')!.firstChild;
    const find = vi.spyOn(root, 'querySelector');
    const findAll = vi.spyOn(root, 'querySelectorAll');
    try {
      hud.render(state({ campaign: run, timeLeft: 299, heat: 65 }));
      hud.render(state({ campaign: run, timeLeft: 298, heat: 65.1 }));
      expect(find).not.toHaveBeenCalled();
      expect(findAll).not.toHaveBeenCalled();
    } finally {
      find.mockRestore();
      findAll.mockRestore();
    }
    expect(root.querySelector('#hud-campaign-dollars')!.firstChild).toBe(dollars);
    expect(root.querySelector('#cash-target')!.firstChild).toBe(target);
    expect(root.querySelector('#mobile-heat.warning output')!.textContent).toBe('65%');
    run.levelEarned += 500;
    hud.render(state({ campaign: run }));
    expect(text('#hud-campaign-dollars')).toBe('$5,000');
    expect(root.querySelector('#mobile-heat')!.getAttribute('aria-valuenow')).toBe('0');
  });

  it('uses the current game blade and refreshes equipment on the pause page', () => {
    const host = document.createElement('div');
    document.body.append(host);
    let blade: HTMLButtonElement | undefined;
    const live = new Hud(host, () => blade);
    live.render(state());
    blade = document.createElement('button');
    host.append(blade);
    live.render(state({ bladeDown: true }));
    expect(blade.textContent).toBe('BLADE DOWN');
    expect(blade.classList.contains('engaged')).toBe(true);
    const replacement = document.createElement('button');
    blade.replaceWith(replacement);
    blade = replacement;
    live.render(state({ overlay: 'pause' }));
    expect(blade.textContent).toBe('POWER BLADE');
    host.querySelector<HTMLButtonElement>('[data-nav="equipment"]')!.click();
    live.render(state({ overlay: 'pause' }));
    expect(live.menu.equipmentDetails?.textContent).toBeTruthy();
  });

  it('follows touch controls attached and replaced after the HUD boots', () => {
    hud.render(state());
    const first = document.createElement('button');
    first.className = 'touch-blade';
    root.append(first);
    hud.render(state({ bladeDown: true }));
    expect(first.textContent).toBe('BLADE DOWN');
    const replacement = first.cloneNode() as HTMLButtonElement;
    first.replaceWith(replacement);
    hud.render(state());
    expect(replacement.textContent).toBe('POWER BLADE');
    expect(replacement.classList.contains('engaged')).toBe(false);
    expect(first.textContent).toBe('BLADE DOWN');
  });

  it('shows the Authority Response Level while a county has dispatch, and hides it otherwise', () => {
    hud.render(state());
    expect(hidden('#hud-authority')).toBe(true);
    expect(hidden('#mobile-authority')).toBe(true);
    hud.render(state({ authority: { level: 'full-alert', text: 'SHERIFF SUBSTATION · FULL ALERT' } }));
    expect(text('#hud-authority')).toBe('SHERIFF SUBSTATION · FULL ALERT');
    expect(text('#mobile-authority')).toBe('SHERIFF SUBSTATION · FULL ALERT');
    expect(root.querySelector<HTMLElement>('#hud-authority')!.dataset.level).toBe('full-alert');
    hud.render(state({ authority: { level: 'offline', text: 'SHERIFF SUBSTATION · OFFLINE' } }));
    expect(root.querySelector<HTMLElement>('#hud-authority')!.dataset.level).toBe('offline');
    expect(root.querySelector<HTMLElement>('#mobile-authority')!.dataset.level).toBe('offline');
    hud.render(state());
    expect(hidden('#hud-authority')).toBe(true);
  });

  it('shows the challenge target, county clock and the most urgent advisory', () => {
    hud.render(state({ cash: 1234, heat: 80, track: 90 }));
    expect(text('#cash-target')).toBe(`Target $${CASH_TARGET.toLocaleString('en-US')}`);
    expect(hidden('#cash-target')).toBe(false);
    expect(text('#hud-clock-label')).toBe('County Clock');
    expect(text('#hud-advisory')).toBe('HIGH HEAT · RELEASE BLADE');
    expect(root.querySelector('#gauge-heat')!.classList.contains('warning')).toBe(true);
    expect(root.querySelector('#gauge-heat')!.classList.contains('critical')).toBe(false);
    expect(root.querySelector('#gauge-track')!.classList.contains('critical')).toBe(true);
    expect(root.querySelector('#gauge-heat')!.getAttribute('aria-valuenow')).toBe('80');
    expect(text('#mobile-cash')).toBe('$1,234');
    expect(text('#mobile-target')).toBe(`of $${CASH_TARGET.toLocaleString('en-US')}`);
    expect(text('#mobile-clock-label')).toBe('Remaining');
    expect(text('#mobile-warning')).toBe('HIGH HEAT · RELEASE BLADE');

    hud.render(state({ track: 70 }));
    expect(text('#hud-advisory')).toBe('TRACK STRESS · BACK OFF');
    hud.render(state({ pileResistance: 0.6 }));
    expect(text('#hud-advisory')).toBe('DENSE RUBBLE · CLEAR A PATH');
    hud.render(state({ fieldNotice: 'Crops trampled' }));
    expect(text('#hud-advisory')).toBe('Crops trampled');
    hud.render(state());
    expect(hidden('#hud-advisory')).toBe(true);
    expect(hidden('#mobile-warning')).toBe(true);
  });

  it('runs an elapsed clock in sandbox and on a demolition job', () => {
    hud.render(state({ session: 'sandbox' }));
    expect(text('#hud-clock-label')).toBe('Elapsed');
    expect(hidden('#cash-target')).toBe(true);
    expect(text('#mobile-target')).toBe('Cash');
    const job = { progress: 0.5, remaining: 0.5, instruction: 'Knock down the brick block.', paid: false, payout: 1200 };
    hud.render(state({ job }));
    expect(hidden('#hud-job')).toBe(false);
    expect(text('#hud-job')).toBe(`${L.brick} · 50%\nKnock down the brick block.\nRemove 90% of the structure.`);
    expect(text('#mobile-job')).toBe('Demolition · 50% / 90%');
    hud.render(state({ job: { ...job, paid: true } }));
    expect(text('#hud-job')).toBe('Demolition Complete · +$1200');
    expect(text('#mobile-job')).toBe('Demolition complete · +$1200');
  });

  it('labels the blade, with no in-run upgrade instruments left on the deck', () => {
    hud.render(state({ bladeDown: true }));
    expect(text('#hud-blade')).toBe(COPY.bladeDown);
    hud.render(state());
    expect(text('#hud-blade')).toBe(COPY.bladeUp);
    expect(root.querySelector('[data-modifier], .upgrade-bank, [data-up]')).toBeNull();
  });

  it('tracks campaign money and the landmark', () => {
    hud.render(state({ campaign: campaign(), season: 'autumn' }));
    expect(hidden('#hud-campaign')).toBe(false);
    expect(text('#hud-level-name')).toBe('2/7 Borough · Autumn');
    expect(text('#hud-campaign-dollars')).toBe('$4,500');
    expect(text('#hud-landmark')).toBe('Grain Elevator 42%');
    expect(text('#cash-target')).toBe('of $12,000 ');
    expect(text('#mobile-target')).toBe('2/7 of $12,000');
    expect(text('#mobile-job')).toBe('Grain Elevator 42%');
    hud.render(state({ campaign: campaign({ landmarkReady: true, landmarkProgress: 1, dollarsReady: true }) }));
    expect(text('#hud-landmark')).toBe('Grain Elevator 100% DOWN');
    expect(text('#mobile-target')).toBe('2/7 CASH DONE');
    expect(text('#cash-target')).toBe('of $12,000 DONE');
    expect(hidden('[data-act="newseed"]')).toBe(true);
  });
});

describe('overlays', () => {
  it('opens the title menu over an inert game', () => {
    hud.render(state({ overlay: 'title' }));
    expect(root.classList.contains('modal-open')).toBe(true);
    expect(document.querySelector<HTMLElement>('#game-root')!.inert).toBe(true);
    expect(text('#operator-heading')).toBe(TITLE);
    hud.render(state());
    expect(root.classList.contains('modal-open')).toBe(false);
    expect(document.querySelector<HTMLElement>('#game-root')!.inert).toBe(false);
  });

  it('keeps Tab inside the results panel and restarts on R', () => {
    const onRestart = vi.fn(), onTitle = vi.fn();
    Object.assign(hud, { onRestart, onTitle });
    hud.render(state({ overlay: 'results', death: COPY.engineCooked, cash: 950.4, timeLeft: 200 }));
    expect(text('#result-heading')).toBe(COPY.engineCooked);
    expect(text('#hud-panel p')).toContain('CASH $950');
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('#hud-panel button')];
    const [restart, title] = [buttons[0], buttons.at(-1)];
    expect(restart!.dataset.act).toBe('restart');
    expect(buttons.map(b => b.dataset.act)).toEqual(['restart', 'home', 'title']);
    title!.focus();
    key(title!, { key: 'Tab' });
    expect(document.activeElement).toBe(restart);
    key(restart!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(title);
    key(root.querySelector('#hud-overlay')!, { key: 'R' });
    expect(onRestart).toHaveBeenCalledOnce();
    title!.click();
    expect(onTitle).toHaveBeenCalledOnce();
  });

  it('steps a campaign forward from the results card', () => {
    const onNextLevel = vi.fn(), onRetryLevel = vi.fn();
    Object.assign(hud, { onNextLevel, onRetryLevel });
    hud.render(state({ overlay: 'results', won: true, campaign: campaign({ landmarkReady: true }) }));
    expect(text('#result-heading')).toBe('CITY CONDEMNED');
    expect(text('#hud-panel p')).toBe('Borough · $4,500 / $12,000Grain Elevator DOWN');
    click('#hud-panel [data-act="next"]');
    expect(onNextLevel).toHaveBeenCalledOnce();

    hud.render(state({ overlay: 'results', death: 'COUNTY CLOCK', campaign: campaign() }));
    expect(text('#hud-panel p')).toBe('Borough · $4,500 / $12,000Grain Elevator 42%');
    click('#hud-panel [data-act="retry"]');
    expect(onRetryLevel).toHaveBeenCalledOnce();

    hud.render(state({ overlay: 'results', won: true, campaign: campaign({ victory: true }) }));
    expect(text('#result-heading')).toBe('STATE CONDEMNED');
    expect(text('#hud-panel p')).toContain('Campaign total $20,000');
    expect(Array.from(root.querySelectorAll('#hud-panel .choices button'), b => b.textContent))
      .toEqual(['Choose Another State / Province', 'Return to Home Yard']);
  });

  it('shows a matching postcard and a focused Continue action, including the fallback', () => {
    hud.render(state({ overlay:'results', won:true, campaign:campaign(), regionId:'US-IL',
      route:{finished:false, cleared:[true,false,true,false,false,false,false],
        next:{name:'Aurora',index:2,src:'/photo.webp',fallback:'/print.webp'}} }));
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('#hud-panel .choices button')];
    expect(buttons.map(b => b.textContent)).toEqual(['Continue to Aurora (2/7)','World Map','State Map','Home Yard']);
    expect(document.activeElement).toBe(buttons[0]);
    const image = root.querySelector<HTMLImageElement>('.route-photo')!;
    image.dispatchEvent(new Event('error'));
    expect(image.src).toMatch(/print.webp$/);
    expect(root.querySelectorAll('.route-track .done')).toHaveLength(2);
  });

  it('never offers another campaign or overtime on a completed province revisit', () => {
    hud.render(state({overlay:'results',won:true,campaign:campaign(),regionId:'CA-ON',
      route:{finished:true,cleared:Array(7).fill(true)}}));
    expect(text('#result-heading')).toBe('PROVINCE CONDEMNED');
    expect([...root.querySelectorAll<HTMLButtonElement>('#hud-panel button')].map(b=>b.dataset.act)).toEqual(['world','home']);
  });

  it('keeps a shown card in place until its outcome changes', () => {
    hud.render(state({ overlay: 'results', death: COPY.engineCooked }));
    const first = root.querySelector('#hud-panel button');
    hud.render(state({ overlay: 'results', death: COPY.engineCooked }));
    expect(root.querySelector('#hud-panel button')).toBe(first);
    hud.render(state({ overlay: 'results', death: COPY.trackThrown }));
    expect(root.querySelector('#hud-panel button')).not.toBe(first);
    expect(text('#result-heading')).toBe(COPY.trackThrown);
  });
});

describe('debug binder', () => {
  it('opens, folds, and closes, reporting each change', () => {
    const onDebugOpen = vi.fn();
    Object.assign(hud, { onDebugOpen });
    expect(root.querySelector('#debug-toggle,#mobile-debug')).toBeNull();
    hud.openDebug();
    expect(hidden('#debug-panel')).toBe(false);
    expect(hud.binder.open).toBe(true);
    expect(hud.debugDockWidth).toBeGreaterThan(0);
    click('#debug-collapse');
    expect(text('#debug-collapse')).toBe('Unfold');
    expect(root.querySelector('#debug-collapse')!.getAttribute('aria-label')).toBe('Expand binder');
    expect(hud.debugDockWidth).toBe(0);
    click('#debug-collapse');
    expect(text('#debug-collapse')).toBe('Fold');
    expect(onDebugOpen).toHaveBeenCalled();
    expect(hud.closeDebug()).toBe(true);
    expect(hidden('#debug-panel')).toBe(true);
    expect(hud.closeDebug()).toBe(false);
  });

  it('hides behind a modal overlay and returns after it', () => {
    hud.openDebug();
    hud.render(state({ overlay: 'pause' }));
    expect(hidden('#debug-panel')).toBe(true);
    hud.render(state());
    expect(hidden('#debug-panel')).toBe(false);
  });

  it('moves between tabs with the arrow, Home and End keys', () => {
    hud.openDebug();
    const tab = (name: string) => root.querySelector<HTMLButtonElement>(`[data-debug-tab="${name}"]`)!;
    key(tab('assets'), { key: 'ArrowRight' });
    expect(tab('inspector').getAttribute('aria-selected')).toBe('true');
    expect(hidden('#debug-inspector')).toBe(false);
    expect(hidden('#debug-assets')).toBe(true);
    key(tab('inspector'), { key: 'End' });
    expect(tab('session').getAttribute('aria-selected')).toBe('true');
    key(tab('session'), { key: 'ArrowRight' });
    expect(tab('assets').getAttribute('aria-selected')).toBe('true');
    key(tab('assets'), { key: 'ArrowLeft' });
    expect(tab('session').getAttribute('aria-selected')).toBe('true');
    key(tab('session'), { key: 'Home' });
    expect(tab('assets').getAttribute('aria-selected')).toBe('true');
    key(tab('assets'), { key: 'x' });
    expect(tab('assets').getAttribute('aria-selected')).toBe('true');
  });

  it('routes session bar buttons and marks the running mode and level', () => {
    const onSession = vi.fn(), onCampaignLevel = vi.fn(), onJob = vi.fn(), onNewSeed = vi.fn();
    Object.assign(hud, { onSession, onCampaignLevel, onJob, onNewSeed });
    hud.render(state({ session: 'challenge', campaign: campaign({ levelId: 'county' }) }));
    const challenge = root.querySelector<HTMLButtonElement>('[data-session="challenge"]')!;
    expect(challenge.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('[data-session="sandbox"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('[data-level="county"]')!.classList.contains('on')).toBe(true);
    click('[data-session="sandbox"]');
    expect(onSession).toHaveBeenCalledWith('sandbox');
    click('[data-level="county"]');
    expect(onCampaignLevel).toHaveBeenCalledWith('county');
    click('#hud-session [data-act="job"]');
    expect(onJob).toHaveBeenCalledOnce();
    click('#hud-session [data-act="newseed"]');
    expect(onNewSeed).toHaveBeenCalledOnce();
  });

  it('names the test yard reset after what is loaded', () => {
    hud.render(state({ hasYard: true, focusedTest: true, testMapName: 'Asset test' }));
    expect(hidden('#debug-reset-test')).toBe(false);
    expect(hidden('#hud-session [data-panel="job"]')).toBe(false);
    expect(hidden('#hud-session [data-panel="levels"]')).toBe(false);
    expect(text('#debug-reset-test')).toBe('Reset Test');
    expect(text('#hud-session [data-act="restart"]')).toBe('Reset Test');
    hud.render(state({ hasYard: true }));
    expect(text('#debug-reset-test')).toBe('Reset Entire Yard');
    hud.render(state());
    expect(text('#hud-session [data-act="restart"]')).toBe(L.restart);
  });
});

describe('weather instruments follow the county climate', () => {
  const FROZEN = /snow|blizzard|frost|\bice\b|freez/i;
  const label = () => root.querySelector<HTMLElement>('#hud-level-name')!;
  const icon = () => label().querySelector('[data-menu-icon]')?.getAttribute('data-menu-icon');
  const show = (overrides: Partial<HudState>) => hud.render(state({ campaign: campaign(), ...overrides }));

  it('never shows snow, frost or ice on a snowless county in winter', () => {
    for (const climateId of ['sonoran-desert', 'mojave-desert', 'gulf-subtropical', 'tropical-island', 'mediterranean-coast'] as const) {
      for (const weather of ['clear', 'overcast', 'precip', 'storm', 'fog', 'dust', 'heat'] as const) {
        show({ season: 'winter', climateId, weather });
        expect(text('#hud-level-name'), `${climateId} ${weather}`).not.toMatch(FROZEN);
        expect(icon()).not.toMatch(/snow|blizzard/);
        expect(label().dataset.weather).not.toMatch(/snow|blizzard/);
        expect(text('#hud-advisory')).not.toMatch(FROZEN);
      }
    }
    show({ season: 'winter', climateId: 'sonoran-desert', weather: 'precip' });
    expect(text('#hud-level-name')).toBe('2/7 Borough · Winter · Rain');
    expect(icon()).toBe('weather-rain');
  });

  it('shows dust, monsoon, squall and heat indicators while they are active', () => {
    show({ season: 'summer', climateId: 'sonoran-desert', weather: 'dust' });
    expect(text('#hud-level-name')).toBe('2/7 Borough · Summer · Haboob');
    expect(icon()).toBe('weather-dust');
    expect(label().dataset.weather).toBe('dust');
    expect(text('#hud-advisory')).toBe('HABOOB · LOW VISIBILITY');
    expect(text('#mobile-warning')).toBe('HABOOB · LOW VISIBILITY');

    show({ season: 'summer', climateId: 'sonoran-desert', weather: 'storm' });
    expect(text('#hud-level-name')).toContain('Monsoon');
    expect(icon()).toBe('weather-monsoon');
    expect(text('#hud-advisory')).toContain('MONSOON');

    show({ season: 'summer', climateId: 'sonoran-desert', weather: 'heat' });
    expect(text('#hud-level-name')).toContain('Extreme Heat');
    expect(icon()).toBe('weather-heat');
    expect(text('#hud-advisory')).toContain('EXTREME HEAT');

    show({ season: 'summer', climateId: 'gulf-subtropical', weather: 'storm' });
    expect(text('#hud-level-name')).toContain('Squall');
    expect(icon()).toBe('weather-squall');
    // One glyph at a time: a new sky replaces the old one.
    expect(label().querySelectorAll('[data-menu-icon]')).toHaveLength(1);
  });

  it('keeps snow and blizzard badges in cold counties, and on maps without a climate', () => {
    for (const climateId of ['temperate', 'boreal', 'alpine', undefined] as const) {
      show({ season: 'winter', climateId, weather: 'precip' });
      expect(text('#hud-level-name')).toBe('2/7 Borough · Winter · Snow');
      expect(icon()).toBe('weather-snow');
      show({ season: 'winter', climateId, weather: 'storm' });
      expect(text('#hud-level-name')).toContain('Blizzard');
      expect(icon()).toBe('weather-blizzard');
      expect(text('#hud-advisory')).toBe('BLIZZARD · SLICK GROUND');
      show({ season: 'summer', climateId, weather: 'precip' });
      expect(text('#hud-level-name')).toContain('Rain');
    }
  });

  it('lets an urgent machine warning outrank the weather, and keeps ordinary skies quiet', () => {
    show({ season: 'summer', climateId: 'sonoran-desert', weather: 'heat', heat: 80 });
    expect(text('#hud-advisory')).toBe('HIGH HEAT · RELEASE BLADE');
    show({ season: 'summer', climateId: 'sonoran-desert', weather: 'heat', fieldNotice: 'CROP DAMAGE' });
    expect(text('#hud-advisory')).toBe('CROP DAMAGE');
    show({ season: 'summer', climateId: 'temperate', weather: 'clear' });
    expect(text('#hud-advisory')).toBe('');
    expect(icon()).toBe('weather-sun');
    // Sandbox has no stakes, so no hazard advisory.
    hud.render(state({ season: 'summer', climateId: 'sonoran-desert', weather: 'heat' }));
    expect(text('#hud-advisory')).toBe('');
  });
});

it('confirms a chain of objectives without hiding critical warnings or repeating awards', () => {
  const permit = { text: 'Flatten the permit office', short: 'Permit office', done: false, reward: '18s dispatch delay' };
  const bonus = { text: 'Chain hits', short: 'Streak', done: false, seconds: 12 };
  const cash = { text: 'Drop four', short: 'Four', done: false, cash: 1000 };
  const checklist = { required: [permit, {text:'Level City Hall', short:'City Hall', done:false}], extras: [bonus,cash] };
  const run = state({ campaign: campaign({checklist}), heat: 80 });
  hud.render(run);
  expect(hidden('#task-notice')).toBe(true);
  permit.done = cash.done = bonus.done = true;
  hud.render(run);
  expect(text('#task-notice')).toContain('Permit office · 18s dispatch delay · +$1,000 · +12s');
  expect(text('#hud-advisory')).toContain('HIGH HEAT');
  expect(text('#hud-landmark')).toContain('City Hall');
  hud.render({...run,elapsed:3.1});
  expect(hidden('#task-notice')).toBe(true);
  hud.render({...run,overlay:'results'});
  expect(text('.list-summary')).toContain('Map incomplete');
  expect(text('.list-summary')).toContain('1/2 required · 2/2 bonuses');
});

it('refreshes medals when a second replay skips straight from one result to the next', () => {
  for (const joint of [false, true]) {
    const checklist = { required:[{text:'Raise the flag',short:'Flag',done:true}], extras:[] };
    hud.render(state({overlay:'results',won:true,campaign:campaign({
      checklist, raid:4, rehearsal:true, medals:[true,true,joint]
    })}));
    expect(document.querySelectorAll('#hud-panel .op-ribbons .earned')).toHaveLength(joint ? 3 : 2);
  }
});

it.each([false,true])('distinguishes a clear from an optional sweep (perfect %s)', perfect => {
  const item = {text:'Drop a tower', short:'Tower', done:true};
  const checklist = { required:[item], extras:[{...item,cash:750,done:perfect}] };
  hud.render(state({overlay:'results',won:true,campaign:campaign({checklist})}));
  expect(text('.list-summary strong')).toBe(perfect ? 'Perfect clear' : 'Map cleared');
  expect(text('.list-summary').includes('+$750 escrow')).toBe(perfect);
});
