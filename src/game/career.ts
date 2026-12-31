import { DOZER, POLICE_CRUISE } from './constants';
import { emptyDivine, readDivine, type DivineSave } from './retribution';

/**
 * Career economy: the persistent wallet, the core dozer tracks, Skunkworks attachments and
 * prestige unlocks bought in the Home Yard's Heavy Shop. Kept per browser like county clears.
 *
 * Every dollar figure below is written as the design table states it, calibrated to a $25,000
 * standard county. The live game pays about a fifth of that per county, so `price()` scales each
 * figure by ECONOMY_SCALE: the pacing (what one clear buys, when Skunkworks opens, when the
 * dozer maxes out) matches the design while in-run cash, targets and payouts stay one currency.
 */
export const ECONOMY_SCALE = 0.2;
export const PROFILE_KEY = 'permit_denied_profile_v1';

/** A design-table dollar figure in live game dollars. */
export function price(designDollars: number): number {
  return Math.round(designDollars * ECONOMY_SCALE);
}

export const CORE_TRACKS = ['drivetrain', 'ballast', 'hydraulics', 'salvage', 'armor', 'engine', 'drone', 'recovery'] as const;
export type CoreTrack = (typeof CORE_TRACKS)[number];
export const CORE_MAX_LEVEL = 10;

export type BladeAttachmentId = 'explosive_blade';
export type AuxAttachmentId = 'jato_thrusters' | 'seismic_ripper' | 'wrecking_harpoon';
export type AttachmentId = BladeAttachmentId | AuxAttachmentId;
export type AttachmentTier = 1 | 2 | 3;
export const ATTACHMENT_IDS: readonly AttachmentId[] = ['explosive_blade', 'jato_thrusters', 'seismic_ripper', 'wrecking_harpoon'];

export interface PlayerCareerProfile {
  retribution: DivineSave;
  version: 1;
  walletBalance: number;
  lifetimeEarnedCash: number;
  lifetimeCellsDestroyed: number;
  /** Code Enforcement cruisers wrecked in paying runs. */
  lifetimeCruisersWrecked: number;
  /** Regional brand ids demolished in paying runs; the Trophy Lot hangs their signs. */
  brandTrophies: string[];
  coreUpgrades: Record<CoreTrack, number>;
  attachments: {
    unlockedTiers: Partial<Record<AttachmentId, AttachmentTier>>;
    equippedBladeSlot: BladeAttachmentId | null;
    equippedAuxSlot: AuxAttachmentId | null;
  };
  cosmetics: {
    unlockedIds: string[];
    activeLiveryId: string;
    outfit?: Outfit;
    yardTier: number;
  };
  wearLevel: number;
}

/** Drivetrain top speed as a share of the fastest road vehicle (police cruise). */
const DRIVETRAIN = [0.45, 0.55, 0.66, 0.78, 0.92, 1.08, 1.24, 1.42, 1.6, 1.8, 2.0] as const;
/** Ballast & Torque: share of pile and mass drag ignored. Capped below 100% so hits still crunch. */
export const BALLAST = [0, 0.22, 0.4, 0.55, 0.68, 0.78, 0.85, 0.9, 0.94, 0.965, 0.98] as const;
export const SALVAGE_MUL = [1, 1.12, 1.25, 1.38, 1.52, 1.68, 1.84, 2.0, 2.16, 2.32, 2.5] as const;
export const COMBO_WINDOW = [0, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7] as const;

/** Which slot each attachment mounts in. Names, prices and blurbs live with the shop. */
export const ATTACHMENT_SLOT: Record<AttachmentId, 'blade' | 'aux'> = {
  explosive_blade: 'blade', jato_thrusters: 'aux', seismic_ripper: 'aux', wrecking_harpoon: 'aux',
};

export const TRIM = {
  hat: ['sombrero', 'gentleman', 'crown', 'duck', 'cone', 'propeller', 'cheese', 'cowboy'],
  eyes: ['googly', 'shades', 'monocle'],
  nose: ['curl', 'clown', 'teeth'],
} as const;
export type Slot = keyof typeof TRIM;
export type Outfit = Partial<Record<Slot, string>>;
export const SLOTS = Object.keys(TRIM) as Slot[];
export const DEFAULT_LIVERY = 'livery:county-yellow';
/** Every prestige unlock id; the shop's catalog (`careerShop.ts`) prices them. */
export const PRESTIGE_IDS = ['livery:hazard', 'livery:black-ops', 'livery:chrome', 'livery:gold', 'yard:1', 'yard:2', 'yard:3', ...SLOTS.flatMap(slot => TRIM[slot].map(name => slot + ':' + name))] as const;

