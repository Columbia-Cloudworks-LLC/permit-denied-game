import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { spawnAsset } from '../world/catalog';
import { createTown } from '../world/town';
import { contactIndex, prepareWorld, stepWorld } from './worldSim';
import { authorityProfile } from '../game/authority';
import { createAuthority } from './authority';

it('acknowledges dispatch props in the prepared index and updates it for later arrivals', () => {
  const town = createTown({ populate: v => v });
  const fx = new ParticlePool(), d = createDozer(5, 12, 0);
  const authority = town.authority = createAuthority(town, authorityProfile(3, { challenge: true }));
  const before = spawnAsset('fire-hydrant', 16, 15);
  town.props.push(before);
  authority.propsAdded = true;
  prepareWorld(town);
  expect(authority.propsAdded).toBe(false);
  expect(stepWorld(town, d, fx, SIM_DT).metrics.collisionRebuilds).toBe(0);
  const after = spawnAsset('fire-hydrant', 21, 13);
  town.props.push(after);
  authority.propsAdded = true;
  expect(stepWorld(town, d, fx, SIM_DT).metrics.collisionRebuilds).toBe(1);
  expect(authority.propsAdded).toBe(false);
  const { solids } = contactIndex(town);
  expect(solids.filter(s => s.prop === before || s.prop === after).map(s => s.x)).toEqual([before.x,after.x]);
});

function drive(prepare: boolean) {
  const t = createTown({ populate: (v) => v });
  const fx = new ParticlePool(),
    d = createDozer(5, 12, 0);
  const hydrant = spawnAsset('fire-hydrant', 9, 11.9);
  const lot = createBuildingFromArchetype('ranch', 'Lot', 21, 11);
  t.props.push(hydrant);
  t.buildings.push(lot);
  if (prepare) {
    prepareWorld(t);
    prepareWorld(t);
    expect(t.water).toBeUndefined();
    expect(t.rubble).toHaveLength(0);
    expect(hydrant.broken).toBe(false);
  }
  const trace = [];
  for (let i = 0; i < 130; i++) {
    stepDozer(d, { throttle: i < 75 ? 1 : -1, steer: 0, blade: true }, SIM_DT);
    const result = stepWorld(t, d, fx, SIM_DT);
    if (!i) expect(result.metrics.collisionRebuilds).toBe(prepare ? 0 : 1);
    trace.push([
      d.x,
      d.y,
      d.elev,
      d.vx,
      d.vy,
      hydrant.hp,
      result.cash,
      result.events.map((e) => e.kind),
      t.water?.injected,
    ]);
  }
  expect(hydrant.broken).toBe(true);
  expect(t.water!.cells.size).toBeGreaterThan(0);
  return { trace, liquid: [...t.water!.cells] };
}

it('prepares collision lookups without consuming a tick or changing the first impact', () => {
  expect(drive(true)).toEqual(drive(false));
});

it('replaces a prepared site and follows a moved prop before the first drive', () => {
  const t = createTown({ populate: (v) => v });
  const prop = spawnAsset('fire-hydrant', 6, 5);
  const old = createBuildingFromArchetype('ranch', 'Old', 10, 10);
  t.buildings.push(old);
  t.props.push(prop);
  prepareWorld(t);
  const fresh = createBuildingFromArchetype('ranch', 'New', 18, 17);
  t.buildings[0] = fresh;
  prop.x = 15;
  const { solids } = contactIndex(t);
  expect(solids.some((s) => s.building === old)).toBe(false);
  expect(solids.some((s) => s.building === fresh)).toBe(true);
  expect(solids.find((s) => s.prop === prop)?.x).toBe(15);
});
