import { serializeTownFeature, type DebugHost, type BinderInspectSnapshot } from "./bridge";
import type { WorldRenderer } from "../render/WorldRenderer";
import type { createDozer } from "../vehicle/dozer";
import type { Town } from "../world/town";
import { pickTerrain, terrainNormal } from "../world/elevation";
import { screenToWorld } from "../world/iso";
import { roadSurfaceAt } from "../world/roads";
import { surfaceAt } from "../world/terrain";

export type SceneInspection = Pick<DebugHost, "townSnapshot" | "terrainAtScreen" | "trafficSnapshot" |
  "inspect" | "yardInspect" | "authoritySnapshot" | "dozerSnapshot" | "cameraSnapshot" | "setDozerPose" |
  "runVehiclePerfHarness" | "lastPlaythrough" | "replayPlaythrough" | "playthroughControl" | "playthroughStatus">;

// The bridge survives resets. Read live objects at inspection time.
export function sceneInspection(
  town: () => Town, renderer: WorldRenderer, dozer: () => ReturnType<typeof createDozer>,
  followRoad: () => boolean,
  session: () => Pick<BinderInspectSnapshot, "mode" | "seed" | "request" | "destinationId" | "binder" | "elapsed" | "job">,
  { app, particles, playthrough, pause, control, edited }: {
    app: import('pixi.js').Application;
    particles: import('../fx/particles').ParticlePool;
    playthrough: import('../game/playthroughRun').PlaythroughRun;
    pause(): void;
    control(command: 'replay' | Parameters<DebugHost['playthroughControl']>[0]): void;
    edited(): void;
  },
): SceneInspection {
  return {
    lastPlaythrough: () => playthrough.last,
    replayPlaythrough: (input) => {
      if (input !== undefined) playthrough.load(input);
      else if (!playthrough.last) throw new Error("No playthrough recorded or loaded yet.");
      control("replay");
    },
    playthroughStatus: () => playthrough.status(),
    playthroughControl: control,
    async runVehiclePerfHarness() {
      const { runVehiclePerfHarness } = await import('./vehiclePerfHarness');
      pause();
      return runVehiclePerfHarness(town(), dozer(), particles, renderer, app);
    },
    setDozerPose: (pose) => {
      edited();
      const d = dozer();
      if (pose.x !== undefined) d.x = pose.x;
      if (pose.y !== undefined) d.y = pose.y;
      if (pose.heading !== undefined) d.heading = pose.heading;
      if (pose.bladeDown !== undefined) d.bladeDown = pose.bladeDown;
      if (pose.vx !== undefined) d.vx = pose.vx;
      if (pose.motionStartX !== undefined) d.motionStartX = pose.motionStartX;
      if (pose.motionStartY !== undefined) d.motionStartY = pose.motionStartY;
    },
    inspect: () => {
      const t = town(), d = dozer(), bay = t.yard?.bays[0];
      return {
        ...session(),
        debug: { ...renderer.debug },
        dozer: { x: d.x, y: d.y },
        spawn: { x: t.spawnX, y: t.spawnY },
        bays: t.yard?.bays.length ?? 0,
        vehicles: t.vehicles.length,
        following: !!t.roadCar && t.vehicles.includes(t.roadCar),
        status: bay?.vehicle?.status,
        damage: bay?.vehicle?.parts.reduce((sum, part) => sum + part.damage, 0) ?? 0,
        rubble: t.rubble.length,
        yardIssues: t.yard?.issues.length ?? 0,
      };
    },
    yardInspect: () => {
      const yard = town().yard, bays = yard?.bays ?? [];
      return {
        followRoadCamera: followRoad(),
        loads: yard?.loads?.length ?? 0,
        autonomousCount: bays.filter((bay) => bay.vehicle?.autonomous).length,
        vehicles: bays.flatMap((bay) => bay.vehicle ? [{
          definitionId: bay.vehicle.definitionId,
          autonomous: bay.vehicle.autonomous,
          status: bay.vehicle.status,
          damaged: bay.vehicle.parts.some((part) => part.damage > 0),
        }] : []),
      };
    },
    townSnapshot: () => snapshot(town()),
    dozerSnapshot: () => ({
      x: dozer().x,
      y: dozer().y,
      heading: dozer().heading,
      bladeDown: dozer().bladeDown,
      vx: dozer().vx,
      motionStartX: dozer().motionStartX,
      motionStartY: dozer().motionStartY,
    }),
    cameraSnapshot: () => ({ x: renderer.camX, y: renderer.camY, zoom: renderer.zoom }),
    terrainAtScreen: (x, y) => {
      const t = town();
      const p = renderer.root.toLocal({ x, y });
      const f = t.network.grade;
      const deck = t.network.interchange?.pick(p.x, p.y);
      if (deck) return { ...deck, surface: t.surface && surfaceAt(t.surface, deck.x, deck.y) };
      const hit = f ? pickTerrain(f, p.x, p.y) : { ...screenToWorld(p.x, p.y), z: 0 };
      if (!hit) return;
      const road = roadSurfaceAt(t.network, hit.x, hit.y, 0);
      const surface = t.surface;
      return { ...hit, surface: surface && surfaceAt(surface, hit.x, hit.y), road: road.segmentId,
        normal: f ? terrainNormal(f, hit.x, hit.y) : { x: 0, y: 0, z: 1, slope: 0 } };
    },
    authoritySnapshot: () => {
      const a = town().authority;
      return a ? {
        tier: a.profile.tier, hq: a.hq ? { id: a.hq.archetypeId, x: a.hq.x, y: a.hq.y } : null, hqProgress: a.hqProgress, level: a.level,
        waves: a.waves, waveT: a.waveT, roadblocksLeft: a.roadblocksLeft, spotterUp: a.spotterUp, relief: a.relief, reliefT: a.reliefT,
        lines: a.lines.map(line => ({ target: line.target.archetypeId, bearing: line.bearing, slots: line.slots.length, held: line.slots.filter(slot => slot.unit).length })),
      } : null;
    },
    trafficSnapshot: () => ({
      exits: town().traffic?.exits.map(e => ({ x: e.x, y: e.y })) ?? [],
      vehicles: town().vehicles.filter(v => v.traffic).map(v => ({
        id: v.id, definitionId: v.definitionId, role: v.traffic!.role, mode: v.traffic!.mode, status: v.status,
        x: v.x, y: v.y, heading: v.heading, speed: Math.hypot(v.vx, v.vy), hits: v.hits ?? 0,
      })),
    }),
  };
}

