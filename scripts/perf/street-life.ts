/** Build actual destinations without a renderer. Redirect the JSON lines to
 * artifacts/ for comparison. Set SITES to comma-separated IDs for a subset,
 * or use zero-based SLOT and SLOTS to split the full atlas across processes.
 * Run with node_modules/.bin/vite-node scripts/perf/street-life.ts
 */
import { authorityProfile } from '../../src/game/authority';
import { legendFor } from '../../src/game/legendJobs';
import { placementForRules } from '../../src/game/overworld';
import { createAuthority } from '../../src/sim/authority';
import { CiaDetail } from '../../src/sim/cia';
import { MountedPatrol } from '../../src/sim/mounted';
import { Pedestrians } from '../../src/sim/pedestrians';
import { encounterFor } from '../../src/sim/encounters';
import { createTraffic, trafficConfigFor } from '../../src/vehicle/traffic';
import { biomeById } from '../../src/world/biomes';
import { climateById } from '../../src/world/climate';
import { countyAt, countyEnvironment } from '../../src/world/counties';
import { DESTINATIONS, type Destination } from '../../src/world/destinations';
import { regionById } from '../../src/world/regions';
import { createTown } from '../../src/world/town';
import { footpaths } from '../../src/world/footpaths';
function inspect(site: Destination) {
  const { regionId, index, id } = site;
  const env = countyEnvironment(regionById(regionId)!, index, id);
  const { level, seed } = countyAt(regionId, index, id)!;
  const regional = placementForRules({ regionId, countyIndex: index, destinationId: id })!;
  const t = createTown({
    seed,
    campaign: level,
    district: 'd30',
    regional,
    biome: biomeById(env.biomeId),
    climate: climateById(env.climateId),
    season: 'summer',
    weather: 'clear',
  });
  const cfg = trafficConfigFor(t);
  if (regional.trafficScale) cfg.civilians = Math.round(cfg.civilians * regional.trafficScale);
  const legend = legendFor(regionId);
  const config = { ...cfg, maximumOccupancy: true, legends: legend ? (true as const) : undefined };
  t.traffic = createTraffic(t, config, t.network.segments.length > 0);
  if (!t.traffic) throw Error('No street simulation');
  t.authority = createAuthority(
    t,
    authorityProfile(level.index, { metro: !!t.cityDecor && level.id === 'city-downtown', challenge: false }),
  );
  const life = (t.pedestrians = new Pedestrians(t, config));
  const paths = footpaths(t);
  const species = encounterFor(t);
  const autumn = encounterFor({ seed, regionId: t.regionId, season: 'autumn' });
  return {
    id,
    name: site.name,
    r: regionId,
    i: index,
    primary: site.primary,
    region: t.regionId,
    gw: t.traffic?.exits.length ?? 0,
    traffic: !!t.traffic,
    cars: cfg.civilians,
    people: life.people.length,
    groups: life.groups.length,
    near: life.people.filter((p) => !p.inside && Math.hypot(p.x - t.spawnX, p.y - t.spawnY) < 21).length,
    doors: paths.doors.length,
    walks: life.sidewalks.length,
    cross: paths.crossings.length,
    venues: new Set(life.groups.map((g) => g.place).filter(Boolean)).size,
    ca: !!MountedPatrol.forTown(t),
    dc: !!CiaDetail.forTown(t),
    species,
    autumn,
    max: life.crowd?.count ?? 0,
    legend,
    job: life.legend?.kind,
    buildings: t.buildings.length,
    roads: t.network.segments.length,
  };
}
const sites = new Set(process.env.SITES?.split(',').filter(Boolean));
const slot = Number(process.env.SLOT ?? 0),
  total = Number(process.env.SLOTS ?? 1);
for (const [i, site] of DESTINATIONS.entries()) {
  if (i % total !== slot || (sites.size && !sites.has(site.id))) continue;
  try {
    const row = inspect(site);
    console.log(JSON.stringify(row));
    if (
      row.r !== row.region ||
      !row.walks ||
      !row.people ||
      !row.near ||
      !row.groups ||
      !row.cross ||
      !row.doors ||
      row.ca !== (site.country === 'CA') ||
      row.dc !== (site.regionId === 'US-DC') ||
      row.species === 'zombie' ||
      (site.country !== 'CA' && (row.species === 'moose' || row.autumn === 'moose')) ||
      row.job !== row.legend ||
      !row.max ||
      row.max > 2500
    )
      process.exitCode = 1;
  } catch (e) {
    console.log(JSON.stringify({ id: site.id, error: String(e) }));
    process.exitCode = 1;
  }
}
