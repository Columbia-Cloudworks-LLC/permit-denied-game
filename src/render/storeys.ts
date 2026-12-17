import { yardLibraries } from "../libraries/registry";
import type { Building } from "../structure/types";
import type { Town } from "../world/town";
import type { Container } from "pixi.js";

type Suite = typeof import("./mixed/art") & Partial<Pick<typeof import("./skyline/art"), "support">>
  & Partial<Pick<typeof import("./spans/art"), "frame" | "retain" | "mountDepth" | "fixtureSupported">>;
let suites: readonly Suite[] = [];
export function registerStoreys(...art: Suite[]) {
  suites = art;
}
export function storeys(b: Building) {
  for (const art of suites) if (art.has(b)) return art;
}
export function approaches(root: Container, t: Town, snow: boolean) {
  for (const art of suites) art.grounds(root, t, snow);
  yardLibraries.grounds?.(root, t, snow);
}