function snapshot(town: Town) {
  return {
    groundCondition: town.groundCondition,
    biomeId: town.biome.id,
    climateId: town.climate.id,
    season: town.season,
    look: town.look,
    frozen: town.frozen,
    weather: town.weather.kind,
    hazard: town.weather.hazard,
    spawn: { x: town.spawnX, y: town.spawnY },
    home: town.home,
    lots: town.lots.map((lot) => ({
      id: lot.id,
      identity: lot.identity,
      x: lot.x,
      y: lot.y,
      w: lot.w,
      d: lot.d,
    })),
    features: town.features.map(serializeTownFeature),
    ground: town.ground.map((patch) => ({
      cover: patch.cover,
      x: patch.x,
      y: patch.y,
      w: patch.w,
      d: patch.d,
    })),
    props: town.props.map((prop) => ({
      assetId: prop.assetId,
      x: prop.x,
      y: prop.y,
      w: prop.w,
      d: prop.d,
      broken: !!prop.broken,
    })),
    rubble: town.rubble.length,
    yardIssues: town.yard?.issues.length ?? 0,
    bays: town.yard?.bays.length ?? 0,
    vehicles: town.vehicles.map((vehicle) => ({
      autonomous: vehicle.autonomous,
      status: vehicle.status,
      damage: vehicle.parts.reduce((sum, part) => sum + part.damage, 0),
    })),
    following: !!town.roadCar && town.vehicles.includes(town.roadCar),
  };
}
