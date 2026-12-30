import { districtTimeLimit } from '../game/campaign';
import type { Building, Prop } from '../structure/types';
import type { CountyArchetype, RegionalFlavor } from './regionalCatalog';
import type { CityPlan } from './cityPlan';

/** A landmark the county plays instead of its level's civic one; same shape as `CampaignLandmarkSpec`. */
export interface RegionalLandmark {
  buildingId: string;
  label: string;
  structureIds: readonly string[];
}

/**
 * A regional facsimile establishment: a parody chain painted onto an existing host building.
 * It adds no geometry; stamping renames the host, colours its fascia and mounts or recolours a sign.
 */
export interface BrandSpec {
  /** Unique slug, e.g. `kaseys-general`. Also the Trophy Lot souvenir key. */
  id: string;
  /** Display name on HUD callouts and county dossier cards. */
  label: string;
  /** Sign lettering: `/^[A-Z0-9 ]{1,16}$/`. */
  signText: string;
  /** Archetype ids this brand may be painted onto. */
  hostBuildingIds: readonly string[];
  faceColor: number;
  trimColor: number;
  textColor: number;
  fasciaColor: number;
  /** Limits beyond the flavors that list the brand. */
  countries?: readonly ('US' | 'CA')[];
  /** Regions that put this brand first. */
  regionIds?: readonly string[];
}

/** What the lazy regional pass may touch on a finished layout. */
export interface RegionalLayout {
  buildings: Building[];
  props: Prop[];
}

/**
 * The part of regional flavor that layout generation runs. It stays in the startup bundle and
 * takes its data from the lazily loaded overworld (`regionalCatalog.ts`), so town generation
 * never needs the 63-region manifest on ordinary links.
 */
export interface RegionalPlacement {
  estate?: ReturnType<typeof import('./estateDistrict').estateDistrict>;
  confluence?: (town: import('./town').Town) => void;
  dressTown?: (town: import('./town').Town) => void;
  regionId?: string;
  trafficScale?: number;
  /** Atlas street plan and occupied lot count, including the civic core and HQ. */
  growth?: ReturnType<typeof import('./townGrowth').townGrowth>;
  blockExtra?: number;
  flavor: Pick<RegionalFlavor, 'boosts' | 'signatures'>;
  archetype: Pick<CountyArchetype, 'boosts' | 'signatures'>;
  /** Boosts for this one region, on top of its flavor's (`REGION_BOOSTS`). */
  regionBoosts?: Readonly<Record<string, number>>;
  /** Regional landmark for this county; absent keeps the level's own. */
  landmark?: RegionalLandmark;
  /** The authored city this county plays as (`cityPlan.ts`); absent builds the level's generic town. */
  cityPlan?: CityPlan;
  /** Brand skins this county may stamp, best match first. */
  brands?: readonly BrandSpec[];
  /**
   * Runs once on the finished layout, after signatures are tagged: brand stamping and landmark
   * dressing (`regionalBrands.ts`, in the lazy overworld chunk). Seeded, so a county and its replay match.
   */
  finish?: (layout: RegionalLayout, seed: number) => void;
}

/** Extra collapse payout on a tagged signature building. */
export const SIGNATURE_BONUS = 600;
export const MAX_SIGNATURES = 2;

/** Weight multiplier for one building; flavor, region and county boosts compound. */
export function regionalWeight(placement: RegionalPlacement | undefined, buildingId: string): number {
  if (!placement) return 1;
  return (placement.flavor.boosts[buildingId] ?? 1) * (placement.regionBoosts?.[buildingId] ?? 1) * (placement.archetype.boosts[buildingId] ?? 1);
}

