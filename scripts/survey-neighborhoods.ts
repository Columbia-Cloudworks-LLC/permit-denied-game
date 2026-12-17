// Run with node_modules/.bin/vite-node scripts/survey-neighborhoods.ts
// Exercise real county seeds, including the island's authored plans. No test overrides.
import { DRESSING } from "../src/game/constants";
import { mixSeed } from "../src/game/rng";
import { parallelBoundary, gateClearance } from "../src/world/boundaries";
import { walkRects } from "../src/world/residentialAccess";
import { meshQuadPolygon } from "../src/world/roads";
import { availableTownValue } from "../src/game/campaignValue";
import { RESIDENTIAL_ASSETS } from "../src/world/residentialAssets";
import { centered, overlaps, type Rect } from "../src/world/parcelSpace";
import { aabbOverlap, orientedRect, pointInPoly } from "../src/game/math";
import { boxBounds, vehicleBoxes } from "../src/vehicle/world";
import { biomeById } from "../src/world/biomes";
import { climateById } from "../src/world/climate";
import { countyAt, countyEnvironment } from "../src/world/counties";
import { buildingOccupy } from "../src/world/dressing";
import { landings } from "../src/world/parcelSpace";
import { aabbContainedInPoly } from "../src/world/parcels";
import { placementForRules } from "../src/game/overworld";
import { REGIONS } from "../src/world/regions";
import { aabbOverlapsRoad, pointOnRoad } from "../src/world/roads";
import { traversalAt } from "../src/world/terrain";
import { createTown } from "../src/world/town";

