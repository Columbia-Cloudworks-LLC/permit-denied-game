import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { ArcadeRun, type JobKind } from "../game/arcade";
import { countyAt, placementForRules, resolveCountyLink } from "../game/overworld";
import { parseSessionFromSearch } from "../game/session";
import { weatherRisk } from "../game/weatherRisk";
import { stepWorld } from "../sim/worldSim";
import { createDozer, stepDozer } from "../vehicle/dozer";
import { biomeById } from "../world/biomes";
import { climateById } from "../world/climate";
import { installExhibit } from "../world/exhibit";
import { roadSurfaceAt } from "../world/roads";
import { createTown } from "../world/town";
import { assess, scanAccess } from "./access";
import cases from "./driving.json";

// Each triple is one recorded throttle, steering and blade input at 60 Hz.
// Reproduce the original drive independently of the diagnostic search.
it.each(cases)(
  "reaches $target from $name spawn",
  (trace) => {
    const rules = parseSessionFromSearch(trace.query);
    resolveCountyLink(rules, trace.query);
    const county = countyAt(rules.regionId!, rules.countyIndex!, rules.destinationId)!;
    const town = createTown({
      seed: rules.seed,
      district: rules.district,
      campaign: county.level,
      regional: placementForRules(rules),
      season: rules.season,
      weather: rules.weather,
      biome: biomeById(rules.biomeId!),
      climate: climateById(rules.climateId!),
    });
    expect(town.seed).toBe(trace.seed);
    const job = trace.job as JobKind;
    installExhibit(town, trace.id, job);
    const run = new ArcadeRun(town, job, trace.id);
    expect(run.job).toBe(job);
    const b = run.targets.find((b) => b.name === trace.target)!;
    const hp = b.cells.map((c) => c.hp);
    const scan = scanAccess(town, trace.blade);
    expect(assess(scan, run.targets, 0, run.approachCount).approach).toBe(true);
    expect(scan.approaches.has(b)).toBe(true);
    const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading),
      fx = new ParticlePool();
    d.bladeWidthMul = trace.blade;
    const risk = weatherRisk(town.season, town.weather.condition, town.climate);
    for (const [throttle, steer, blade] of trace.inputs as [number, number, boolean][]) {
      stepDozer(
        d,
        { throttle, steer, blade, grip: roadSurfaceAt(town.network, d.x, d.y).on ? 1 : 1 - risk.slip },
        1 / 60,
      );
      stepWorld(town, d, fx, 1 / 60);
    }
    expect(b.cells.some((c, i) => c.hp < hp[i])).toBe(true);
  },
  30000,
);
