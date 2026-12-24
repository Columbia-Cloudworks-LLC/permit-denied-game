import type { Renderer } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { daylight, NEUTRAL_SUN, setSunlight } from '../render/lighting';
import { WorldRenderer } from '../render/WorldRenderer';
import { stepWorld } from '../sim/worldSim';
import { applyCellDamage } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { createTown } from '../world/town';
import { SIM_DT } from './constants';
import { prepareImpacts } from './galenaImpact';

afterEach(() => vi.restoreAllMocks());

function rendererStub() {
  const canvasText = { getTexture: vi.fn(() => ({ source: {} })), returnTexture: vi.fn() };
  const texture = { initSource: vi.fn() };
  const device = { gl: {}, context: { webGLVersion: 2 }, canvasText, texture } as unknown as Renderer;
  return { device, canvasText, texture };
}

// A new game's first hit uses IDs and RNG streams reset at town creation.
function firstHit() {
  const town = createTown({ seed: 837 });
  const fx = new ParticlePool();
  const driver = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const house = town.buildings[0]!;
  for (const c of house.cells) if (!c.floor) applyCellDamage(house, c, 1000, 0, 1, fx, []);
  for (let i = 0; i < 90; i++) stepWorld(town, driver, fx, SIM_DT);
  return {
    building: house.id,
    rubble: town.rubble.map(r => [r.id, r.x, r.y, r.heading, r.vx, r.vy, r.omega]),
    particles: fx.items.filter(p => p.alive).map(p => [p.x, p.y, p.z, p.life]),
  };
}

it('prepares active collapses without changing the next seeded run', () => {
  const before = firstHit();
  expect(before.rubble.length).toBeGreaterThan(0);
  const { device, canvasText, texture } = rendererStub();
  let rubble = 0;
  const draw = vi.spyOn(WorldRenderer.prototype, 'draw').mockImplementation(function (this: WorldRenderer, town) {
    expect(town.traffic?.stats.seeded).toBeGreaterThan(0);
    expect(town.water).toBeDefined();
    expect(town.hazards).toBeDefined();
    expect(this.showNhood).toBe(true);
    expect(this.debug.terrain).toBe(false);
    rubble = Math.max(rubble, town.rubble.length);
  });
  prepareImpacts(device);
  expect(draw).toHaveBeenCalled();
  expect(rubble).toBeGreaterThan(0);
  expect(canvasText.getTexture).toHaveBeenCalledOnce();
  expect(texture.initSource).toHaveBeenCalledWith(canvasText.getTexture.mock.results[0]!.value.source);
  expect(canvasText.returnTexture).toHaveBeenCalledWith(canvasText.getTexture.mock.results[0]!.value);
  expect(firstHit()).toEqual(before);
});

it('releases the temporary scene and restores lighting after a failed draw', () => {
  const previous = daylight();
  let scratch: WorldRenderer | undefined;
  vi.spyOn(WorldRenderer.prototype, 'draw').mockImplementation(function (this: WorldRenderer) {
    scratch = this;
    setSunlight({ ...NEUTRAL_SUN, key: 'temporary' });
    throw new Error('draw failed');
  });
  expect(() => prepareImpacts(rendererStub().device)).toThrow('draw failed');
  expect(scratch?.root.destroyed).toBe(true);
  expect(scratch?.hudOverlay.destroyed).toBe(true);
  expect(daylight()).toBe(previous);
});

it('skips devices without the WebGL 2 overview path', () => {
  const draw = vi.spyOn(WorldRenderer.prototype, 'draw');
  prepareImpacts({} as Renderer);
  prepareImpacts({ gl: {}, context: { webGLVersion: 1 } } as unknown as Renderer);
  expect(draw).not.toHaveBeenCalled();
});
