import { cityContract } from '../game/cityContracts';
import { JOB_NAMES, mapClock, mapJob } from '../game/mapJobs';
import { finaleBonus } from '../game/rewards';
import { TRIP_LIGHT, type TripLight } from './tripLight';
import { porvenirStage } from '../game/porvenirProgress';
import { recordTab } from './recordPage';
import { journal } from '../game/journal';
import { profileFor } from '../world/placeTypes';
import { postcard } from './postcard';
import './roadBook.css';
import './districtSheet.css';
import { atlasKey, countyMarkers, stateZone, zoneOverlay } from './atlasZones';
import { OTTAWA_ID } from '../game/nationalCapital';
import { capitalZone, ottawaZone } from '../game/districtReferences';
import { destinationFor } from '../world/destinations';
import { PENCIL } from './atlasPencil';
import { legendFor, legendJobs } from '../game/legendJobs';
import { TRAFFIC, type Density } from '../game/trafficPreference';
import type { CountyProgress } from '../game/countyProgress';
import type { SessionKind } from '../game/session';
import type { AtlasData, AtlasRegion } from '../world/atlas';
import { countyAt, CAPITOL_COUNTY_INDEX, COUNTIES_PER_REGION, regionCounties, type CountyDef } from '../world/countyCards';
import { hazardPayLabel, weatherRisk } from '../game/weatherRisk';
import { authorityProfile, frontState, type FrontState } from '../game/authority';
import { brandsForRegion, REGIONAL_FLAVORS } from '../world/regionalData';
import type { RegionDef } from '../world/regions';
import { legalConditions } from '../world/climate';
import { CITY_PLAN_COUNTY_INDEX } from '../world/districtInfo';
import { countyClimate } from '../world/regionClimate';
import { MENU_ICONS, WEATHER_ICONS } from './menuIcons';
import { weatherBadge, type WeatherBadge } from './weatherBadge';
import {
  seasonLabel,
  SEASONS,
  type SeasonId,
  type WeatherConditionId,
  type WeatherDetail,
} from '../world/season';

/**
 * Overworld markup: a full-viewport road atlas of North America (the macro view) and, laid over
 * it, one state or province's atlas sheet split into its seven counties. Geometry comes from the
 * lazily fetched atlas; this module only turns it into SVG and the bottom action bars.
 */

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

export interface CountyViewState {
  contract?: import('../game/session').CountyDeployment['contract'];
  light?: TripLight;
  traffic?: Density;
  legends?: boolean;
  kind: SessionKind;
  season: SeasonId;
  /** The selected county, if any. */
  selected?: number;
  destinationId?: string;
  /** The county being played under a paused run, if it is in this region. */
  current?: number;
  weather(index: number): WeatherConditionId;
}

type CountyStatus = 'cleared' | 'locked' | 'open';

function countyStatus(county: Pick<CountyDef, 'regionId' | 'index'>, progress: CountyProgress, kind: SessionKind): CountyStatus {
  if (progress.isCleared(county.regionId, county.index)) return 'cleared';
  return progress.isUnlocked(kind, county.regionId, county.index) ? 'open' : 'locked';
}

