import { describe, expect, it } from "vitest";
import { biomeById } from "./biomes";
import { climateById } from "./climate";
import { COMMUNITIES, communityMap, MAINTENANCE, propertyHistory } from "./communities";
import { countyAt, countyEnvironment } from "./counties";
import { propertyStudy, type PropertyStudy } from "./household";
import { overlaps } from "./parcelSpace";
import { regionalPlacement } from "./regionalCatalog";
import { regionById } from "./regions";
import { createTown } from "./town";

function build(state: string, index: number, study?: PropertyStudy) {
  const region = regionById(state)!, site = countyAt(state, index)!;
  const env = countyEnvironment(region, index);
  return createTown({ district: "d30", seed: site.seed, campaign: site.level, season: "summer",
    biome: biomeById(env.biomeId), climate: climateById(env.climateId), regional: regionalPlacement(region, index), study });
}

describe("established communities", () => {
  it("shares block character independent of traversal order while retaining household variation", () => {
    const t = build("US-WI", 4);
    const lots = t.lots.filter(l => l.household);
    const reverse = communityMap(t, lots.slice().reverse());
    for (const l of lots) expect(l.household).toMatchObject(reverse.get(l)!);
    expect(new Set(lots.map(l => l.household!.streetSeed)).size).toBeLessThan(lots.length);
    expect(lots.some(a => lots.some(b => a.household!.streetSeed === b.household!.streetSeed &&
      a.household!.interest !== b.household!.interest))).toBe(true);
    for (const community of COMMUNITIES) {
      const histories = Array.from({ length: 512 }, (_, i) => propertyHistory(community, i, "ordinary"));
      expect(new Set(histories.map(h => h.maintenance))).toEqual(new Set(MAINTENANCE));
    }
  });

  it("can age a street without changing geometry or rerolling the owners", () => {
    const young = build("US-WI", 4, { lot: "", community: "subdivision" });
    const old = build("US-WI", 4, { lot: "", community: "historic" });
    const profile = (t: typeof old) => t.lots.map(l => [l.id, l.x, l.y, l.drivewayId, l.household?.interest]);
    expect(profile(old)).toEqual(profile(young));
    const canopy = (t: typeof old) => t.props.reduce((sum, p) => sum + (p.crown?.radius ?? 0) ** 2, 0);
    expect(canopy(old)).toBeGreaterThan(canopy(young));
    expect(old.props.some(p => p.assetId === "foundation-bed")).toBe(true);
    for (const b of old.buildings.filter(b => b.gardenTrim)) {
      expect(b.kind).toBe("house");
      expect(b.commandHq).toBeFalsy();
    }
  });

  it("limits study controls to a debug sandbox and a requested address", () => {
    const query = "?community=historic&maintenance=renovating&lot=lot19&household=angler";
    expect(propertyStudy(query + "&debug=1")).toBeUndefined();
    const study = propertyStudy(query + "&mode=sandbox&debug=1");
    expect(study).toMatchObject({ lot: "lot19", interest: "angler", maintenance: "renovating", community: "historic" });
    const t = build("US-WI", 4, study);
    for (const l of t.lots.filter(l => l.household)) {
      const h = l.household!;
      expect(h.community).toBe("historic");
      expect(h.maintenance).toBe(l.id === "lot19" ? "renovating" : propertyHistory("historic", h.seed, h.interest).maintenance);
    }
  });

  it.each([["model-town", "model-town"], ["duck-club", "yard-pool"], ["legal-shed", "garden-shed"]] as const)(
    "can stage a %s beside an intact house with zero extra salvage", (discovery, id) => {
      const t = build("US-WI", 3, { lot: "lot15", discovery });
      const item = t.props.find(p => p.lotId === "lot15" && p.assetId === id);
      expect(item?.residential).toBe(true);
      if (id === "yard-pool") expect(item?.variant).toBe(3);
      expect(t.lots.find(l => l.id === "lot15")!.household?.discovery).toBe(discovery);
    });

  it.each([["US-MT", "lot18"], ["US-NY", "lot8"]])("keeps the gate attached on a clipped side in %s", (state, id) => {
    const t = build(state, 4);
    const h = t.lots.find(l => l.id === id)!.household!;
    const run = t.props.filter(p => p.lotId === id && p.assetId === h.fence);
    expect(run.length).toBeGreaterThan(1);
    const linked = new Set(run.slice(0, 1));
    for (const a of linked) for (const b of run) if (overlaps(a, b, .03)) linked.add(b);
    expect(linked.size).toBe(run.length);
  });
});
