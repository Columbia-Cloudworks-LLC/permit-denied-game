import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { createBuildingFromArchetype as build } from '../structure/building';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { applyAssetHit, destroyProp } from '../sim/assets';
import { spill, WATER_LIMIT } from '../sim/deluge';
import { stepWorld } from '../sim/worldSim';
import { spawnAsset } from './catalog';
import { planConfluence } from './confluence';
import { createRelief } from './elevation';
import { emptyGrassGrid, SURFACE_ID } from './terrain';
import { createTown } from './town';
import { supplies } from './waterAssets';

function yard(seed = 47) {
  const t = createTown({ seed, populate: (v) => v });
  t.network.grade = undefined;
  const fx = new ParticlePool(),
    d = createDozer(2, 2, 0);
  const flow = (n: number) => {
    for (let i = 0; i < n; i++) t.water?.step(t, d, fx, SIM_DT);
  };
  return { t, fx, d, flow };
}
function mill() {
  const { t } = yard();
  t.surface = emptyGrassGrid(0, 0, 120, 120);
  t.maxX = t.maxY = 120;
  t.buildings.push(
    build('grain-elevator', 'Grain', 37, 31),
    build('steel-warehouse', 'Store', 8, 82),
    build('gable-barn', 'Barn', 83, 12),
    build('hardware-store', 'Hardware', 87, 94),
  );
  return t;
}

describe('Confluence siting', () => {
  it('fits complete, separated properties in a full dressing allowance without changing buildings, roads or authored props', () => {
    const run = () => {
      const t = mill();
      const fixed = spawnAsset('trash-can', 4, 3);
      fixed.townFixture = 'skip';
      t.props.push(...Array.from({ length: 12 }, (_, i) => spawnAsset('trash-can', i + 7, 3)), fixed);
      t.sceneryLimit = t.props.length;
      const buildings = t.buildings.map((b) => [b.id, b.x, b.y, b.w, b.d]);
      const streets = t.network.segments.slice();
      planConfluence(t);
      const sites = t.confluence!;
      expect(sites.some((a) => a.role === 'storage')).toBe(true);
      expect(sites.some((a) => a.role === 'fire')).toBe(true);
      expect(t.props).toContain(fixed);
      expect(t.props).toHaveLength(13);
      expect(t.buildings.map((b) => [b.id, b.x, b.y, b.w, b.d])).toEqual(buildings);
      expect(t.network.segments).toEqual(streets);
      for (const a of sites) {
        for (const b of sites) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20);
        for (const id of a.ids) expect(t.props.filter((p) => p.id === id)).toHaveLength(1);
      }
      const before = t.props.slice();
      planConfluence(t);
      expect(t.props).toEqual(before);
      expect(t.water).toBeUndefined();
      expect(t.loose).toBeUndefined();
      return sites.map((a) => [
        a.tier,
        a.role,
        a.x,
        a.y,
        ...a.ids.map((id) => t.props.find((p) => p.id === id)?.assetId),
      ]);
    };
    expect(run()).toEqual(run());
  });
  it('rejects submerged sites and leaves a reserved budget intact', () => {
    const t = mill();
    t.surface.surface.fill(SURFACE_ID.water);
    planConfluence(t);
    expect(t.props).toHaveLength(0);
    const limited = mill();
    limited.sceneryLimit = 0;
    planConfluence(limited);
    expect(limited.props).toHaveLength(0);
  });
  it('prefers a supply above the breach and avoids an uphill drain', () => {
    const t = mill();
    t.network.grade = createRelief(0, 0, 120, 120, (x) => x * 0.085);
    planConfluence(t);
    const site = t.confluence!.find((q) => q.role === 'storage')!;
    expect(site.dx).toBe(1);
    expect(t.props.find((p) => p.id === site.ids[0])!.elev).toBeCloseTo(site.x * 0.085, 3);
  });
  it('drives a real cut through a generated property, passing cargo into the flood without a scripted hit', () => {
    const t = mill();
    planConfluence(t);
    const s = t.confluence!.find((q) => q.role === 'storage')!;
    const source = t.props.find((p) => p.id === s.ids[0])!;
    const fx = new ParticlePool(),
      d = createDozer(s.x + 5 * s.dx, s.y + 5 * s.dy, Math.atan2(-s.dy, -s.dx));
    let peak = 0,
      wet = 0;
    for (let i = 0; i < 285; i++) {
      stepDozer(d, { throttle: i < 123 ? 1 : i < 182 ? -1 : 0, steer: 0, blade: true }, SIM_DT);
      stepWorld(t, d, fx, SIM_DT);
      peak = Math.max(peak, t.loose?.cargo.length ?? 0);
      wet = Math.max(wet, t.water?.cells.size ?? 0);
    }
    expect(source.broken).toBe(true);
    expect(peak).toBeGreaterThan(40);
    expect(wet).toBeGreaterThan(0);
    expect(wet).toBeLessThan(WATER_LIMIT);
  }, 30000);
});

