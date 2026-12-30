import { hashSeed, mixSeed, Rng } from "../game/rng";
import type { Building, Lot } from "../structure/types";
import { COMMUNITIES, MAINTENANCE, propertyHistory, type Block, type Community, type Maintenance } from "./communities";
import { aridLandscape } from "./climate";
import type { Town } from "./town";

export const HOUSEHOLDS = [
  "ordinary", "family", "gardener", "mechanic", "angler", "camper", "host", "manicured",
  "neglected", "renovator", "newcomer", "sports", "luxury", "homestead", "minimalist", "collector",
] as const;
export const DISCOVERIES = [
  "flock", "gnome-council", "historic-lawn", "paperwork", "future-shed", "stop-work",
  "spare-wheels", "cook-off", "temporary", "mercy", "duck-club", "model-town", "legal-shed",
] as const;
export type Interest = typeof HOUSEHOLDS[number];
export type Discovery = typeof DISCOVERIES[number];
export interface Household extends Block {
  maintenance: Maintenance;
  compact: boolean;
  seed: number;
  interest: Interest;
  discovery?: Discovery;
  age: "new" | "established" | "mature";
  care: "tidy" | "usual" | "rough";
  shared: boolean;
  fence?: string;
}
export interface PropertyStudy {
  lot: string;
  interest?: Interest;
  discovery?: Discovery;
  community?: Community;
  maintenance?: Maintenance;
}

/** A debug sandbox can direct one lot. Never read browser state from the generator. */
export function propertyStudy(search: string): PropertyStudy | undefined {
  const params = new URLSearchParams(search);
  if (params.get("debug") !== "1" || params.get("mode") !== "sandbox") return;
  const lot = params.get("lot") ?? "";
  const community = COMMUNITIES.find(id => id === params.get("community"));
  const maintenance = MAINTENANCE.find(id => id === params.get("maintenance"));
  if (!lot && !community && !maintenance) return;
  const interest = HOUSEHOLDS.find(id => id === params.get("household"));
  const discovery = DISCOVERIES.find(id => id === params.get("discovery"));
  return { lot, interest, discovery, ...(community && { community }), ...(maintenance && { maintenance }) };
}

/** Neighbours share an era and a local preference for fences. Lot decisions have their own stream. */
export function chooseHousehold(t: Town, lot: Lot, b: Building, region: string, study?: PropertyStudy, neighborhood?: Block): Household {
  const seed = mixSeed(t.seed ^ hashSeed(lot.id + "/garden"));
  const rng = new Rng(seed);
  const block = Math.floor((lot.x + lot.w / 2) / 36) + "/" + Math.floor((lot.y + lot.d / 2) / 36);
  const street = new Rng(mixSeed(t.seed ^ hashSeed(block)));
  const period = street.next();
  // Keep the original interest draw stable when a street matures.
  const originalEra = period < .24 ? "new" : period < .6 ? "established" : "mature";
  const shared = b.floors >= 4 || /apartment|fourplex|boarding|walkup-block/.test(b.archetypeId);
  const large = lot.w * lot.d > 210;
  const garage = b.archetypeId === "detached-garage";
  const arid = aridLandscape(t.climate);
  const cold = /boreal|subarctic|alpine/.test(t.climate.id);
  const warm = /subtropical|island|mediterranean/.test(t.climate.id);
  const lake = /-(WI|MN|MI|ON|QC|MB|ME|FL)$/.test(region);
  const coast = /-(WA|OR|BC|HI|NS)$/.test(region);
  const plains = /-(IA|NE|KS|ND|SD|SK|AB|OK)$/.test(region);
  const weights: Record<Interest, number> = {
    ordinary: 21, minimalist: shared ? 22 : 9, manicured: shared ? 18 : 8, newcomer: originalEra === "new" ? 10 : 3,
    family: shared ? 2 : 12, sports: region.startsWith("CA") ? 8 : 5, collector: 1,
    gardener: arid ? 2 : originalEra === "mature" ? 15 : 9, neglected: originalEra === "new" ? 1 : 5,
    renovator: originalEra === "mature" ? 8 : 4, mechanic: shared ? 0 : plains || region === "US-TX" ? 11 : 5,
    angler: shared || arid ? 0 : lake ? 16 : coast ? 9 : 3, camper: shared ? 0 : coast || cold ? 16 : 5,
    host: region === "US-TX" || warm || arid ? 17 : 6, luxury: shared || cold ? 0 : warm || arid ? 16 : lake ? 8 : 4,
    homestead: large && !shared ? plains || cold ? 36 : 22 : 0,
  };
  let roll = rng.range(0, HOUSEHOLDS.reduce((n, key) => n + weights[key], 0));
  const natural = HOUSEHOLDS.find(key => (roll -= weights[key]) < 0) ?? "ordinary";
  const force = study?.lot === lot.id ? study : undefined;
  const resort = t.estateApproach && !garage && !shared;
  const preference = resort ? rng.pick(cold
    ? ['manicured', 'host', 'gardener', 'sports'] as const
    : ['luxury', 'luxury', 'host', 'gardener', 'manicured'] as const) : undefined;
  const interest = force?.interest ?? preference ?? (garage ? rng.pick(["mechanic", "renovator", "ordinary", "minimalist"] as const) : natural);
  const rare = rng.chance(.017) && !shared && !garage ? rng.pick(DISCOVERIES) : undefined;
  const discovery = force?.interest || force?.discovery ? force.discovery : resort ? undefined : rare;
  const district = neighborhood ?? { streetSeed: t.seed, community: study?.community ?? "suburb" };
  const { community } = district;
  const history = propertyHistory(community, seed, interest);
  const age = history.age;
  const maintenance = ((!study?.lot || force) && study?.maintenance) || (resort ? 'immaculate' : history.maintenance);
  const compact = shared || Math.min(lot.w, lot.d) < 8 || lot.w * lot.d < 95 ||
    /duplex|rowhouse|apartment|walkup/.test(b.archetypeId);

  const care = maintenance === "neglected" ? "rough" : maintenance === "immaculate" ? "tidy" : "usual";
  const fenceChance = community === "rural" ? .27 : community === "estate" ? .77 : community === "subdivision" ? .45 : .61;
  const wantsFence = rng.chance((shared ? .21 : fenceChance) + (region === "US-TX" ? .18 : 0));
  let fence;
  if (!garage && (wantsFence || ["luxury", "family", "neglected"].includes(interest)) &&
      !["minimalist", "newcomer"].includes(interest)) {
    const regular = new Rng(district.streetSeed ^ 0x1eab);
    const chance = rng.chance(.67) ? regular : rng;
    fence = arid || (/-(ME|NH|VT|MA|CT|RI)$/.test(region) && rng.chance(.6)) ? "stone-wall" :
      community === "rural" || (large && !warm) ? "rail-fence" :
      community === "working" && chance.chance(.78) ? "chain-fence" :
      care === "rough" || (maintenance === "weathered" && rng.chance(.62)) ? "weathered-fence" :
      care === "tidy" && interest !== "luxury" ? "picket-fence" :
      chance.pick(["privacy-fence", "privacy-fence", "privacy-fence", "picket-fence", "picket-fence", "chain-fence"]);
  }
  return { ...district, seed, interest, discovery, age, maintenance, care, compact, shared, fence };
}
