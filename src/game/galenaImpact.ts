import { Text, type Renderer } from 'pixi.js';
import { ParticlePool } from '../fx/particles';
import { daylight, setSunlight } from '../render/lighting';
import { WorldRenderer } from '../render/WorldRenderer';
import { PileField } from '../sim/pile';
import { stepWorld } from '../sim/worldSim';
import { applyCellDamage, createBuildingFromArchetype } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { createRelief } from '../world/elevation';
import { createTown } from '../world/town';
import { SIM_DT } from './constants';

// Startup only. createTown resets shared IDs and the debris RNG. Boot must
// therefore create the playable town *after* this one, even on failure.
export function prepareGalenaImpacts(device: Renderer): void {
  if (!('gl' in device) || device.context.webGLVersion !== 2) return;
  const previousSun = daylight();
  const town = createTown({
    seed: 1234,
    populate(t) {
      // Exercise timber, masonry, multi-storey slabs and civic detailing.
      t.buildings.push(
        createBuildingFromArchetype('ranch', 'House', 3.5, 4),
        createBuildingFromArchetype('copper-queen-hotel', 'Hotel', 16, 4.5),
        createBuildingFromArchetype('branch-library', 'Library', 4, 17),
      );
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
    stepWorld(town, driver, fx, SIM_DT);
    for (const b of town.buildings) {
      for (const c of b.cells) if (!c.floor) applyCellDamage(b, c, 1000, .6, .8, fx, []);
    }
    // Sample a half second of contacts and moving panels. Only this disposable
    // scene needs intermittent mesh builds. Gameplay keeps its usual cadence.
    for (let i = 0; i < 30; i++) {
      stepWorld(town, driver, fx, SIM_DT);
      if (i % 3 === 0) renderer.draw(town, driver, fx, [], SIM_DT);
    }
    // The first payout otherwise has to measure the font and rasterize
    // outlined, shadowed text on the same frame as the first collapse.
    renderer.cashPopups.credit(150, 4, 4, 2);
    renderer.cashPopups.draw(SIM_DT, renderer.zoom);
    const label = renderer.cashPopups.root.children[0];
    if (label instanceof Text) {
      const texture = device.canvasText.getTexture({ text: label.text, style: label.style });
      device.canvasText.returnTexture(texture);
    }
  } finally {
    setSunlight(previousSun);
    renderer.invalidate(device.limits?.maxBatchableTextures);
    renderer.root.destroy({ children: true });
    renderer.hudOverlay.destroy({ children: true });
  }
}
