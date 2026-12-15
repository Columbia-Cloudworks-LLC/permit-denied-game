import { resetRenewal } from './renewal';
import { townLedger } from './porvenirProgress';
import type { ArcadeRun } from './arcade';
import type { CampaignCounty } from './campaignRun';
import { combine, records, TROPHIES, type Trophy } from './recordBook';
import { sharedCountyProgress } from './countyProgress';
import { journal } from './journal';
import { DESTINATIONS, destinationById, destinationFor, type Destination } from '../world/destinations';
import { displayReceipt } from '../render/receipt';

export interface RunReport {
  county: CampaignCounty;
  season?: string;
  elapsed: number;
  payout: number;
  eligible: boolean;
  won: boolean;
  arcade?: Pick<ArcadeRun, 'job' | 'title' | 'status' | 'bestMultiplier' | 'bestStreak' | 'chains' | 'score' | 'structures'>;
  exhibit?: { kind: string; discovered: boolean };
  open(id: string): void;
  sound(kind?: 'approval' | 'expiry' | 'record' | 'delivery'): void;
}

export function clearRewards(): void {
  records.reset();
  townLedger.reset();
  resetRenewal();
}

let cachedBonus: { book: typeof records.data; seconds: number } | undefined;

/** Each of the first three different districts mastered on a side job contributes ten seconds. */
export function finaleBonus(regionId: string): number {
  if (regionId !== 'US-IL') return 0;
  if (cachedBonus?.book === records.data) return cachedBonus.seconds;
  const districts = new Set<number>();
  for (const [key, best] of Object.entries(records.data.records)) {
    const [id, job] = key.split(':');
    const place = destinationById(id);
    if (place?.regionId === regionId && place.index < 7 && job !== 'standard' && best.time) districts.add(place.index);
    if (districts.size >= 3) break;
  }
  cachedBonus = { book: records.data, seconds: 10 * districts.size };
  return cachedBonus.seconds;
}

export const mysteries: Record<string, string> = {
  'gn-4243951': 'Apparently it’s the world’s largest. Bring a bucket.',
  'gn-4235980': 'Grain capacity disputed. Check the seams.',
  'gn-4915703': 'No tickets required. Livestock removed.',
  'gn-4233813': 'Everything must go. Including the food court.',
  'gn-4887398': 'One address. Several insurance claims.',
  'gn-4250542': 'Records show your application is still pending.',
};

function invite(place: Destination): Destination | undefined {
  const { sent } = records.data;
  const { favorites, visits } = journal();
  const progress = sharedCountyProgress();
  const available = (site: Destination) => site.id !== place.id && !sent.includes(site.id) && !favorites.has(site.id)
    && !visits.has(site.id) && !progress.visited(site.id) && progress.isUnlocked('challenge', site.regionId, site.index);
  const local = DESTINATIONS.filter(site => site.regionId === place.regionId && available(site));
  const next = local.find(site => mysteries[site.id]) ?? local.find(site => !progress.isCleared(site.regionId, site.index))
    ?? local[0] ?? DESTINATIONS.find(site => site.status !== place.status && available(site));
  if (next) sent.push(next.id);
  return next;
}

/** Extend the filed contract record without issuing another receipt or changing its time. */
export function recordRampage(county: CampaignCounty, season: string, job: string, seconds: number, extra: number, cleared: boolean) {
  const site = destinationFor(county.regionId, county.index, county.destinationId);
  if (!site) return;
  const key = [site.id, job, season, county.weather].join(':');
  const best = records.data.records[key];
  if (!best) return;
  best.overtime = Math.max(best.overtime ?? 0, seconds);
  best.extra = Math.max(best.extra ?? 0, extra);
  if (cleared) best.clearedLots = 1;
  records.save();
}

/** Called exactly at checkout, before the presentation. Never call bank or markCleared here. */
export function finishRewards(report: RunReport) {
  const { county, arcade, won, exhibit, eligible } = report;
  const site = destinationFor(county.regionId, county.index, county.destinationId);
  if (!site || !arcade) return;
  const book = records.data;
  const key = [site.id, arcade.job, report.season ?? 'unknown', county.weather].join(':');
  const run = {
    score: arcade.score, multiplier: arcade.bestMultiplier, streak: arcade.bestStreak, chains: arcade.chains,
    structures: arcade.structures, payout: report.payout, time: won ? report.elapsed : 0,
  };
  const previous = book.records[key];
  const record = eligible && !!previous && run.score > previous.score;
  const finale = site.id === 'gn-4250542' && arcade.job === 'finale' && won;
  const domino = site.id === 'gn-4887398' && arcade.job === 'chain' && won;
  let discovery: string | undefined;
  let trophy: Trophy | undefined;
  let next: Destination | undefined;
  let stored = true;
  const before = finaleBonus(site.regionId);
  if (eligible) {
    book.records[key] = combine(previous, run);
    if (finale || domino || (exhibit?.discovered && exhibit.kind !== 'office')) {
      if (!book.discoveries.includes(site.id)) {
        discovery = finale ? 'office' : domino ? 'domino' : exhibit?.kind;
        book.discoveries.push(site.id);
      }
      const item = finale ? 'office' : exhibit?.kind === 'cow' || exhibit?.kind === 'fair' ? exhibit.kind : undefined;
      if (item && !book.souvenirs.includes(item)) {
        trophy = item;
        book.souvenirs.push(item);
      }
    }
    if (won && !previous?.time && !finale && !discovery && Object.values(book.records).filter(b => b.time).length % 3 === 1) {
      next = invite(site);
    }
    stored = records.save();
    cachedBonus = undefined;
  }
  const bonus = finaleBonus(site.regionId);
  const receipt = {
    site, record, run, finale, next, stored, discovery, trophy: trophy && TROPHIES[trophy],
    bonus: bonus > before ? bonus : 0, cleared: sharedCountyProgress().clearedCount(site.regionId),
  };
  return (panel: HTMLElement) => displayReceipt(panel, report, receipt);
}
