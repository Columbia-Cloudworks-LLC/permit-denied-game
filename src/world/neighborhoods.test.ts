import { describe, expect, it } from "vitest";
import { DRESSING } from "../game/constants";
import { Rng } from "../game/rng";
import { boxBounds, vehicleBoxes } from "../vehicle/world";
import { biomeById } from "./biomes";
import { climateById } from "./climate";
import { countyAt, countyEnvironment } from "./counties";
import { buildingOccupy } from "./dressing";
import { chooseHousehold, DISCOVERIES, HOUSEHOLDS, propertyStudy, type PropertyStudy } from "./household";
import { centered, landings, overlaps, parcelSurvey } from "./parcelSpace";
import { aabbContainedInPoly } from "./parcels";
import { regionalPlacement } from "./regionalCatalog";
import { regionById } from "./regions";
import { aabbOverlapsRoad } from "./roads";
import { SURFACE_ID, traversalAt } from "./terrain";
import { createTown, type Town } from "./town";

function county(regionId: string, index: number, study?: PropertyStudy, season: Town["season"] = "summer") {
  const region = regionById(regionId)!, site = countyAt(regionId, index)!;
  const env = countyEnvironment(region, index);
  return createTown({ district: "d30", seed: site.seed, campaign: site.level, regional: regionalPlacement(region, index),
    biome: biomeById(env.biomeId), climate: climateById(env.climateId), study, season });
}

const placements = (t: Town) => t.props.map(p => [p.assetId, p.variant, p.lotId, p.x, p.y, p.w, p.d, p.heading]);
const geography = (t: Town) => ({
  roads: t.network.segments.map(s => s.points),
  buildings: t.buildings.map(b => [b.id, b.archetypeId, b.x, b.y, b.lotId, b.campaignLandmark]),
  entrances: t.lots.map(l => [l.arrivalX, l.arrivalY, l.drivewayId]),
  spawn: [t.spawnX, t.spawnY, t.roadSpawnX, t.roadSpawnY],
});

