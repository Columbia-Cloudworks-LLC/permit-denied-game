import type { Renderer, WebGLRenderer } from 'pixi.js';
import { SIM_DT } from '../game/constants';
import { vehicleDefinition } from '../vehicle/definitions';
import { stepVehicle } from '../vehicle/runtime';
import { obstacles, stepCivilian, trafficStats } from '../vehicle/traffic';
import type { Dozer } from '../vehicle/dozer';
import { contactPlane, heightAt } from '../world/elevation';
import type { Town } from '../world/town';
import { daylight, setSunlight, sunlightFor, type Daylight } from './lighting';
import { onGround } from './groundProjection';
import { drawVehicleAssembly, vehiclePaint } from './modularVehicle';
import { vehicleShade } from './objectShade';
import { OverviewMesh } from './overviewMesh';

// Pre-tessellate the first moving road poses while the town loads. Only
// vehicle draw data crosses the boundary. Live steering, contacts, lane
// reservations and the actual game clock always run from tick zero.
export function prepareRoadArt(town: Town, driver: Dozer, preset: Daylight, device: Renderer) {
  if (!device || !('gl' in device) || device.context?.webGLVersion !== 2) return;
  if (!town.traffic || !town.vehicles.length) return;
  try {
    buildRoadArt(town, driver, preset, device);
  } catch (error) {
    // Normal live painting remains available if preparation is interrupted.
    console.warn('Starting town without prepared traffic art', error);
  }
}

function buildRoadArt(town: Town, driver: Dozer, preset: Daylight, device: WebGLRenderer) {
  if (!town.traffic) return;
  const field = town.network.grade;
  const previous = daylight();
  const body = new OverviewMesh(), shade = new OverviewMesh(true);
  try {
    setSunlight(sunlightFor(town.climate, town.weather, town.look, town.home?.daylight ?? preset));
    // Only consult routes already assigned. Never spawn, reprice a lane,
    // notify observers or touch a live queue, agent, control or RNG.
    const state = { ...town.traffic, stats: trafficStats(), cuts: new Map(town.traffic.cuts),
      queues: new Map(), junctions: new Map(), onWait: undefined };
    const vehicles = town.vehicles.map(v => ({ ...v, compact: { ...v.compact },
      traffic: v.traffic && { ...v.traffic, path: v.traffic.path.slice() },
      parts: v.parts.map(p => ({ ...p })) }));
    const scene = { ...town, traffic: state, vehicles };
    // Braced units also settle onto suspension at the first tick. A resting
    // control is enough to predict that pose, without running police AI.
    const moving = vehicles.map((v, i) => ({ v, source: town.vehicles[i]! })).filter(({ v }) =>
      v.traffic && (v.traffic.role === 'civilian' ? v.traffic.path.length : v.traffic.mode === 'hold' && v.traffic.braced) &&
      !v.revision && !v.layer && !v.deckId && v.dropSpeed === undefined &&
      !vehicleDefinition(v.definitionId).parts.some(p => p.role === 'trailer'));
    // Cover the first steering and suspension changes while the live
    // renderer is still setting up its moving buffers. Keep this short:
    // diverging traffic controls already fall back to the normal painter.
    for (let frame = 0; frame < 6 && moving.length; frame++) {
      state.time += SIM_DT;
      state.tick++;
      const view = obstacles(scene, driver, state);
      const speed = vehicles.reduce((n, v) => Math.max(n, Math.hypot(v.vx, v.vy)), 0);
      const steps = Math.min(8, Math.max(1, Math.ceil(speed * SIM_DT / .12)));
      for (const { v } of moving) {
        const agent = v.traffic!;
        if (agent.role === 'civilian') stepCivilian(scene, state, v, agent, view, SIM_DT);
        else v.control = { speed: 0, steer: 0, accel: 0 };
      }
      for (const { v, source } of moving) {
        for (let j = 0; j < steps; j++) {
          if (field) v.grade = contactPlane(field, v.x, v.y, v.heading);
          stepVehicle(v, SIM_DT / steps);
          if (field) v.elev = heightAt(field, v.x, v.y);
        }
        const { model, version, offsetX, offsetY } = vehiclePaint(v, 1, driver);
        if (model === v) continue;
        body.prepareCar(device, source, version, offsetX, offsetY, false,
          g => drawVehicleAssembly(g, model, [undefined], true), model);
        if (field) onGround(field, () => {
          const key = [version, v.x, v.y, v.elev, v.heading, v.steer, v.pitch, v.roll].join(':');
          shade.prepareCar(device, source, key, 0, 0, true, g => vehicleShade(g, v, false));
          shade.prepareCar(device, source, key, 0, 0, false, g => vehicleShade(g, v, true));
        });
      }
    }
  } finally {
    setSunlight(previous);
    body.destroy();
    shade.destroy();
  }
}
