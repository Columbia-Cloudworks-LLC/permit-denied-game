import type { Building } from '../../structure/types';
import quotes from './quotes.json';
import { archive, notice } from './recordHud';

type Quote = (typeof quotes)[keyof typeof quotes][number];
export type Entry = { place: string; quote: Quote };
const catalog: Record<string, Quote[]> = quotes;
let visits = 0;
// Give the impact and score their own beat. During a chain, hand the stage to
// the next building after at least one readable beat. The pause file keeps all of them.
export const IMPACT_BEAT = 0.42;
const MIN_READING = 2.8;

/** Keep the actual structures even after rubble is retired from the active town. */
export class CloudRecord {
  readonly history: Entry[] = [];
  private readonly watching: Set<Building>;
  private index = 0;
  private visit?: number;
  private elapsed = 0;
  private duration = 0;
  private panel?: HTMLElement;
  private shown?: Entry;
  private button?: HTMLButtonElement;
  private book?: HTMLDialogElement;
  private hover = false;

  constructor(
    buildings: Building[],
    private readonly down: (b: Building) => boolean,
  ) {
    this.watching = new Set(buildings);
  }

  get current() {
    return this.history[this.index] as Entry | undefined;
  }

  step(dt: number) {
    const previous = this.history.length,
      standing = this.watching.size;
    for (const b of this.watching) {
      if (b.monument ? b.monument.phase !== 'gone' : !this.down(b)) continue;
      this.watching.delete(b);
      if (!Object.hasOwn(catalog, b.name)) continue;
      const choices = catalog[b.name];
      this.history.push({ place: b.name, quote: choices[(this.visit ?? 0) % choices.length] });
    }
    if (!this.current) return;
    if (!this.duration) this.start();
    if (this.history.length > previous && previous === this.index + 1)
      this.duration = Math.max(MIN_READING, this.elapsed + IMPACT_BEAT);
    if (this.hover || (this.panel?.matches(':focus-within') && document.activeElement?.matches(':focus-visible')))
      return;
    // Don't leave a prior speaker over a fresh, unrelated collapse.
    if (standing > this.watching.size && previous === this.history.length && this.elapsed >= MIN_READING) {
      this.dismiss();
      return;
    }
    this.elapsed += dt;
    if (this.elapsed >= this.duration) this.dismiss();
  }

  private start() {
    this.elapsed = -IMPACT_BEAT;
    const words = this.current!.quote.text.split(/\s+/).length;
    this.duration = this.history.length > this.index + 1 ? MIN_READING : Math.min(14, 2.6 + words * 0.23);
  }

  dismiss() {
    if (this.current) this.index++;
    this.elapsed = this.duration = 0;
    this.hide();
    // A waiting collapse has already had its impact beat.
    if (this.current) {
      this.start();
      this.elapsed = 0;
    }
  }

  hide() {
    this.hover = false;
    if (this.panel && !this.panel.hidden) this.panel.hidden = true;
  }

  render(root: HTMLElement, mode: string, top: number, hidden: boolean) {
    if (mode === 'pause') this.installArchive(root);
    else if (this.book?.open) this.book.close();
    if (mode !== 'play' || hidden) return this.hide();
    // Only an actual visit advances the rotation. Never consume game RNG or write a save.
    this.visit ??= visits++;
    const entry = this.current;
    if (!entry || this.elapsed < 0) return this.hide();
    if (!this.panel) {
      const panel = (this.panel = document.createElement('div'));
      panel.className = 'divine cloud-record';
      panel.setAttribute('role', 'status');
      panel.onpointermove = (e) => {
        this.hover = e.pointerType === 'mouse';
      };
      panel.onpointerleave = () => {
        this.hover = false;
      };
      root.append(panel);
    }
    const panel = this.panel;
    const y = Math.ceil(top + 12) + 'px';
    if (panel.style.top !== y) panel.style.top = y;
    if (entry !== this.shown) {
      panel.replaceChildren(notice(entry, () => this.dismiss()));
      this.shown = entry;
    }
    if (panel.hidden) panel.hidden = false;
    panel.classList.toggle('record-ending', this.duration - this.elapsed < 0.15 && !this.hover);
  }

  private installArchive(root: HTMLElement) {
    if (this.button?.isConnected) return;
    const heading = root.querySelector('.pause-open .cloud-report h3');
    if (!heading) return;
    const button = (this.button = document.createElement('button'));
    button.type = 'button';
    button.className = 'record-open';
    button.setAttribute('aria-haspopup', 'dialog');
    button.textContent = this.history.length ? 'Quotes (' + this.history.length + ')' : 'Quotes & credits';
    button.onclick = () => {
      this.book?.remove();
      const book = (this.book = archive(this.history));
      root.append(book);
      book.showModal();
    };
    heading.append(button);
  }

  destroy() {
    this.button?.remove();
    this.book?.close();
    this.book?.remove();
    this.panel?.remove();
  }
}
