/** Only compact parcel outcomes are retained. Never transfer these to cash, Atlas or run records. */
export interface Renewal {
  lots: Record<string, { count: number; phase: 'work' | 'open' | 'ready'; major: boolean }>;
  level: number;
  key: boolean;
  ceremony?: boolean;
  awardEdition?: boolean;
  pending?: Record<string, boolean>;
  credited?: string[];
  visits?: number;
  peak?: number;
  peaceful?: number;
  longest?: number;
  majorProjects?: number;
  openings?: number;
  stored?: boolean;
}

export const RENEWAL_KEY = 'permit-denied.renewal.v1';

export function emptyRenewal(): Renewal {
  return { lots: {}, level: 1, key: false, pending: {}, credited: [] };
}

export function renewalLevel(projects: number): number {
  return 1 + [3, 8, 16, 28].filter(n => projects >= n).length;
}

export function renewalTotal(state: Renewal): number {
  return Object.values(state.lots).reduce((sum, lot) => sum + lot.count, 0);
}

const MAX_LOTS = 256;
const property = (id: string) => /^vp\.[a-z0-9-]{1,55}$/.test(id);
const count = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
const bump = (n = 0, inc = 1) => Math.min(Number.MAX_SAFE_INTEGER, n + inc);

function recognized(s: Renewal & { version: number }): boolean {
  const table = (t: object) => !!t && typeof t === 'object' && !Array.isArray(t)
    && Object.keys(t).length <= MAX_LOTS && Object.keys(t).every(property);
  return s?.version === 1 && count(s.level) && s.level >= 1 && s.level <= 5 && typeof s.key === 'boolean'
    && [s.ceremony, s.awardEdition].every(v => v === undefined || typeof v === 'boolean')
    && table(s.lots) && Object.values(s.lots).every(o => count(o?.count) && o.count > 0 && typeof o.major === 'boolean'
      && ['work', 'open', 'ready'].includes(o.phase))
    && (s.pending === undefined || table(s.pending) && Object.values(s.pending).every(b => typeof b === 'boolean'))
    && (s.credited === undefined || Array.isArray(s.credited) && s.credited.length <= MAX_LOTS && s.credited.every(property))
    && [s.visits, s.peak, s.peaceful, s.longest, s.majorProjects, s.openings].every(n => n === undefined || count(n));
}

// A freestanding accessory is swapped by the crew on arrival. Only sites
// with a construction painter should use a slot in the active works list.
export function directReplacement(id:string) {
  return /^vp\.(rack|key|trophy|freight|display|souvenir|canopy-|sign-|site-|wall-|gate-|spare-basin-|drive$|smoker$|trailer$|spare$)/.test(id);
}

const featured = ['vp.statue', 'vp.department', 'vp.rafa', 'vp.marisol', 'vp.stadium', 'vp.pavilion',
  'vp.sol', 'vp.otra', 'vp.shop', 'vp.archive', 'vp.scoreboard', 'vp.fountain'];

/** A reload settles the damage envelope once but leaves existing worksites in place.
 * A physical restore opens every site without consuming a visit or awarding a second
 * project for hitting the same address after pressing Restore. */
function rebuild(state: Renewal, advance: boolean, restore: boolean) {
  const pending = state.pending ?? {};
  const credited = new Set(state.credited);
  const openings = new Set<string>();
  if (advance || restore) {
    for (const [id, lot] of Object.entries(state.lots)) {
      if (lot.phase === 'work' && !(id in pending)) openings.add(id);
      lot.phase = lot.phase === 'work' || restore && lot.phase === 'open' ? 'open' : 'ready';
    }
  }
  const priority = (id: string) => featured.includes(id) ? featured.indexOf(id) : featured.length;
  const ids = Object.keys(pending).sort((a, b) => priority(a) - priority(b) || a.localeCompare(b));
  let slots = 12 - Object.values(state.lots).filter(l => l.phase === 'work').length;
  for (const id of ids) {
    const old = state.lots[id];
    const major = pending[id];
    const first = !credited.has(id) || !old;
    const times = first ? bump(old?.count) : old.count;
    if (major && (first || !old.major)) state.majorProjects = bump(state.majorProjects);
    if (first) credited.add(id);
    // Every third order for a familiar storefront uses a prefabricated spare.
    // Display replicas are replaced directly. They never have a framed construction site.
    const replica = directReplacement(id);
    const work = major && !restore && !replica && (first || old.phase === 'work')
      && (id === 'vp.statue' || times % 3 !== 0) && slots-- > 0;
    state.lots[id] = { count: times, major: major || !first && old.major, phase: work ? 'work' : 'open' };
    if (!work && (first || old.phase === 'work')) openings.add(id);
  }
  state.openings = bump(state.openings, openings.size);
  state.peak = Math.max(state.peak ?? 0, credited.size);
  state.level = Math.max(state.level, renewalLevel(renewalTotal(state)));
  if (advance) state.awardEdition = false;
  if (!state.key && (state.majorProjects ?? 0) >= 24) {
    state.key = true;
    state.ceremony = true;
    state.awardEdition = true;
  }
  if (credited.size) state.peaceful = 0;
  else if (advance && state.visits) {
    state.peaceful = bump(state.peaceful);
    state.longest = Math.max(state.peaceful, state.longest ?? 0);
  }
  if (advance) state.visits = bump(state.visits);
  state.credited = advance ? [] : [...credited];
  state.pending = {};
}

