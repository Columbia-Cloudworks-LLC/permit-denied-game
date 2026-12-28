/**
 * The authority response ladder: who answers in each of a region's seven counties, what they
 * drive, and what leveling their Command HQ does to the reinforcements.
 *
 * Startup-safe: keyed on the county index (1-7, the same as the campaign level index) so the
 * simulation and the lazy atlas read one table without the atlas data in the startup bundle.
 */

export type ThreatTier = 'local' | 'state' | 'tactical' | 'guard';
export type ResponseLevel = 'full-alert' | 'degraded' | 'offline';

export interface AuthorityUnit {
  /** Vehicle definition id. */
  id: string;
  /** Counted dozer hits before it wrecks. */
  hits: number;
  /** Multiplier on the heat and track wear its ram deals. */
  ram: number;
  /** Share of the dozer's speed it drags off per second while pressed against the tracks. */
  wedge: number;
  /** Its speed against a patrol cruiser's. */
  pace: number;
  /** How many times its own mass it is to the dozer's push: a heavy unit gives ground slowly. */
  heft: number;
  /** Parked in a defensive line, the share of a stock dozer's full-speed charge it shrugs off; below that the dozer stalls against it. */
  brace: number;
  /** Takes a post in a defensive line when one is open; otherwise it hunts. */
  holds: boolean;
  /** Comes at the dozer's flank or rear instead of straight on. */
  flanks: boolean;
  /** Seconds it backs off after a hit before charging again. */
  recoil: number;
  /** Share of the dozer's forward speed a square ram takes; what lands across the hull goes sideways instead of being lost. */
  shove: number;
  /** Radians a ram on a front or rear corner swings the dozer's heading. */
  twist: number;
}

export const AUTHORITY_UNITS: Readonly<Record<string, AuthorityUnit>> = {
  'police-cruiser': { id: 'police-cruiser', hits: 3, ram: 1, wedge: 0, pace: 1, heft: 1, brace: 0, holds: false, flanks: false, recoil: 0.9, shove: 0, twist: 0 },
  'state-interceptor': { id: 'state-interceptor', hits: 3, ram: 0.8, wedge: 0.6, pace: 1.15, heft: 1, brace: 0, holds: false, flanks: false, recoil: 0.9, shove: 0, twist: 0 },
  'tactical-van': { id: 'tactical-van', hits: 6, ram: 1.3, wedge: 0.3, pace: 0.85, heft: 1.6, brace: 0.5, holds: true, flanks: false, recoil: 0.9, shove: 0, twist: 0 },
  'guard-humvee': { id: 'guard-humvee', hits: 6, ram: 1.5, wedge: 0.35, pace: 1.3, heft: 2, brace: 0.55, holds: false, flanks: true, recoil: 0.5, shove: 0.4, twist: 0.06 },
  'guard-troop-truck': { id: 'guard-troop-truck', hits: 9, ram: 1.9, wedge: 0.25, pace: 0.8, heft: 3, brace: 0.72, holds: true, flanks: false, recoil: 0.8, shove: 0, twist: 0 },
};

/**
 * The dozer's charge against a braced unit, as a share of a stock machine's flat-out, blade-up
 * charge: push mass times closing speed, more with the blade down and with Ballast & Torque.
 * The dozer is at speed within a couple of metres, so speed alone is cheap: `runUp` (0 to 1) is how
 * much of a full run-up it has behind it, and a charge from a standing start carries under half the weight.
 * `pushMass` is `dozerPushMass`; `stockTop` the stock top speed.
 */
export function chargeForce(pushMass: number, closing: number, bladeDown: boolean, resistanceCut: number, stockTop: number, runUp = 1): number {
  const weight = RUN_BASE + (1 - RUN_BASE) * Math.max(0, Math.min(1, runUp));
  return pushMass * Math.max(0, closing) * weight * (bladeDown ? BRACE_BLADE : 1) * (1 + resistanceCut) / (BRACE_FULL * stockTop);
}
/** Seconds at speed (over `RUN_SPEED` of stock top speed) that make a full run-up, and the share of its weight a charge has with none. */
export const RUN_SECONDS = 1.2;
export const RUN_SPEED = 0.6;
export const RUN_BASE = 0.45;
/** A stock dozer's push mass at top speed with the blade up (`dozerPushMass`). */
export const BRACE_FULL = 12;
/** A lowered blade puts this much more behind the charge. */
export const BRACE_BLADE = 1.25;
/** Track stress a second while the dozer grinds against a line that is holding. */
export const STALL_TRACK = 10;
/** Share of its speed the dozer keeps when it breaks a braced unit loose. */
export const BREACH_KEEP = 0.6;

