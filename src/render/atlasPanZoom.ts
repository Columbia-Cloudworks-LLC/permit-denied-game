/**
 * Pan and zoom for one atlas SVG with a composited preview and a crisp settled viewBox: wheel zooms toward the cursor, drag
 * pans, two fingers pinch, and the corner buttons step or reset. A press that moves less than
 * DRAG_PX is a click; anything farther is a pan and its click is swallowed, so dragging the map
 * never changes the selection.
 */

export interface View { x: number; y: number; w: number; h: number }

export const DRAG_PX = 5;
const STEP = 1.6;
// Refresh the detailed plate during long zooms before individual pixels dominate the labels.
// Hysteresis is implicit: every new impression starts at a relative scale of one.
const MAX_STRETCH = 2.3;
const SETTLE_MS = 120;

export class PanZoom {
  view: View;
  /** Move overlays with the plate, or rebuild at the new scale on an empty transform. */
  decorations?: (view: View, transform: string) => void;
  private painted!: View;
  private frame = 0;
  private idle?: ReturnType<typeof setTimeout>;
  private rect?: DOMRect;
  private readonly plate: HTMLElement | SVGSVGElement;
  private readonly ink: SVGSVGElement | null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private start?: { x: number; y: number };
  private panning = false;
  private swallowClick = false;
  private readonly abort = new AbortController();

  constructor(
    private readonly viewport: HTMLElement,
    private readonly svg: SVGSVGElement,
    private readonly base: View,
    initial?: View,
    private readonly maxZoom = 24,
  ) {
    // Scaling the root SVG itself forces Chromium to recompute every non-scaling
    // coastline stroke during pinch and rasterize hundreds of tiles during pan.
    // On the continental map, move its HTML layer and leave SVG geometry at rest.
    this.plate = svg.closest<HTMLElement>('.atlas-plate') ?? svg;
    this.ink = viewport.querySelector('.atlas-ink');
    this.view = initial ? { ...initial } : { ...base };
    this.clamp();
    this.commit();
    const opts = { signal: this.abort.signal };
    window.addEventListener('resize', () => this.commit(), opts);
    viewport.addEventListener('pointerdown', e => this.down(e), opts);
    viewport.addEventListener('pointermove', e => this.move(e), opts);
    for (const type of ['pointerup', 'pointercancel'] as const) viewport.addEventListener(type, e => this.up(e), opts);
    // Only the viewport's own capture loss ends a drag. On touch the browser implicitly captures
    // the pointer to the path under the finger; moving that capture to the viewport fires a
    // bubbling lostpointercapture from the path while the finger is still down.
    viewport.addEventListener('lostpointercapture', e => { if (e.target === viewport) this.up(e); }, opts);
    viewport.addEventListener('wheel', e => this.wheel(e), { ...opts, passive: false });
    viewport.addEventListener('click', e => {
      if (!this.panning && !this.swallowClick) return;
      this.swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    }, { ...opts, capture: true });
    viewport.querySelector('.atlas-zoom')?.addEventListener('click', e => {
      const zoom = (e.target as Element).closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
      if (zoom === 'in') this.zoomBy(STEP);
      else if (zoom === 'out') this.zoomBy(1 / STEP);
      else if (zoom === 'reset') this.reset();
    }, opts);
  }

  destroy(): void {
    this.cancel();
    this.abort.abort();
  }

  get zoom(): number {
    return this.base.w / this.view.w;
  }

  reset(): void {
    this.view = { ...this.base };
    this.commit();
  }

  /** Zoom by `factor` (> 1 zooms in) keeping the SVG point (cx, cy) fixed on screen. */
  zoomBy(factor: number, cx = this.view.x + this.view.w / 2, cy = this.view.y + this.view.h / 2, gesture = false): void {
    const minW = this.base.w / this.maxZoom;
    const w = Math.min(this.base.w, Math.max(minW, this.view.w / factor));
    if (gesture && w === this.view.w) return;
    const scale = w / this.view.w;
    this.view = { x: cx - (cx - this.view.x) * scale, y: cy - (cy - this.view.y) * scale, w, h: this.view.h * scale };
    this.clamp();
    if (gesture) this.preview();
    else this.commit();
  }

  /** Pan by a screen-pixel delta. */
  panBy(dx: number, dy: number): void {
    const s = this.pixelScale();
    const { x, y } = this.view;
    this.view.x -= dx / s;
    this.view.y -= dy / s;
    this.clamp();
    if (x !== this.view.x || y !== this.view.y) this.preview();
  }

  /** SVG units per screen pixel inverted: screen px per unit under `xMidYMid meet`. */
  private pixelScale(): number {
    const rect = this.bounds();
    if (!rect.width || !rect.height) return 1;
    return Math.min(rect.width / this.view.w, rect.height / this.view.h);
  }

