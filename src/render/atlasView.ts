import { OTTAWA_ID } from '../game/nationalCapital';
import { exposePrint } from './postcardWeather';
import { countyClimate } from '../world/regionClimate';
import { openRecordTab } from './recordPage';
import { toggleFavorite } from '../game/journal';
import { StopLayer } from './stopLayer';
import './atlasInk.css';
import type { CountyProgress } from '../game/countyProgress';
import type { SessionKind } from '../game/session';
import type { AtlasData } from '../world/atlas';
import { REGIONS, regionById } from '../world/regions';
import type { SeasonId, WeatherConditionId, WeatherDetail } from '../world/season';
import { PanZoom, type View } from './atlasPanZoom';
import {
  FRONT_STATES, regionFront,
  atlasMacroHtml,
  atlasSheetHtml,
  coverHtml,
  countyCardHtml,
  homeInk,
  macroBarHtml,
  regionLabel,
  regionScribble,
  sheetBarHtml,
  sheetViewBox,
  splashHtml,
  type CountyCardRun,
  type CountyViewState,
} from './overworldMap';

/** Everything the atlas draws from, handed over by the operator menu on each update. */
export interface AtlasState {
  atlas: AtlasData;
  progress: CountyProgress;
  kind: SessionKind;
  season: SeasonId;
  effects: WeatherDetail;
  regionId?: string;
  view: CountyViewState;
  run: CountyCardRun;
}

/**
 * The atlas DOM inside the menu body: mounts the continental map once, lays the state sheet over
 * it, and applies selections in place so pan/zoom and double-click targets survive. Lives in the
 * overworld chunk so none of it weighs on startup.
 */
export class AtlasView {
  private hovered?: Element;
  private homeMark?: Element;
  private readonly loops = new WeakMap<Element, () => string>();
  private opened = false;
  // Session-only. Restore a paused trip, never a new search or a different destination.
  private departure?: { atlas: AtlasData; id: string; index: number; destinationId?: string; macro: View; sheet: View };
  private macroZoom?: PanZoom;
  private stops?: StopLayer;
  private sheetZoom?: PanZoom;
  /** Refit each map's paper when its window changes shape. */
  private readonly resizes = new Map<Element, ResizeObserver>();

