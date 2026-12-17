// Exercise the actual regional launch inputs for each default county through tier six.
// Authored city plans have their own terrain and are covered by the integration suite.
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const out = process.env.OUT ?? 'artifacts/geography/current';
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
const load = name => server.ssrLoadModule('/src/world/' + name + '.ts');
try {
  const { REGIONS } = await load('regions');
  const { countyAt, countyEnvironment } = await load('counties');
  const { regionalPlacement } = await load('regionalCatalog');
  const { destinationFor } = await load('destinations');
  const { applyProfile } = await load('placeProfiles');
  const { biomeById } = await load('biomes');
  const { climateById } = await load('climate');
  const { createTown } = await load('town');
  const { validateTown } = await load('districts');
  const { validateRoadNetwork, pointOnRoad } = await load('roads');
  const { heightAt } = await load('elevation');
  const { intersectsWater, SURFACE_ID, surfaceAt } = await load('terrain');
  const { geographyAt } = await load('geographyQuery');
  const { bedHeight, WATER_LEVEL } = await load('geography');

  function inspect(t) {
    const s = t.surface, g = s.geography, r = t.network.grade;
    const roads = validateRoadNetwork(t.network).issues;
    let water = 0, moved = 0, invalidWater = 0;
    for (const [i, id] of s.surface.entries()) {
      const wet = id === SURFACE_ID.water;
      if (wet !== (bedHeight(g.relief, i) < WATER_LEVEL)) moved++;
      if (!wet) continue;
      water++;
      const x = s.ox + i % s.cols + .5, y = s.oy + Math.floor(i / s.cols) + .5;
      if (heightAt(r, x, y) !== WATER_LEVEL) invalidWater++;
    }
    const probes = [[0, 0], [1, 0], [1, 1], [0, 1], [.5, .5]];
    return {
      build: t.buildings.length, lots: t.lots.length, water, moved, invalidWater,
      landmarks: t.buildings.filter(b => b.campaignLandmark).length,
      hq: t.buildings.filter(b => b.commandHq).length,
      wetLots: t.lots.filter(l => intersectsWater(s, l)).length,
      wetBuildings: t.buildings.filter(b => intersectsWater(s, {
        x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize,
      })).length,
      wetProps: t.props.filter(p => intersectsWater(s, p)).length,
      wetCars: t.vehicles.filter(v => surfaceAt(s, v.x, v.y) === 'water' && !pointOnRoad(t.network, v.x, v.y)).length,
      wetDrive: t.network.segments.filter(d => d.roadClass === 'driveway' &&
        d.points.some(p => geographyAt(s, p.x, p.y)?.water !== false)).length,
      pads: t.buildings.filter(b => probes.some(([u, v]) =>
        Math.abs(heightAt(r, b.x + u * b.w * b.cellSize, b.y + v * b.d * b.cellSize) - b.elev) > .0001)).length,
      badSpawn: !geographyAt(s, t.spawnX, t.spawnY, t.frozen)?.traversable,
      alias: r === g.relief && r === t.terrain,
      grades: roads.filter(i => i.code === 'grade').length,
      clearance: roads.filter(i => i.code === 'clearance').length,
      issues: validateTown(t).issues, diagnostic: t.diagnostic.issues,
    };
  }

  const cases = [];
  for (const region of REGIONS) for (let index = 1; index <= 6; index++) {
    const state = region.id, site = destinationFor(state, index);
    const regional = applyProfile(regionalPlacement(region, index), site);
    if (regional.cityPlan) continue;
    const campaign = countyAt(state, index, site.id).level;
    const { biomeId, climateId } = countyEnvironment(region, index);
    const seed = site.seed, demand = regional.growth?.total ?? campaign.generation.buildingCount + 1;
    const row = { state, index, seed, destination: site.id, biome: biomeId, climate: climateId, demand };
    try {
      const start = performance.now();
      const town = createTown({
        district: 'd30', seed, campaign, regional, season: 'summer', weather: 'clear',
        climate: climateById(climateId), biome: biomeById(biomeId),
      });
      cases.push({ ...row, ms: Math.round(performance.now() - start), ...inspect(town) });
    } catch (error) {
      cases.push({ ...row, error: String(error) });
    }
    if (cases.length % 50 === 0) console.log('Checked', cases.length);
  }
  await mkdir(out, { recursive: true });
  await writeFile(out + '/counties.json', JSON.stringify(cases, null, 2));
  const failures = cases.filter(r => r.error || r.build !== r.demand || r.lots !== r.demand ||
    r.landmarks !== 1 || r.hq !== 1 || r.moved || r.invalidWater || r.wetLots || r.wetBuildings ||
    r.wetProps || r.wetCars || r.wetDrive || r.pads || r.badSpawn || !r.alias ||
    r.grades || r.clearance || r.issues.length || r.diagnostic.length);
  const sum = key => cases.reduce((n, r) => n + (r[key] ?? 0), 0);
  console.log({ counties: cases.length, buildings: sum('build'), lots: sum('lots'), water: sum('water'),
    grades: sum('grades'), wetProps: sum('wetProps'), failures: failures.length });
  if (cases.length !== 363 || failures.length) throw Error(JSON.stringify(failures.slice(0, 3)));
} finally {
  await server.close();
}