const totals = { towns: 0, homes: 0, props: 0, fenced: 0, panels: 0, rare: 0, cars: 0, pairs: 0, corners: 0, shared: 0 };
const interests: Record<string, number> = {}, objects: Record<string, number> = {};
const failures: string[] = [];
const rejected: string[] = [];
const coverage: Record<string, number> = {};
const add = (key: string, n = 1) => { coverage[key] = (coverage[key] ?? 0) + n; };
// The default reproduces the 126 original counties. EXPAND=1 adds new
// layouts from salted county seeds. Shard by region for repeatable runs.
const expanded = process.env.EXPAND === "1";
const shard = Number(process.env.SHARD ?? 0), shards = Number(process.env.SHARDS ?? 1);
for (const [i, region] of REGIONS.entries()) {
  if (i % shards !== shard || (process.env.REGION && !process.env.REGION.split(",").includes(region.id))) continue;
  const second = [1, 2, 3, 5][i % 4]!;
  const indices = expanded ? [4, second, ...[1, 2, 3, 5, 6].filter(j => j !== second), 4, 5, 4, 3, 4, 5, 4, 4] : [4, second];
  for (const [pass, index] of indices.entries()) {
    const county = countyAt(region.id, index)!;
    const env = countyEnvironment(region, index);
    const seed = pass < 6 ? county.seed : mixSeed(county.seed ^ Math.imul(pass, 0x5f3759df));
    let town: ReturnType<typeof createTown>;
    try {
      town = createTown({ district: "d30", seed, campaign: county.level,
        season: (["spring", "summer", "autumn", "winter"] as const)[(i + index + (pass >= 6 ? pass : 0)) % 4],
        biome: biomeById(env.biomeId), climate: climateById(env.climateId), regional: placementForRules({ regionId: region.id, countyIndex: index }) });
    } catch (err) {
      // Record a pre-composition campaign rejection separately from spatial
      // failures. Do not retry with looser requirements or substitute a seed.
      if (!expanded || !(err instanceof Error) || !err.message.startsWith("Campaign composition failed")) throw err;
      rejected.push([region.id, index, seed, err.message.split(" | ")[0]].join("/"));
      continue;
    }
    totals.towns++;
    // Reused mailboxes, bins and picnic tables can still carry their old salvage.
    // Removing only the extra dressing must leave the potential reward unchanged.
    if (availableTownValue(town) !== availableTownValue({ ...town, props: town.props.filter(p => !p.residential) }))
      failures.push([region.id, index, seed].join("/") + " reward");
    const buildings = town.buildings.flatMap(b => [...buildingOccupy(b), ...landings(b)]);
    const cars = town.vehicles.flatMap(v => vehicleBoxes(v).map(boxBounds));
    const panels = (id: string) => id.endsWith("-fence") || id === "stone-wall";
    const spawns = [centered(town.spawnX, town.spawnY, 3.5, 3.5), centered(town.roadSpawnX, town.roadSpawnY, 3.5, 3.5)];
    const runs: Rect[] = [];
    const hard: Rect[] = [];
    for (const lot of town.lots) {
      if (!lot.household) continue;
      const label = [region.id, index, seed, lot.id].join("/");
      const { interest, discovery, fence, shared } = lot.household;
      const props = town.props.filter(p => p.lotId === lot.id);
      const parked = town.vehicles.filter(v => v.lotId === lot.id && v.residential);
      const { community, maintenance, age, compact } = lot.household;
      const b = town.buildings.find(b => b.lotId === lot.id)!;
      const trees = props.filter(p => p.crown);
      add("community/" + community);
      add("maintenance/" + maintenance);
      add("age/" + age);
      add("trees/" + community, trees.length);
      add("season/" + town.season);
      add("trees", trees.length);
      add("treed", +!!trees.length);
      add("mature", +trees.some(p => ["old", "mature"].includes(p.crown!.stage)));
      add("old", +trees.some(p => p.crown?.stage === "old"));
      add("compact", +compact);
      add("irregular", +(lot.boundary.length !== 4 || lot.boundary.some((p, i, poly) => {
        const q = poly[(i + 1) % poly.length]!;
        return Math.min(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) > .01;
      })));
      add("commercialEdge", +town.buildings.some(q => q.kind === "shop" && overlaps(lot,
        { x: q.x, y: q.y, w: q.w * q.cellSize, d: q.d * q.cellSize }, 6)));
      add("beds", +props.some(p => p.assetId === "foundation-bed"));
      add("compactTreated", +(compact && !!(lot.access?.stoops.length || b.gardenTrim?.flowers ||
        props.some(p => ["foundation-bed", "garden-bench", "planter", "rain-barrel"].includes(p.assetId)))));
      add("doors", b.cells.filter(c => !c.floor && c.doorS).length);
      if (discovery) add("find/" + discovery);
      const bounds = props.filter(p => panels(p.assetId));
      const length = bounds.reduce((n, p) => n + Math.max(p.w, p.d), 0);
      add("length", length);
      const both = bounds.some(p => p.w > p.d) && bounds.some(p => p.w < p.d);
      add("returns", +both);
      add("threeSides", +(new Set(bounds.map(p => p.heading)).size >= 3));
      if (!!bounds.length !== !!fence) failures.push(label + " fence metadata");
      if (bounds.length) {
        const linked = new Set(bounds.slice(0, 1));
        for (const start of linked) for (const p of bounds) if (overlaps(start, p, .03)) linked.add(p);
        if (linked.size !== bounds.length) failures.push(label + " disconnected run");
      }
      const ribbon = town.network.mesh.filter(q => q.drivewayId === lot.drivewayId).map(meshQuadPolygon);
      const onDrive = (p: {x:number;y:number}) => ribbon.some(poly => pointInPoly(p.x, p.y, poly));
      for (const v of parked) {
        const parts = vehicleBoxes(v);
        if (!parts.flatMap(p => orientedRect(p.x, p.y, p.heading, p.w, p.d)).every(onDrive)) failures.push(label + " off drive");
        if (parts.map(boxBounds).some(r => [...buildings, ...spawns, ...town.vehicles.filter(q => q !== v)
          .flatMap(q => vehicleBoxes(q).map(boxBounds))].some(q => overlaps(r, q)))) failures.push(label + " car clearance");
      }
      const a = lot.access;
      if (a) {
        add("material/" + a.material);
        add("stoops", a.stoops.length);
        add("paths", a.paths.length);
        add("aprons", +!!a.apron);
        for (const path of a.paths) {
          const start = path[0]!;
          if (!a.stoops.some(s => overlaps(s, centered(start.x, start.y, .01, .01))) || !onDrive(path.at(-1)!))
            failures.push(label + " disconnected path");
        }
        const ground = [...a.stoops, ...a.paths.flatMap(p => walkRects(p, a.pathWidth)), ...(a.apron ? [a.apron] : [])];
        if (ground.some(r => !aabbContainedInPoly(r, lot.boundary) || [...cars, ...spawns, ...town.props].some(q => overlaps(r, q))))
          failures.push(label + " blocked walk");
        hard.push(...ground);
      }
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
        if (pointOnRoad(town.network, x + w / 2, y + d / 2) || aabbOverlapsRoad(town.network,x,y,w,d)) fail("road");
        if (spawns.some(hit)) fail("spawn");
        if (p.crown && p.crown.girth > Math.min(w, d)) fail("trunk");
        if (RESIDENTIAL_ASSETS.some(def => def.id === id && def.cash)) fail("reward");
        if (p.gate) {
          add("gates");
          const gap = gateClearance(p, p.heading, p.gate);
          if (!aabbContainedInPoly(gap, lot.boundary) ||
              [...buildings, ...cars, ...town.props, ...hard].some(q => overlaps(gap, q))) fail("blocked gate");
        }
        if (panels(id)) {
          if (runs.some(q => parallelBoundary(p, q))) fail("duplicate parallel");
          runs.push(p);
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
console.log(JSON.stringify({ totals, interests, objects, coverage, rejected, errors:failures.length, failures: failures.slice(0,80) }, null, 2));
if (failures.length) process.exitCode = 1;