  constructor(private readonly body: HTMLElement) {
    body.addEventListener('toggle', e => {
      if (e.target instanceof HTMLDetailsElement && e.target.dataset.ledger) openRecordTab(e.target);
    }, true);
    body.addEventListener('click', e => {
      const target = e.target as Element;
      if (target.closest('.see-print')) {
        const card = target.closest('.county-card')!;
        const viewer = document.createElement('dialog');
        viewer.className = 'print-viewer';
        const close = document.createElement('button');
        close.textContent = 'Close ×';
        const caption = card.querySelector('h3')!.textContent + ' · ' + card.querySelector('figcaption')!.textContent;
        viewer.setAttribute('aria-label', caption);
        const print = card.querySelector('.see-print')!;
        const live = print.querySelector('canvas');
        const full = card.querySelector('img')!.cloneNode() as HTMLImageElement;
        if (!live) {
          const ready = new MutationObserver(() => {
            const canvas = print.querySelector('canvas');
            if (canvas && viewer.open) {
              full.replaceWith(canvas);
              ready.disconnect();
            }
          });
          ready.observe(print,{ childList:true });
          viewer.addEventListener('close', () => ready.disconnect(), {once:true});
        }
        viewer.append(live ?? full, close, caption);
        viewer.onclick = () => viewer.close();
        viewer.onkeydown = event => event.stopPropagation();
        viewer.onclose = () => {
          const canvas = viewer.querySelector('canvas');
          if (canvas && print.isConnected) print.append(canvas);
          viewer.remove();
        };
        document.body.append(viewer);
        viewer.showModal();
        return;
      }
      const button = target.closest<HTMLButtonElement>('[data-favorite]');
      if (!button) return;
      const active = toggleFavorite(button.dataset.favorite!);
      button.setAttribute('aria-pressed', String(active));
      button.textContent = active ? '★' : '☆';
    });
    body.addEventListener('error', e => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
      const caption = img.closest('figure')?.querySelector('figcaption');
      if (img.getAttribute('src') !== img.dataset.fallback) {
        if (caption) caption.textContent = 'Sample layout';
        img.src = img.dataset.fallback;
      } else {
        img.hidden = true;
        const button = img.closest('button');
        if (button) button.disabled = true;
        if (caption) caption.textContent = 'Preview unavailable';
      }
    }, true);
    for (const type of ['pointerover', 'focusin'] as const) body.addEventListener(type, e => this.hover(e.target));
    body.addEventListener('pointerout', e => this.hover(e.relatedTarget));
    body.addEventListener('pointercancel', () => this.hover(null));
    body.addEventListener('pointerup', e => { if (e.pointerType === 'touch') this.hover(null); });
    body.addEventListener('pointerleave', () => this.hover(null));
    body.addEventListener('focusout', () => this.hover(null));
  }

  /** Forget the view and zoom for a fresh map visit. */
  reset(): void {
    this.hover(null);
    this.homeMark = undefined;
    this.macroZoom?.destroy();
    this.stops = undefined;
    this.sheetZoom?.destroy();
    this.macroZoom = this.sheetZoom = undefined;
    for (const observer of this.resizes.values()) observer.disconnect();
    this.resizes.clear();
  }

  show(sheet: boolean, s: AtlasState): void {
    this.hover(null);
    // Straight to a state sheet (Pause → State Map): the atlas under it has no reason to unfold
    // first. It slides up already open, and the sheet unfolds over it a beat later.
    const both = sheet && !this.body.querySelector('.atlas-macro');
    if (!this.body.querySelector('.atlas-macro')) this.renderMacro(s, both);
    else if (s.regionId) this.selectRegion(s);
    this.stops = undefined;
    this.sheetZoom?.destroy();
    this.sheetZoom = undefined;
    this.removeSheet();
    if (sheet) this.renderSheet(s, both ? this.returnView(s)?.sheet : undefined, both);
    this.body.querySelector('.atlas')!.classList.toggle('sheet-open', sheet);
    // The dimmed continental map stays mounted under the sheet but out of reach.
    this.body.querySelector<HTMLElement>('.atlas-macro')!.inert = sheet;
  }

  private returnView(s: AtlasState) {
    const stop = this.departure;
    return stop && s.run.current && s.atlas === stop.atlas && s.regionId === stop.id &&
      s.view.selected === stop.index && s.view.destinationId === stop.destinationId ? stop : undefined;
  }

  /** `open`: arrive already unfolded, sliding up from the bottom edge. */
  private renderMacro(s: AtlasState, open = false): void {
    const kept = this.macroZoom?.view ?? this.returnView(s)?.macro;
    this.macroZoom?.destroy();
    this.body.innerHTML = `<div class="atlas">${atlasMacroHtml(s.atlas, REGIONS, s.progress, s.regionId === 'US-DC' ? undefined : regionById(s.regionId))}</div>`;
    const viewport = this.body.querySelector<HTMLElement>('[data-pan-zoom="macro"]')!;
    const [x, y, w, h] = s.atlas.viewBox;
    this.installInk(viewport, s.atlas);
    this.macroZoom = new PanZoom(viewport, viewport.querySelector('svg')!, { x, y, w, h }, kept);
    this.watchPaper(viewport, { x, y, w, h });
    if (open) this.body.querySelector('.atlas-macro')!.classList.add('risen');
    else if (!this.opened) {
      this.unfold('.atlas-macro', coverHtml());
      this.opened = true;
    }
  }

  /** `kept`: redraw a sheet that is already open (a mode change) where it lies, without unfolding it again. */
  private renderSheet(s: AtlasState, kept?: PanZoom['view'], late = false): void {
    const region = regionById(s.regionId)!;
    this.body.querySelector('.atlas')!.insertAdjacentHTML('beforeend', atlasSheetHtml(s.atlas, region, REGIONS, s.progress, s.view, s.effects, s.run));
    if (region.kind === 'district' || s.view.destinationId === OTTAWA_ID) {
      this.body.querySelector('.atlas-sheet')!.classList.add('settled');
      this.syncSelects(s);
      return;
    }
    const viewport = this.body.querySelector<HTMLElement>('[data-pan-zoom="sheet"]')!;
    const [x, y, w, h] = sheetViewBox(s.atlas.regions[region.id]!);
    this.installInk(viewport, s.atlas, region.id);
    this.sheetZoom = new PanZoom(viewport, viewport.querySelector('svg')!, { x, y, w, h }, kept);
    this.watchPaper(viewport, { x, y, w, h });
    this.stops = new StopLayer(viewport, this.sheetZoom, s);
    if (late) this.body.querySelector('.atlas-sheet')!.classList.add('late');
    if (kept) this.body.querySelector('.atlas-sheet')!.classList.add('settled');
    else this.unfold('.atlas-sheet', coverHtml(region));
    this.syncSelects(s);
  }

  /** Outline, aria state, label and bottom bar for the selected region; the map itself is kept. */
  selectRegion(s: AtlasState): void {
    const id = s.regionId!;
    for (const path of this.body.querySelectorAll<SVGElement>('.atlas-macro [data-region-id]')) {
      const on = path.dataset.regionId === id;
      path.classList.toggle('selected', on);
      path.setAttribute('aria-pressed', String(on));
      if (!on) continue;
      // Clears can land while the map is mounted (a paused run), so refresh this region's label.
      const cleared = s.progress.clearedCount(id);
      const label = regionLabel(regionById(id)!, s.progress);
      path.setAttribute('aria-label', label);
      const title = path.querySelector('title');
      if (title) title.textContent = label;
      path.classList.toggle('started', cleared > 0 && cleared < 7);
      path.classList.toggle('done', cleared === 7);
      const front = regionFront(id, s.progress);
      for (const state of FRONT_STATES) path.classList.toggle(`front-${state}`, state === front);
    }
    this.scribble('.atlas-macro', id === 'US-DC' ? '' : regionScribble(s.atlas, id));
    const bar = this.body.querySelector('[data-atlas-bar="macro"]');
    if (bar) bar.innerHTML = macroBarHtml(id === 'US-DC' ? undefined : regionById(id), s.progress);
  }

  selectCounty(s: AtlasState): void {
    if (s.view.destinationId === OTTAWA_ID) return this.setMode(s);
    for (const path of this.body.querySelectorAll<SVGElement>('.atlas-sheet [data-county-index]')) {
      const on = Number(path.dataset.countyIndex) === s.view.selected;
      path.classList.toggle('selected', on);
      path.setAttribute('aria-pressed', String(on));
    }
    this.refreshSheet(s);
    // Measure after the ticket and controls take space, before a second rapid tap.
    this.stops?.select(s);
  }

  private removeSheet() {
    this.body.querySelector('.atlas-sheet')?.remove();
    for (const [seen, observer] of this.resizes) {
      if (seen.isConnected) continue;
      observer.disconnect();
      this.resizes.delete(seen);
    }
  }

  /** Fit the paper to this map now, and again whenever its window is resized. */
  private watchPaper(viewport: HTMLElement, base: View): void {
    this.fitPaper(viewport, base);
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(() => {
      this.fitPaper(viewport, base);
      if (viewport.dataset.panZoom === 'sheet') this.stops?.layout();
    });
    observer.observe(viewport);
    this.resizes.set(viewport, observer);
  }

  /**
   * Stretch the paper relief over exactly what the unzoomed map shows. The map's box is letterboxed
   * into the window (`xMidYMid meet`), so the visible sheet is that box widened or heightened to
   * the window's shape; the relief covers all of it, and since pan and zoom never leave the box,
   * no view can reach past the paper's edge.
   */
  private fitPaper(viewport: HTMLElement, base: View): void {
    const relief = viewport.querySelector('.atlas-relief');
    const width = viewport.clientWidth, height = viewport.clientHeight;
    if (!relief || !width || !height) return;
    // SVG non-scaling strokes break normalized dash lengths in Chromium. Express thickness
    // in map units instead, keeping the draw-on animation complete even at maximum zoom.
    const scale = Math.min(width / base.w, height / base.h);
    viewport.style.setProperty('--pen', String(3.1 / scale));
    // Raise names above hairline size on small sheets. Zoom reveals full detail.
    const length = scale * Math.max(base.w, base.h);
    viewport.style.setProperty('--lettering', String(Math.min(1.6, Math.max(1, 400 / length))));
    const w = Math.max(base.w, base.h * width / height), h = Math.max(base.h, base.w * height / width);
    const x = base.x - (w - base.w) / 2, y = base.y - (h - base.h) / 2;
    const flip = relief.getAttribute('data-flip') ?? '';
    const r = (v: number) => String(Math.round(v * 1000) / 1000);
    // The photographs are landscape. On a tall window the sheet is turned on its side rather than
    // squeezed, so its wrinkles keep their shape; then it is mirrored about its own centre.
    const turned = height > width * 1.15;
    const cx = x + w / 2, cy = y + h / 2, iw = turned ? h : w, ih = turned ? w : h;
    for (const [name, value] of [['x', cx - iw / 2], ['y', cy - ih / 2], ['width', iw], ['height', ih]] as const) relief.setAttribute(name, r(value));
    const sx = flip.includes('x') ? -1 : 1, sy = flip.includes('y') ? -1 : 1;
    relief.setAttribute('transform', `translate(${r(cx)} ${r(cy)}) rotate(${turned ? 90 : 0}) scale(${sx} ${sy}) translate(${r(-cx)} ${r(-cy)})`);
  }

  /**
   * Open a folded map the way paper opens. The sheet arrives folded in half with its other side
   * up; the top half then swings over on the centre fold, its back (the cover) turning away as
   * its face (that half of the map) comes round. The swinging half is a throwaway copy of the
   * paper, stripped of ids and controls, on a flap that is removed once it lands on the real one.
   */
  private unfold(scope: string, cover: string): void {
    const paper = this.body.querySelector<HTMLElement>(`${scope} > .atlas-paper`);
    if (!paper || typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const page = paper.cloneNode(true) as HTMLElement;
    for (const el of [page, ...page.querySelectorAll('*')]) {
      for (const attr of [...el.attributes]) if (/^(id$|data-|aria-|role$|tabindex$|for$)/.test(attr.name)) el.removeAttribute(attr.name);
    }
    const flap = document.createElement('div');
    flap.className = 'atlas-flap';
    flap.setAttribute('aria-hidden', 'true');
    flap.inert = true;
    flap.innerHTML = `<div class="atlas-flap-back">${cover}</div><div class="atlas-flap-front"></div>`;
    flap.lastElementChild!.append(page);
    paper.append(flap);
    paper.classList.add('folding');
    const stop = new AbortController();
    const land = () => {
      stop.abort();
      clearTimeout(timer);
      flap.remove();
      paper.classList.remove('folding');
    };
    for (const event of ['wheel', 'pointerdown', 'keydown']) {
      paper.addEventListener(event, land, { capture: true, signal: stop.signal });
    }
    flap.addEventListener('animationend', e => { if (e.target === flap) land(); });
    // No animation events without a layout engine, and none if the tab is hidden: land regardless.
    const timer = setTimeout(land, 900);
  }

  /**
   * A county is chosen: sweep the maps off the desk and leave the loading card until the level is
   * ready. `then` runs once the card has had time to paint (the level build can hold the page), or
   * at once where nothing is laid out. Returns false if a departure is already under way.
   */
  depart(s: AtlasState, weather: WeatherConditionId, then: () => void): boolean {
    const atlas = this.body.querySelector('.atlas');
    const region = regionById(s.regionId);
    // Nothing laid out (no layout engine, or the menu is not on screen): nothing to sweep or paint.
    if (!atlas || !region || !s.view.selected || !(atlas as HTMLElement).clientWidth) { then(); return true; }
    if (atlas.classList.contains('leaving')) return false;
    if (this.macroZoom && this.sheetZoom) {
      this.departure = { atlas: s.atlas, id: region.id, index: s.view.selected, destinationId: s.view.destinationId,
        macro: { ...this.macroZoom.view }, sheet: { ...this.sheetZoom.view } };
    }
    atlas.classList.add('leaving');
    atlas.insertAdjacentHTML('beforeend', splashHtml(region, s.view.selected, s.kind, s.season, weather, s.view.destinationId));
    for (const part of atlas.querySelectorAll<HTMLElement>('.atlas-macro, .atlas-sheet')) part.inert = true;
    // If the level never takes over (a failed load), put the maps back rather than strand the card.
    const restore = () => {
      if (!atlas.isConnected) return;
      atlas.classList.remove('leaving');
      atlas.querySelector('.atlas-splash')?.remove();
      atlas.querySelector<HTMLElement>('.atlas-sheet')?.removeAttribute('inert');
      if (!atlas.querySelector('.atlas-sheet')) atlas.querySelector<HTMLElement>('.atlas-macro')?.removeAttribute('inert');
    };
    setTimeout(restore, 20000);
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(then, still ? 32 : 180);
    return true;
  }

  /** A play attempt from the atlas and a locked deep link share this sheet. */
  showDistrictRequirements(): void {
    const sheet = this.body.querySelector('.dc-sheet');
    if (!sheet || sheet.querySelector('.dc-ready')) return;
    sheet.classList.add('show-requirements');
    sheet.querySelector<HTMLElement>('.dc-checklist')?.focus({ preventScroll: true });
    const body = sheet.querySelector('.atlas-sheet-body');
    if (body) body.scrollTop = 0;
  }

  /** Redraw the open sheet for the other mode, keeping its zoom, and put focus back on the mode switch. */
  setMode(s: AtlasState): void {
    const requirements = this.body.querySelector('.dc-sheet.show-requirements');
    const kept = this.sheetZoom?.view;
    this.hover(null);
    this.stops = undefined;
    this.sheetZoom?.destroy();
    this.removeSheet();
    this.renderSheet(s, kept);
    if (requirements) this.showDistrictRequirements();
    this.body.querySelector<HTMLElement>('.atlas-sheet [data-pick="mode"][aria-pressed="true"]')?.focus();
  }

  /** Persistent choice has its own thin, dashed stroke, distinct from temporary ink. */
  private scribble(scope: string, d: string): void {
    const old = this.body.querySelector(`${scope} .atlas-selection`);
    if (!old) return;
    const loop = old.cloneNode(false) as Element;
    loop.setAttribute('d', d);
    loop.removeAttribute('hidden');
    loop.classList.add('draw');
    old.replaceWith(loop);
  }

  /** Keep animated ink on its own surface. No coastlines, texture, or roads to repaint. */
  private installInk(viewport: HTMLElement, atlas: AtlasData, region?: string): void {
    const svg = viewport.querySelector('svg')!;
    const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ink.classList.add('atlas-ink');
    ink.setAttribute('aria-hidden', 'true');
    const highlight = svg.querySelector('.atlas-hover')!;
    if (region) highlight.setAttribute('clip-path', 'url(#atlas-sheet-clip)');
    ink.append(highlight);
    if (!region) {
      // Keep the little garage legible above the highlighter. Its position and the
      // handwritten note now share the ink surface even during a zoom preview.
      ink.append(svg.querySelector('.atlas-hometown')!);
      ink.insertAdjacentHTML('beforeend', homeInk(atlas));
      this.homeMark = ink.querySelector('.home-ink')!;
      this.homeMark.remove();
    }
    // The highlight stays at viewport resolution, independent of the moving plate.
    (svg.closest('.atlas-plate') ?? svg).after(ink);
    for (const shape of svg.querySelectorAll<SVGElement>('[data-region-id]')) {
      let cached: string | undefined;
      this.loops.set(shape, () => cached ??= regionScribble(atlas, shape.dataset.regionId!));
    }
  }

  private hover(target: EventTarget | null): void {
    const shape = target instanceof Element ? target.closest('[data-region-id], [data-county-index], [data-atlas-home]') : null;
    if (this.hovered === (shape ?? undefined)) return;
    const previous = this.hovered?.closest('.atlas-viewport')?.querySelector('.atlas-ink');
    previous?.querySelector('.atlas-hover')?.setAttribute('hidden', '');
    if (this.homeMark?.parentElement) this.homeMark.remove();
    previous?.querySelector('.atlas-pencil')?.remove();
    this.hovered = undefined;
    if (!shape) return;
    const loop = this.loops.get(shape);
    const ink = shape.closest('.atlas-viewport')?.querySelector('.atlas-ink');
    const home = shape.hasAttribute('data-atlas-home') && this.homeMark;
    if (!(home || loop) || !ink) return;
    this.hovered = shape;
    const mark = ink.querySelector('.atlas-hover')!;
    mark.setAttribute('d', shape.getAttribute('d')!);
    mark.removeAttribute('hidden');
    if (home) {
      ink.append(home);
      return;
    }
    const stroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    stroke.classList.add('atlas-pencil');
    stroke.setAttribute('d', loop!());
    stroke.setAttribute('pathLength', '1');
    ink.append(stroke);
  }

  /** Redraw the sheet's card and bar in place, then put focus back on the control that changed it. */
  refreshSheet(s: AtlasState, focusSelector?: string): void {
    const region = regionById(s.regionId);
    if (!region) return;
    const card = this.body.querySelector('.atlas-sheet .county-card-host');
    if (card) {
      const prior = card.querySelector<HTMLElement>('[data-place]')?.dataset.place;
      card.innerHTML = countyCardHtml(region, s.progress, s.view, s.run);
      if (prior !== s.view.destinationId) card.scrollTop = 0;
    }
    const bar = this.body.querySelector('[data-atlas-bar="sheet"]');
    if (bar) bar.innerHTML = sheetBarHtml(region, s.progress, s.view, s.run, s.effects);
    this.syncSelects(s);
    if (focusSelector) this.body.querySelector<HTMLElement>(focusSelector)?.focus();
  }

  /** Set the selects from state; markup `selected` alone is not honored by every DOM. */
  private syncSelects(s: AtlasState): void {
    const image = this.body.querySelector<HTMLImageElement>('.county-card .see-print img');
    if (image && s.regionId && s.view.selected) exposePrint(image, {
      climate: countyClimate(s.regionId, s.view.selected, s.view.destinationId), season: s.season,
      condition: s.view.weather(s.view.selected), light: s.view.light ?? 'midday', detail: s.effects,
    });
    const weather = this.body.querySelector<HTMLSelectElement>('#county-weather');
    if (weather && s.view.selected) weather.value = s.view.weather(s.view.selected);
    const traffic = this.body.querySelector<HTMLSelectElement>('#county-traffic');
    if (traffic) traffic.value = s.view.traffic ?? 'normal';
    const legends = this.body.querySelector<HTMLSelectElement>('#county-legends');
    if (legends) legends.value = s.view.legends ? '1' : '0';
  }
}