/** Most speed a pile-up of wedging units takes off the dozer per second, before Ballast gives its share back. */
export const WEDGE_MAX = 1.2;
/** A unit that drags at least this much holds its nose on the dozer instead of backing off to charge again. */
export const PIN_WEDGE = 0.5;

export interface AuthorityProfile {
  tier: ThreatTier;
  /** 1-7. */
  county: number;
  tierLabel: string;
  hq: { buildingId: string; label: string; short: string };
  units: readonly (readonly [id: string, weight: number])[];
  /** Most units on the map at once while the HQ stands. */
  maxActive: number;
  waveSize: number;
  /** Seconds between waves at Full Alert. */
  waveInterval: number;
  /** Seconds into the run before the first wave is dispatched. */
  firstWave: number;
  /** DOT roadblocks dropped over a run while the HQ stands. */
  roadblocks: number;
  /** A spotter helicopter tightens the wave cadence until its ground station is crushed. */
  spotter: boolean;
  /** Units parked in defensive lines round the HQ and the landmark from the start: how many lines, and how many abreast. */
  garrison: { lines: number; perLine: number; /** The unit that mans a line; dispatch orders one for each open slot. */ unit: string };
  /** What is left once the HQ is down; `maxActive` zero halts dispatch outright. */
  hqDown: { maxActive: number; waveSize: number; intervalMul: number };
  /** Seconds before the relief convoy arrives (Time Challenge capitol only). */
  relief?: number;
}

/** Wave cadence multiplier while the spotter is overhead. */
export const SPOTTER_INTERVAL_MUL = 0.6;
/** Wave cadence multiplier once the HQ is Degraded. */
export const DEGRADED_INTERVAL_MUL = 1.5;
/** HQ demolition share at which dispatch is Degraded; it is Offline when the HQ is down and settled. */
export const DEGRADED_AT = 0.35;
/** Seconds between DOT roadblock drops. */
export const ROADBLOCK_INTERVAL = 32;
/** Units on the map once the Guard relief convoy has arrived. */
export const RELIEF_MAX_ACTIVE = 12;
export const RELIEF_SECONDS = 150;
/** Authority wrecks left standing; older ones far from the dozer are towed. */
export const WRECK_CAP = 10;

const HQ = {
  local: { buildingId: 'sheriff-substation', label: 'County Sheriff Substation & Dispatch Garage', short: 'SHERIFF SUBSTATION' },
  state: { buildingId: 'state-patrol-barracks', label: 'State Patrol Barracks & DOT Motor Pool', short: 'PATROL BARRACKS' },
  tactical: { buildingId: 'incident-command-post', label: 'Forward Incident Command Post', short: 'COMMAND POST' },
  guard: { buildingId: 'guard-fob', label: 'National Guard FOB & Motor Pool', short: 'GUARD FOB' },
} as const;

export const COMMAND_HQ_IDS: readonly string[] = Object.values(HQ).map(hq => hq.buildingId);

const TIER_LABEL: Record<ThreatTier, string> = {
  local: 'Local Law Enforcement',
  state: 'State Troopers & DOT',
  tactical: 'Tactical Response',
  guard: 'National Guard',
};

type Row = Omit<AuthorityProfile, 'county' | 'tierLabel' | 'hq'>;

const HALT = { maxActive: 0, waveSize: 0, intervalMul: 1 };
const NO_LINES = { lines: 0, perLine: 0, unit: '' };
const TACTICAL_LINES = { lines: 2, perLine: 2, unit: 'tactical-van' };
const GUARD_LINES = { lines: 4, perLine: 2, unit: 'guard-troop-truck' };
const LOCAL = [['police-cruiser', 1]] as const;
const STATE = [['state-interceptor', 3], ['police-cruiser', 2]] as const;
const TACTICAL = [['tactical-van', 3], ['state-interceptor', 2]] as const;
// Guard waves are all pursuit: troop trucks come only to man a line, ordered slot by slot.
const GUARD = [['guard-humvee', 1]] as const;

