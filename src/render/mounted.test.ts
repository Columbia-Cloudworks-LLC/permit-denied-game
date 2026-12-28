import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { authorityProfile } from '../game/authority';
import { SIM_DT } from '../game/constants';
import { createAuthority } from '../sim/authority';
import { CAST_TIME, MountedPatrol, THROW_TIME } from '../sim/mounted';
import { SpatialHash } from '../sim/spatial';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles } from '../vehicle/traffic';
import { createTown } from '../world/town';
import { submitMounted } from './mounted';

it('keeps the rope overhead until the throw and removes the span when the tether breaks', () => {
  const town = createTown({ seed: 19, populate: (t) => t });
  town.regionId = 'CA-AB';
  town.authority = createAuthority(town, authorityProfile(1));
  const traffic = (town.traffic = createTraffic(town, { civilians: 0, city: false }, true)!);
  const d = createDozer(5, 16, 0);
  const patrol = MountedPatrol.forTown(town)!;
  patrol.step(town, d, new SpatialHash(2.4), obstacles(town, d, traffic), SIM_DT);
  const rider = patrol.riders[0]!;
  // The dozer is far enough from the horse to distinguish a coil from a line.
  const width = (cast: number, tether = 0) => {
    rider.cast = cast;
    rider.tether = tether;
    const g = new Graphics();
    submitMounted(
      patrol,
      d,
      () => true,
      (cmd) => {
        if (cmd.key === 'mounted:0') cmd.run(g);
      },
    );
    const span = g.getLocalBounds().width;
    g.destroy();
    return span;
  };
  expect(width(0)).toBeLessThan(64);
  expect(width(CAST_TIME)).toBeLessThan(64);
  const halfway = width(THROW_TIME / 2);
  expect(halfway).toBeGreaterThan(100);
  expect(width(0, 1)).toBeGreaterThan(halfway + 100);
  expect(width(0)).toBeLessThan(64);
});
