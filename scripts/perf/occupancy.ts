/** Run with node_modules/.bin/vite-node scripts/perf/occupancy.ts.
 * Isolate fixed-step crowd costs from the GPU, buildings and normal traffic.
 * The saturated case is a synthetic stress fixture, never a game option. */
import { SIM_DT } from '../../src/game/constants';
import { hashSeed } from '../../src/game/rng';
import { Condition } from '../../src/sim/massCrowd';
import { Pedestrians } from '../../src/sim/pedestrians';
import { PileField } from '../../src/sim/pile';
import { createDozer } from '../../src/vehicle/dozer';
import { createTraffic, obstacles } from '../../src/vehicle/traffic';
import { emptyGrassGrid } from '../../src/world/terrain';
import { createTown } from '../../src/world/town';

function measure(count: number, scenario: 'rally' | 'outbreak' | 'saturated') {
  const town = createTown({ seed: hashSeed('US-DE#5'), populate: (t) => t });
  town.maxX = town.maxY = 96;
  town.spawnX = town.spawnY = 48;
  town.spawnHeading = 0;
  town.pile = new PileField(0, 0, 96, 96);
  town.surface = emptyGrassGrid(0, 0, 96, 96);
  town.season = scenario === 'rally' ? 'summer' : 'autumn';
  town.regionId = 'US-DE';
  const config = { city: true, civilians: 12, maximumOccupancy: true };
  town.traffic = createTraffic(town, config, true);
  const life = new Pedestrians(town, config);
  const traffic = obstacles(town, createDozer(48, 48, 0), town.traffic!);
  const crowd = life.crowd!;
  if (crowd.count < count || (life.encounter?.kind === 'zombie') !== (scenario !== 'rally'))
    throw Error('Invalid stress fixture');
  crowd.count = count;
  if (scenario === 'saturated') {
    crowd.condition.fill(Condition.Undead, 0, count);
    crowd.sign.fill(0);
    crowd.infected = count;
  }
  const times: number[] = [];
  for (let i = -120; i < 900; i++) {
    traffic.dozer.x = 48 + 10 * Math.sin(i * SIM_DT);
    traffic.dozer.vx = 10 * Math.cos(i * SIM_DT);
    traffic.dozer.speed = Math.abs(traffic.dozer.vx);
    const start = performance.now();
    if (i === 180 || i === 600) life.react([{ kind: 'collapse', x: 61, y: 52, z: 0, mag: 1 }]);
    life.step(town, traffic, SIM_DT);
    if (i >= 0) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const percentile = (p: number) => Number(times[Math.ceil(times.length * p) - 1].toFixed(3));
  if (crowd.x.some((x) => !Number.isFinite(x)) || crowd.y.some((y) => !Number.isFinite(y)))
    throw Error('Invalid crowd positions');
  return {
    scenario,
    count,
    steps: times.length,
    p50ms: percentile(0.5),
    p95ms: percentile(0.95),
    p99ms: percentile(0.99),
    infected: crowd.infected,
    ...crowd.stats,
  };
}

console.table([
  measure(500, 'rally'),
  measure(2500, 'rally'),
  measure(2500, 'outbreak'),
  measure(2500, 'saturated'),
]);
