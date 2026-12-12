// Run with node_modules/.bin/vite-node scripts/survey-neighborhoods.ts
// Exercise real county seeds, including the island's authored plans. No test overrides.
import { DRESSING } from "../src/game/constants";
import { aabbOverlap } from "../src/game/math";
import { boxBounds, vehicleBoxes } from "../src/vehicle/world";
import { biomeById } from "../src/world/biomes";
import { climateById } from "../src/world/climate";
import { countyAt, countyEnvironment } from "../src/world/counties";
import { buildingOccupy } from "../src/world/dressing";
import { landings } from "../src/world/parcelSpace";
import { aabbContainedInPoly } from "../src/world/parcels";
import { regionalPlacement } from "../src/world/regionalCatalog";
import { REGIONS } from "../src/world/regions";
import { aabbOverlapsRoad } from "../src/world/roads";
import { traversalAt } from "../src/world/terrain";
import { createTown } from "../src/world/town";

const totals = { towns: 0, homes: 0, props: 0, fenced: 0, panels: 0, rare: 0, cars: 0, pairs: 0, corners: 0, shared: 0 };
const interests: Record<string, number> = {}, objects: Record<string, number> = {};
const failures: string[] = [];
for (const [i, region] of REGIONS.entries()) {
  for (const index of [4, [1, 2, 3, 5][i % 4]!]) {
    const county = countyAt(region.id, index)!;
    const env = countyEnvironment(region, index);
    const town = createTown({ district: "d30", seed: county.seed, campaign: county.level,
      season: (["spring", "summer", "autumn", "winter"] as const)[(i + index) % 4],
      biome: biomeById(env.biomeId), climate: climateById(env.climateId), regional: regionalPlacement(region, index) });
    totals.towns++;
    const buildings = town.buildings.flatMap(b => [...buildingOccupy(b), ...landings(b)]);
    const cars = town.vehicles.flatMap(v => vehicleBoxes(v).map(boxBounds));
    const panels = (id: string) => id.endsWith("-fence") || id === "stone-wall";
    for (const lot of town.lots) {
      if (!lot.household) continue;
      const label = region.id + "/" + index + "/" + lot.id;
      const { interest, discovery, fence, shared } = lot.household;
      const props = town.props.filter(p => p.lotId === lot.id);
      const parked = town.vehicles.filter(v => v.lotId === lot.id && v.residential);
      totals.homes++;
      totals.corners += +!!lot.cornerLot;
      totals.shared += +shared;
      totals.rare += +!!discovery;
      totals.fenced += +!!fence;
      totals.props += props.length;
      totals.cars += parked.length;
      totals.pairs += +(parked.length === 2);
      interests[interest] = (interests[interest] ?? 0) + 1;
      if (props.length > DRESSING.perLotMax || parked.length > 2) failures.push(label + " over budget");
      for (const p of props) {
        const { x, y, w, d, assetId: id } = p;
        const fail = (issue: string) => failures.push(label + "/" + id + " " + issue);
        objects[id] = (objects[id] ?? 0) + 1;
        const hit = (b: {x:number;y:number;w:number;d:number}) => aabbOverlap(x,y,w,d,b.x,b.y,b.w,b.d);
        if (buildings.some(hit)) fail("structure or entrance");
        if (cars.some(hit)) fail("vehicle");
        if (town.props.some(q => q !== p && hit(q))) fail("prop");
        if (!aabbContainedInPoly(p, lot.boundary)) fail("boundary");
        if (aabbOverlapsRoad(town.network,x,y,w,d)) fail("road");
        if (panels(id)) {
          totals.panels++;
          if (lot.household.care !== "rough" && !props.some(q => q !== p && q.assetId === id &&
            aabbOverlap(x-.03,y-.03,w+.06,d+.06,q.x,q.y,q.w,q.d))) fail("lone panel");
        }
        for (let u = 0; u <= 4; u++) for (let v = 0; v <= 4; v++) {
          if (traversalAt(town.surface,x+w*u/4,y+d*v/4) !== "open") fail("terrain");
        }
      }
    }
  }
}
console.log(JSON.stringify({ totals, interests, objects, errors:failures.length, failures: failures.slice(0,40) }, null, 2));
if (failures.length) process.exitCode = 1;
