import { expect, it } from 'vitest';
import { SIM_DT } from '../game/constants';
import { Encore } from '../fx/encore';
import { ParticlePool } from '../fx/particles';
import { Ignition } from '../render/ignition';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { prairie } from '../world/bulkSites';
import '../world/landmarkPack';
import { createTown } from '../world/town';
import { addDebrisBody } from './debris';
import { armFuse, hazardsOf, lightGroundFire } from './fuse';
import { douse, igniteCell, stepHazards } from './hazards';
import { burstAt, charAt, fireContact, kindle } from './ignition';
import { LooseField, looseKey, rupture } from './loose';

function rig() {
  const t = createTown({ populate: (v) => v });
  t.weather = { ...t.weather, kind: 'clear', condition: 'clear' };
  const d = createDozer(1, 1, 0),
    fx = new ParticlePool(),
    h = hazardsOf(t);
  const run = (n: number) => {
    for (let i = 0; i < n; i++) stepHazards(t, d, fx, [], SIM_DT);
  };
  return { t, d, fx, h, run };
}

it('vents along the impact, leaves a fading scorch and does not create more unbounded particles', () => {
  const { t, h, run } = rig();
  armFuse(t, 8, 9, 'propane', 0.8, 0.6, false).t = 0;
  run(1);
  expect(h.burn.fronts[0]).toMatchObject({ dx: 0.8, dy: 0.6, kind: 'propane' });
  expect(h.pools[0]!.age).toBeCloseTo(SIM_DT);
  for (let i = 0; i < 204; i++) {
    burstAt(h, 'steam', i, 9, 0, 1);
    charAt(h, i, 9, 0, 1);
    kindle(h, 'hay', i * 3, 2, 0, 1, 2);
  }
  expect(h.burn.hot).toHaveLength(48);
  expect(h.burn.scars).toHaveLength(128);
  expect(h.burn.fronts).toHaveLength(32);
  run(225);
  expect(h.burn.fronts).toHaveLength(0);
  expect(h.burn.hot).toHaveLength(0);
  expect(h.burn.scars.length).toBeGreaterThan(0);
  run(8900);
  expect(h.burn.scars).toHaveLength(0);
});

it('distinguishes dry meal, resin, wet silage and inert aggregate in a single fuel pool', () => {
  const { t, h } = rig();
  const field = (t.loose = new LooseField());
  field.add(t, 9, 10, 0.4, 'flour');
  field.add(t, 10, 10, 0.5, 'resin');
  field.add(t, 11, 10, 0.25, 'cornSilage');
  field.add(t, 12, 10, 0.38, 'gravel');
  field.add(t, 10, 10, 0.17, 'sand');
  const before = field.surface(10, 10);
  lightGroundFire(t, 10, 10, 2.4);
  for (let i = 0; i < 4; i++) fireContact(t, h, h.pools[0]!, 0);
  expect(h.burn.fronts.map((p) => p.kind)).toEqual(['flour']);
  expect(new Set(h.burn.hot.map((p) => p.fuel))).toEqual(new Set(['meal', 'resin', 'wet']));
  expect(field.cells.get(looseKey(10, 10))?.fused).toBe(true);
  expect(field.surface(10, 10)).toEqual(before);
  expect(field.cells.get(looseKey(12, 10))?.charred).toBeFalsy();
});

it('keeps rain from flashing fines and follows burning wood pushed through a lot until quenched', () => {
  const { t, h, fx, run } = rig();
  const field = (t.loose = new LooseField());
  field.add(t, 8, 8, 0.22, 'flour');
  const wood = addDebrisBody(t, { x: 8, y: 8, w: 0.6, d: 0.8, material: 'wood', layer: 'remnant' });
  lightGroundFire(t, 8, 8, 1.4);
  fireContact(t, h, h.pools[0]!, 0.8);
  expect(h.burn.fronts).toHaveLength(0);
  wood.x = 12;
  run(2);
  expect(h.burn.hot.find((p) => p.body === wood.id)?.x).toBe(12);
  douse(t, 12, 8, 1, fx);
  run(2);
  expect(h.burn.hot.some((p) => p.body === wood.id)).toBe(false);
  expect(h.burn.fronts.at(-1)?.kind).toBe('steam');
  expect(h.pools).toHaveLength(1);
});

it('only liquid fires can follow a falling surface and the trail shares the original life', () => {
  const { t, h } = rig();
  const field = (t.loose = new LooseField());
  field.add(t, 10, 10, 1.3, 'gravel');
  lightGroundFire(t, 10, 10, 1.3);
  const p = h.pools[0]!;
  p.kind = 'cage';
  fireContact(t, h, p, 0);
  expect(p.path).toBeUndefined();
  p.kind = 'pump';
  fireContact(t, h, p, 0);
  const end = p.path![0]!;
  expect(field.surface(end.x, end.y)).toBeLessThan(field.surface(p.x, p.y));
  expect(h.pools).toHaveLength(1);
});

