import { OTTAWA_ID } from './nationalCapital';
import { districtReferences, ottawaReferences } from './districtReferences';
import { parseAtlasRecord } from './atlasStorage';
import { destinationById, destinationFor } from '../world/destinations';
import { clearJournal } from './journal';
import { rememberStop } from './lastStop';
import { CAPITOL_COUNTY_INDEX, COUNTIES_PER_REGION, countyId } from '../world/districtInfo';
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

export interface ClearStats { structures: number; payout: number; seconds: number }

export class CountyProgress {
  private ottawa = false;
  private expedition = 0;
  get ottawaMedals() { return this.expedition; }
  recordExpedition(stars: number) {
    this.load();
    if (!this.clearance || !Number.isInteger(stars) || stars < 1 || stars > 3) return false;
    this.expedition = Math.max(stars, this.expedition);
    this.save();
    return true;
  }
  private readonly ribbons = [0,0,0,0];

  private readonly northern = [0,0,0,0];
  get canadaRank(){
    if(!this.ottawa && !this.expedition) return 0;
    const at=this.northern.indexOf(0);
    return at<0 ? 5 : at+1;
  }
  canRaid(id:number) {
    return Number.isInteger(id) && id>=1 && id<=8 && (id<=4 ? id<=this.clearance : id-4<=this.canadaRank);
  }
  /** A real District stamp is the only source of a commission. */
  get clearance() {
    if (!this.isCleared('US-DC',6)) return 0;
    const at=this.ribbons.indexOf(0);
    return at < 0 ? 5 : at+1;
  }
  medals(id:number) { return id>4 ? this.northern[id-5] ?? 0 : this.ribbons[id-1] ?? 0; }
  recordRaid(id:number, stars:number) {
    this.load();
    if(!this.canRaid(id)||!Number.isInteger(stars)||stars<1||stars>3) return false;
    const medals = id>4 ? this.northern : this.ribbons;
    medals[(id-1)%4]=Math.max(stars,this.medals(id));
    this.save();
    return true;
  }
  private readonly firstWins = new Map<string, ClearStats>();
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
      const parsed = parseAtlasRecord(this.store?.getItem(STORAGE_KEY) ?? null) as { northern?:unknown; expedition?: number; raids?: unknown; ottawa?: boolean; cleared?: unknown; places?: unknown; firstWins?: Record<string, ClearStats> } | null;
      const stars = parsed?.expedition;
      if (stars && Number.isInteger(stars) && stars > 0 && stars <= 3) this.expedition = Math.max(stars, this.expedition);
      if(Array.isArray(parsed?.northern)){
        for(let i=0;i<4;i++){
          const medal=parsed.northern[i];
          if(!Number.isInteger(medal)||medal<1||medal>3)break;
          this.northern[i]=Math.max(this.northern[i],medal);
        }
      }
      if(Array.isArray(parsed?.raids)) {
        for(let i=0;i<4;i++){
          const medal=parsed.raids[i];
          if(!Number.isInteger(medal)||medal<1||medal>3) break;
          this.ribbons[i]=Math.max(this.ribbons[i],medal);
        }
      }
      if (parsed?.ottawa === true) this.ottawa = true;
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
      for (const [id, stats] of Object.entries(parsed?.firstWins ?? {})) {
        if (this.cleared.has(id) && stats && [stats.structures,stats.payout,stats.seconds].every(v => Number.isFinite(v) && v >= 0)) {
          this.firstWins.set(id, stats);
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
      this.store?.setItem(STORAGE_KEY, JSON.stringify({ ...(this.northern[0] && { northern:this.northern }), ...(this.expedition && { expedition: this.expedition }), ...(this.ribbons[0] && { raids:this.ribbons }), ...(this.ottawa && { ottawa: true }), cleared: [...this.cleared].sort(), places: [...this.completed].sort(), firstWins: Object.fromEntries(this.firstWins) }));
    } catch {
      // Storage unavailable. The shared map still reflects the current session.
    }
  }

  isCleared(regionId: string, index: number, place?: string): boolean {
    return place === OTTAWA_ID ? this.ottawa : this.cleared.has(countyId(regionId, index));
  }

  visited(id: string): boolean { return id === OTTAWA_ID ? this.ottawa || this.completed.has(id) : this.completed.has(id); }

  /** Re-read a temporarily inaccessible record before calculating the payout.
   * A completed sibling counts toward the same district's first-clear rate. */
  markCleared(regionId: string, index: number, place?: string, stats?: ClearStats): 'first' | 'repeat' | undefined {
    // Another open tab may have completed a district since this page loaded.
    this.load();
    const site = destinationFor(regionId, index, place);
    if (!site || !this.isUnlocked('challenge', regionId, index, place)) return;
    if (place === OTTAWA_ID) {
      const repeat = this.ottawa;
      this.ottawa = true;
      this.save();
      return repeat ? 'repeat' : 'first';
    }
    const repeat = this.cleared.has(site.districtId);
    if (!repeat && stats) this.firstWins.set(site.districtId, stats);
    this.completed.add(site.id);
    this.cleared.add(site.districtId);
    this.save();
    return repeat ? 'repeat' : 'first';
  }

  /** Earlier saves have no first-win totals. Never substitute personal bests or repeat payouts. */
  regionTotals(regionId: string): ClearStats | undefined {
    const total = { structures: 0, payout: 0, seconds: 0 };
    for (let index = 1; index <= COUNTIES_PER_REGION; index++) {
      const win = this.firstWins.get(countyId(regionId,index));
      if (!win) return;
      total.structures += win.structures;
      total.payout += win.payout;
      total.seconds += win.seconds;
    }
    return total;
  }

  /** Erase every clear: the map goes back to unstamped and every capitol locks again. */
  clearAll(): void {
    this.ottawa = false;
    this.expedition = 0;
    this.ribbons.fill(0);
    this.northern.fill(0);
    this.firstWins.clear();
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

  districtReferences() { return districtReferences(this); }

  ottawaReferences() { return ottawaReferences(this); }
  get ottawaCleared() { return this.ottawa; }

  /** Outside national capitals, Sandbox opens everything. Time Challenge opens 1–6; the capitol opens once all six are cleared. */
  isUnlocked(kind: SessionKind, regionId: string, index: number, place?: string): boolean {
    if (place === OTTAWA_ID) return regionId === 'CA-ON' && index === 7 && this.ottawaReferences().every(r => r.verified);
    if (regionId === 'US-DC') return index === 6 && this.districtReferences().every(ref => ref.verified);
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
    if (regionId === 'US-DC') return null;
    if (this.isCleared(regionId, CAPITOL_COUNTY_INDEX) || from >= CAPITOL_COUNTY_INDEX) return null;
    for (let step = 1; step < CAPITOL_COUNTY_INDEX; step++) {
      const index = ((from - 1 + step) % (CAPITOL_COUNTY_INDEX - 1)) + 1;
      if (!this.isCleared(regionId, index)) return index;
    }
    return CAPITOL_COUNTY_INDEX;
  }
}
