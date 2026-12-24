import { Text, type Renderer } from 'pixi.js';
import { ParticlePool } from '../fx/particles';
import { daylight, setSunlight } from '../render/lighting';
import { WorldRenderer } from '../render/WorldRenderer';
import { PileField } from '../sim/pile';
import { stepWorld } from '../sim/worldSim';
import { applyCellDamage, createBuildingFromArchetype } from '../structure/building';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { createRelief } from '../world/elevation';
import { createTown } from '../world/town';
import { createTraffic } from '../vehicle/traffic';
import { linePoints, pt, RoadBuilder } from '../world/roads';
import { LooseField } from '../sim/loose';
import { spill } from '../sim/deluge';
import { armFuse } from '../sim/fuse';
import { SIM_DT } from './constants';

// Startup only. createTown resets shared IDs and the debris RNG. Boot must
// therefore create the playable town *after* this one, even on failure.
export function prepareImpacts(device: Renderer, landmarks = false): void {
  if (!('gl' in device) || device.context.webGLVersion !== 2) return;
  const start = performance.now();
  const previousSun = daylight();
  const town = createTown({
    seed: 1234,
    populate(t) {
      // Exercise timber, masonry, multi-storey slabs and civic detailing.
      t.buildings.push(
        createBuildingFromArchetype('ranch', 'House', 3.5, 4),
        createBuildingFromArchetype(landmarks ? 'copper-queen-hotel' : 'rivertown', 'Hotel', 16, 4.5),
        createBuildingFromArchetype('branch-library', 'Library', 4, 17),
      );
      // Give the disposable lot through traffic and a real junction. Compile
      // steering, suspension, terrain shadows and moving-car paint together.
      const roads = new RoadBuilder();
      const cross = roads.node(14, 15);
      for (const edge of [roads.node(0, 15), roads.node(32, 15), roads.node(14, 0), roads.node(14, 32)]) {
        edge.gateway = true;
        roads.segment(cross, edge, linePoints(pt(cross), pt(edge)), { width: 3.8 });
      }
      t.network = roads.finish();
      t.pile = new PileField(0, 0, 32, 32);
      t.terrain = t.network.grade = createRelief(0, 0, 32, 32, () => 2.25);
      for (const b of t.buildings) b.elev = 2.25;
      t.batchOverview = true;
      return t;
    },
  });
  const renderer = new WorldRenderer();
  const fx = new ParticlePool();
  const driver = createDozer(26, 26, 0);
  try {
    // Prepare the overview meshes without a second landscape atlas, stage
    // render or framebuffer. Nothing from this scene appears in the game.
    renderer.device = device;
    renderer.showNhood = true;
    renderer.debug.terrain = false;
    renderer.zoom = .1;
    renderer.layout(384, 256, 0, 0);
    town.traffic = createTraffic(town, { civilians: 10, city: true });
    town.loose = new LooseField();
    town.loose.add(town, 25, 21, 1.6, 'wheat');
    spill(town, 'hydrant', 24, 21, .35, 1, 0);
    armFuse(town, 22, 24, 'propane', 0, 1, false).t = .16;
    stepWorld(town, driver, fx, SIM_DT);
    // Exercise the transition from a stationary, intact street to moving
    // cutaways and traffic before the collapse replaces those draw paths.
    const approach = { ...driver, x: 16, y: 14, elev: 2.25 };
    for (let i = 0; i < 4; i++) {
      renderer.draw(town, approach, fx, [], i ? SIM_DT : 0);
      approach.x += .12;
    }
    for (const b of town.buildings) {
      for (const c of b.cells) if (!c.floor) applyCellDamage(b, c, 1000, .6, .8, fx, []);
    }
    // Sample a half second of contacts and moving panels. Only this disposable
    // scene needs intermittent mesh builds. Gameplay keeps its usual cadence.
    for (let i = 0; i < 30; i++) {
      stepDozer(driver, { throttle: 1, steer: 0, blade: true }, SIM_DT);
      stepWorld(town, driver, fx, SIM_DT);
      if (i % 3 === 0) renderer.draw(town, driver, fx, [], SIM_DT);
    }
    // The first payout otherwise has to measure the font and rasterize
    // outlined, shadowed text on the same frame as the first collapse.
    renderer.cashPopups.credit(50, 4, 4, 2);
    renderer.cashPopups.draw(SIM_DT, renderer.zoom);
    const label = renderer.cashPopups.root.children[0];
    if (label instanceof Text) {
      const texture = device.canvasText.getTexture({ text: label.text, style: label.style });
      // Allocate the small text page in the GL texture pool here, too.
      // The stage never receives this label or a synthetic credit.
      try { device.texture.initSource(texture.source); }
      finally { device.canvasText.returnTexture(texture); }
    }
  } finally {
    setSunlight(previousSun);
    renderer.invalidate(device.limits?.maxBatchableTextures);
    renderer.root.destroy({ children: true });
    renderer.hudOverlay.destroy({ children: true });
  }
  performance.measure("Town impact preparation", { start });
}
