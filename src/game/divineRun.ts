import { mixSeed, Rng } from './rng';
import { addPoints, readDivine, type DivineSave, type Points, type Speaker } from './retribution';

export const acts = {
  Jesus: ['rapture', 'cheek', 'wine', 'tithe', 'angel'],
  Yahweh: ['frog', 'salt', 'desert', 'rest', 'guilt'],
  Allah: ['carpet', 'wishes', 'interest', 'alarms', 'crescent'],
} as const;
export type Act = (typeof acts)[Speaker][number] | 'intervention';
type Group = Points & { fresh: boolean; used: number };
export type Volley = Record<Speaker, number>;
export interface Strike {
  point: Points;
  act: Act;
  extras: Volley;
}

export const sum = (v: Volley) => v.Jesus + v.Yahweh + v.Allah;
const zero = (): Volley => ({ Jesus: 0, Yahweh: 0, Allah: 0 });
const due = (g: Group) => g.count > g.used && g.wait <= (g.fresh ? 0 : 1);
const lastChance = (g: Group) => !g.fresh && g.left === 1;
const normal = (g: Points) => acts[g.speaker][g.joke % 5]!;
const group = (p: Points, fresh: boolean): Group => ({ ...p, fresh, used: 0 });

/** Storage never sees a provisional deduction. The original group and a demolition
 * in the current city can have identical rolls but must age independently. */
export class DivineRun {
  private readonly groups: Group[];
  private readonly rng: Rng;
  private readonly seen = new Set<Speaker>();
  private readonly progress: DivineSave;
  private selected?: Group;
  private waiting = false;
  private delay = -1;
  private cooldown = 0;
  private crossed = false;
  won = false;
  cleared = 0;
  quick = 0;
  last?: Speaker;
  readonly start: DivineSave;

  constructor(
    save: DivineSave | undefined,
    seed: number,
    readonly sandbox: boolean,
  ) {
    this.progress = readDivine(save);
    this.progress.seed ||= mixSeed(seed ^ 0x71b35e) || 1;
    this.start = structuredClone(this.progress);
    this.groups = this.progress.groups.map((p) => group(p, false));
    this.rng = new Rng(mixSeed(this.progress.seed ^ seed ^ 0xaf03d));
  }

  get warning() {
    return this.selected && (this.delay <= 120 || lastChance(this.selected)) ? this.describe(this.selected) : undefined;
  }
  get preview(): Strike | undefined {
    const act = this.warning;
    if (act && this.selected) return { act, point: this.selected, extras: zero() };
  }
  get warningSeconds() { return Math.max(0, this.delay / 60); }
  get speaker() {
    return this.selected?.speaker;
  }
  get hasPoints() {
    return this.groups.length > 0;
  }
  get used() {
    return this.groups.reduce((n, g) => n + g.used, 0);
  }
  counts() {
    const v = zero();
    for (const g of this.groups) v[g.speaker] += g.count - g.used;
    return v;
  }

  earn(speaker: Speaker, origin: string): Points {
    // Start with the signature gag, then rotate five acts and four lines
    // independently. The saved index pairs the reaction with its later payoff.
    const serial = this.progress.serial[speaker]++;
    const random = new Rng(this.progress.seed);
    const draw = random.next();
    this.progress.seed = mixSeed(random.int(1, 0x7fffffff)) || 1;
    const wait = this.sandbox || draw < 0.2 ? 0 : Math.min(5, 1 + Math.floor((draw - 0.2) / 0.16));
    const joke = (serial % 4) * 5 + ((serial * 3) % 5);
    const p = { speaker, origin: origin.slice(0, 128), joke, count: 1, wait, left: 5 };
    const duplicate = this.groups.find(
      (g) => g.fresh && g.speaker === speaker && g.wait === wait && g.joke === joke && g.origin === p.origin,
    );
    if (wait === 0) this.waiting = false;
    if (duplicate) duplicate.count++;
    else this.groups.push(group(p, true));
    return p;
  }

  snapshot(): DivineSave {
    const groups: Points[] = [];
    for (const { speaker, origin, wait, left, joke, count } of this.groups)
      addPoints(groups, { speaker, origin, wait, left, joke, count });
    return { groups, seed: this.progress.seed, serial: { ...this.progress.serial } };
  }

  private describe(g: Group): Act {
    return !this.crossed && this.seen.size === 2 && !this.seen.has(g.speaker) ? 'intervention' : normal(g);
  }

  private choose() {
    const eligible = this.groups.filter(due);
    if (!eligible.length) {
      this.waiting = true;
      return;
    }
    const priority = (g: Group) => (g.fresh ? 6 : g.left);
    const first = eligible.reduce((n, g) => Math.min(n, priority(g)), 6);
    const ties = eligible.filter((g) => priority(g) === first);
    let draw = this.rng.next() * ties.reduce((n, g) => n + g.count - g.used, 0);
    this.selected = ties.find((g) => (draw -= g.count - g.used) < 0) ?? ties[0]!;
    this.delay = lastChance(this.selected) ? this.rng.int(120, 240) : Math.max(this.cooldown, this.rng.int(480, 960));
  }

  private littleMiracles() {
    const extras = zero();
    for (const g of this.groups)
      if (lastChance(g)) {
        extras[g.speaker] += g.count - g.used;
        g.used = g.count;
      }
    this.quick += sum(extras);
    return extras;
  }

  /** Exactly one call per active 60 Hz tick. No elapsed wall time or render RNG. */
  step(unsafe: boolean, firstHit = false): Strike | undefined {
    if (this.won || !this.groups.length) return;
    this.cooldown = Math.max(0, this.cooldown - 1);
    if (this.waiting) return;
    if (!this.selected) this.choose();
    const g = this.selected;
    if (!g) return;
    if (firstHit && lastChance(g)) this.delay = 0;
    if (--this.delay > 0) return;
    if (unsafe) return;
    const act = this.describe(g);
    if (act === 'intervention') this.crossed = true;
    this.seen.add(g.speaker);
    this.last = g.speaker;
    g.used++;
    this.selected = undefined;
    this.cooldown = this.rng.int(1080, 1440);
    return { point: g, act, extras: this.littleMiracles() };
  }

  /** A win before the first scheduled tick still has to trigger its final miracles. */
  win(activate: (extras: Volley) => void): DivineSave {
    if (this.won) return this.snapshot();
    const final = this.littleMiracles();
    if (sum(final)) activate(final);
    this.cleared = this.used;
    this.won = true;
    this.selected = undefined;
    for (let i = this.groups.length - 1; i >= 0; i--) {
      const g = this.groups[i];
      g.count -= g.used;
      if (g.count === 0) {
        this.groups.splice(i, 1);
        continue;
      }
      g.used = 0;
      if (!g.fresh) {
        g.left--;
        g.wait--;
      }
      g.wait = Math.max(1, g.wait);
      g.fresh = false;
    }
    return this.snapshot();
  }
}
