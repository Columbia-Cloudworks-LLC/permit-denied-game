import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { stepWorld } from '../sim/worldSim';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { studies } from './terrainStudies';
import { createTown } from './town';

// The development study and actual county have different seeds, towers,
// traffic, props, grading, and campaign levels. Exercise the dispatched map.
it('still climbs from the Hollywood studio block to the mast in the authored county', () => {
  const region = regionById('US-CA')!, county = countyAt(region.id, 6)!;
  const e = countyEnvironment(region, 6);
  const town = createTown({
    district: 'd30', seed: county.seed, campaign: county.level,
    biome: biomeById(e.biomeId), climate: climateById(e.climateId), regional: regionalPlacement(region, 6),
  });
  const fx = new ParticlePool(), d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const mast = town.props.find(p => p.ridgePanel === 'mast')!;
  const summitHeight = mast.elev;
  const approach = [[77, 88], [78.5, 79], [80, 70.4], [75, 61.6]];
  const route = [...approach, ...studies.hollywood.trail!];
  let next = 0;
  for (let i = 0; i < 30 / SIM_DT && next < route.length; i++) {
    const [x, y] = route[next];
    const paved = next < approach.length;
    if (Math.hypot(x - d.x, y - d.y) < (paved ? 3.4 : next < 6 ? 1.9 : 1.28)) {
      next++;
      continue;
    }
    const diff = Math.atan2(y - d.y, x - d.x) - d.heading;
    const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
    const steer = Math.max(-1, Math.min(1, turn * 2.45));
    const throttle = (paved ? .77 : .86) * Math.max(.17, 1 - Math.abs(turn) * .57);
    stepDozer(d, { throttle, steer, blade: !paved }, SIM_DT);
    stepWorld(town, d, fx, SIM_DT);
  }
  expect(next).toBe(route.length);
  expect(summitHeight).toBeGreaterThan(20);
  expect(Math.abs(d.elev! - summitHeight)).toBeLessThan(1.5);
}, 30000);
