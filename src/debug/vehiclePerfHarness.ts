import type { Application } from "pixi.js";
import type { ParticlePool } from "../fx/particles";
import type { WorldRenderer } from "../render/WorldRenderer";
import type { createDozer } from "../vehicle/dozer";
import { createVehicle, stepDetached } from "../vehicle/runtime";
import { VEHICLES } from "../vehicle/definitions";
import { stepVehicleWorld, vehicleStats } from "../vehicle/world";
import { testVehicleImpact, yardVehicleRoute } from "../world/testYard";
import type { Town } from "../world/town";
import type { VehiclePerfReport } from "./bridge";

/** Replaces the paused debug town with a reproducible mix of wrecks and moving vehicles. */
export function runVehiclePerfHarness(
  town: Town, dozer: ReturnType<typeof createDozer>, particles: ParticlePool, renderer: WorldRenderer, app: Application,
): VehiclePerfReport {
  town.yard = undefined;
  town.buildings = [];
  town.props = [];
  town.vehicles = [];
  town.roadCar = null;
  town.ground = [];
  town.roads = [];
  town.rubble = [];
  town.maxX = 160;
  town.maxY = 160;
  town.siteRevision++;
  for (let i = 0; i < 132; i++) {
    const vehicle = createVehicle(VEHICLES[i % 12]!.id, 10 + (i % 12) * 10, 10 + Math.floor(i / 12) * 12);
    if (i < 120) {
      for (let n = 0; n < 5; n++) testVehicleImpact(vehicle, "overhead", 40);
      stepDetached(vehicle, 0.02, { remaining: 0 }, () => 0);
      vehicle.sleeping = true;
    } else yardVehicleRoute(vehicle);
    town.vehicles.push(vehicle);
  }
  const sim: number[] = [];
  const render: number[] = [];
  renderer.camX = 0;
  renderer.camY = 400;
  renderer.zoom = 0.4;
  for (let i = 0; i < 180; i++) {
    let start = performance.now();
    stepVehicleWorld(town, dozer, particles, [], 1 / 60);
    if (i > 30) sim.push(performance.now() - start);
    start = performance.now();
    renderer.draw(town, dozer, particles, [], 1 / 60);
    app.render();
    if (i > 30) render.push(performance.now() - start);
  }
  const p95 = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.floor(values.length * 0.95)] ?? 0;
  return {
    vehicles: town.vehicles.length,
    simP95Ms: p95(sim),
    renderSubmitP95Ms: p95(render),
    stats: { ...vehicleStats },
    renderStats: { ...renderer.stats },
  };
}
