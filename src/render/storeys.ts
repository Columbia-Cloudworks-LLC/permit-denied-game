import { yardGrocers } from "../grocers/registry";
import { yardLibraries } from "../libraries/registry";
import { civicArt } from "./civicArt";
import type { Building } from "../structure/types";
import type { Town } from "../world/town";
import type { Container } from "pixi.js";

type Retail = typeof import("./mixed/art");
type Suite = Omit<Retail, "openShop"> & Partial<Pick<Retail, "openShop">>
  & Partial<Pick<typeof import("./skyline/art"), "support">>
  & Partial<Pick<typeof import("./spans/art"), "frame" | "retain" | "mountDepth" | "fixtureSupported">>;
let suites: readonly Suite[] = [];
export function registerStoreys(...art: Suite[]) {
  suites = art;
}
export function storeys(b: Building) {
  for (const art of suites) if (art.has(b)) return art;
}
export function approaches(root: Container, t: Town, snow: boolean) {
  civicArt?.synagogueGrounds(root,t,snow);
  for (const art of suites) art.grounds(root, t, snow);
  yardGrocers.grounds?.(root, t, snow);
  yardLibraries.grounds?.(root, t, snow);
}