describe("residential composition", () => {
  // Reuse only the untouched first input. Replay still generates an
  // independent second county, including all parking and property rolls.
  let original: Town | undefined;
  const wisconsin = () => original ??= county("US-WI", 4);

  it("replays a lot without consuming town or parking randomness", () => {
    const a = wisconsin(), b = county("US-WI", 4);
    expect(placements(a)).toEqual(placements(b));
    expect(a.lots.map(l => l.household)).toEqual(b.lots.map(l => l.household));
    const address = a.props.find(p => p.assetId === "grill" && a.lots.find(l => l.id === p.lotId)?.household)!.lotId!;
    const study = county("US-WI", 4, { lot: address, interest: "gardener" });
    expect(geography(study)).toEqual(geography(a));
    const profiles = (t: Town) => t.lots.filter(l => l.id !== address).map(l => l.household?.interest);
    expect(profiles(study)).toEqual(profiles(a));
    const yard = (t: Town) => t.props.filter(p => p.lotId === address).map(p => p.assetId);
    expect(yard(a)).toContain("grill");
    expect(study.lots.find(l => l.id === address)?.household?.interest).toBe("gardener");
    expect(yard(study)).toContain("birdbath");
    expect(yard(study)).not.toContain("grill");
    for (const b of a.buildings.filter(b => b.archetypeId === "garden-center-shop"))
      expect(a.lots.find(l => l.id === b.lotId)?.household).toBeUndefined();
  });

  it("directs exactly one debug sandbox address and ignores invalid inputs", () => {
    const query = "?lot=lot10&household=collector&discovery=flock";
    expect(propertyStudy(query + "&mode=sandbox")).toBeUndefined();
    expect(propertyStudy(query + "&debug=1&mode=challenge")).toBeUndefined();
    const study = propertyStudy(query + "&mode=sandbox&debug=1");
    expect(study).toEqual({ lot: "lot10", interest: "collector", discovery: "flock" });
    const t = county("US-WI", 3, study);
    expect(t.props.filter(p => p.lotId === "lot10" && p.assetId === "flamingo").length).toBeGreaterThanOrEqual(6);
  });

  it("keeps discoveries exceptional and interests diverse across independent property keys", () => {
    const t = wisconsin(), lot = t.lots.find(l => l.household && !l.household.shared)!;
    const b = t.buildings.find(b => b.lotId === lot.id)!;
    const rng = new Rng(17);
    const rolls = Array.from({ length: 4096 }, () =>
      chooseHousehold(t, { ...lot, id: String(rng.int(1, 1e8)), w: 18, d: 19 }, b, "US-WI"));
    const finds = rolls.filter(p => p.discovery);
    expect(finds.length / rolls.length).toBeLessThan(.03);
    expect(finds.length / rolls.length).toBeGreaterThan(.008);
    expect(new Set(finds.map(p => p.discovery)).size).toBe(DISCOVERIES.length);
    expect(new Set(rolls.map(p => p.interest)).size).toBe(HOUSEHOLDS.length);
  });

  it.each([["US-WI", 3], ["US-AZ", 4], ["US-HI", 4], ["CA-ON", 5], ["US-IA", 1]] as const)(
    "keeps full footprints inside %s county %i, off roads and out of doors", (id, index) => {
      const town = county(id, index);
      const solids = [...town.buildings.flatMap(buildingOccupy), ...town.buildings.flatMap(landings),
        ...town.vehicles.flatMap(v => vehicleBoxes(v).map(boxBounds)), centered(town.spawnX, town.spawnY, 3, 3)];
      const lots = town.lots.filter(l => l.household);
      expect(lots.length).toBeGreaterThan(0);
      for (const lot of lots) {
        const ps = town.props.filter(p => p.lotId === lot.id);
        expect(ps.length).toBeLessThanOrEqual(DRESSING.perLotMax);
        const panels = ps.filter(p => p.assetId === lot.household!.fence);
        if (lot.household!.fence) expect(panels.length).toBeGreaterThanOrEqual(2);
        for (const p of ps) {
          const label = lot.id + " " + p.assetId;
          expect(p.parcelAligned, label).toBe(true);
          expect(aabbContainedInPoly(p, lot.boundary), label).toBe(true);
          expect(aabbOverlapsRoad(town.network, p.x, p.y, p.w, p.d), label).toBe(false);
          expect(solids.some(b => overlaps(p, b)), label).toBe(false);
          expect(town.props.some(q => p !== q && overlaps(p, q)), label).toBe(false);
          expect(traversalAt(town.surface, p.x + p.w / 2, p.y + p.d / 2), label).toBe("open");
          if (panels.includes(p) && lot.household!.care !== "rough")
            expect(panels.some(q => p !== q && overlaps(p, q, .03)), label).toBe(true);
        }
      }
    });

  it("rejects a sliver of water through an otherwise usable site and clips angled corners", () => {
    const t = county("US-WI", 3, { lot: "lot10", discovery: "duck-club" });
    const l = t.lots.find(l => l.id === "lot10")!;
    const pool = t.props.find(p => p.lotId === l.id && p.assetId === "yard-pool")!;
    t.props = t.props.filter(p => p !== pool);
    const { clear } = parcelSurvey(t)(l);
    expect(clear(pool)).toBe(true);
    const g = t.surface, x = pool.x + 1, y = pool.y + 1;
    g.surface[Math.floor((y - g.oy) / g.cell) * g.cols + Math.floor((x - g.ox) / g.cell)] = SURFACE_ID.water;
    expect(clear(pool)).toBe(false);
    expect(clear(centered(l.x, l.y, .7, .7))).toBe(false);
  });

  it("uses local winter paint, packing away the outdoor table only in snowy counties", () => {
    const study: PropertyStudy = { lot: "lot22", interest: "host" };
    const wi = county("US-WI", 4, study, "winter"), fl = county("US-FL", 4, undefined, "winter");
    expect(wi.look).toBe("winter");
    expect(fl.look).not.toBe("winter");
    expect(wi.props.some(p => p.assetId === "patio-table")).toBe(false);
    expect(wi.vehicles.some(v => v.residential?.snow)).toBe(true);
    expect(fl.vehicles.some(v => v.residential?.snow)).toBe(false);
  });
});