/** Do not overwrite a stale tab, a failed read, malformed JSON or a future save.
 * Recovered quota errors retry the complete in-memory record. */
export class RenewalBook {
  private current?: Renewal;
  private previous?: string | null;
  private dirty = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) {}

  private read(): Renewal | undefined {
    try {
      const raw = this.storage().getItem(RENEWAL_KEY);
      const parsed = raw === null ? emptyRenewal() : JSON.parse(raw);
      if (raw !== null && !recognized(parsed)) return;
      this.previous = raw;
      return parsed;
    } catch { return; }
  }

  flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const s = this.current;
    if (!this.dirty || !s) return;
    s.stored = false;
    try {
      const raw = this.storage().getItem(RENEWAL_KEY);
      if (raw !== this.previous && !(this.previous === undefined && raw === null)) return;
      const next = JSON.stringify({ ...s, version: 1, stored: undefined });
      this.storage().setItem(RENEWAL_KEY, next);
      this.previous = next;
      s.stored = true;
      this.dirty = false;
    } catch { /* The current page retains all projects even with no storage. */ }
  }

  private commit(s: Renewal): Renewal {
    this.current = s;
    this.dirty = true;
    this.flush();
    return s;
  }

  arrive(advance: boolean): Renewal {
    this.flush();
    const saved = this.dirty ? undefined : this.read();
    const s = saved ?? (this.current ? structuredClone(this.current) : emptyRenewal());
    rebuild(s, advance, false);
    return this.commit(s);
  }

  record(state: Renewal, id: string, major: boolean): void {
    if (!property(id)) return;
    const pending = state.pending ??= {};
    if (id in pending && (!major || pending[id])) return;
    if (!(id in state.lots) && !(id in pending) &&
        Object.keys(state.lots).length + Object.keys(pending).length >= MAX_LOTS) return;
    pending[id] = major;
    this.current = state;
    this.dirty = true;
    this.timer ??= setTimeout(() => this.flush(), 350);
  }

  restore(state: Renewal): Renewal {
    const next = structuredClone(state);
    rebuild(next, false, true);
    return this.commit(next);
  }

  accept(state: Renewal): boolean {
    if (state !== this.current || !state.key || !state.ceremony) return false;
    state.ceremony = false;
    this.commit(state);
    return true;
  }

  fixture(s: Renewal): Renewal {
    if (import.meta.env.DEV && typeof Storage !== 'undefined' && !(localStorage instanceof Storage)) {
      this.read();
      if (s.ceremony) s.awardEdition = true;
      return this.commit(s);
    }
    return s;
  }

  reset(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.previous = undefined;
    this.read();
    this.commit(emptyRenewal());
  }
}

const book = new RenewalBook();
export const arriveRenewal = (advance: boolean) => book.arrive(advance);
export const recordDamage = (state: Renewal, id: string, major: boolean) => book.record(state, id, major);
export const restoreRenewal = (state: Renewal) => book.restore(state);
export const setLabRenewal = (s: Renewal) => book.fixture(s);
export const flushRenewal = () => book.flush();
export const resetRenewal = () => book.reset();

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushRenewal);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushRenewal(); });
}

/** Ownership is already durable before the first frame. The toast never pauses play. */
export function showKey(state: Renewal): void {
  if (!book.accept(state)) return;
  const award = document.createElement('aside');
  award.className = 'vp-key';
  award.setAttribute('role', 'status');
  award.innerHTML = `<svg viewBox="0 0 138 80" aria-hidden="true">
    <g transform="rotate(-20 69 40)" stroke="#593915" stroke-width="2">
      <path d="M42 34h86v25h-10V47h-9v8H99V45H42Z" fill="#eca732"/>
      <circle cx="32" cy="40" r="25" fill="#ffcf54"/><circle cx="32" cy="40" r="15" fill="#173932"/>
      <path d="M54 37h69M14 34a19 19 0 0 1 28-10" stroke="#fff7b9" stroke-width="4" fill="none"/>
    </g></svg><div><small>VILLA PORVENIR · MAYOR VERA</small><strong>Key to the City</strong>
    “For keeping our builders in business. We know you can get in without it.”</div><button type="button" aria-label="Dismiss ceremony">×</button>`;
  const close = () => award.remove();
  award.querySelector('button')!.onclick = close;
  document.body.append(award);
  setTimeout(close, 7500);
}
