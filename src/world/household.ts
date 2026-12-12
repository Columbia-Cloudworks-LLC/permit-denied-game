import { hashSeed, mixSeed, Rng } from "../game/rng";
import type { Building, Lot } from "../structure/types";
import { aridLandscape } from "./climate";
import type { Town } from "./town";

export const HOUSEHOLDS = [
  "ordinary", "family", "gardener", "mechanic", "angler", "camper", "host", "manicured",
  "neglected", "renovator", "newcomer", "sports", "luxury", "homestead", "minimalist", "collector",
] as const;
export const DISCOVERIES = [
  "flock", "gnome-council", "historic-lawn", "paperwork", "future-shed", "stop-work",
  "spare-wheels", "cook-off", "temporary", "mercy",
] as const;
export type Interest = typeof HOUSEHOLDS[number];
export type Discovery = typeof DISCOVERIES[number];
export interface Household {
  seed: number;
  interest: Interest;
  discovery?: Discovery;
  age: "new" | "established" | "mature";
  care: "tidy" | "usual" | "rough";
  shared: boolean;
  fence?: string;
}
export interface PropertyStudy { lot: string; interest?: Interest; discovery?: Discovery }

/** A debug sandbox can direct one lot. Never read browser state from the generator. */
export function propertyStudy(search: string): PropertyStudy | undefined {
  const params = new URLSearchParams(search);
  if (params.get("debug") !== "1" || params.get("mode") !== "sandbox") return;
  const lot = params.get("lot");
  if (!lot) return;
  const interest = HOUSEHOLDS.find(id => id === params.get("household"));
  const discovery = DISCOVERIES.find(id => id === params.get("discovery"));
  return { lot, interest, discovery };
}

/** Neighbours share an era and a local preference for fences. Lot decisions have their own stream. */
export function chooseHousehold(t: Town, lot: Lot, b: Building, region: string, study?: PropertyStudy): Household {
  const seed = mixSeed(t.seed ^ hashSeed(lot.id + "/garden"));
  const rng = new Rng(seed);
  const block = Math.floor((lot.x + lot.w / 2) / 36) + "/" + Math.floor((lot.y + lot.d / 2) / 36);
  const street = new Rng(mixSeed(t.seed ^ hashSeed(block)));
  const period = street.next();
  const age = period < .24 ? "new" : period < .6 ? "established" : "mature";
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
    ordinary: 21, minimalist: shared ? 22 : 9, manicured: shared ? 18 : 8, newcomer: age === "new" ? 10 : 3,
    family: shared ? 2 : 12, sports: region.startsWith("CA") ? 8 : 5, collector: 1,
    gardener: arid ? 2 : age === "mature" ? 15 : 9, neglected: age === "new" ? 1 : 5,
    renovator: age === "mature" ? 8 : 4, mechanic: shared ? 0 : plains || region === "US-TX" ? 11 : 5,
    angler: shared || arid ? 0 : lake ? 16 : coast ? 9 : 3, camper: shared ? 0 : coast || cold ? 16 : 5,
    host: region === "US-TX" || warm || arid ? 17 : 6, luxury: shared || cold ? 0 : warm || arid ? 16 : lake ? 8 : 4,
    homestead: large && !shared ? plains || cold ? 36 : 22 : 0,
  };
  let roll = rng.range(0, HOUSEHOLDS.reduce((n, key) => n + weights[key], 0));
  const natural = HOUSEHOLDS.find(key => (roll -= weights[key]) < 0) ?? "ordinary";
  const force = study?.lot === lot.id ? study : undefined;
  const interest = force?.interest ?? (garage ? rng.pick(["mechanic", "renovator", "ordinary", "minimalist"] as const) : natural);
  const rare = rng.chance(.017) && !shared && !garage ? rng.pick(DISCOVERIES) : undefined;
  const discovery = force ? force.discovery : rare;
  const care = interest === "neglected" ? "rough" : ["gardener", "luxury", "manicured", "minimalist"].includes(interest) ? "tidy" : "usual";
  const wantsFence = rng.chance((shared ? .15 : .36) + street.next() * .32 + (region === "US-TX" ? .2 : 0));
  let fence;
  if (!garage && interest !== "minimalist" && interest !== "newcomer" && (wantsFence || interest === "luxury" || interest === "family" || interest === "neglected")) {
    fence = care === "rough" ? "weathered-fence" : arid || (/-(ME|NH|VT|MA|CT|RI)$/.test(region) && rng.chance(.6)) ? "stone-wall" :
      large && !warm ? "rail-fence" : care === "tidy" && interest !== "luxury" ? "picket-fence" :
      age === "mature" && rng.chance(.32) ? "weathered-fence" : rng.pick(["privacy-fence", "privacy-fence", "picket-fence"]);
  }
  return { seed, interest, discovery, age, care, shared, fence };
}
