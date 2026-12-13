import { parseAtlasRecord } from './atlasStorage';
import { destinationById, destinationFor } from '../world/destinations';
import { clearJournal } from './journal';
import { rememberStop } from './lastStop';
import { CAPITOL_COUNTY_INDEX, COUNTIES_PER_REGION, countyId } from '../world/counties';
import type { SessionKind } from './session';

/**
 * Time Challenge county completions, kept per browser. Sandbox never reads or writes it.
 * Storage can be missing or throw (private windows, blocked site data); progress then lives
 * only in memory for this page.
 */
const STORAGE_KEY = 'permit-denied.county-progress.v1';

export interface ProgressStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStore(): ProgressStore | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

let shared: CountyProgress | undefined;

/**
 * The page's one progress record. The game writes clears and the map reads them through this
 * instance, so a clear survives map navigation even when storage is blocked or a write fails.
 */
export function sharedCountyProgress(): CountyProgress {
  shared ??= new CountyProgress();
  return shared;
}

/** Tests only: drop the shared record so the next call reloads from storage. */
export function resetSharedCountyProgress(store?: ProgressStore): CountyProgress {
  shared = new CountyProgress(store);
  return shared;
}

export class CountyProgress {
  private readonly completed = new Set<string>();
  private readonly cleared = new Set<string>();

  constructor(private readonly store: ProgressStore | undefined = defaultStore()) {
    this.load();
  }

  // A blocked read can recover while the page is still open. Never overwrite an
  // unread record with an empty one. Merge it before the first successful write.
  private unread = false;

  private load(): void {
    try {
      const parsed = parseAtlasRecord(this.store?.getItem(STORAGE_KEY) ?? null) as { cleared?: unknown; places?: unknown } | null;
      const represented = new Set<string>();
      if (Array.isArray(parsed?.places)) {
        for (const id of parsed.places) {
          if (typeof id !== 'string') continue;
          this.completed.add(id);
          const site = destinationById(id);
          if (site) {
            represented.add(site.districtId);
            this.cleared.add(site.districtId);
          }
        }
      }
      if (Array.isArray(parsed?.cleared)) {
        for (const key of parsed.cleared) {
          if (typeof key !== 'string') continue;
          this.cleared.add(key);
          // Legacy district records had no stop IDs. Never infer a primary clear
          // when an identified sibling already accounts for the same district.
          if (represented.has(key)) continue;
          const [region, index] = key.split('#');
          const site = destinationFor(region, Number(index));
          if (site?.districtId === key) this.completed.add(site.id);
        }
      }
      this.unread = false;
    } catch {
      this.unread = true;
    }
  }

  private save(): void {
    if (this.unread) return;
    try {
      // One atomic localStorage entry, including both sets. The previous valid
      // entry survives a quota error. A later save retries all in-memory clears.
      this.store?.setItem(STORAGE_KEY, JSON.stringify({ cleared: [...this.cleared].sort(), places: [...this.completed].sort() }));
    } catch {
      // Storage unavailable. The shared map still reflects the current session.
    }
  }

  isCleared(regionId: string, index: number): boolean {
    return this.cleared.has(countyId(regionId, index));
  }

  visited(id: string): boolean { return this.completed.has(id); }

  /** Re-read a temporarily inaccessible record before calculating the payout.
   * A completed sibling counts toward the same district's first-clear rate. */
  markCleared(regionId: string, index: number, place?: string): 'first' | 'repeat' | undefined {
    if (this.unread) this.load();
    const site = destinationFor(regionId, index, place);
    if (!site || !this.isUnlocked('challenge', regionId, index)) return;
    const repeat = this.cleared.has(site.districtId);
    this.completed.add(site.id);
    this.cleared.add(site.districtId);
    this.save();
    return repeat ? 'repeat' : 'first';
  }

  /** Erase every clear: the map goes back to unstamped and every capitol locks again. */
  clearAll(): void {
    this.cleared.clear();
    this.completed.clear();
    this.unread = false;
    rememberStop();
    clearJournal();
    this.save();
  }

  /** Every county cleared in this browser, across all regions. */
  totalCleared(): number {
    return this.cleared.size;
  }

  clearedCount(regionId: string): number {
    let count = 0;
    for (let index = 1; index <= COUNTIES_PER_REGION; index++) if (this.isCleared(regionId, index)) count++;
    return count;
  }

  /** Sandbox opens everything. Time Challenge opens 1–6; the capitol opens once all six are cleared. */
  isUnlocked(kind: SessionKind, regionId: string, index: number): boolean {
    if (kind === 'sandbox') return true;
    if (index !== CAPITOL_COUNTY_INDEX) return index >= 1 && index < CAPITOL_COUNTY_INDEX;
    for (let other = 1; other < CAPITOL_COUNTY_INDEX; other++) if (!this.isCleared(regionId, other)) return false;
    return true;
  }

  /**
   * Where Next Level goes after clearing `from`: the next uncleared county after it (wrapping
   * through 1–6), then the capitol once it unlocks. Null when the capitol itself was cleared.
   */
  nextChallengeCounty(regionId: string, from: number): number | null {
    if (from >= CAPITOL_COUNTY_INDEX) return null;
    for (let step = 1; step < CAPITOL_COUNTY_INDEX; step++) {
      const index = ((from - 1 + step) % (CAPITOL_COUNTY_INDEX - 1)) + 1;
      if (!this.isCleared(regionId, index)) return index;
    }
    return CAPITOL_COUNTY_INDEX;
  }
}
