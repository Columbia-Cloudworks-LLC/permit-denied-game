/** Node-only timing of traffic decisions and vehicle physics, using the real
 * county and lane network. Run with vite-node so the game's Vite assets load.
 * Deliberately excludes rendering, structural simulation and authority waves.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { ParticlePool } from "../../src/fx/particles";
import { authorityProfile } from "../../src/game/authority";
import { SIM_DT } from "../../src/game/constants";
import { createAuthority } from "../../src/sim/authority";
import type { WorldEvent } from "../../src/structure/types";
import { createDozer, stepDozer } from "../../src/vehicle/dozer";
import { createVehicle } from "../../src/vehicle/runtime";
import { createTraffic, trafficConfigFor, settleTraffic, stepTraffic } from "../../src/vehicle/traffic";
import { stepVehicleWorld, vehicleStats } from "../../src/vehicle/world";
import { biomeById } from "../../src/world/biomes";
import { climateById } from "../../src/world/climate";
import { countyAt, countyEnvironment } from "../../src/world/counties";
import { placementForRules } from "../../src/game/overworld";
import { regionById } from "../../src/world/regions";
import { createTown } from "../../src/world/town";

const warm = 150, steps = 900, regionId = "US-MN", county = 6;

function run(mult: number, parked: number) {
  const region = regionById(regionId)!;
  const env = countyEnvironment(region, county);
  const { level, seed } = countyAt(regionId, county)!;
  const town = createTown({
    seed, district: "d30", campaign: level, biome: biomeById(env.biomeId), climate: climateById(env.climateId),
    regional: placementForRules({ regionId: region.id, countyIndex: county }), season: "summer", weather: "clear",
  });
  const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const particles = new ParticlePool();
  const config = trafficConfigFor(town);
  config.civilians = Math.round(config.civilians * mult);
  town.traffic = createTraffic(town, config);
  if (!town.traffic) throw Error("No traffic exits");
  town.authority = createAuthority(town, authorityProfile(level.index, { metro: !!town.cityDecor && level.id === "city-downtown", challenge: false }));
  // Synthetic contact stress, deliberately allowed to intersect roads and lots.
  for (let p = 0; p < parked; p++) {
    town.vehicles.push(createVehicle("car", town.minX + 8 + (p % 21) * 4, town.minY + 8 + Math.floor(p / 21) * 3, 0, 0,
      { paint: 0x885533, project: false, snow: false }));
  }
  const trace = createHash("sha256"), stat: number[] = [], ids = new Set<number>();
  let aiTime = 0, physicsTime = 0, events = 0, cash = 0, contacts = 0;
  let civ = 0, moving = 0, speedSum = 0, stalled = 0, checks = 0;
  for (let i = 0; i < steps + warm; i++) {
    stepDozer(d, { throttle: i % 600 < 240 ? 1 : -1, steer: 0, blade: true }, SIM_DT);
    const start = performance.now();
    stepTraffic(town, d, SIM_DT);
    const physics = performance.now();
    const batch: WorldEvent[] = [];
    const paid = stepVehicleWorld(town, d, particles, batch, SIM_DT);
    const finish = performance.now();
    settleTraffic(town, d, batch, SIM_DT);
    const elapsed = performance.now() - start;
    cash += paid;
    events += batch.length;
    contacts += vehicleStats.contacts;
    if (i >= warm) {
      aiTime += physics - start;
      physicsTime += finish - physics;
      stat.push(elapsed);
      if (i % 30 === 0) {
        checks++;
        for (const v of town.vehicles) {
          if (v.traffic?.role !== "civilian" || v.status !== "operational") continue;
          civ++;
          ids.add(v.id);
          const speed = Math.hypot(v.vx, v.vy);
          if (speed > .5) moving++;
          if (v.traffic.stuckT > 5) stalled++;
          speedSum += speed;
        }
      }
    }
    if (i % 60 === 0 || i === steps + warm - 1) {
      trace.update(JSON.stringify([d, cash, contacts, events, town.vehicles.map(v =>
        [v.id, v.x, v.y, v.vx, v.vy, v.heading, v.revision, v.compact, v.status, v.traffic?.mode, v.traffic?.pathIndex, v.traffic?.exitLane]),
        town.buildings.map(b => b.visualRevision), town.props.filter(p => p.broken).map(p => p.id), town.rubble.length]));
    }
  }
  const sorted = [...stat].sort((a, b) => a - b);
  return {
    regionId, county, seed, mult, parked, warm, n: steps, config, hash: trace.digest("hex"),
    ai: aiTime / steps, physics: physicsTime / steps, mean: stat.reduce((a, b) => a + b, 0) / steps,
    median: sorted[Math.floor(steps / 2)], p95: sorted[Math.floor(.95 * steps)], p99: sorted[Math.floor(.99 * steps)],
    civ: civ / checks, moving: moving / checks, speed: civ ? speedSum / civ : null, stalled: stalled / checks,
    unique: ids.size, total: town.vehicles.length, events, cash, contacts, props: town.props.length,
    broken: town.props.filter(p => p.broken).length, odo: d.odo, stat,
  };
}

const result = [1, 1.5, 2, 3, 4].map(mult => run(mult, 0));
result.push(run(1, 350));
const json = JSON.stringify(result);
if (process.env.OUT) writeFileSync(process.env.OUT, json);
else console.log(json);
