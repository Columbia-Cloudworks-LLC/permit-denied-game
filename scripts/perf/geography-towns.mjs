// End-to-end complement to the fast 128-survey unit test. No browser required.
import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';

const out = process.env.OUT ?? 'artifacts/geography/current';
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { createTown } = await server.ssrLoadModule('/src/world/town.ts');
  const { validateTown } = await server.ssrLoadModule('/src/world/districts.ts');
  const { intersectsWater, SURFACE_ID } = await server.ssrLoadModule('/src/world/terrain.ts');
  const { geographyAt } = await server.ssrLoadModule('/src/world/geographyQuery.ts');
  const { bedHeight, WATER_LEVEL } = await server.ssrLoadModule('/src/world/geography.ts');
  const { Rng } = await server.ssrLoadModule('/src/game/rng.ts');
  const cases = [], rng = new Rng(0x7fac35);
  for (let i = 0; i < 128; i++) {
    const seed = Math.floor(rng.next() * 2 ** 32);
    const town = createTown({ district: 'd10', seed });
    const s = town.surface, g = s.geography;
    const result = {
      seed, topology: town.topology, biome: town.biome.id, lots: town.lots.length,
      water: s.surface.filter(c => c === SURFACE_ID.water).length,
      wetLots: town.lots.filter(l => intersectsWater(s, l)).length,
      wetBuildings: town.buildings.filter(b => intersectsWater(s, {
        x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize,
      })).length,
      driveWater: town.network.segments.filter(d => d.roadClass === 'driveway' &&
        d.points.some(p => geographyAt(s, p.x, p.y)?.water !== false)).length,
      changed: s.surface.reduce((n, v, j) =>
        n + Number((v === SURFACE_ID.water) !== (bedHeight(g.relief, j) < WATER_LEVEL)), 0),
      spawn: geographyAt(s, town.spawnX, town.spawnY)?.traversable === true,
      issues: validateTown(town).issues,
    };
    cases.push(result);
  }
  await mkdir(out, { recursive: true });
  await writeFile(out + '/128-towns.json', JSON.stringify(cases, null, 2));
  const failures = cases.filter(r => r.lots !== 10 || r.wetLots || r.wetBuildings || r.driveWater || r.changed || !r.spawn || r.issues.length);
  const sum = key => cases.reduce((n, r) => n + Number(r[key]), 0);
  console.log({ towns: cases.length, lots: sum('lots'), wetCells: sum('water'), failures: failures.length });
  if (failures.length) throw Error(JSON.stringify(failures.slice(0, 3)));
} finally {
  await server.close();
}