export function emptyProfile(): PlayerCareerProfile {
  return {
    retribution: emptyDivine(),
    version: 1,
    walletBalance: 0,
    lifetimeEarnedCash: 0,
    lifetimeCellsDestroyed: 0,
    lifetimeCruisersWrecked: 0,
    brandTrophies: [],
    coreUpgrades: { drivetrain: 0, ballast: 0, hydraulics: 0, salvage: 0, armor: 0, engine: 0, drone: 0, recovery: 0 },
    attachments: { unlockedTiers: {}, equippedBladeSlot: null, equippedAuxSlot: null },
    cosmetics: { unlockedIds: [DEFAULT_LIVERY], activeLiveryId: DEFAULT_LIVERY, yardTier: 0 },
    wearLevel: 0,
  };
}

const wholeDollars = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
/** Unique brand slugs, oldest first, capped so a profile cannot grow without bound. */
const brandIds = (value: unknown): string[] => [...new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]{1,32}$/.test(id)) : [])].slice(0, 64);
const level = (value: unknown, max: number): number => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0);

/** Accepts anything from storage; a corrupt or foreign record becomes a valid profile. */
export function normalizeProfile(raw: unknown): PlayerCareerProfile {
  const profile = emptyProfile();
  if (!raw || typeof raw !== 'object') return profile;
  const r = raw as Partial<PlayerCareerProfile>;
  if (r.version !== 1) return profile;
  profile.retribution = readDivine(r.retribution);
  profile.walletBalance = wholeDollars(r.walletBalance);
  profile.lifetimeEarnedCash = wholeDollars(r.lifetimeEarnedCash);
  profile.lifetimeCellsDestroyed = wholeDollars(r.lifetimeCellsDestroyed);
  // Both fields postdate the first v1 records; a record without them loads as zero and none.
  profile.lifetimeCruisersWrecked = wholeDollars(r.lifetimeCruisersWrecked);
  profile.brandTrophies = brandIds(r.brandTrophies);
  for (const track of CORE_TRACKS) profile.coreUpgrades[track] = level(r.coreUpgrades?.[track], CORE_MAX_LEVEL);
  for (const id of ATTACHMENT_IDS) {
    const tier = level(r.attachments?.unlockedTiers?.[id], 3);
    if (tier) profile.attachments.unlockedTiers[id] = tier as AttachmentTier;
  }
  const blade = r.attachments?.equippedBladeSlot;
  if (blade === 'explosive_blade' && profile.attachments.unlockedTiers[blade]) profile.attachments.equippedBladeSlot = blade;
  const aux = r.attachments?.equippedAuxSlot;
  if (aux && ATTACHMENT_SLOT[aux] === 'aux' && profile.attachments.unlockedTiers[aux]) profile.attachments.equippedAuxSlot = aux;
  const known = new Set<string>(PRESTIGE_IDS);
  const ids = Array.isArray(r.cosmetics?.unlockedIds) ? r.cosmetics!.unlockedIds.filter((id): id is string => typeof id === 'string' && known.has(id)) : [];
  profile.cosmetics.unlockedIds = [...new Set([DEFAULT_LIVERY, ...ids])];
  for (const slot of SLOTS) {
    const name = r.cosmetics?.outfit?.[slot];
    if (typeof name === 'string' && profile.cosmetics.unlockedIds.includes(slot + ':' + name)) {
      (profile.cosmetics.outfit ??= {})[slot] = name;
    }
  }
  const livery = r.cosmetics?.activeLiveryId;
  if (typeof livery === 'string' && livery.startsWith('livery:') && profile.cosmetics.unlockedIds.includes(livery)) profile.cosmetics.activeLiveryId = livery;
  profile.cosmetics.yardTier = level(r.cosmetics?.yardTier, 3);
  profile.wearLevel = typeof r.wearLevel === 'number' && Number.isFinite(r.wearLevel) ? Math.max(0, Math.min(1, r.wearLevel)) : 0;
  return profile;
}

export function skunkworksUnlocked(profile: PlayerCareerProfile): boolean {
  return CORE_TRACKS.some(track => profile.coreUpgrades[track] >= 3);
}

/** What the dozer runs with this run: resolved stats plus the equipped attachments. */
export interface DozerLoadout {
  /** Resolved once per dispatch, also carried by new replay files. */
  survival?: SurvivalKit;
  /** Frozen with the loadout so a replay keeps the same installed hardware. */
  upgrades?: Readonly<PlayerCareerProfile['coreUpgrades']>;
  topSpeed: number;
  accel: number;
  turnMul: number;
  bladeWidthMul: number;
  /** Share of pile and mass drag ignored, 0..0.98. */
  resistanceCut: number;
  salvageMul: number;
  comboWindow: number;
  blade: { id: BladeAttachmentId; tier: AttachmentTier } | null;
  aux: { id: AuxAttachmentId; tier: AttachmentTier } | null;
  outfit?: Outfit;
  livery: string;
}