  private toSvg(clientX: number, clientY: number): [number, number] {
    const rect = this.bounds();
    if (!rect.width || !rect.height || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return [this.view.x + this.view.w / 2, this.view.y + this.view.h / 2];
    const s = Math.min(rect.width / this.view.w, rect.height / this.view.h);
    const ox = (rect.width - this.view.w * s) / 2, oy = (rect.height - this.view.h * s) / 2;
    return [this.view.x + (clientX - rect.left - ox) / s, this.view.y + (clientY - rect.top - oy) / s];
  }

  /** Keep the view inside the map, so it can never be lost off screen; zoom 1 shows it all. */
  private clamp(): void {
    const { base, view } = this;
    view.x = Math.min(base.x + base.w - view.w, Math.max(base.x, view.x));
    view.y = Math.min(base.y + base.h - view.h, Math.max(base.y, view.y));
  }

  // One layout read per gesture. Read the stationary host, never the scaled SVG.
  private bounds(): DOMRect {
    return this.rect ??= (this.svg.classList.contains('atlas-map') ? this.viewport : this.svg).getBoundingClientRect();
  }

  private cancel(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.rect = undefined;
    clearTimeout(this.idle);
  }

  // Input mutates one authoritative view immediately. During a gesture the compositor moves
  // the last sharp impression, sparing thousands of coast and road segments a repaint.
  private preview(): void {
    if (typeof requestAnimationFrame !== 'function') return this.commit();
    if (this.frame) return;
    clearTimeout(this.idle);
    if (!this.plate.style.willChange) this.plate.style.willChange = 'transform';
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const rect = this.bounds();
      const k = this.painted.w / this.view.w;
      if (k > MAX_STRETCH || k < 1 / MAX_STRETCH) return this.commit();
      const s = this.pixelScale();
      // xMidYMid meet scales the *letterbox* too. Offset the old origin relative to
      // the actual printed map, not the outer window, or settling jumps by half the
      // change in printed width/height (hundreds of pixels even for modest zooms).
      const left = (rect.width - this.view.w * s) / 2;
      const top = (rect.height - this.view.h * s) / 2;
      const x = left * (1 - k) + (this.painted.x - this.view.x) * s;
      const y = top * (1 - k) + (this.painted.y - this.view.y) * s;
      this.plate.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${k})`;
      this.syncInk();
      this.decorations?.(this.view, this.plate.style.transform);
      this.idle = setTimeout(() => this.commit(), SETTLE_MS);
    });
  }

  private syncInk(): void {
    const { x, y, w, h } = this.view;
    this.ink?.style.setProperty('--units', String(1 / this.zoom));
    this.ink?.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    const zoomed = String(this.zoom > 1.001);
    if (this.viewport.dataset.zoomed !== zoomed) this.viewport.dataset.zoomed = zoomed;
  }

  private commit(): void {
    this.cancel();
    this.painted = { ...this.view };
    this.plate.style.transform = '';
    this.plate.style.willChange = '';
    const { x, y, w, h } = this.view;
    this.svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    this.syncInk();
    this.svg.style.setProperty('--units', String(1 / this.zoom));
    this.svg.style.setProperty('--label-scale', String(Math.round(this.zoom ** -0.6 * 1000) / 1000));
    this.decorations?.(this.view, '');
  }

  private down(e: PointerEvent): void {
    if (!this.pointers.size) { this.swallowClick = false; this.rect = undefined; }
    if ((e.target as Element).closest('.atlas-zoom') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      this.panning = true;
      this.viewport.classList.add('panning');
    }
    if (this.pointers.size === 1) {
      this.start = { x: e.clientX, y: e.clientY };
      this.panning = false;
    }
  }

  private move(e: PointerEvent): void {
    const last = this.pointers.get(e.pointerId);
    if (!last) return;
    const next = { x: e.clientX, y: e.clientY };
    if (this.pointers.size >= 2) {
      const pair = this.pointers.values();
      const a = pair.next().value!, b = pair.next().value!;
      if (last !== a && last !== b) return;
      const other = a === last ? b : a;
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(next.x - other.x, next.y - other.y);
      const mid = this.toSvg((last.x + other.x) / 2, (last.y + other.y) / 2);
      if (before > 0 && after > 0) this.zoomBy(after / before, mid[0], mid[1], true);
      this.panBy((next.x - last.x) / 2, (next.y - last.y) / 2);
      this.panning = true;
    } else if (this.start) {
      if (!this.panning && Math.hypot(next.x - this.start.x, next.y - this.start.y) >= DRAG_PX) {
        this.panning = true;
        try { this.viewport.setPointerCapture(e.pointerId); } catch { /* capture is best effort */ }
      }
      if (this.panning) this.panBy(next.x - last.x, next.y - last.y);
    }
    this.pointers.set(e.pointerId, next);
    if (this.panning && !this.viewport.classList.contains('panning')) this.viewport.classList.add('panning');
  }

  private up(e: PointerEvent): void {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size === 0) {
      if (this.panning) this.swallowClick = true;
      this.panning = false;
      this.start = undefined;
      this.viewport.classList.remove('panning');
    }
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const [cx, cy] = this.toSvg(e.clientX, e.clientY);
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.bounds().height : 1);
    this.zoomBy(Math.exp(-delta * 0.0015), cx, cy, true);
  }
}
