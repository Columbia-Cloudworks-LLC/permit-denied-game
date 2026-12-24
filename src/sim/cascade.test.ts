import { describe, it, expect } from 'vitest';
import { cellCenter, cellPresent, type Building } from '../structure/types';
import { createBuildingFromArchetype as build } from '../structure/building';
import { createTown } from '../world/town';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { stepWorld } from './worldSim';
import { tankPose } from '../structure/elevatedTank';
import { ParticlePool } from '../fx/particles';
import { EncoreWorld } from '../fx/encoreWorld';
import { windHeading } from '../fx/seasonWeather';
import { SIM_DT } from '../game/constants';
import { spawnAsset } from '../world/catalog';
import { createRelief } from '../world/elevation';
import { spill } from './deluge';
import { clearCascade, surfaceKey } from './saturation';
import { LooseField, looseKey, AREA, component } from './loose';
import { stepHazards, igniteCell } from './hazards';
import { kindle, fireContact } from './ignition';
import { hazardsOf, lightGroundFire } from './fuse';
import { emitDozerCues } from './dozerCues';
import type { LooseKind } from './stores';

function scene() {
  const t = createTown({ populate: (v) => v });
  t.network.grade = undefined;
  t.weather = { ...t.weather, kind: 'clear', condition: 'clear' };
  const h = hazardsOf(t),
    d = createDozer(2, 2, 0),
    fx = new ParticlePool(),
    f = (t.loose = new LooseField());
  function run(n: number) {
    for (let i = 0; i < n; i++) {
      stepHazards(t, d, fx, [], SIM_DT);
      f.step(t, d, SIM_DT);
      t.water?.step(t, d, fx, SIM_DT);
    }
  }
  return { t, h, d, f, fx, run };
}
function stock(f: LooseField, k: LooseKind, limit = -Infinity) {
  let n = 0;
  for (const c of f.cells.values()) if (c.x > limit) n += component(c, k);
  for (const p of f.cargo) if (p.kind === k && p.x > limit) n += p.h;
  return n * AREA;
}
describe('CASCADE transport', () => {
  it('continues an airborne tower through impact and washout in the outro', () => {
    const { t, d, fx, f } = scene();
    const tower = build('elevated-water-tower', 'Water', 12, 10);
    t.buildings.push(tower);
    Object.assign(d, { x: 12.575, y: 21.42, heading: -Math.PI / 2 });
    for (let i = 0; i < 420 && tower.elevatedTank!.progress < 0.75; i++) {
      stepDozer(d, { throttle: i < 34 ? 0 : i < 209 ? 1 : i < 321 ? -1 : 0, steer: 0, blade: i < 209 }, SIM_DT);
      stepWorld(t, d, fx, SIM_DT);
    }
    const tank = tower.elevatedTank!;
    expect(tank.phase).toBe('falling');
    const progress = tank.progress;
    const impact = tankPose(tower);
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) f.add(t, impact.x + 0.5 * i, impact.y + 0.5 * j, 0.13, 'barley');
    const barley = stock(f, 'barley');
    const show = new EncoreWorld(t, d, [], new ParticlePool());
    let peak = 0;
    for (let i = 0; i < 150; i++) {
      show.step(SIM_DT);
      peak = Math.max(peak, show.view.loose!.cargo.length);
    }
    expect(show.view.buildings[0].elevatedTank!.phase).toBe('gone');
    expect(show.view.water!.injected).toBeGreaterThan(1);
    expect(peak).toBeGreaterThan(0);
    expect(stock(show.view.loose!, 'barley')).toBeCloseTo(barley, 7);
    expect(tank.progress).toBe(progress);
    expect(t.water).toBeUndefined();
  });
  it('clears the reset bay during a flood without wiping an adjacent spill or fire', () => {
    const { t, f, h, run } = scene();
    const house = build('cottage', 'House', 6, 8);
    t.buildings.push(house);
    const c = timber(house)[0];
    igniteCell(t, house, c, 9);
    for (let i = 0; i < 6; i++) f.add(t, 18, 16 + i * 0.5, 0.22, 'wheat');
    spill(t, 'tower', 17.2, 17, 2, 1, 0, 1.8);
    run(16);
    expect(f.cargo.length).toBeGreaterThan(0);
    expect(c.burning).toBe(true);
    expect(f.add(t, 31, 11, 0.25, 'canola')).toBe(true);
    kindle(h, 'wood', 31, 9, 0.11, 0.65, 5);
    const near = surfaceKey(8, 10),
      far = surfaceKey(31, 11);
    t.firebreaks = new Set([near, far]);
    clearCascade(t, { x: 0, y: 0, w: 30, d: 30 });
    run(18);
    expect(t.water).toBeUndefined();
    expect(c.burning).toBe(false);
    expect(h.fires).toHaveLength(0);
    expect(h.burn.hot.some((a) => a.x === 31)).toBe(true);
    expect(t.firebreaks).toEqual(new Set([far]));
    expect(stock(f, 'wheat')).toBe(0);
    expect(stock(f, 'canola')).toBeCloseTo(0.0625);
  });
  it('keeps a ledger per constituent through pickup, settling, and the cut to the outro', () => {
    const { t, d, f, fx, run } = scene();
    t.network.grade = createRelief(0, 0, 36, 36, (x) => 4 - 0.14 * x);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 7; j++) {
        for (const k of ['grain', 'woodChip', 'flour'] as const)
          f.add(t, 14 + i * 0.5, 14 + j * 0.5, 0.12, k, k === 'grain');
      }
    spill(t, 'tower', 13.8, 15.5, 2.15, 1, 0, 2.1);
    run(24);
    expect(f.cargo.length).toBeGreaterThan(0);
    const check = (field: LooseField) => {
      for (const k of ['grain', 'woodChip', 'flour'] as const) expect(stock(field, k)).toBeCloseTo(1.05, 8);
      const credit = [...field.cells.values(), ...field.cargo].reduce((a, c) => a + (c.credit ?? 0), 0);
      expect(credit * AREA).toBeCloseTo(1.05, 8);
      expect(field.lost + field.displaced).toBe(0);
    };
    check(f);
    const show = new EncoreWorld(t, d, [], fx);
    const copy = show.view.loose!,
      snapshot = structuredClone(f.cargo);
    expect(copy.cargo[0]).not.toBe(f.cargo[0]);
    for (let i = 0; i < 45; i++) show.step(SIM_DT);
    expect(f.cargo).toEqual(snapshot);
    check(copy);
    // Chips can ride the residual downslope flow longer than the initial surge.
    run(364);
    check(f);
    for (let i = 0; i < 12 && f.cargo.length; i++) run(60);
    check(f);
    expect(f.cargo).toHaveLength(0);
    expect(stock(f, 'woodChip', 17)).toBeGreaterThan(stock(f, 'flour', 17) + 0.05);
    expect(stock(f, 'grain', 17)).toBeGreaterThan(0.01);
    expect([...f.cells.values()].some((c) => c.soak)).toBe(true);
  });
  it('holds the wash at a wall and leaves fused material in place', () => {
    const { t, f, run } = scene();
    t.buildings.push(build('steel-warehouse', 'Store', 16, 12));
    f.add(t, 15, 14, 0.12, 'wheat');
    f.add(t, 14, 14, 0.13, 'blueResin');
    const fixed = f.cells.get(looseKey(14, 14))!;
    f.scorch(fixed, true);
    spill(t, 'tower', 13.5, 14.25, 1.9, 1, 0, 2);
    run(90);
    expect(fixed.h).toBeCloseTo(0.13);
    expect(stock(f, 'wheat')).toBeCloseTo(0.03);
    for (const p of [...f.cells.values(), ...f.cargo])
      expect(p.x >= 16 && p.x < 16.75 && p.y >= 12 && p.y < 16).toBe(false);
  });
  it('loads the blade more in soaked meal, suppresses dust and lets it dry', () => {
    function measure(wet: boolean) {
      const { t, f, d } = scene();
      d.x = 10;
      d.y = 10;
      d.vx = 3;
      d.bladeDown = true;
      for (const y of [9.5, 10, 10.5]) f.add(t, 11.5, y, 0.42, 'flour');
      if (wet) {
        spill(t, 'pool', 11.5, 10, 1, 0, 0, 0.8);
        t.water!.step(t, d, new ParticlePool(), 0.1);
        t.water = undefined;
      }
      f.step(t, d, SIM_DT);
      const vx = d.vx;
      if (wet) {
        expect(f.clouds).toHaveLength(0);
        expect([...f.cells.values()].some((c) => c.soak)).toBe(true);
        d.vx = 0;
        for (let i = 0; i < 1900; i++) f.step(t, d, SIM_DT);
        expect([...f.cells.values()].some((c) => c.soak)).toBe(false);
      }
      return vx;
    }
    expect(measure(true)).toBeLessThan(measure(false));
  });
  it('will not reflash wet flour or ignite a wall behind the receding flood', () => {
    const { t, h, f, run } = scene();
    const b = build('cottage', 'House', 14, 13);
    t.buildings.push(b);
    const c = b.cells.find((c) => c.exterior.west && c.material === 'wood' && !c.floor)!;
    const q = cellCenter(b, c);
    f.add(t, 13, q.y, 0.15, 'flour');
    spill(t, 'pool', 13.2, q.y, 1.2, 0, 0, 0.44);
    run(18);
    lightGroundFire(t, 13, q.y, 0.68, 8);
    fireContact(t, h, h.pools[0], 0);
    expect(h.burn.fronts.some((f) => f.kind === 'flour')).toBe(false);
    expect(igniteCell(t, b, c, 9)).toBe(false);
    run(120);
    expect(c.burning).toBeFalsy();
  });
});
function timber(b: Building) {
  return b.cells.filter((c) => c.material === 'wood' && c.floor === 0 && cellPresent(c));
}
function neighbors(gap = 0.4) {
  const lot = scene(),
    { t } = lot;
  const a = build('cottage', 'A', 4, 10);
  const b = build('cottage', 'B', 4 + a.w * a.cellSize + gap, 10);
  t.buildings.push(a, b);
  for (const c of timber(a)) if (c.exterior.east) igniteCell(t, a, c, 11);
  return { ...lot, a, b };
}
describe('CASCADE propagation', () => {
  it('keeps the exposure on an unselected neighbour across an outro cut', () => {
    const { t, d, run, b } = neighbors();
    run(152);
    expect(timber(b).some((c) => c.burning)).toBe(false);
    const show = new EncoreWorld(t, d, [], new ParticlePool());
    for (let i = 0; i < 43; i++) show.step(SIM_DT);
    expect(timber(show.view.buildings[1]).some((c) => c.burning)).toBe(true);
    expect(timber(b).some((c) => c.burning)).toBe(false);
  });
  it('requires a sustained exposed pair and the same deadline across an alley', () => {
    const { run, h, b } = neighbors();
    run(170);
    expect(timber(b).some((c) => c.burning)).toBe(false);
    run(30);
    const leap = h.fires.find((f) => f.building === b);
    expect(leap?.cell.exterior.west).toBe(true);
    expect(leap!.t).toBeLessThan(8.1);
    run(507);
    expect(h.fires).toHaveLength(0);
  });
  it('stops at the radiant limit, and loses accumulated heat if the source is removed', () => {
    const far = neighbors(1.51);
    far.run(290);
    expect(timber(far.b).some((c) => c.burning)).toBe(false);
    const near = neighbors(1.48);
    near.run(153);
    expect(near.h.burn.spread!.heat.size).toBeGreaterThan(0);
    for (const f of near.h.fires) f.t = 0.04;
    near.run(80);
    expect(near.h.burn.spread!.heat.size).toBe(0);
    expect(timber(near.b).some((c) => c.burning)).toBe(false);
  });
  it('ignites in sustained contact, not when a hot remnant passes by', () => {
    const { t, h, run } = scene(),
      b = build('cottage', 'Test', 12, 12);
    t.buildings.push(b);
    const c = timber(b)[0],
      p = cellCenter(b, c);
    const ember = kindle(h, 'wood', p.x, p.y, 0.1, 0.62, 8)!;
    run(42);
    ember.x -= 6;
    run(42);
    expect(c.burning).toBeFalsy();
    ember.x = p.x;
    run(60);
    expect(c.burning).toBe(true);
  });
  it('defers radiant ignition during light rain', () => {
    const { t, run, b } = neighbors();
    t.weather.kind = 'rain';
    run(230);
    expect(timber(b).some((c) => c.burning)).toBe(false);
  });
  function wind() {
    const lot = scene(),
      { t } = lot;
    for (let seed = 1; seed < 2000; seed++)
      if (Math.cos(windHeading(seed)) > 0.995) {
        t.seed = seed;
        break;
      }
    const barn = build('gable-barn', 'Barn', 3, 4);
    barn.loft = undefined;
    t.buildings.push(barn);
    const east = timber(barn).filter((c) => c.exterior.east);
    const middle = east[Math.floor(east.length / 2)];
    for (const c of east) igniteCell(t, barn, c, 13);
    const { x, y } = cellCenter(barn, middle);
    function bale(dx: number, dy: number) {
      const p = spawnAsset('hay-bale-round', x + dx, y + dy);
      p.x += barn.cellSize * 0.5 - p.w * 0.5;
      p.y -= p.d * 0.5;
      t.props.push(p);
      return p;
    }
    return { ...lot, near: bale(4, 0), far: bale(7, 0), side: bale(1, 11) };
  }
  it('sends a visible firebrand downwind and checks the landing before ignition', () => {
    const { h, run, near, far, side } = wind();
    run(174);
    expect(h.burn.spread?.embers).toHaveLength(0);
    run(27);
    expect(h.burn.spread?.embers.length).toBeGreaterThan(0);
    expect(near.scorched).toBeFalsy();
    run(123);
    expect(near.scorched).toBe(true);
    expect(far.scorched).toBeFalsy();
    expect(side.scorched).toBeFalsy();
  });
  it.each(['downpour', 'flurries'] as const)('prevents spotting in %s', (sky) => {
    const { t, h, run, near } = wind();
    t.weather.kind = sky;
    run(326);
    expect(h.burn.spread?.embers).toHaveLength(0);
    expect(near.scorched).toBeFalsy();
  });
  it('propagates along straw and stops at a blade cut or pavement', () => {
    const { t, h, d, fx, run } = scene();
    t.season = 'autumn';
    t.ground.push(
      { x: 0, y: 0, w: 32, d: 32, z: 0, heading: 0, seed: 2, cover: 'lot' },
      { x: 3, y: 10, w: 18, d: 1.48, z: 1, heading: 0, seed: 3, cover: 'field-stubble' },
    );
    d.x = 10;
    d.y = 8;
    d.heading = Math.PI / 2;
    d.vy = 3;
    d.bladeDown = true;
    for (let i = 0; i < 75; i++) {
      d.y += 0.05;
      d.odo += 0.05;
      emitDozerCues(t, d, fx, [], SIM_DT);
    }
    expect(t.firebreaks?.has(10 + 10 * 65536)).toBe(true);
    lightGroundFire(t, 6, 10, 0.58, 12);
    run(460);
    const spent = h.burn.spread!.spent;
    expect(spent.has(8 + 10 * 65536)).toBe(true);
    expect(spent.has(11 + 10 * 65536)).toBe(false);
    expect(spent.has(6 + 9 * 65536)).toBe(false);
  });
});