/** Seconds the dozer may take from a standstill to its upgraded top speed. */
const TOP_SPEED_SECONDS = 2.2;

export function drivetrainTopSpeed(levelIndex: number): number {
  // Level 0 keeps the stock machine; the table only ever raises it.
  return Math.max(DOZER.maxSpeed, DRIVETRAIN[level(levelIndex, CORE_MAX_LEVEL)]! * POLICE_CRUISE);
}

export type SurvivalKit = Pick<PlayerCareerProfile['coreUpgrades'], 'armor' | 'engine' | 'drone' | 'recovery'>;

export function droneCount(level: number): number {
  return level >= 10 ? 3 : level >= 6 ? 2 : 1;
}

export function careerLoadout(profile: PlayerCareerProfile): DozerLoadout {
  const { drivetrain, ballast, hydraulics, salvage } = profile.coreUpgrades;
  const topSpeed = drivetrainTopSpeed(drivetrain);
  const bladeId = profile.attachments.equippedBladeSlot;
  const auxId = profile.attachments.equippedAuxSlot;
  const bladeTier = bladeId ? profile.attachments.unlockedTiers[bladeId] : undefined;
  const auxTier = auxId ? profile.attachments.unlockedTiers[auxId] : undefined;
  return {
    upgrades: { ...profile.coreUpgrades },
    survival: { armor: profile.coreUpgrades.armor, engine: profile.coreUpgrades.engine,
      drone: profile.coreUpgrades.drone, recovery: profile.coreUpgrades.recovery },
    topSpeed,
    accel: Math.max(DOZER.accel, topSpeed / TOP_SPEED_SECONDS),
    turnMul: 1 + 0.12 * hydraulics,
    bladeWidthMul: 1 + 0.04 * hydraulics,
    resistanceCut: BALLAST[ballast]!,
    salvageMul: SALVAGE_MUL[salvage]!,
    comboWindow: COMBO_WINDOW[salvage]!,
    blade: bladeId && bladeTier ? { id: bladeId, tier: bladeTier } : null,
    aux: auxId && auxTier ? { id: auxId, tier: auxTier } : null,
    outfit: { ...profile.cosmetics.outfit },
    livery: profile.cosmetics.activeLiveryId,
  };
}

export const STOCK_LOADOUT: DozerLoadout = careerLoadout(emptyProfile());

/** Live combo on top of Salvage Magnetics: +0.01× per 10 cells chained, capped at +0.50×. */
export class SalvageCombo {
  timer = 0;
  cells = 0;

  /** Cells destroyed this step; refreshes the window when Salvage is installed. */
  hit(count: number, window: number): void {
    if (count <= 0 || window <= 0) return;
    this.cells += count;
    this.timer = window;
  }

  step(dt: number): void {
    if (this.timer <= 0) return;
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer === 0) this.cells = 0;
  }

  bonus(): number {
    return Math.min(0.5, 0.01 * Math.floor(this.cells / 10));
  }

  multiplier(salvageMul: number): number {
    return salvageMul + this.bonus();
  }

  reset(): void {
    this.timer = 0;
    this.cells = 0;
  }
}

export type SettlementOutcome = 'win' | 'fail' | 'bailout';

export interface SettlementInput {
  fullClear?: boolean;
  mode: 'challenge' | 'sandbox';
  outcome: SettlementOutcome;
  escrow: number;
  timeRemaining: number;
  /** Short orders can finish with almost the entire county clock left. */
  specialty?: boolean;
  /** True when this county had already been cleared before this run. */
  replay: boolean;
  /** First clear of a capitol (County 7) county. */
  capitolFirstClear: boolean;
  /** Time Challenge weather bonus on escrow, e.g. 0.2 for a storm. */
  hazardPay?: number;
  /** The capitol's Guard FOB was leveled before the relief clock ran out. */
  guardRelief?: boolean;
}

export interface Settlement {
  payout: number;
  escrow: number;
  timeBonus: number;
  bounty: number;
  /** Weather Hazard Pay, already folded into `escrow`. */
  hazard: number;
  /** Bonus for beating the Guard relief clock at the capitol. */
  relief: number;
  rate: number;
  replayMul: number;
  label: string;
}

export const STANDARD_COSTS = [10000, 14000, 19500, 27500, 38500, 54000, 75500, 105500, 148000, 207000] as const;
export const CLEAR_BONUS = price(50000);
export const TIME_BONUS_PER_SECOND = price(250);
export const CAPITOL_BOUNTY = price(250000);
export const GUARD_RELIEF_BONUS = price(15000);