const LADDER: readonly Row[] = [
  { tier: 'local', units: LOCAL, maxActive: 2, waveSize: 1, waveInterval: 26, firstWave: 20, roadblocks: 0, spotter: false, garrison: NO_LINES, hqDown: HALT },
  { tier: 'local', units: LOCAL, maxActive: 3, waveSize: 1, waveInterval: 22, firstWave: 18, roadblocks: 0, spotter: false, garrison: NO_LINES, hqDown: HALT },
  { tier: 'state', units: STATE, maxActive: 4, waveSize: 2, waveInterval: 20, firstWave: 16, roadblocks: 2, spotter: false, garrison: NO_LINES, hqDown: { maxActive: 1, waveSize: 1, intervalMul: 4 } },
  { tier: 'state', units: STATE, maxActive: 5, waveSize: 2, waveInterval: 18, firstWave: 15, roadblocks: 3, spotter: false, garrison: NO_LINES, hqDown: { maxActive: 1, waveSize: 1, intervalMul: 4 } },
  { tier: 'tactical', units: TACTICAL, maxActive: 6, waveSize: 3, waveInterval: 18, firstWave: 14, roadblocks: 3, spotter: true, garrison: TACTICAL_LINES, hqDown: { maxActive: 2, waveSize: 1, intervalMul: 3 } },
  { tier: 'tactical', units: TACTICAL, maxActive: 7, waveSize: 3, waveInterval: 16, firstWave: 13, roadblocks: 4, spotter: true, garrison: TACTICAL_LINES, hqDown: { maxActive: 2, waveSize: 1, intervalMul: 3 } },
  { tier: 'guard', units: GUARD, maxActive: 8, waveSize: 3, waveInterval: 15, firstWave: 12, roadblocks: 2, spotter: false, garrison: GUARD_LINES, hqDown: { maxActive: 2, waveSize: 1, intervalMul: 3 } },
];

export interface AuthorityContext {
  /** An authored city (Chicago, New York City...) answers harder than a generic county. */
  metro?: boolean;
  /** Time Challenge runs the Guard relief clock at the capitol; Sandbox never does. */
  challenge?: boolean;
}

/** The response a county fields. `county` is 1-7 and clamps, so a stray index still plays. */
export function authorityProfile(county: number, context: AuthorityContext = {}): AuthorityProfile {
  const index = Math.max(1, Math.min(LADDER.length, Math.round(county) || 1));
  const row = LADDER[index - 1]!;
  const metro = !!context.metro;
  return {
    ...row,
    county: index,
    tierLabel: TIER_LABEL[row.tier],
    hq: HQ[row.tier],
    maxActive: row.maxActive + (metro ? 1 : 0),
    waveInterval: row.waveInterval * (metro ? 0.85 : 1),
    ...(row.tier === 'guard' && context.challenge ? { relief: RELIEF_SECONDS } : {}),
  };
}

export const RESPONSE_LABEL: Record<ResponseLevel, string> = {
  'full-alert': 'FULL ALERT',
  degraded: 'DEGRADED',
  offline: 'OFFLINE',
};

/** Dispatch's state from how much of the HQ is gone and whether it has finished falling. */
export function responseLevel(progress: number, down: boolean): ResponseLevel {
  if (down) return 'offline';
  return progress >= DEGRADED_AT ? 'degraded' : 'full-alert';
}

/** Seconds between waves for a profile in a given state. */
export function waveInterval(profile: AuthorityProfile, level: ResponseLevel, spotterUp: boolean): number {
  const base = profile.waveInterval * (spotterUp ? SPOTTER_INTERVAL_MUL : 1);
  if (level === 'offline') return base * profile.hqDown.intervalMul;
  return level === 'degraded' ? base * DEGRADED_INTERVAL_MUL : base;
}

