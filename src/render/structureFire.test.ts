import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { Encore } from '../fx/encore';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { addDebrisBody } from '../sim/debris';
import { hazardsOf } from '../sim/fuse';
import { douse, igniteCell, stepHazards } from '../sim/hazards';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { createTown } from '../world/town';
import { worldToScreen } from '../world/iso';
import { Plume } from './blast';
import { barnSash } from './farms/barn';
import { buildingFire, rollSmoke } from './structureFire';

type Source = Parameters<Parameters<typeof buildingFire>[4]>;

function barn() {
  const t = createTown({ populate: (v) => v });
  t.weather = { ...t.weather, kind: 'clear', condition: 'clear' };
  const b = createBuildingFromArchetype('gable-barn', 'Barn', 7, 8);
  t.buildings.push(b);
  const h = hazardsOf(t),
    d = createDozer(1, 1, 0),
    fx = new ParticlePool();
  const step = (n: number) => {
    for (let i = 0; i < n; i++) stepHazards(t, d, fx, [], SIM_DT);
  };
  const draw = (reduced = false) => {
    const out: Source[] = [];
    const g = new Graphics();
    buildingFire(
      t,
      h,
      g,
      () => true,
      (...s) => {
        if (s[4] > 0) out.push(s);
      },
      -0.12,
      reduced,
    );
    g.destroy();
    return out;
  };
  return { t, b, h, d, fx, draw, step };
}

it('projects jets through the authored side windows and leaves solid bays closed', () => {
  const { t, b, h, draw } = barn();
  const grid = b.grid[0]!;
  for (const y of [1, 2]) igniteCell(t, b, grid[7]![y]!, 14);
  for (const f of h.fires) f.age = 0.35;
  expect(draw().some((s) => s[3] === Plume.Window)).toBe(false);
  for (const f of h.fires) f.age = 4.9;
  h.burn.time = 4.9;
  const full = draw();
  const jets = full.filter((s) => s[3] === Plume.Window);
  expect(jets).toHaveLength(1);
  const sill = worldToScreen(b.x + b.w * b.cellSize + 0.1, b.y + 1.5 * b.cellSize, b.elev + barnSash.sill);
  expect(jets[0]![0]).toEqual(sill);
  expect(jets[0]![7]).toBe(1);
  expect(full.some((s) => s[3] === Plume.Roll && s[0].y < sill.y - 84)).toBe(true);
  expect(full.some((s) => s[3] === Plume.Crest)).toBe(true);
  expect(draw(true).length).toBeLessThan(full.length);
  expect(draw()).toEqual(full);
});

it('holds a detached smoke roll on its trajectory after the wall is lost', () => {
  const smoke = (t: number, since: number) => {
    const out: Source[] = [];
    rollSmoke((...s) => out.push(s), { x: 0, y: 0 }, t, since, 352, 18, 1, 0.07, 1, false, false);
    return out;
  };
  const old = smoke(3, 0);
  const trailing = smoke(3.32, 0.32);
  expect(trailing.length).toBeGreaterThan(0);
  for (const puff of trailing) {
    const first = old.find((s) => s[6] === puff[6])!;
    expect(puff[2] - first[2]).toBeCloseTo(0.32);
    expect(puff[0].y).toBeLessThan(first[0].y);
  }
  expect(smoke(6, 3)).toEqual([]);
});

it('accelerates a connected dry loft fire only while it has support and fuel', () => {
  function run(wet: boolean, loft: boolean) {
    const { t, b, h, step } = barn();
    if (wet) t.weather.kind = 'rain';
    if (!loft) b.loft = [];
    const c = b.grid[0]![7]![4]!;
    igniteCell(t, b, c, 12);
    igniteCell(t, b, b.grid[0]![7]![5]!, 12);
    step(60);
    expect(h.fires.every((f) => f.t <= 11.01)).toBe(true);
    return c.hp;
  }
  expect(run(false, true)).toBeLessThan(run(false, false));
  expect(run(true, true)).toBeCloseTo(run(true, false));
});

it('releases lit hay, follows the moving load and keeps the outro isolated when doused', () => {
  const { t, b, h, d, fx, draw, step } = barn();
  const c = b.grid[0]![7]![3]!;
  igniteCell(t, b, c, 12);
  h.fires[0]!.age = 4;
  c.state = 'gone';
  // A wall can fail during the damage tick. Check both the transition
  // and the first frame of the detached plume (age zero).
  for (let i = 0; i < 2; i++) {
    const released = draw();
    expect(released.some((s) => s[3] === Plume.Roll)).toBe(true);
    expect(released.some((s) => s[3] === Plume.Window)).toBe(false);
    step(1);
  }
  const x = b.x + 6.5 * b.cellSize,
    y = b.y + 3.5 * b.cellSize;
  const bale = addDebrisBody(t, { x, y, material: 'wood', w: 1.1, d: 0.8, layer: 'remnant', skin: 'hay', elev: 2 });
  step(22);
  expect(h.burn.wakes).toHaveLength(1);
  expect(draw().some((s) => s[3] === Plume.Window)).toBe(false);
  expect(draw().some((s) => s[3] === Plume.Roll)).toBe(true);
  bale.x -= 0.91;
  step(1);
  expect(h.burn.hot.find((p) => p.body === bale.id)).toMatchObject({ x: bale.x, fuel: 'hay' });
  const show = new Encore('Aftermath', t, d, { zoom: 1, camX: 0, camY: 0 }, fx, false);
  const copy = show.world!.sim.hazards!.burn;
  expect(copy.wakes).toEqual(h.burn.wakes);
  douse(t, x, y, 5, fx);
  expect(h.burn.wakes).toHaveLength(0);
  expect(h.burn.hot).toHaveLength(0);
  expect(draw()).toHaveLength(0);
  expect(copy.wakes).toHaveLength(1);
  step(240);
  expect(h.fires).toHaveLength(0);
  expect(h.burn.hot).toHaveLength(0);
});