export function settleRun(input: SettlementInput): Settlement {
  const base = Math.max(0, Math.floor(input.escrow));
  if (input.mode === 'sandbox' || input.outcome !== 'win') {
    return { payout: 0, escrow: base, timeBonus: 0, bounty: 0, hazard: 0, relief: 0, rate: 0, replayMul: 1,
      label: input.mode === 'sandbox' ? 'Sandbox · score only' : 'Contract incomplete · earnings forfeited' };
  }
  const hazard = Math.floor(base * Math.max(0, input.hazardPay ?? 0));
  const escrow = base + hazard;
  const replayMul = input.replay ? 0.5 : 1;
  const pay = hazard ? ' · hazard pay +$' + hazard.toLocaleString('en-US') : '';
  const clock = TIME_BONUS_PER_SECOND * Math.max(0, input.timeRemaining);
  // A single quick knockdown cannot cash out a full five-minute clock.
  const timeBonus = Math.floor(input.specialty ? Math.min(clock, base * .25) : clock);
  const bounty = input.capitolFirstClear ? CAPITOL_BOUNTY : 0;
  const relief = input.guardRelief ? GUARD_RELIEF_BONUS : 0;
  const payout = Math.floor((escrow + timeBonus + relief) * replayMul) + bounty + (input.fullClear ? CLEAR_BONUS : 0);
  const beat = relief ? ' · Guard relief beaten +$' + relief.toLocaleString('en-US') : '';
  return { payout, escrow, timeBonus, bounty, hazard, relief, rate: 1, replayMul, label: (input.replay ? 'Contract settled (replay ×0.5)' : 'Contract settled') + pay + beat + (input.fullClear ? ' · Full Clear +$10,000' : '') };
}

export interface CareerStoreBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultBackend(): CareerStoreBackend | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** The page's one career record. Storage failures keep the record in memory for this page. */
export class CareerStore {
  profile: PlayerCareerProfile;
  private writable = true;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly backend: CareerStoreBackend | undefined = defaultBackend()) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(this.backend?.getItem(PROFILE_KEY) ?? 'null');
      if (raw && typeof raw === 'object' && 'version' in raw && raw.version !== 1) this.writable = false;
    } catch {
      // A transient read failure must not turn a stock session into a
      // replacement for a saved garage. Only explicit reset may discard it.
      this.writable = false;
      raw = null;
    }
    this.profile = normalizeProfile(raw);
    // Refund retired insurance and clear its levels in the same write. This is
    // returned principal, so it doesn't count towards lifetime earnings.
    const insured = this.profile.coreUpgrades.recovery;
    if (insured && this.writable) {
      for (const cost of STANDARD_COSTS.slice(0, insured)) this.profile.walletBalance += price(cost);
      this.profile.coreUpgrades.recovery = 0;
      this.commit();
    }
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private commit(): void {
    try {
      if (this.writable) this.backend?.setItem(PROFILE_KEY, JSON.stringify(this.profile));
    } catch {
      // Quota or blocked storage: the in-memory profile still holds this page's progress.
    }
    for (const listener of this.listeners) listener();
  }

  loadout(): DozerLoadout {
    return careerLoadout(this.profile);
  }

  bank(payout: number, cellsDestroyed: number, wear: number, cruisers = 0, brands: readonly string[] = [], retribution?: DivineSave): void {
    if (retribution) this.profile.retribution = retribution;
    const dollars = wholeDollars(payout);
    this.profile.lifetimeCruisersWrecked += wholeDollars(cruisers);
    this.profile.brandTrophies = brandIds([...this.profile.brandTrophies, ...brands]);
    this.profile.walletBalance += dollars;
    this.profile.lifetimeEarnedCash += dollars;
    this.profile.lifetimeCellsDestroyed += wholeDollars(cellsDestroyed);
    this.profile.wearLevel = Math.max(0, Math.min(1, wear));
    this.commit();
  }

  /** Apply a shop transaction and persist it. */
  update(change: (profile: PlayerCareerProfile) => void): void {
    change(this.profile);
    this.commit();
  }

  /** Erase the career: wallet, upgrades, attachments and liveries go back to a stock dozer. */
  reset(): void {
    // In place: the game and the shop hold this same record.
    this.writable = true;
    Object.assign(this.profile, emptyProfile());
    this.commit();
  }

  /** The garage washes off stage grime. */
  wash(): void {
    if (this.profile.wearLevel === 0) return;
    this.profile.wearLevel = 0;
    this.commit();
  }
}

let shared: CareerStore | undefined;

export function sharedCareer(): CareerStore {
  shared ??= new CareerStore();
  return shared;
}