/** Units dispatch may keep on the map, and how many it sends at a time, in a given state. */
export function waveStrength(profile: AuthorityProfile, level: ResponseLevel, relieved = false): { maxActive: number; waveSize: number } {
  if (relieved) return { maxActive: RELIEF_MAX_ACTIVE, waveSize: 4 };
  return level === 'offline' ? profile.hqDown : { maxActive: profile.maxActive, waveSize: profile.waveSize };
}

/** The atlas's read of a region: how far the demolition front has pushed through its seven counties. */
export type FrontState = 'untouched' | 'contested' | 'holdout' | 'cleared';

export const FRONT_LABEL: Record<FrontState, string> = {
  untouched: 'Untouched',
  contested: 'Active Front',
  holdout: 'Capitol Holdout Ready',
  cleared: 'Cleared',
};

/** `outer` is how many of Counties 1-6 are cleared; the capitol is the seventh. */
export function frontState(outer: number, capitolCleared: boolean): FrontState {
  if (capitolCleared && outer >= 6) return 'cleared';
  if (outer >= 6) return 'holdout';
  return outer > 0 || capitolCleared ? 'contested' : 'untouched';
}

/** One-shot radio traffic from dispatch (`sim/authority.ts` raises them, the session voices them). */
export type AuthorityCue =
  | 'cia-report' | 'lasso' | 'mountie-beaten'
  | 'wave' | 'roadblock' | 'hq-hit' | 'degraded' | 'offline'
  | 'spotter-up' | 'spotter-down' | 'relief-beaten' | 'relief-arrived' | 'line-held' | 'line-breach' | 'line-moving';

const WAVE_NOTICE: Record<ThreatTier, string> = {
  local: 'DISPATCH · UNITS EN ROUTE',
  state: 'STATE PATROL · INTERCEPTORS EN ROUTE',
  tactical: 'INCIDENT COMMAND · TACTICAL WAVE DEPLOYED',
  guard: 'GUARD FOB · CONVOY ROLLING',
};

/** The advisory line for a cue: terse, deadpan, in the county's own voice. */
export function authorityNotice(cue: AuthorityCue, profile: AuthorityProfile): string {
  const hq = profile.hq.short;
  switch (cue) {
    case 'cia-report': return 'CIA · POSITION REPORTED';
    case 'lasso': return 'MOUNTIES · TRACKS SNARED';
    case 'mountie-beaten': return 'MOUNTED PATROL · RIDER SHAKEN OFF';
    case 'wave': return WAVE_NOTICE[profile.tier];
    case 'roadblock': return 'DOT · ROADBLOCK SET';
    case 'hq-hit': return `${hq} HIT · DISPATCH HOLDING`;
    case 'degraded': return `${hq} · DISPATCH DEGRADED`;
    case 'offline': return profile.hqDown.maxActive ? `${hq} DOWN · STRAGGLERS ONLY` : `${hq} DOWN · DISPATCH OFFLINE`;
    case 'spotter-up': return 'SPOTTER OVERHEAD · CRUSH THE GROUND STATION';
    case 'spotter-down': return 'GROUND STATION DOWN · SPOTTER RETURNING TO BASE';
    case 'relief-beaten': return 'GUARD RELIEF BEATEN · BONUS FILED';
    case 'relief-arrived': return 'GUARD RELIEF ARRIVED · LOCKDOWN';
    case 'line-held': return 'LINE HOLDING · HIT IT FASTER';
    case 'line-breach': return profile.tier === 'guard' ? 'GUARD LINE BREACHED' : 'BLOCKING LINE BREACHED';
    case 'line-moving': return profile.tier === 'guard' ? 'GUARD LINE REDEPLOYING' : 'BLOCKING LINE REDEPLOYING';
  }
}

/** The HUD's standing readout: which HQ, its state, and the relief clock while it runs. */
export function authorityReadout(profile: AuthorityProfile, level: ResponseLevel, reliefSeconds?: number): string {
  const relief = reliefSeconds !== undefined && reliefSeconds > 0
    ? ` · RELIEF ${Math.floor(reliefSeconds / 60)}:${String(Math.floor(reliefSeconds % 60)).padStart(2, '0')}`
    : '';
  return `${profile.hq.short} · ${RESPONSE_LABEL[level]}${relief}`;
}

/** Seconds a dispatch notice holds the advisory line. */
export const AUTHORITY_NOTICE_SECONDS = 3.2;