describe('finite supplies', () => {
  it.each([...supplies])('allows the blade to break %s and empties it once', (id, supply) => {
    const { t, fx, flow } = yard();
    const p = spawnAsset(id, 12, 14);
    t.props.push(p);
    applyAssetHit(p, 100, 1, 0, t);
    expect(p.hp).toBe(0);
    for (let i = 0; i < 2; i++) destroyProp(t, p, fx, [], 10, 14);
    const w = t.water!;
    expect(w.sources).toHaveLength(1);
    flow(18);
    if (id === 'farm-standpipe') {
      expect(w.injected).toBe(0);
      expect(w.fork().sources[0]?.standpipe).toBe(p.variant);
    } else expect(w.injected).toBeGreaterThan(0);
    flow(155);
    expect(w.injected).toBeCloseTo(supply.volume, 6);
  });
  it('skips dry blocks between distant floods without changing either shoreline', () => {
    function inundate(both: boolean) {
      const { t, flow } = yard();
      t.surface = emptyGrassGrid(0, 0, 120, 120);
      t.maxX = t.maxY = 120;
      const dry = build('hardware-store', 'Dry', 51, 51);
      Object.defineProperty(dry, 'cells', {
        get() {
          throw Error('Scanned a dry block between independent floods');
        },
      });
      t.buildings.push(dry, build('hardware-store', 'Near', 14, 11), build('hardware-store', 'Far', 97, 96));
      spill(t, 'tank', 11, 13, 0.8, 1, 0);
      if (both) spill(t, 'tank', 94, 98, 0.8, 1, 0);
      flow(90);
      const cells = [...t.water!.cells.values()];
      expect(cells.some((c) => c.x > 75 && c.h > 0)).toBe(both);
      return cells.filter((c) => c.x < 35).map(({ x, y, h, u, v }) => [x, y, h, u, v]);
    }
    const near = inundate(false);
    expect(near.length).toBeGreaterThan(10);
    expect(inundate(true)).toEqual(near);
  });
  it('holds back the third simultaneous tower until the first fronts finish without losing any water', () => {
    const { t, flow } = yard();
    for (let i = 0; i < 5; i++) spill(t, 'tower', 7 + 4 * i, 15, 1, 0, 1, 1);
    const w = t.water!;
    for (let i = 0; i < 130; i++) {
      flow(1);
      expect(w.sources.filter((s) => s.age >= 0 && s.age < s.duration).length).toBeLessThanOrEqual(2);
    }
    expect(w.injected).toBeCloseTo(5 * Math.PI, 6);
    expect(w.cells.size).toBeLessThanOrEqual(WATER_LIMIT);
  });
  it('releases a roof tank from its falling support at the nearest eave exactly once', () => {
    const { t, fx, d } = yard();
    const b = build('hardware-store', 'Supply', 10, 9);
    const f = {
      id: 88,
      kind: 'rtu' as const,
      floor: 0,
      gx: 1,
      gy: 0,
      axis: 'x' as const,
      span: 2 as const,
      state: 'falling' as const,
      heavy: true,
      fallFloor: 0,
      fallT: 0,
      fallen: 0,
      mass: 5,
      seed: 71,
      value: 9,
      cistern: true,
    };
    b.rooftop = [f];
    b.structureDirty = true;
    t.buildings.push(b);
    for (let i = 0; i < 70; i++) stepWorld(t, d, fx, SIM_DT);
    expect(f.state).toBe('gone');
    expect(t.water!.sources).toHaveLength(1);
    expect(t.water!.sources[0]!.y).toBeLessThan(b.y);
    expect(t.water!.injected).toBeCloseTo(Math.PI * 0.66 * 0.66 * 0.76, 6);
  });
});
