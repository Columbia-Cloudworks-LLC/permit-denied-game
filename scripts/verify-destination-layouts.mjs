// Offline smoke test, single worker. Run explicitly for a catalog or profile change.
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error' });
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');
try {
  const { createTown } = await load('world/town');
  const { DESTINATIONS } = await load('world/destinations');
  const { placementForRules, resolveCountyLink, countyAt } = await load('game/overworld');
  const { parseSessionFromSearch } = await load('game/session');
  const { biomeById } = await load('world/biomes');
  const { climateById } = await load('world/climate');
  const { availableTownValue } = await load('game/campaignValue');
  const { validateTown } = await load('world/districts');
  const filter = new Set(process.argv.slice(2));
  let checked = 0, failed = 0;
  for (const site of DESTINATIONS) {
    if (filter.size && !filter.has(site.id)) continue;
    try {
      const search = '?mode=challenge&season=summer&weather=clear&destination=' + site.id;
      const rules = parseSessionFromSearch(search);
      resolveCountyLink(rules, search);
      const regional = placementForRules(rules);
      const county = countyAt(rules.regionId, rules.countyIndex, rules.destinationId);
      if (rules.destinationId !== site.id || rules.seed !== site.seed || regional.cityPlan?.id !== site.planId) throw Error('Site mismatch');
      const town = createTown({ seed: rules.seed, district: rules.district, campaign: county.level, regional,
        season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId), climate: climateById(rules.climateId) });
      const problems = validateTown(town).issues;
      if (!town.buildings.some(b => b.campaignLandmark)) throw Error('No objective');
      if (availableTownValue(town) < county.level.dollarTarget) throw Error('Unreachable cash target');
      if (problems.length) throw Error(JSON.stringify(problems.slice(0, 3)));
    } catch (error) {
      failed++;
      console.error(site.id, site.name, String(error).slice(0, 500));
    }
    if (++checked % 25 === 0) console.log({ checked, failed });
  }
  console.log({ checked, failed });
  if (failed || checked !== (filter.size || DESTINATIONS.length)) process.exitCode = 1;
} finally {
  await vite.close();
}