/** The level as this county plays it: its regional landmark when the region overrides the civic one. */
export function regionalLevel<T extends PlayedLevel>(level: T, placement: Pick<RegionalPlacement, 'landmark' | 'cityPlan' | 'blockExtra' | 'regionId'> | undefined): T {
  const plan = placement?.cityPlan;
  if (plan) return cityPlanLevel(level, plan);
  const timeLimit = districtTimeLimit(level, placement?.regionId);
  if (timeLimit !== level.timeLimit) level = { ...level, timeLimit };
  const extra = placement?.blockExtra;
  if (extra) {
    const { generation } = level;
    const { parcel } = generation;
    level = { ...level, generation: { ...generation, parcel: { ...parcel,
      blockW: parcel.blockW + extra, blockD: parcel.blockD + extra,
    } } };
  }
  return placement?.landmark ? { ...level, landmark: placement.landmark } : level;
}

interface PlayedLevel {
  landmark: RegionalLandmark;
  dollarTarget: number;
  timeLimit: number;
  generation: { topology?: string; buildingCount: number; parcel: { blockW: number; blockD: number } };
}

const shortBlocks = {
  minFront: 7.6, minDepth: 8.4, roadGap: .48, junctionClear: 2.65,
  lotClasses: [
    { id: "compact", weight: 3, minFront: 7.6, maxFront: 9.1, minDepth: 8.4, maxDepth: 9.6 },
    { id: "standard", weight: 5, minFront: 9.4, maxFront: 10.2, minDepth: 9, maxDepth: 10.2 },
    { id: "tower", weight: 7, minFront: 10.15, maxFront: 10.92, minDepth: 10.4, maxDepth: 10.85 },
  ],
};

// Small terraces and single-bay shops on streets laid out before automobile setbacks.
const narrowBlocks = {
  ...shortBlocks, minFront: 5.8, minDepth: 6.5, lotGap: .15,
  lotClasses: [
    { id: 'row', weight: 3, minFront: 5.8, maxFront: 7.8, minDepth: 6.5, maxDepth: 7.85 },
    { id: 'shop', weight: 2, minFront: 8.4, maxFront: 9.6, minDepth: 7.8, maxDepth: 9.3 },
  ],
};

const planLevels = new WeakMap<CityPlan, Map<object, object>>();

/**
 * The level as a city plan plays it: the plan's first landmark is the objective, its fill count
 * (plus that one landmark) is the building count, and it sets its own target and clock.
 * Cached per plan and base level, so callers comparing levels by identity see one object.
 */
function cityPlanLevel<T extends PlayedLevel>(level: T, plan: CityPlan): T {
  let byLevel = planLevels.get(plan);
  if (!byLevel) planLevels.set(plan, byLevel = new Map());
  const cached = byLevel.get(level);
  if (cached) return cached as T;
  const first = plan.landmarks[0]!;
  const played: T = {
    ...level,
    landmark: { buildingId: first.buildingId, label: first.label, structureIds: [first.buildingId] },
    ...(plan.composition ? { composition: plan.composition } : {}),
    dollarTarget: plan.dollarTarget,
    timeLimit: plan.timeLimit,
    generation: {
      ...level.generation,
      buildingCount: plan.fillCount + 1,
      parcel: {
        ...level.generation.parcel, ...(plan.shortBlocks === 'narrow' ? narrowBlocks : plan.shortBlocks ? shortBlocks : {}),
        ...(plan.tightLots ? { setbackFront: [.55, .84], setbackRear: [.55, .86], setbackSide: [.46, .82] } : {}),
        blockW: plan.block.w, blockD: plan.block.d,
      },
    },
  };
  byLevel.set(level, played);
  return played;
}

/**
 * Tag up to two placed buildings as the county's regional signatures:
 * region picks first, then the county archetype's, one building per ID. Landmarks never count.
 */
export function tagRegionalSignatures(buildings: readonly Building[], placement: RegionalPlacement | undefined): Building[] {
  if (!placement) return [];
  const tagged: Building[] = [];
  for (const spec of [...placement.flavor.signatures, ...placement.archetype.signatures]) {
    if (tagged.length >= MAX_SIGNATURES) break;
    if (tagged.some(building => building.archetypeId === spec.buildingId)) continue;
    const building = buildings.find(entry => entry.archetypeId === spec.buildingId && !entry.campaignLandmark && !entry.regionalSignature);
    if (!building) continue;
    building.regionalSignature = spec.label;
    tagged.push(building);
  }
  return tagged;
}