const STATUS_TEXT = { cleared: 'Condemned', locked: 'Locked', open: 'Not cleared' } as const;

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** Line glyphs for the atlas chrome, so the bars and cards read at a glance instead of in sentences. */
function ico(markup: string): string {
  return `<svg class="atlas-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
}
const fromMenu = (svg: string) => svg.replace('class="menu-icon"', 'class="atlas-ico"');
const ICO = {
  back: fromMenu(MENU_ICONS.back),
  go: ico('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  yard: fromMenu(MENU_ICONS.yard),
  reset: ico('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  challenge: ico('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5v-4M9.5 3h5M12 3v3.5"/>'),
  sandbox: ico('<path d="M7.5 15.5a3.5 3.5 0 1 1 0-7c3 0 6 7 9 7a3.5 3.5 0 1 0 0-7c-3 0-6 7-9 7z"/>'),
  spring: ico('<path d="M12 20v-8"/><path d="M12 12c0-3.5-2.5-5.5-6.5-5.5C5.5 10 8 12 12 12z"/><path d="M12 15c0-3 2-4.5 5.5-4.5 0 3-2 4.5-5.5 4.5z"/>'),
  summer: ico('<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'),
  autumn: ico('<path d="M5 19C5 11 10 5.5 19 5c.5 8-4 13-10.5 12.6"/><path d="M5 19l8-8"/>'),
  winter: ico('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>'),
  lock: ico('<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  weather: ico('<path d="M7 18.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9.2a4.7 4.7 0 0 1 .4 9.3z"/>'),
  effects: ico('<path d="M8 4v5M16 4v5M12 9.5v5M8 15v5M16 15v5"/>'),
  shield: ico('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>'),
  mast: ico('<path d="M12 21V9M8 21h8M7 5a7 7 0 0 1 10 0M9.5 7.5a3.5 3.5 0 0 1 5 0"/>'),
  target: ico('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  cash: ico('<path d="M15.5 8.2C15 6.9 13.7 6 12 6c-2 0-3.5 1.1-3.5 2.8 0 4 7.2 2 7.2 6.2 0 1.8-1.6 3-3.7 3-1.8 0-3.3-.8-3.9-2.3M12 4v16"/>'),
  clock: ico('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'),
  pin: ico('<path d="M12 21s-6-5.6-6-10.5a6 6 0 0 1 12 0C18 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2"/>'),
  eye: fromMenu(MENU_ICONS.eye),
  shop: ico('<path d="M4 10h16v10H4zM3 10l2-5h14l2 5M9.5 20v-6h5v6"/>'),
  caution: fromMenu(MENU_ICONS.caution),
  playing: fromMenu(MENU_ICONS.play),
} as const;

/** A calendar winter with no snow in it: a low sun on the horizon instead of the snowflake. */
const MILD_WINTER = ico('<path d="M3.5 17.5h17"/><path d="M7 17.5a5 5 0 0 1 10 0"/><path d="M12 6.5v3M5.6 10.1l2 2M18.4 10.1l-2 2"/>');

/** The season glyph for a place: winter is a snowflake only where it can snow. */
function seasonIco(season: SeasonId, snowy: boolean): string {
  return season === 'winter' && !snowy ? MILD_WINTER : ICO[season];
}

function skyIco(sky: WeatherBadge): string {
  return fromMenu(WEATHER_ICONS[sky.icon]);
}

/** Text kept for screen readers (and tests) where the page shows only a glyph. */
function sr(text: string): string {
  return `<span class="sr-only">${text}</span>`;
}

const MODE_NAMES: Record<SessionKind, string> = { challenge: 'Time Challenge', sandbox: 'Sandbox' };
const MODE_HINTS: Record<SessionKind, string> = {
  challenge: 'Beat the county clock to clear the county and bank its cash. The capitol opens after Counties 1–6.',
  sandbox: 'Drive without a clock or breakdowns. You can explore in Sandbox, but only Time Challenge clears counties.',
};

/** Season choices for a selected destination. */
function seasonPickerHtml(season: SeasonId, snowy: boolean): string {
  const buttons = SEASONS.map(id => `<button type="button" data-pick="season" data-value="${id}" aria-pressed="${id === season}" aria-label="${seasonLabel(id)}" title="${seasonLabel(id)}">${seasonIco(id, snowy)}<span>${seasonLabel(id)}</span></button>`).join('');
  return `<div class="atlas-seasons" role="group" aria-label="Season"><span class="atlas-legend" aria-hidden="true">Season</span>${buttons}</div>`;
}

/** Time Challenge or Sandbox, chosen per state sheet in its empty margin. */
export function modePickerHtml(kind: SessionKind): string {
  const buttons = (['challenge', 'sandbox'] as const).map(id => `<button type="button" data-pick="mode" data-value="${id}" aria-pressed="${id === kind}" aria-label="${MODE_NAMES[id]}" title="${MODE_NAMES[id]}: ${MODE_HINTS[id]}">${ICO[id]}<span>${MODE_NAMES[id]}</span></button>`).join('');
  return `<div class="atlas-mode" role="group" aria-label="Mode">${buttons}${sr(MODE_HINTS[kind])}</div>`;
}

const ZOOM_CONTROLS = `<div class="atlas-zoom" role="group" aria-label="Map zoom"><button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button><button type="button" data-zoom="reset" aria-label="Reset View" title="Reset view">${ICO.reset}</button></div>`;

/** Corners of a path in the atlas's compact form: absolute `M`, relative `l` runs, `z`. */
export function pathBox(d: string): [number, number, number, number] {
  let x = 0, y = 0, sx = 0, sy = 0, cmd = 'M', first = true;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const tokens = d.match(/[MmLlZz]|-?\d*\.?\d+/g) ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (/[MmLlZz]/.test(token)) {
      cmd = token; first = true;
      if (/z/i.test(token)) { x = sx; y = sy; }
      continue;
    }
    const a = Number(token), b = Number(tokens[++i]);
    const absolute = cmd === 'M' || cmd === 'L';
    x = absolute ? a : x + a;
    y = absolute ? b : y + b;
    if (first && /m/i.test(cmd)) { sx = x; sy = y; cmd = cmd === 'M' ? 'L' : 'l'; }
    first = false;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, 0, 0];
}

/**
 * A grease-pencil circle around a box, the way someone marks a map in a hurry: a lopsided,
 * slightly tilted loop that overshoots its own start. Seeded by the place, so each one keeps its
 * own scrawl. `least` is the smallest half-size, which keeps tiny regions findable.
 */
export function scribbleCircle(box: readonly [number, number, number, number], seed: string, least: number, reach = 0.64, angle = 0): string {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rx = Math.max(least, (x1 - x0) * reach), ry = Math.max(least, (y1 - y0) * reach);
  const tilt = angle * Math.PI / 180 + (rand() - 0.5) * 0.09, start = -2.5 + rand() * 0.7, turns = 1.11 + rand() * 0.035;
  const p1 = rand() * 6.28, p2 = rand() * 6.28, wobble = 0.05 + rand() * 0.04;
  const steps = 28;
  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = start + t * turns * Math.PI * 2;
    // Spiral slightly outward so the overlapping pass misses the first one.
    const r = 0.94 + t * 0.13 + wobble * Math.sin(t * 8.2 + p1) + wobble * 0.6 * Math.sin(t * 17 + p2);
    const ex = Math.cos(a) * rx * r, ey = Math.sin(a) * ry * r;
    points.push([cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), cy + ex * Math.sin(tilt) + ey * Math.cos(tilt)]);
  }
  // Catmull-Rom through the points, written as cubic Béziers.
  let d = `M${n(points[0]![0])} ${n(points[0]![1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)]!, b = points[i]!, c = points[i + 1]!, e = points[Math.min(points.length - 1, i + 2)]!;
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}

/** The scribble for one region on the continental map. */
export function regionScribble(atlas: AtlasData, id: string): string {
  const plate = !atlas.schematic && PENCIL[id];
  if (!plate) return scribbleCircle(atlas.regions[id]!.bbox, id, atlas.viewBox[2] * 0.012);
  const [x, y, rx, ry, angle] = plate;
  return scribbleCircle([x - rx, y - ry, x + rx, y + ry], id, 0, 0.5, angle);
}

/** A sheet of paper: which photographed relief it carries, and how it is turned. */
export interface Paper { href: string; flipX: boolean; flipY: boolean }

export const ATLAS_PAPER: Paper = { href: '/atlas/paper-atlas.webp', flipX: false, flipY: false };
const SHEET_PAPERS = ['/atlas/paper-sheet-a.webp', '/atlas/paper-sheet-b.webp'];

/**
 * Every state and province is its own sheet with its own creases: one of the sheet photographs,
 * mirrored one of four ways, chosen by the region so the same state always unfolds the same.
 */
export function sheetPaper(regionId: string): Paper {
  let h = 2166136261;
  for (const ch of regionId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return { href: SHEET_PAPERS[h % SHEET_PAPERS.length]!, flipX: (h >>> 8) % 2 === 1, flipY: (h >>> 12) % 2 === 1 };
}

/**
 * The paper's folds and wrinkles, drawn in map units as the top layer of the map so they pan and
 * zoom with it: the creases belong to the sheet, not to the window. `AtlasView.fitPaper` stretches
 * it to exactly the area the unzoomed map shows.
 */
function reliefSvg(paper: Paper, [x, y, w, h]: readonly [number, number, number, number]): string {
  return `<image class="atlas-relief" href="${paper.href}" preserveAspectRatio="none" data-flip="${paper.flipX ? 'x' : ''}${paper.flipY ? 'y' : ''}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/>`;
}

/** One selection loop; `pathLength` lets CSS draw it on with a dash offset. */
function scribbleSvg(d: string, width: number): string {
  return `<path class="atlas-selection${d ? ' draw' : ''}" pathLength="1" style="--sw:${n(width)}" d="${d}"${d ? '' : ' hidden'}/>`;
}

const LOCK_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.5" width="8" height="5.5" rx="1"/><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke-width="1.4"/></svg>';
const CAPITOL_ICON = '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="none" stroke-width="1.2"/><circle cx="6" cy="6" r="2.6" fill="none" stroke-width="1.2"/><circle cx="6" cy="6" r=".9"/></svg>';

/** The Demolition Front in a region: how far the clears have pushed toward its capitol. */
export function regionFront(regionId: string, progress: CountyProgress): FrontState {
  let outer = 0;
  for (let index = 1; index < CAPITOL_COUNTY_INDEX; index++) if (progress.isCleared(regionId, index)) outer++;
  return frontState(outer, progress.isCleared(regionId, CAPITOL_COUNTY_INDEX));
}

export const FRONT_STATES: readonly FrontState[] = ['untouched', 'contested', 'holdout', 'cleared'];

const FRONT_LABEL = { untouched: 'Open', contested: 'In progress', holdout: 'Capital unlocked', cleared: 'CONDEMNED' };

function frontChip(front: FrontState): string {
  return `<span class="front-chip front-${front}">${FRONT_LABEL[front]}</span>`;
}

export function regionLabel(region: RegionDef, progress: CountyProgress): string {
  return `${region.name}, ${progress.clearedCount(region.id)} of ${COUNTIES_PER_REGION} counties cleared, ${FRONT_LABEL[regionFront(region.id, progress)]}`;
}

// The garage hangs just southwest of the survey dot to keep the Texas line readable.
// The label and illustration are ink only. All pointer hits go to the actual coastline.
function homeSymbol(atlas: AtlasData, stage: number): string {
  const { label: [lx, ly], yard: [x, y] } = atlas.mexico;
  return `<g aria-hidden="true" pointer-events="none">
    <g class="atlas-labels" transform="translate(${lx} ${ly}) rotate(${atlas.schematic ? 0 : 21})">
      <text class="ls country-name" font-size="${atlas.schematic ? 12 : 16}">MÉXICO</text>
    </g>
    <g class="atlas-hometown" pointer-events="none" transform="translate(${x} ${y})">
      <g class="yard-sketch" fill="#f8e5b0" stroke="#423426" stroke-width="1.3" stroke-linejoin="round">
        <circle r="2" fill="#ba3925" stroke="#fff6d5"/>
        <path d="M-2 1l-6 5M-22 15h26"/>
        ${stage >= 3 ? `<path d="M-21 14l1-13h5l1 13m-7-10 6 8m-6 0 6-8M-23-3l6-3 5 3v5h-11z" fill="#85b4ad"/>` : ''}
        ${stage >= 5 ? `<path d="M-31 15V7l5-4 6 4v8zm29 0V6l5-4 6 4v9z" fill="#e39b51"/><path d="M-28 10h4v5h-4zm30 0h4v5H2z" fill="#396267"/>` : ''}
        <path d="M-16 15V6l7-4 7 4v9z"/>
        <path fill="#bf482f" d="M-19 7l10-6L1 7h-4l-6-3-6 3z"/>
        <path d="M-13 15V9h8v6z" fill="#5b8582"/>
        <path d="M-12 11h6m-6 2h6" stroke="#fff1c8" stroke-width=".65"/>
        <path d="M2 15v-4"/><path d="M-1 10Q-2 5 2 5Q6 5 5 10Q3 13-1 10Z" fill="#729259"/>
      </g>
    </g>
  </g>`;
}

/** Hand-lettered on the independent ink surface so hovering never repaints the plate. */
export function homeInk(atlas: AtlasData): string {
  const [x, y] = atlas.mexico.yard;
  const yOffset = atlas.schematic ? -7 : 3;
  return `<g class="home-ink" transform="translate(${x} ${y})">
    <g class="yard-sketch" fill="none" stroke="#b52016" stroke-linecap="round" stroke-linejoin="round">
      <path class="atlas-pencil" pathLength="1" d="${scribbleCircle([-29, -6, 13, 22], 'Villa Porvenir', 0, .55, -8)}"/>
      <g transform="translate(20 ${yOffset}) rotate(-8) scale(${atlas.schematic ? .76 : 1.15})" stroke-width="2.7">
        <path d="M0 17L4 0M10 17L14-1M1 9L14 7M25 1C14 1 13 21 22 17S33-2 23 1M32 17L38 0L39 12L49 0L45 18M65-1L55 1L51 17L62 16M54 9L62 7M-1 23Q32 18 68 21"/>
      </g>
    </g>
  </g>`;
}

/** The continental atlas. `selected` gets a grease-pencil circle scrawled around it. */
function ottawaPin(atlas: AtlasData, progress: CountyProgress) {
  const [x,y] = atlas.schematic ? [atlas.viewBox[2]*.55, atlas.viewBox[3]*.06] : destinationFor('CA-ON',7,OTTAWA_ID)!.point;
  const n = progress.ottawaReferences().filter(r=>r.verified).length;
  return `<g class="dc-pin ottawa-pin" data-capital="ottawa" role="button" tabindex="0" transform="translate(${x} ${y})" aria-label="Ottawa · ${n} of 6 Canadian time zones">
    <title>Ottawa · ${n} of 6 time zones complete</title>
    <path d="M0-6L1.4-2H6L2.4.7 3.6 5 0 2.5 -3.6 5 -2.4.7 -6-2H-1.4Z" fill="#a72e1f" stroke="white" stroke-width=".8"/>
    <g class="dc-tag"><path d="M0 0L24 -35H37" stroke="#9e3929" fill="none" pointer-events="none"/>
    <g transform="translate(32 -49)">
    <rect class="dc-hit" width="141" height="38" fill="transparent"/>
    <rect class="dc-label" width="141" height="32" rx="5" fill="${n===6?'#225f4d':'#953627'}" stroke="#fff9df"/>
    <text class="dc-wide" x="70" y="21" text-anchor="middle">★ Ottawa · ${n}/6 zones</text>
    <text class="dc-short" x="70" y="20" text-anchor="middle">Ottawa ${n}/6</text></g></g></g>`;
}

function districtPin(atlas: AtlasData, progress: CountyProgress) {
  const [x,y] = atlas.schematic ? [atlas.viewBox[2]*.55, atlas.viewBox[3]*.91] : destinationFor('US-DC',6)!.point;
  const stamps = progress.districtReferences().filter(r => r.verified).length;
  return `<g class="dc-pin" data-capital role="button" tabindex="0" transform="translate(${x} ${y})"
    aria-label="Washington, D.C. · ${stamps} of 4 time zones">
    <title>Washington, D.C. · ${stamps} of 4 time zones complete</title>
    <path d="M0 0L30 13H45" stroke="#9e3929" fill="none" pointer-events="none"/>
    <path d="M0-6L1.4-2H6L2.4.7 3.6 5 0 2.5 -3.6 5 -2.4.7 -6-2H-1.4Z" fill="#a72e1f" stroke="white" stroke-width=".8"/>
    <g class="dc-tag"><rect class="dc-hit" x="42" y="-6" width="134" height="38" fill="transparent"/>
    <rect class="dc-label" x="42" y="-3" width="134" height="32" rx="5" fill="${stamps===4 ? '#225f4d' : '#953627'}" stroke="#fff9df"/>
    <text class="dc-wide" x="109" y="18" text-anchor="middle">★ D.C. · ${stamps}/4 zones</text>
    <text class="dc-short" x="109" y="20" text-anchor="middle">★ D.C. ${stamps}/4</text></g></g>`;
}

export function atlasMacroSvg(atlas: AtlasData, regions: readonly RegionDef[], progress: CountyProgress, selected?: string): string {
  const [vx, vy, vw, vh] = atlas.viewBox;
  // After the Home shortcut, tab order follows the map, north to south in bands and west to east within each band, not
  // the manifest's alphabet.
  const band = vh / 14;
  const ordered = [...regions].sort((a, b) => {
    const [ax, ay] = atlas.regions[a.id]!.label, [bx, by] = atlas.regions[b.id]!.label;
    return Math.floor(ay / band) - Math.floor(by / band) || ax - bx;
  });
  const paths = ordered.map(region => {
    const shape = atlas.regions[region.id]!;
    const cleared = progress.clearedCount(region.id);
    const state = cleared === COUNTIES_PER_REGION ? ' done' : cleared > 0 ? ' started' : '';
    const zone = capitalZone(region.id) ?? ottawaZone(region.id);
    const label = escapeHtml(regionLabel(region, progress) + (zone ? ', ' + zone + (region.country === 'CA' ? ' Time for Ottawa' : ' Time for D.C.') : ''));
    return `<path class="atlas-region tint-${shape.tint}${zone ? ' zoned' : ''}${state} front-${regionFront(region.id, progress)}${region.id === selected ? ' selected' : ''}" id="atlas-region-${region.id}" data-region-id="${region.id}" role="button" tabindex="0" aria-pressed="${region.id === selected}" aria-label="${label}" d="${shape.d}"><title>${label}</title></path>`;
  }).join('');
  const labels = regions.map(region => {
    const shape = atlas.regions[region.id]!;
    const [x0, y0, x1, y1] = shape.bbox;
    const size = Math.max(3.2, Math.min(11, Math.min(x1 - x0, y1 - y0) * 0.32));
    const stamp = progress.clearedCount(region.id) === COUNTIES_PER_REGION
      ? `<g transform="translate(0 ${n(size*.95)}) rotate(-8) scale(${n(size*.047)})" class="condemned-stamp">
        <rect x="-39" y="-7" width="78" height="14" fill="#f6c343" stroke="#332619" stroke-width="1.5"/>
        <text text-anchor="middle" style="font:bold 11px monospace;fill:#251c11;stroke:none;letter-spacing:.3px">CONDEMNED</text></g>` : '';
    return `<g transform="translate(${n(shape.label[0])} ${n(shape.label[1])})"><text class="ls" font-size="${n(size)}">${region.postal}</text>${stamp}</g>`;
  }).join('');

  const insets = atlas.insets.map(({ box: [x, y, w, h], label }) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}"/><text x="${n(x + 4)}" y="${n(y + 8)}">${escapeHtml(label)}</text>`).join('');
  // The hover highlight and the selection scribble are their own paths over every neighbor, so
  // no sibling region paints across them. Plain strokes: no filters on a map this large.
  const selection = scribbleSvg(selected ? regionScribble(atlas, selected) : '', vw * 0.0026);
  return `<svg class="atlas-map overworld-map" viewBox="${vx} ${vy} ${vw} ${vh}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="North America road atlas: 50 states and 13 provinces and territories. Select one, then Go. Mexico opens the Home Yard.">
<rect class="atlas-ocean" x="${vx - vw}" y="${vy - vh}" width="${vw * 3}" height="${vh * 3}"/>
<path class="atlas-graticule" d="${atlas.graticule}"/>
<path class="atlas-context" d="${atlas.context}"/>
<path class="atlas-mexico" data-atlas-home role="button" tabindex="0" aria-label="México · Villa Porvenir · Home Yard" fill-rule="evenodd" d="${atlas.mexico.d}"><title>Villa Porvenir · Home Yard</title></path>
${zoneOverlay(atlas, regions, progress.districtReferences(),false,progress.ottawaReferences())}
<g class="atlas-regions">${paths}</g>
<path class="atlas-hover" hidden/>
<path class="atlas-lakes" d="${atlas.lakes}"/>
<path class="atlas-hwy minor" d="${atlas.highways.minor}"/>
<path class="atlas-hwy major" d="${atlas.highways.major}"/>
${selection}
${homeSymbol(atlas, porvenirStage())}
${countyMarkers(atlas, regions, progress)}
<g class="atlas-labels" aria-hidden="true" stroke-width="1.1">${labels}</g>
${atlas.schematic ? '' : `<g class="atlas-seas" aria-hidden="true">
<text transform="translate(183 550) rotate(-17)">PACIFIC</text>
<text transform="translate(978 676) rotate(-30)">ATLANTIC</text>
<text x="684" y="389" font-size="10">Hudson Bay</text></g>`}
<g class="atlas-insets" aria-hidden="true">${insets}</g>
${districtPin(atlas, progress)}${ottawaPin(atlas, progress)}
${reliefSvg(ATLAS_PAPER, atlas.viewBox)}
</svg>`;
}

function badgeHtml(county: CountyDef, status: CountyStatus, extraClass = ''): string {
  const capitol = county.index === CAPITOL_COUNTY_INDEX;
  const label = `County ${county.index}: ${county.shortName}. ${STATUS_TEXT[status]}.`;
  const mark = status === 'locked' ? LOCK_ICON : capitol ? CAPITOL_ICON : `<span>${county.index}</span>`;
  const stamp = status === 'cleared' ? '<b class="stamp" aria-hidden="true">✕</b>' : '';
  return `<li class="county-badge ${status}${capitol ? ' capitol' : ''}${extraClass}" data-county-slot="${county.index}" data-county-completed="${status === 'cleared'}" role="img" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${mark}${stamp}</li>`;
}

/** The seven county stamps for one region, County 7 (the capitol) last. */
function countyBadgesHtml(region: RegionDef, progress: CountyProgress, kind: SessionKind, selected?: number): string {
  const badges = regionCounties(region).map(county => badgeHtml(county, countyStatus(county, progress, kind), county.index === selected ? ' selected' : '')).join('');
  return `<ol class="county-badges" aria-label="${escapeHtml(region.name)}: ${progress.clearedCount(region.id)} of 7 counties cleared">${badges}</ol>`;
}

/** Only a state sheet needs the separate yard shortcut. */
function atlasNav(sheet = false): string {
  const yard = sheet ? `<button type="button" class="icon-btn" data-menu-action="home-yard" aria-label="Home Yard" title="Home Yard">${ICO.yard}</button>` : '';
  return `<div class="atlas-back"><button type="button" class="icon-btn" data-nav="back" aria-label="Back" title="Back">${ICO.back}</button>${yard}<button type="button" class="icon-btn find-stop" data-menu-action="gazetteer" aria-label="Search places" title="Search places">${ico('<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>')}<span>Search</span></button></div>`;
}
const GO_ARROW = `<span class="atlas-go-arrow">${ICO.go}</span>`;

/** Back · county badges · Go to region. */
export function macroBarHtml(region: RegionDef | undefined, progress: CountyProgress): string {
  const kind: SessionKind = 'challenge';
  const center = region
    ? `<p class="atlas-bar-title">${escapeHtml(region.name)}</p>${frontChip(regionFront(region.id, progress))}${countyBadgesHtml(region, progress, kind)}`
    : '<p class="atlas-bar-hint sr-only">Pick a state or province. Scroll or pinch to zoom; drag to pan. Double-click to open one.</p>';
  const go = region
    ? `<button type="button" class="primary atlas-go" data-menu-action="open-region">Go to ${escapeHtml(region.name)}${GO_ARROW}</button>`
    : '<button type="button" class="primary atlas-go" data-menu-action="open-region" disabled>Select a State or Province</button>';
  return `${atlasNav()}<div class="atlas-bar-center">${center}</div>${go}`;
}

export function atlasMacroHtml(atlas: AtlasData, regions: readonly RegionDef[], progress: CountyProgress, selected?: RegionDef): string {
  const fallback = atlas.schematic ? '<p class="atlas-note">Road atlas unavailable offline: showing the schematic map.</p>' : '';
  return `<div class="atlas-macro${atlas.schematic ? ' schematic' : ''}">
<div class="atlas-paper"><div class="atlas-cartouche"><p class="atlas-title">North America</p><p class="atlas-subtitle">The Great American Road Atlas · No. 01</p><p class="atlas-front-key"><span class="atlas-legend">Route key</span>${FRONT_STATES.map(frontChip).join('')}</p>${atlasKey(progress.districtReferences(),progress.ottawaReferences())}${fallback}</div>
<div class="atlas-viewport" data-pan-zoom="macro"><div class="atlas-plate">${atlasMacroSvg(atlas, regions, progress, selected?.id)}</div>${ZOOM_CONTROLS}</div></div>
<div class="atlas-bar" data-atlas-bar="macro">${macroBarHtml(selected, progress)}</div>
</div>`;
}

/**
 * The other side of the paper, seen while a map is still folded: the atlas's printed cover, or
 * the plain back of a state sheet with its title block.
 */
export function coverHtml(region?: RegionDef): string {
  return region
    ? `<div class="atlas-cover sheet" style="--relief:url(${sheetPaper(region.id).href})"><p class="cover-kicker">County Sheet · ${escapeHtml(region.id)}</p><p class="cover-title">${escapeHtml(region.name)}</p><p class="cover-sub">Capitol: ${escapeHtml(region.capitol)}</p><p class="cover-edition">Seven counties · Scale varies</p></div>`
    : '<div class="atlas-cover"><p class="cover-kicker">Official Road Atlas</p><img src="/atlas/globe.webp" alt="" width="420" height="420" decoding="async"><p class="cover-title">North America</p><p class="cover-sub">States · Provinces · Territories</p><p class="cover-edition">County Building Department · 63 regions · 441 counties</p></div>';
}

/** The card shown while a county loads, after the maps have been swept off the desk. */
export function splashHtml(region: RegionDef, index: number, kind: SessionKind, season: SeasonId, weather: WeatherConditionId, destinationId?: string): string {
  const county = countyAt(region.id, index, destinationId)!;
  const climate = countyClimate(region.id, index, destinationId);
  const sky = weatherBadge(season, weather, climate);
  return `<div class="atlas-splash" role="status" aria-live="polite"><div class="splash-card"><p class="splash-kicker">Dispatching to</p><h2>${escapeHtml(county.shortName)}</h2><p class="splash-sub">${escapeHtml(region.name)}${county.destinationId === OTTAWA_ID ? ' · Ottawa and Gatineau' : region.kind === 'district' ? ' · Four quadrants' : ' · County ' + county.index + ' of ' + COUNTIES_PER_REGION}</p><p class="map-chips"><span>${ICO[kind]}${MODE_NAMES[kind]}</span><span>${seasonIco(season, climate.allowsSnow)}${seasonLabel(season)}</span><span data-weather="${sky.icon}">${skyIco(sky)}${sky.label}</span></p><div class="splash-bar" aria-hidden="true"><i></i></div><p class="splash-note">Loading the county…</p></div></div>`;
}

/** The sheet's starting view: the region with a margin. */
export function sheetViewBox(shape: AtlasRegion): [number, number, number, number] {
  const [x0, y0, x1, y1] = shape.bbox;
  const pad = Math.max(x1 - x0, y1 - y0) * 0.08 + 1;
  // Extra headroom at the top keeps the dossier card off the northern counties at the start.
  const top = (y1 - y0) * 0.12;
  return [x0 - pad, y0 - pad - top, x1 - x0 + pad * 2, y1 - y0 + pad * 2 + top];
}

function sheetSvg(atlas: AtlasData, region: RegionDef, regions: readonly RegionDef[], progress: CountyProgress, view: CountyViewState): string {
  const shape = atlas.regions[region.id]!;
  const [vx, vy, vw, vh] = sheetViewBox(shape);

  const near = regions.filter(other => {
    if (other.id === region.id) return false;
    const [a, b, c, d] = atlas.regions[other.id]!.bbox;
    return c > vx - vw && a < vx + vw * 2 && d > vy - vh && b < vy + vh * 2;
  }).map(other => `<path d="${atlas.regions[other.id]!.d}"/>`).join('');
  const counties = regionCounties(region);
  const cells = counties.map(county => {
    const status = countyStatus(county, progress, view.kind);
    const label = `County ${county.index}: ${county.shortName}. ${STATUS_TEXT[status]}. ${weatherBadge(view.season, view.weather(county.index), countyClimate(region.id, county.index, county.destinationId)).label}.`;
    const classes = `atlas-county ${status} tint-${(county.index - 1) % 4}${county.index === view.selected ? ' selected' : ''}${county.index === view.current ? ' current' : ''}`;
    return `<path class="${classes}" data-county-index="${county.index}" data-county-completed="${status === 'cleared'}" role="button" tabindex="-1" aria-pressed="${county.index === view.selected}" aria-label="${escapeHtml(label)}" d="${shape.counties[county.index - 1]!.d}"><title>${escapeHtml(label)}</title></path>`;
  }).join('');
  return `<svg class="atlas-map county-map" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="${escapeHtml(region.name)}: select a destination.">
<defs><clipPath id="atlas-sheet-clip"><path d="${shape.d}"/></clipPath></defs>
<rect class="atlas-ocean" x="${n(vx - vw)}" y="${n(vy - vh)}" width="${n(vw * 3)}" height="${n(vh * 3)}"/>
<path class="atlas-context" d="${atlas.context}${atlas.mexico.d}"/>
<g class="atlas-neighbors">${near}</g>
<g clip-path="url(#atlas-sheet-clip)"><g class="atlas-counties">${cells}</g>${zoneOverlay(atlas, [region], progress.districtReferences(), true, progress.ottawaReferences())}<path class="atlas-hover" hidden/><path class="atlas-hwy minor" d="${atlas.highways.minor}"/><path class="atlas-hwy major" d="${atlas.highways.major}"/></g>
<path class="atlas-lakes" d="${atlas.lakes}"/>
<path class="atlas-outline" d="${shape.d}"/>
${reliefSvg(sheetPaper(region.id), [vx, vy, vw, vh])}
</svg>`;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** `current`: the selected county is the one being played. `replacing`: deploying would end a paused run. */
export interface CountyCardRun {
  current: boolean;
  replacing: boolean;
}



function cityContracts(seconds: number, choice: CountyViewState['contract'], seattle: boolean) {
  const rows = seattle ? [
    ['standard', 'Drop Safeco Plaza. Spare the Needle.'],
    ['ship', 'Sink the garage. Spare Smith Tower.'],
    ['process', 'Drop County Admin. Spare the court.'],
    ['mercer', 'Clear six signals and three barriers.'],
    ['climate', 'Shatter the three Spheres.'],
  ] as const : [
    ['standard', 'Clear all five CANDU school buildings.'],
    ['deposit', 'Bury rubble at six vacant houses.'],
    ['water', 'Retire the annex and 15 boil notices.'],
    ['shutdown', 'Drop the TV mast and recruitment booth.'],
  ] as const;
  return `<fieldset class="uc-jobs"><legend>Choose a contract · ${rows.length} jobs</legend>${rows.map(([id, tip]) =>
    `<label><input type="radio" name="uc-job" value="${id}" ${(choice ?? 'standard') === id ? 'checked' : ''}>
      <span>${id === 'standard' ? (seattle ? 'Return to Sender' : 'The Three-Year Warranty') : JOB_NAMES[id]}</span>
      <time>${clock(mapClock(id, seconds))}</time><small>${tip}</small></label>`).join('')}</fieldset>`;
}

/** The county dossier pinned over the sheet: status, objective, regional flavor, and run warnings. */
export function countyCardHtml(region: RegionDef, progress: CountyProgress, view: CountyViewState, run: CountyCardRun = { current: false, replacing: false }): string {
  // Nothing picked: no card. Conditions appear with the destination.
  if (!view.selected) return '';
  const county = countyAt(region.id, view.selected, view.destinationId)!;
  const place = destinationFor(region.id, county.index, view.destinationId)!;
  const ottawa = place.id === OTTAWA_ID;
  const dc = region.kind === 'district' || ottawa;
  const status = !progress.isUnlocked(view.kind, region.id, county.index, place.id) ? 'locked' : (ottawa ? progress.ottawaCleared : progress.visited(place.id)) ? 'cleared' : 'open';
  const level = county.level;
  const flavor = REGIONAL_FLAVORS[region.flavor];
  const seattle = place.planId === 'seattle';
  const uranium = place.planId === 'uranium-city';
  const list = (items: string[]) => items.map(label => `<li>${escapeHtml(label)}</li>`).join('');
  const signatures = list(ottawa ? ['Peace Tower', 'Ottawa Locks', 'Alexandra Bridge'] : dc ? ['U.S. Capitol', 'Big Chair', 'Washington Monument'] : seattle ? ['Sinking Ship', 'Space Needle', 'The Spheres'] : place.planId === 'houston' ? ['Astrodome', 'Beer Can House', 'Waugh Drive bat bridge']
    : place.planId === 'jordan-valley' ? ['Big Loop Rodeo', 'Basque fronton', 'Pharmacy Hill']
    : uranium ? ['CANDU High School', 'Fredette bridge', 'Fay headframe']
    : [...flavor.signatures, ...county.archetype.signatures].slice(0, 3).map(spec => spec.label));
  // The chains this state or province actually stamps onto its storefronts, diners and canopies.
  const brands = list(ottawa ? ['Château Laurier', 'Heritage Hall', 'Canadian Museum of History'] : dc ? ['Ben’s Chili Bowl', 'Eastern Market', 'Municipal Fish Market'] : uranium ? ['Parkes General Store', 'Dixie Diner', 'Settlement Shop']
    : place.planId === 'jordan-valley' ? ['Main Street Pizza', 'Owyhee Motel']
    : brandsForRegion(region).slice(0, 5).map(spec => spec.label));
  const fact = (icon: string, label: string, value: string) => `<div><dt title="${label}">${icon}${sr(label)}</dt><dd>${value}</dd></div>`;
  const job = mapJob(place.id);
  const highlights: Record<string, string> = {
    'gn-5809844': 'Drop Safeco Plaza. Spare the Needle.',
    'gn-5734089': 'Onion Reload · Scenic Office · Traffic Center',
    'gn-4699066': 'Clear the generator yard, 801 St. Joseph and the Astrodome.',
    'gn-6094817': 'Clear three barricades and open the Ottawa Locks.',
    'gn-4140963': 'One job per quadrant, in any order.',
    'gn-4378219': 'Clear the Strip and the Landing. Save the Palace restrooms.',
    'gn-4887398': 'Hancock · Mart · Sears',
    'gn-4243951': 'Ground Gladys',
    'gn-4235980': 'Spill the grain reserve',
    'gn-4915703': 'County fair + landmark',
    'gn-4233813': 'Dead mall + landmark',
    'gn-4250542': 'Four Illinois state offices',
  };
  const seconds = mapClock(job, level.timeLimit) + (job === 'finale' ? finaleBonus(region.id) : 0);
  const objective = view.kind === 'challenge'
    ? fact(ICO.target, 'Objective', highlights[place.id] ?? (sr('Demolish ') + escapeHtml(level.landmark.label)))
      + (highlights[place.id] ? '' : fact(ICO.cash, 'Earn', '$' + level.dollarTarget.toLocaleString('en-US')))
      + fact(ICO.clock, 'County clock', clock(seconds))
    : fact(ICO.target, 'Landmark', ottawa ? 'Explore Ottawa and Gatineau' : dc ? 'Explore all four quadrants' : escapeHtml(level.landmark.label));
  const response = authorityProfile(county.index, { metro: !!place.planId && county.index === CITY_PLAN_COUNTY_INDEX, challenge: view.kind === 'challenge' });
  // The capitol is the region's last stand once the six counties around it are down.
  const holdout = county.index === CAPITOL_COUNTY_INDEX && status === 'open' && regionFront(region.id, progress) === 'holdout';
  const lockNote = status === 'locked' && ottawa ? '<p id="county-lock-note">Select Start engine to see what you still need to unlock Ottawa.</p>' : status === 'locked' && dc ? '<p id="county-lock-note">Select Start engine to see what you still need to unlock Washington, D.C.</p>' : status === 'locked'
    ? `<p class="caution" id="county-lock-note">${ICO.lock}Clear Counties 1–6 in ${escapeHtml(region.name)} to open the capitol.</p>`
    : '';
  const runNote = run.current
    ? `<p class="county-current">${ICO.playing}Playing now</p><button type="button" data-menu-action="deploy" aria-describedby="deploy-replace-note">Restart ${escapeHtml(county.shortName)}</button><p class="caution" id="deploy-replace-note">${ICO.caution}Restarting resets this county's cash and demolition.</p>`
    : run.replacing && status !== 'locked' ? `<p class="caution" id="deploy-replace-note">${ICO.caution}Deploying ends your current county run.</p>` : '';
  const density = view.traffic ?? 'normal';
  const traffic = view.kind === 'sandbox' ? `<div class="traffic-choice">
<label for="county-traffic">Traffic</label>
<select id="county-traffic" aria-describedby="traffic-hint traffic-start">${Object.entries(TRAFFIC).map(([id, [name]]) =>
    `<option value="${id}"${id === density ? ' selected' : ''}>${name}</option>`).join('')}</select>
<p class="fine-print"><span id="traffic-hint" aria-live="polite">${TRAFFIC[density][2]}</span> <span id="traffic-start">${run.current ? 'Restart to apply.' : 'Applies on dispatch.'}</span></p></div>` : '';
  const local = view.kind === 'sandbox' && density !== 'deserted' ? legendFor(region.id) : undefined;
  const order = local && legendJobs[local];
  const legends = order ? `<div class="traffic-choice">
<label for="county-legends">Local Legends</label>
<select id="county-legends" aria-describedby="legend-tip">
<option value="0">Free roam</option>
<option value="1"${view.legends ? ' selected' : ''}>${escapeHtml(order.title)}</option>
</select>
<p class="fine-print" id="legend-tip">${escapeHtml(order.tip)} · 60s · $${order.reward} in Sandbox</p></div>` : '';
  const light = view.light ?? 'midday';
  const times = Object.entries(TRIP_LIGHT).map(([id, name]) =>
    `<button type="button" data-pick="trip-light" data-value="${id}" aria-pressed="${light === id}">${name}</button>`).join('');
  const climate = countyClimate(region.id, county.index, county.destinationId);
  const weather = view.weather(county.index);
  const sky = weatherBadge(view.season, weather, climate);
  const options = countyConditions(region.id, county.index, view.season, weather, county.destinationId)
    .map(id => `<option value="${id}"${id === weather ? ' selected' : ''}>${weatherBadge(view.season, id, climate).label}</option>`).join('');
  const risk = view.kind === 'challenge' ? weatherRisk(view.season, weather, climate) : undefined;
  const pay = risk && hazardPayLabel(risk);
  const stakes = risk ? [risk.slip && 'Less grip', risk.track && 'Track strain', risk.heat && 'More heat', pay].filter(Boolean).join(' · ') : '';
  const controls = status === 'locked' ? '' : `<div class="trip-controls">
    ${seasonPickerHtml(view.season, climate.allowsSnow)}
    <div class="trip-times" role="group" aria-label="Time of day">${times}</div>
    <div class="trip-sky" data-weather="${sky.icon}"><label>${skyIco(sky)}${sr('Weather')}<select id="county-weather">${options}</select></label>
    <button type="button" data-weather-cycle data-menu-action="cycle-weather" aria-label="Next weather">↻</button>
    <button type="button" data-menu-action="shuffle-trip" title="Random conditions">Shuffle</button></div>
    ${stakes ? `<div class="trip-risk" role="status">${stakes}</div>` : ''}
    ${run.current ? '<div class="trip-risk">Changes apply when you restart.</div>' : ''}
    ${traffic}${legends}
    </div>`;
  const photo = postcard(place);
  const favorite = journal().favorites.has(place.id);
  const print = `<figure class="road-print" data-light="${light}" data-sky="${sky.icon}" data-season="${view.season}">
    <button type="button" class="see-print" aria-label="Enlarge postcard for ${escapeHtml(place.name)}"><img src="${photo.src}" data-fallback="${photo.fallback}" alt="" decoding="async"></button>
    <figcaption>${photo.version ? place.planId ? 'On location' : 'Generated' : 'Generated · Sample layout'}</figcaption>
    <button type="button" class="keep-place" data-favorite="${place.id}" aria-label="Favorite ${escapeHtml(place.name)}" aria-pressed="${favorite}">${favorite ? '★' : '☆'}</button></figure>`;
  return `<section data-place="${place.id}" class="county-card dossier ${status}${holdout ? ' holdout' : ''}" aria-labelledby="county-card-title">
${dc ? '' : '<button type="button" class="clear-stop" data-menu-action="clear-stop" aria-label="Close destination">×</button>'}${print}<h3 id="county-card-title">${escapeHtml(county.shortName)}</h3>
<p class="dossier-status">${dc ? '' : '<span class="county-no">' + county.index + sr('/7') + '</span>'}${sr(' · ')}${escapeHtml(ottawa ? 'National capital' : dc ? 'Federal district' : uranium ? 'Northern mining town' : place.primary ? county.archetype.label : profileFor(place).label)}${sr(' · ')}<strong>${holdout ? 'Final Holdout' : STATUS_TEXT[status]}</strong></p>
${(uranium || seattle) && view.kind === 'challenge' && status !== 'locked'
  ? cityContracts(seconds, cityContract(view.contract, place.id) ? view.contract : undefined, seattle)
  : `<dl class="credits-list county-facts job-target">${objective}</dl>`}
${controls}
${lockNote}${runNote}
${recordTab(place.id)}
<details class="dossier-facts"><summary>Field notes</summary>
<dl class="credits-list county-facts">
${fact(ICO.shield, 'Threat tier', escapeHtml(response.tierLabel))}
${fact(ICO.mast, 'Command HQ', escapeHtml(response.hq.label))}
${fact(ICO.pin, 'Region', escapeHtml(flavor.label))}
${fact(ICO.pin, 'Layout', escapeHtml(place.planId ? 'Authored' : profileFor(place).label))}
${fact(ICO.shield, 'District', ottawa ? 'Ottawa' : dc ? 'Washington, D.C.' : 'District ' + county.index + (progress.isCleared(region.id, county.index) ? ' · Cleared' : ''))}
${fact(ICO.weather, 'Climate', escapeHtml(climate.label))}
${fact(ICO.eye, 'Watch for', `<ul class="watch-list">${signatures}</ul>`)}
${brands ? fact(ICO.shop, 'Establishments', `<ul class="watch-list brand-list">${brands}</ul>`) : ''}
</dl></details>
</section>`;
}

/**
 * The skies a county offers this season, in table order: what its climate can roll, plus the
 * one in force when a running county or a link forced something else.
 */
export function countyConditions(regionId: string, index: number, season: SeasonId, current?: WeatherConditionId, destinationId?: string): WeatherConditionId[] {
  const legal = legalConditions(countyClimate(regionId, index, destinationId), season);
  return current && !legal.includes(current) ? [...legal, current] : legal;
}

/** Back · selected county badge and weather · Go to county (or Resume it). */
export function sheetBarHtml(region: RegionDef, progress: CountyProgress, view: CountyViewState, run: CountyCardRun, _effects: WeatherDetail = 'on'): string {
  const back = atlasNav(true);
  if (!view.selected) {
    return `${back}<div class="atlas-bar-center"><p class="atlas-bar-hint sr-only">Select a county. Weather can be changed once one is picked.</p></div><span class="pick-stop">Select a destination</span>`;
  }
  const county = countyAt(region.id, view.selected, view.destinationId)!;
  const place = destinationFor(region.id, county.index, view.destinationId)!;
  const ottawa = place.id === OTTAWA_ID;
  const dc = region.kind === 'district' || ottawa;
  const status = !progress.isUnlocked(view.kind, region.id, county.index, place.id) ? 'locked' : (ottawa ? progress.ottawaCleared : progress.visited(place.id)) ? 'cleared' : 'open';
  const center = `<div class="atlas-bar-intel"><p class="atlas-bar-title">${escapeHtml(county.shortName)}</p></div>`;
  let go: string;
  if (run.current) go = `<button type="button" class="primary atlas-go" data-menu-action="resume">Resume ${escapeHtml(county.shortName)}</button>`;
  else if (dc && status === 'locked') {
    go = `<button type="button" class="primary atlas-go dc-attempt" data-menu-action="deploy" aria-describedby="county-lock-note">Start engine${GO_ARROW}</button>
      <button type="button" class="primary atlas-go dc-return" data-nav="back">Back to atlas${GO_ARROW}</button>`;
  } else if (status === 'locked') go = '<button type="button" class="primary atlas-go" data-menu-action="deploy" disabled aria-describedby="county-lock-note">Locked: Clear Counties 1–6</button>';
  else go = `<button type="button" class="primary atlas-go" data-menu-action="deploy"${run.replacing ? ' aria-describedby="deploy-replace-note"' : ''} aria-label="Start engine in ${escapeHtml(county.shortName)}">Start engine${GO_ARROW}</button>`;
  return `${back}<div class="atlas-bar-center">${center}</div>${go}`;
}

export function atlasSheetHtml(atlas: AtlasData, region: RegionDef, regions: readonly RegionDef[], progress: CountyProgress, view: CountyViewState, effects: WeatherDetail, run: CountyCardRun): string {
  if (view.destinationId === OTTAWA_ID) {
    const refs = progress.ottawaReferences(), count = refs.filter(r => r.verified).length, ready = count === 6;
    return `<section class="atlas-sheet dc-sheet ottawa-sheet" role="region" aria-labelledby="atlas-sheet-title" data-region-sheet="CA-ON">
      <div class="atlas-paper"><header class="atlas-sheet-head"><h2 id="atlas-sheet-title">Ottawa</h2></header>
      <div class="atlas-sheet-body"><article class="dc-application${ready ? ' dc-ready' : ''}">
        <header>Canada · National Capital Region</header>
        ${ready ? '' : `<div class="dc-preview"><h3>Right of Passage</h3>
          <p>They sent you across the river for a canal pass. The office in Gatineau sent you straight back.</p>
          <p>Clear the barricades on both shores and open the Ottawa Locks with your blade.</p>
          <p>You’ve earned credit for ${count} of the 6 time zones.</p></div>`}
        <div class="dc-checklist" tabindex="-1" role="region" aria-labelledby="dc-heading" aria-describedby="dc-rule">
          <h3 id="dc-heading">${ready ? 'Ottawa unlocked' : 'Unlock Ottawa'}</h3>
          <p id="dc-rule">${ready ? 'You’ve condemned a province or territory in all 6 time zones. You can now play Ottawa in Time Challenge or Sandbox.' : 'To unlock Ottawa, you must <strong>condemn one province or territory in each of the 6 Canadian time zones.</strong>'}</p>
          ${ready ? '' : '<p>To condemn a province or territory, clear all 7 of its counties in Time Challenge.</p>'}
          <ol>${refs.map(r=>`<li><span>${r.zone}</span><span>${r.name || 'Not visited'}</span>${r.verified ? '<b class="verified">7/7 Condemned</b>' : r.name ? '<strong>'+r.count+'/7</strong>' : ''}</li>`).join('')}</ol>
          ${ready ? '<p>You’ll start on Parliament Hill. Clear the three barricades in any order. To open the locks, lower your blade and drive over the yellow winches on the west bank.</p>' : refs.some(r=>r.name) ? '<p>For each time zone you’ve visited, the list shows where you’ve cleared the most counties.</p>' : ''}
        </div>
        ${modePickerHtml(view.kind)}
      </article><div class="county-card-host">${countyCardHtml(region, progress, view, run)}</div></div></div>
      <div class="atlas-bar" data-atlas-bar="sheet">${sheetBarHtml(region, progress, view, run, effects)}</div></section>`;
  }
  if (region.kind === 'district') {
    const refs = progress.districtReferences(), ready = refs.every(r => r.verified);
    return `<section class="atlas-sheet dc-sheet" role="region" aria-labelledby="atlas-sheet-title" data-region-sheet="US-DC">
      <div class="atlas-paper"><header class="atlas-sheet-head"><h2 id="atlas-sheet-title">Washington, D.C.</h2></header>
      <div class="atlas-sheet-body"><article class="dc-application${ready ? ' dc-ready' : ''}">
        <header>District of Columbia · Permit application</header>
        ${ready ? '' : `<div class="dc-preview"><h3>Local Experience Required</h3>
          <p>The District wants proof you can handle a job in every quadrant. Your dozer starts in Shaw. You can tackle the four jobs in any order.</p>
          <p>You’ve earned credit for ${refs.filter(r => r.verified).length} of the 4 time zones.</p></div>`}
        <div class="dc-checklist" tabindex="-1" role="region" aria-labelledby="dc-heading" aria-describedby="dc-rule">
          <h3 id="dc-heading">${ready ? 'Washington, D.C. unlocked' : 'Unlock Washington, D.C.'}</h3>
          <p id="dc-rule">${ready ? 'You’ve condemned a state in all 4 time zones. You can now play Washington, D.C. in Time Challenge or Sandbox.' : 'You must <strong>condemn 1 state in each of the 4 time zones</strong> to unlock Washington, D.C.'}</p>
          ${ready ? '' : '<p>To condemn a state, clear <strong>all 7 counties in that state</strong> in Time Challenge. You can choose any of the 48 contiguous U.S. states.</p>'}
          <ol>${refs.map(r => `<li><span>${r.zone}</span><span>${r.name || 'Not visited'}</span>${r.verified ? '<b class="verified">7/7 Condemned</b>' : r.name ? '<strong>' + r.count + '/7</strong>' : ''}</li>`).join('')}</ol>
          ${ready ? '<p class="denial"><strong>Local Experience Required</strong> · Submit one example per quadrant.</p><p>Shaw · H Street NE · Anacostia · L’Enfant Plaza</p>' : refs.some(r => r.name) ? '<p>For each time zone you’ve visited, you’ll see the state where you’ve cleared the most counties.</p>' : ''}
        </div>
        ${modePickerHtml(view.kind)}
      </article><div class="county-card-host">${countyCardHtml(region, progress, view, run)}</div></div></div>
      <div class="atlas-bar" data-atlas-bar="sheet">${sheetBarHtml(region, progress, view, run, effects)}</div></section>`;
  }
  const title = `${escapeHtml(region.name)}<span> — Capitol: ${escapeHtml(region.capitol)}</span>`;
  return `<section class="atlas-sheet" role="region" aria-labelledby="atlas-sheet-title" data-region-sheet="${region.id}">
<div class="atlas-paper"><header class="atlas-sheet-head"><h2 id="atlas-sheet-title">${title}</h2><p class="region-summary" title="Counties cleared">${sr(`${escapeHtml(region.id)} · `)}${progress.clearedCount(region.id)}/7${sr(' counties cleared')}</p>${frontChip(regionFront(region.id, progress))}${stateZone(region, progress, !!atlas.schematic)}</header>
<div class="atlas-sheet-body"><div class="atlas-viewport" data-pan-zoom="sheet">${sheetSvg(atlas, region, regions, progress, view)}${ZOOM_CONTROLS}</div>
<div class="county-card-host">${countyCardHtml(region, progress, view, run)}</div>${modePickerHtml(view.kind)}</div></div>
<div class="atlas-bar" data-atlas-bar="sheet">${sheetBarHtml(region, progress, view, run, effects)}</div>
</section>`;
}
