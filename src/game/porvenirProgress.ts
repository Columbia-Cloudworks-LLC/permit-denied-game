import { DESTINATIONS } from '../world/destinations';
import { REGIONS } from '../world/regions';
import { sharedCareer, type CareerStoreBackend, type PlayerCareerProfile } from './career';
import { sharedCountyProgress, type CountyProgress } from './countyProgress';
import { records, TROPHIES, type Trophy } from './recordBook';

/** All inputs are settled history. The wallet, active run, clock, and current equipment slots are irrelevant. */
export function hometownHistory(profile: PlayerCareerProfile, progress: CountyProgress) {
  const plates = REGIONS.filter(r => progress.clearedCount(r.id) > 0);
  return {
    dollars: profile.lifetimeEarnedCash,
    districts: plates.reduce((n, r) => n + progress.clearedCount(r.id), 0),
    places: DESTINATIONS.filter(site => progress.visited(site.id)),
    plates,
    finales: plates.filter(r => progress.isCleared(r.id, 7)).length,
    upgrades: Object.values(profile.coreUpgrades).reduce((sum, level) => sum + level, 0)
      + Object.values(profile.attachments.unlockedTiers).reduce<number>((sum, tier) => sum + tier, 0),
    range: profile.cosmetics.yardTier,
  };
}

type History = ReturnType<typeof hometownHistory>;

/** Standard county target ≈ $5k before clock/contract bonuses. Even a record payout only
 * moves a new yard one stage. Established workshops get credit even on pre-atlas profiles. */
export function development(h: History): number {
  const { districts, dollars, upgrades, range, finales } = h;
  if (h.plates.length >= 2 && (
    (finales >= 2 && districts >= 14) ||
    (h.plates.length >= 3 && districts >= 18 && (dollars >= 90000 || upgrades >= 20 || finales >= 1))
  )) return 5;
  if ((districts >= 9 && h.plates.length >= 2) || (districts >= 7 && finales && (upgrades >= 7 || dollars >= 35000))
    || (districts >= 3 && (upgrades >= 30 || range >= 3))) return 4;
  if ((districts >= 3 && (dollars >= 12000 || upgrades >= 3 || h.places.length >= 4))
    || upgrades >= 10 || range >= 1) return 3;
  if (districts || dollars >= 3000 || upgrades) return 2;
  return 1;
}

export const PORVENIR_KEY = 'permit-denied.porvenir.v1';
const events = ['market', 'sports', 'music', 'barbecue'];

export interface PorvenirVisit {
  stage: number;
  event: string;
  delivery?: string;
  edition?: number;
  opening?: boolean;
  stored?: boolean;
  preview?: boolean;
}

interface Ledger {
  version: 1;
  stage: number;
  visits: number;
  received: string[];
  secrets: string[];
}

function blank(): Ledger {
  return { version: 1, stage: 1, visits: 0, received: [], secrets: [] };
}

function valid(data: Ledger): boolean {
  const ids = (a: unknown) => Array.isArray(a) && a.every(id => typeof id === 'string' && /^[a-z0-9:-]{1,80}$/i.test(id));
  return data?.version === 1 && Number.isInteger(data.stage) && data.stage >= 1 && data.stage <= 5
    && Number.isSafeInteger(data.visits) && data.visits >= 0 && ids(data.received) && ids(data.secrets);
}

/** Only presentation receipts live here. Ownership remains with CountyProgress, CareerStore and RecordBook. */
export class TownLedger {
  private data = blank();
  /** If an explicit reset hit quota, ignore only that exact old record until a write succeeds. */
  private erased?: string;

  constructor(private readonly storage: () => CareerStoreBackend = () => localStorage) {}

  /** Retry blocked reads before every change. Never replace an unread, malformed or future record. */
  private merge(): boolean {
    try {
      const raw = this.storage().getItem(PORVENIR_KEY);
      if (raw === null || raw === this.erased) return true;
      const old = JSON.parse(raw);
      if (!valid(old)) return false;
      this.data = {
        ...old,
        stage: Math.max(old.stage, this.data.stage),
        visits: Math.max(old.visits, this.data.visits),
        received: [...new Set([...old.received, ...this.data.received])],
        secrets: [...new Set([...old.secrets, ...this.data.secrets])],
      };
      return true;
    } catch { return false; }
  }

  private save(): boolean {
    if (!this.merge()) return false;
    try {
      this.storage().setItem(PORVENIR_KEY, JSON.stringify(this.data));
      this.erased = undefined;
      return true;
    } catch { return false; }
  }

  reset(): void {
    this.data = blank();
    try {
      const raw = this.storage().getItem(PORVENIR_KEY);
      if (raw === null || !valid(JSON.parse(raw))) return;
      this.erased = raw;
      this.storage().setItem(PORVENIR_KEY, JSON.stringify(this.data));
      this.erased = undefined;
    } catch { /* Keep unreadable data intact. A later write retries after a quota failure. */ }
  }

  stage(history: History): number {
    this.merge();
    return Math.max(this.data.stage, development(history));
  }

  discovered(id: string): boolean {
    this.merge();
    return this.data.secrets.includes(id);
  }

  discover(id: string): boolean {
    if (!this.discovered(id)) this.data.secrets.push(id);
    return this.save();
  }

  arrive(profile: PlayerCareerProfile, progress: CountyProgress, owned: Trophy[]): PorvenirVisit {
    const history = hometownHistory(profile, progress);
    const stage = this.stage(history);
    const data = this.data;
    const fresh = new Map<string, string>();
    const record = (key: string, label: string) => {
      if (!data.received.includes(key)) fresh.set(key, label);
    };
    // Credit every historical item together. Show one arrival, favoring the newest named souvenir.
    for (const [part, level] of Object.entries({ ...profile.coreUpgrades, ...profile.attachments.unlockedTiers, range: history.range })) {
      for (let i = 1; i <= level; i++) record('kit:' + part.replaceAll('_', '-') + ':' + i,
        part[0].toUpperCase() + part.slice(1).replaceAll('_', ' ') + ' kit · ' + i);
    }
    for (const id of profile.brandTrophies) record('sign:' + id, id.replaceAll('-', ' ') + ' sign');
    for (const r of history.plates) {
      record('plate:' + r.id, r.id + ' plate');
      if (progress.isCleared(r.id, 7)) record('seal:' + r.id, r.name + ' capitol seal');
    }
    for (const item of owned) record('souvenir:' + item, TROPHIES[item]);
    data.received.push(...fresh.keys());
    const opening = stage > data.stage;
    data.stage = stage;
    const event = events[data.visits % events.length];
    data.visits = Math.min(Number.MAX_SAFE_INTEGER, data.visits + 1);
    return { stage, event, opening, edition: data.visits, delivery: [...fresh.values()].at(-1), stored: this.save() };
  }
}

export const townLedger = new TownLedger();

/** Atlas illustration is read-only. Merely hovering Mexico can never consume a delivery. */
export function porvenirStage(): number {
  return townLedger.stage(hometownHistory(sharedCareer().profile, sharedCountyProgress()));
}

export function visitPorvenir(preview?: { stage: number; event?: string; delivery?: string }): PorvenirVisit {
  if (preview) return {
    stage: Number.isInteger(preview.stage) ? Math.max(1, Math.min(5, preview.stage)) : 1,
    event: preview.event ?? events[0], delivery: preview.delivery, preview: true, edition: 1,
  };
  return townLedger.arrive(sharedCareer().profile, sharedCountyProgress(), records.data.souvenirs);
}
