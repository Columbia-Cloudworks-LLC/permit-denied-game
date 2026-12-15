import type { Building } from "../../structure/types";
import type { Town } from "../../world/town";

export const house = "governors-mansion",
  wing = "mansion-admin-wing",
  gate = "mansion-gatehouse",
  coach = "mansion-garage",
  utility = "mansion-service";
const members = new Set([house, wing, gate, coach, utility]);

export const finishes = {
  atlantic: [0xbca889, 0xf1dfb9, 0x414e60, 0x356054, 0x813f39],
  south: [0xe9d6b4, 0xfff3d5, 0x465457, 0x284637, 0x56553a],
  prairie: [0x9b5440, 0xeac698, 0x514036, 0x683e29, 0x9d6132],
  alpine: [0x876044, 0xc19966, 0x314e49, 0x422f27, 0x873d2c],
  villa: [0xebc995, 0xffe3b0, 0xb95133, 0x375e68, 0x326870],
} as const;
export type Style = keyof typeof finishes;

// Region wins over county microclimate. Unlabelled yards can isolate each
// family with the existing climate control, without consuming a random roll.
export function family(region?: string, climate?: string): Style {
  const state = region?.split("-")[1];
  if (state) {
    if (["AZ", "NM", "CA", "NV", "TX", "FL"].includes(state)) return "villa";
    if (
      [
        "WA",
        "OR",
        "MT",
        "ID",
        "CO",
        "UT",
        "WY",
        "AK",
        "BC",
        "YT",
        "AB",
        "NT",
        "NU",
      ].includes(state)
    )
      return "alpine";
    if (
      [
        "ND",
        "SD",
        "NE",
        "KS",
        "IA",
        "IL",
        "IN",
        "OH",
        "MI",
        "MO",
        "WI",
        "MN",
        "OK",
        "MB",
        "SK",
        "ON",
      ].includes(state)
    )
      return "prairie";
    if (
      [
        "VA",
        "KY",
        "TN",
        "NC",
        "SC",
        "GA",
        "AL",
        "AR",
        "MS",
        "LA",
        "HI",
      ].includes(state)
    )
      return "south";
    return "atlantic";
  }
  if (
    climate?.endsWith("-desert") ||
    climate === "mediterranean-coast" ||
    climate === "canyonlands"
  )
    return "villa";
  if (
    [
      "alpine",
      "great-basin",
      "boreal",
      "subarctic",
      "pacific-maritime",
    ].includes(climate ?? "")
  )
    return "alpine";
  if (climate?.endsWith("-plains")) return "prairie";
  if (
    climate?.endsWith("-south") ||
    climate === "gulf-subtropical" ||
    climate === "tropical-island"
  )
    return "south";
  return "atlantic";
}
const styles = new WeakMap<Building, Style>();
export function bind(town: Town) {
  const key = family(
    town.estateRegion,
    town.yard?.climate?.id ?? town.climate?.id,
  );
  for (const b of town.buildings)
    if (members.has(b.archetypeId)) styles.set(b, key);
}
export function style(b: Building) {
  return members.has(b.archetypeId) ? (styles.get(b) ?? "atlantic") : undefined;
}