it('keeps two outlets, the active bank and combustion independent across the cut to the outro', () => {
  const { t, h, d, fx } = rig();
  const b = createBuildingFromArchetype(prairie, 'Farm', 3, 5);
  t.buildings.push(b);
  const bin = b.silos![0]!;
  const field = (t.loose = new LooseField());
  rupture(t, b, bin, 0, 1, false, 0.46);
  rupture(t, b, bin, 1, 0, false, 0.39);
  field.add(t, 9, 18, 0.25, 'wheat');
  field.add(t, 9, 18, 0.25, 'canola');
  const barn = createBuildingFromArchetype('gable-barn', 'Barn', 13, 14);
  t.buildings.push(barn);
  barn.wallFrame = () => 0;
  igniteCell(
    t,
    barn,
    barn.cells.find((c) => c.material === 'wood')!,
    7,
  );
  kindle(h, 'hay', 26, 11, 0, 1, 6);
  burstAt(h, 'arc', 4, 5, 0, 1);
  const initial = bin.stock!.remaining;
  const show = new Encore('Engine Cooked', t, d, { zoom: 1, camX: 0, camY: 0 }, fx, false);
  const w = show.world!,
    clone = w.view.loose!;
  expect(clone).not.toBe(field);
  expect(clone.cells.get(looseKey(9, 18))!.mix).not.toBe(field.cells.get(looseKey(9, 18))!.mix);
  const copy = w.sim.buildings.find((x) => x.id === b.id)!.silos![0]!;
  expect(clone.sources).toHaveLength(2);
  for (const jet of clone.sources) expect(jet.outlet!.stock).toBe(copy.stock);
  expect(w.view.hazards!.fires[0]!.building).not.toBe(barn);
  for (let i = 0; i < 90; i++) w.step(SIM_DT);
  expect(copy.stock!.remaining).toBeLessThan(initial);
  expect(bin.stock!.remaining).toBe(initial);
  expect(field.cells.size).toBe(1);
  expect(w.view.hazards!.burn.time).toBeGreaterThan(1);
  expect(h.burn.time).toBe(0);
  expect(h.burn.hot[0]!.age).toBe(0);
  expect(t.marks.length).toBe(0);
});

it('keeps draw calls read-only and clears stale effects when paused or zoomed away', () => {
  const { t, d, h } = rig();
  const art = new Ignition(false);
  lightGroundFire(t, 5, 5, 1.6);
  h.pools[0]!.age = 0.45;
  burstAt(h, 'pump', 5, 5, 0.14, 3.1);
  const before = JSON.stringify(h);
  const render = (left: number, enabled = true) => art.draw(t, d, undefined, 1, left, -230, 1200, 680, enabled);
  render(-600);
  expect(art.active).toBe(true);
  render(4500);
  expect(art.active).toBe(false);
  render(-600, false);
  expect(art.active).toBe(false);
  expect(JSON.stringify(h)).toBe(before);
  art.root.destroy({ children: true });
  art.ground.destroy();
});

// World coordinates many blocks from the origin expose a camera that applies
// a close-up to its position but drops the corresponding scale.
it.each(['Aftermath', 'Final Notice', 'Wrong Address'] as const)(
  'keeps the %s impact inside the frame on a remote lot',
  (name) => {
    const { t, d, fx } = rig();
    const b = createBuildingFromArchetype('gable-barn', 'Barn', 249, 82);
    t.buildings.push(b);
    d.x = 257;
    d.y = 96;
    const camera = { zoom: 1.7, camX: 5700, camY: 6400 };
    const show = new Encore(name, t, d, camera, fx, false);
    const event = show.bursts[0]!;
    show.age = event.at + 0.1;
    for (const [width, height] of [
      [1600, 900],
      [480, 360],
    ] as const) {
      show.frame(camera, width, height);
      expect(Math.abs(event.x * camera.zoom - camera.camX)).toBeLessThan(width * 0.4);
      expect(Math.abs(event.y * camera.zoom - camera.camY)).toBeLessThan(height * 0.42);
      const first = { ...camera };
      show.frame(camera, width, height);
      expect(camera).toEqual(first);
    }
  },
);

it('flashes only the airborne crop cloud within a live ignition source', () => {
  const { t, h } = rig();
  const field = (t.loose = new LooseField());
  const cloud = { x: 8, y: 8, z: 1, kind: 'wheat' as const, age: 0.11, wind: 1 };
  field.add(t, 8, 8, 0.27, 'wheat');
  lightGroundFire(t, 8, 8, 1.8);
  const pool = h.pools[0]!;
  fireContact(t, h, pool, 0);
  expect(h.burn.fronts).toHaveLength(0);
  field.clouds.push(cloud);
  fireContact(t, h, pool, 0.7);
  expect(h.burn.fronts).toHaveLength(0);
  fireContact(t, h, pool, 0);
  fireContact(t, h, pool, 0);
  expect(h.burn.fronts.map((p) => p.kind)).toEqual(['flour']);
  expect(field.surface(8, 8)).toBeCloseTo(0.27);
});

it('keeps controlled demolition dry and reduced motion quiet', () => {
  const { t, d, fx } = rig();
  t.buildings.push(createBuildingFromArchetype('gable-barn', 'Barn', 5, 4));
  const camera = { camX: 0, camY: 0, zoom: 1 };
  const normal = new Encore('Controlled Demolition', t, d, camera, fx, false);
  const cut = normal.bursts[0]!;
  expect(cut.kind).toBe('dust');
  normal.world!.strike(cut, normal.show);
  normal.world!.step(SIM_DT);
  expect(normal.world!.sim.hazards!.pools).toHaveLength(0);
  expect(normal.world!.sim.hazards!.fuses).toHaveLength(0);
  const reduced = new Encore('Engine Cooked', t, d, camera, fx, true);
  reduced.frame(camera, 420, 360);
  expect(camera).toEqual({ camX: 0, camY: 0, zoom: 1 });
  expect(reduced.world).toBeUndefined();
});
