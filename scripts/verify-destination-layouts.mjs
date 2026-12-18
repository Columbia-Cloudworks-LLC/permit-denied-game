// Offline single-worker acceptance test. No arguments = full catalog, summer.
// --access adds initial hull, street and blade witnesses. Use --jsonl to retain frontier poses.
// --seasonal adds one alternate season for authored and regression sites and
// a representative of every other profile. --jsonl emits one record per run.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

const args = new Set(process.argv.slice(2));
const access = args.delete("--access");
const json = args.delete('--jsonl');
const seasonal = args.delete('--seasonal');
const regressions = new Set([
  'gn-6119310', 'gn-5994330', 'gn-4229476', 'gn-4352681', 'gn-5826027', 'gn-4791259',
  'gn-5301442', 'gn-5495380', 'gn-5513795', 'gn-4554800', 'gn-4672145', 'gn-5296013',
  'gn-5300182', 'gn-5497914', 'gn-5550561', 'gn-4556050', 'gn-4542557', 'gn-5526337', 'gn-5529514',
]);
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, logLevel: 'error' });
const load = name => vite.ssrLoadModule('/src/' + name + '.ts');

// Geometry only. This signature excludes transient IDs, weather and mutable renderer state.
function signature(town) {
  const data = [
    town.spawnX, town.spawnY, town.spawnHeading, town.roadSpawnX, town.roadSpawnY,
    town.buildings.map(b => [b.archetypeId, b.x, b.y, b.w, b.d, b.floors, b.campaignLandmark]),
    town.props.map(p => [p.assetId, p.x, p.y, p.w, p.d, p.heading]),
    town.lots.map(lot => lot.boundary),
    town.network.segments.map(s => [s.roadClass, s.points, s.width, s.shoulder]),
  ];
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

try {
  const audit = access && await load("debug/access");
  const { GEOGRAPHY_VERSION } = await load("world/geography");
  const { ArcadeRun } = await load('game/arcade');
  const { installExhibit, hasExhibit } = await load('world/exhibit');
  const { createTown } = await load('world/town');
  const { mosques, synagogues } = await load('world/communityBuildings');
  const { DESTINATIONS } = await load('world/destinations');
  const { placementForRules, resolveCountyLink, countyAt, profileFor } = await load('game/overworld');
  const { parseSessionFromSearch } = await load('game/session');
  const { startCampaign, retryCampaignLevel, currentLevel } = await load('game/campaignRun');
  const { hashSeed } = await load('game/rng');
  const { biomeById } = await load('world/biomes');
  const { climateById } = await load('world/climate');
  const { availableTownValue } = await load('game/campaignValue');
  const { validateTown } = await load('world/districts');
  const { nearestLane, findRoadRoute } = await load('world/roads');
  const { movementBlocked, terrainTraversalAt } = await load('world/terrainFeatures');
  const { spawnPointClear } = await load('world/rural');
  const { DOZER } = await load('game/constants');
  const { postcard } = await load('render/postcard');
  const profiles = new Set();
  const photos = new Set();
  let pass = 0, review = 0, checked = 0, failed = 0, alternates = 0;

  function check(site, season, weather) {
    const result = { id: site.id, name: site.name, district: site.districtId, seed: site.seed,
      profile: profileFor(site).id, season, weather, issues: [] };
    try {
      const search = `?mode=challenge&season=${season}&weather=${weather}&destination=${site.id}`;
      const rules = parseSessionFromSearch(search);
      resolveCountyLink(rules, search);
      const regional = placementForRules(rules);
      const county = countyAt(rules.regionId, rules.countyIndex, rules.destinationId);
      if (rules.destinationId !== site.id || county.destinationId !== site.id || rules.seed !== site.seed ||
          site.seed !== hashSeed(site.primary ? site.districtId : site.id) || regional.cityPlan?.id !== site.planId ||
          county.id !== site.districtId || rules.level !== county.level.id || rules.season !== season ||
          rules.weather !== weather || rules.kind !== 'challenge') throw Error('Site mismatch');

      const retry = retryCampaignLevel({
        ...startCampaign(rules.seed), levelIndex: county.level.index - 1, season, biomeId: rules.biomeId,
        county: { regionId: rules.regionId, index: rules.countyIndex, destinationId: rules.destinationId, weather, mapSeed: rules.seed },
      });
      if (retry.levelSeed !== site.seed || retry.county.destinationId !== site.id ||
          currentLevel(retry).id !== rules.level || retry.season !== season || retry.county.weather !== weather ||
          retry.biomeId !== rules.biomeId) throw Error('Retry changed site');

      const photo = postcard(site);
      const expected = site.planId && site.primary ? 'prints/' + site.regionId + '-' + site.index : 'photos/' + site.id;
      if (!photo.version || photo.src !== '/atlas/' + expected + '.webp?v=' + photo.version ||
          !existsSync('public/atlas/' + expected + '.webp') || !existsSync('public' + photo.fallback)) throw Error('Missing or incorrect postcard');
      if (season === 'summer' && photos.has(photo.src)) throw Error('Shared postcard');
      photos.add(photo.src);

      const start = performance.now();
      const makeTown = () => createTown({ seed: rules.seed, district: rules.district, campaign: county.level, regional,
        season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId), climate: climateById(rules.climateId) });
      const town = makeTown();
      const generationMs = Math.round(performance.now() - start);
      const assets = town.buildings.map(b => b.archetypeId).filter(id => /^(church|grocer|library|mosque|synagogue)-/.test(id));
      if (json) result.assets = assets;
      for (const [family, approved] of [['mosque', mosques], ['synagogue', synagogues]]) {
        const found = assets.filter(id => id.startsWith(family + '-'));
        const surveyed = ['gn-4887398', 'gn-5128581', 'gn-5368361'].includes(site.id) && site.planId;
        if (found.length > 1 || (!surveyed && found.some(id => id !== family + '-' + approved[site.id]))) {
          throw Error('Unexpected ' + family + ' placement in ' + site.name);
        }
      }
      if (!site.planId && site.index !== 7) {
        if (town.buildings.length < 200 || town.buildings.length !== regional.growth?.total ||
            town.lots.length !== town.buildings.length || town.buildings.some(b => !b.cells.length) ||
            town.buildings.filter(b => b.commandHq).length !== 1) throw Error('Incomplete playable town');
        result.homes = town.lots.filter(l => l.identity === 'residence').length;
        result.streetSegments = town.network.segments.filter(s => s.roadClass !== 'driveway').length;
      }
      Object.assign(result, { generationMs, authored: !!site.planId, version: GEOGRAPHY_VERSION,
        pose: [town.spawnX,town.spawnY,town.spawnHeading], query: search });
      const { issues: problems, footprintIssues = [] } = validateTown(town);
      result.footprints = footprintIssues;
      result.issues.push(...problems);
      const objective = town.buildings.find(b => b.campaignLandmark);
      if (!objective || !objective.cells.length || objective.archetypeId !== county.level.landmark.buildingId) throw Error('Wrong or missing objective');
      let scan;
      if (audit) {
        const begin = performance.now();
        result.blade = season === "summer" ? 1 : 1.4;
        scan = audit.scanAccess(town, result.blade);
        result.wetSolids = scan.wetSolids;
        result.access = audit.assess(scan, [objective], county.level.dollarTarget);
        result.validationMs = Math.round(performance.now()-begin);
        result.rss = process.memoryUsage().rss;
        result.orders = {};
        if (scan.spawn) result.issues.push({ code: 'spawn-contact', detail: scan.spawn });
      }
      const cash = availableTownValue(town);
      if (!(cash >= county.level.dollarTarget)) throw Error('Unreachable cash target');
      const { minX, minY, maxX, maxY, spawnX, spawnY, network } = town;
      if (![minX, minY, maxX, maxY].every(Number.isFinite) ||
          !(spawnX > minX && spawnX < maxX && spawnY > minY && spawnY < maxY &&
          town.roadSpawnX > minX && town.roadSpawnX < maxX && town.roadSpawnY > minY && town.roadSpawnY < maxY)) throw Error('Bad spawn bounds');
      // A step from rest with body clearance, without needing to demolish anything.
      const exits = Array.from({ length: 8 }, (_, n) => n * Math.PI / 4).filter(angle => {
        const x = spawnX + Math.cos(angle), y = spawnY + Math.sin(angle);
        return x > minX && x < maxX && y > minY && y < maxY &&
          spawnPointClear(town.buildings, town.props, x, y, DOZER.radius) &&
          !movementBlocked(terrainTraversalAt(town.features, x, y, town.surface), town.frozen);
      });
      if (!exits.length) throw Error('No clear step from spawn');
      const lot = town.lots[town.buildings.indexOf(objective)];
      const access = network.accesses.find(a => a.lotId === lot?.id);
      const lane = nearestLane(network, town.roadSpawnX, town.roadSpawnY);
      const route = lane && access && findRoadRoute(network, lane.id, access.laneId);
      if (!route) throw Error('No lane route to objective frontage');
      Object.assign(result, { generationMs, climate: town.climate.id, biome: town.biome.id, sky: town.weather.kind,
        cash, target: county.level.dollarTarget, objective: objective.archetypeId, exits: exits.length,
        lanes: route.length, buildings: town.buildings.length, props: town.props.length, signature: signature(town),
        photo: photo.src });

      // Check dispatch against the untouched town first. Only after computing its
      // original signature, verify the optional local refit and all offered jobs.
      const brief = new ArcadeRun(town, 'standard', site.id);
      result.jobs = brief.available;
      result.recommended = brief.recommended;
      if (!brief.available.includes('standard') || !brief.available.includes(brief.recommended)) throw Error('Missing dispatch option');
      if (brief.available.includes('finale') !== (site.id === 'gn-4250542')) throw Error('Wrong finale jurisdiction');
      for (const job of brief.available) {
        if (job === 'standard') continue;
        const instance = hasExhibit(site.id, job) ? makeTown() : town;
        installExhibit(instance, site.id, job);
        const run = new ArcadeRun(instance, job, site.id);
        let layout = scan;
        if (instance !== town && !instance.exhibit) throw Error('Missing refit for ' + job);
        if (instance.exhibit) {
          if (job === instance.exhibit.job && !instance.exhibit.targets.every(b => run.targets.includes(b))) throw Error('Refit target missing');
          const refit = validateTown(instance);
          result.issues.push(...refit.issues.map(issue => ({...issue, job})));
          if (audit) {
            layout = audit.scanAccess(instance, result.blade);
            if (layout.spawn) result.issues.push({code:'spawn-contact',job,detail:layout.spawn});
            result.refits ??= {};
            result.refits[job] = {wetSolids:layout.wetSolids, footprints:refit.footprintIssues, signature:signature(instance)};
          }
        }
        if (audit) {
          const start = performance.now();
          result.orders[job] = {...audit.assess(layout, run.targets, 0, run.approachCount),
            seconds:run.timeLimit(county.level.timeLimit), interaction:instance.exhibit?.kind ?? job};
          result.validationMs += Math.round(performance.now()-start);
        }
        if (run.job !== job || run.ready || !run.target || !run.objective || !run.status ||
            !run.targets.every(b => instance.buildings.includes(b) && !b.commandHq && b.cells.some(c => !c.floor && c.state === 'intact'))) {
          throw Error('Invalid order: ' + job);
        }
        if (job === 'chain' && !run.targets.every(b => b.coreCollapse && run.neighbour(b) && run.neighbour(b) !== b)) {
          throw Error('No distinct receiving facade');
        }
      }
    } catch (error) {
      result.issues.push({ code: 'acceptance', detail: String(error) });
    }
    if (result.access && !json) {
      console.error(site.id, season, result.access.status, Object.entries(result.orders)
        .filter(([, order]) => order.status !== 'approached').map(([job]) => job));
    }
    const flagged = entry => entry.footprints?.length || entry.wetSolids?.some(p=>p.kind==='review');
    const advisory = flagged(result) || Object.values(result.refits ?? {}).some(flagged) ||
      (audit && [result.access, ...Object.values(result.orders ?? {})].some(r=>r?.status !== 'approached'));
    result.status = result.issues.length ? 'fail' : advisory ? 'review' : 'pass';
    if (result.status === 'pass') pass++;
    if (result.status === 'review') review++;
    if (result.issues.length) {
      failed++;
      console.error(site.id, site.name, season, JSON.stringify(result.issues));
    }
    if (json) console.log(JSON.stringify(result));
  }

  const shards = Number(process.env.ACCESS_SHARDS ?? 1);
  const shard = Number(process.env.ACCESS_INDEX ?? 0);
  if (!Number.isInteger(shards) || !Number.isInteger(shard) || shard < 0 || shard >= shards)
    throw Error('Invalid destination shard');
  for (const [index, site] of DESTINATIONS.entries()) {
    if (index % shards !== shard) continue;
    if (args.size && !args.has(site.id)) continue;
    check(site, 'summer', 'clear');
    const profile = profileFor(site).id;
    if (seasonal && (site.planId || regressions.has(site.id) || !profiles.has(profile))) {
      profiles.add(profile);
      const [season, weather] = [['winter', 'precip'], ['autumn', 'fog'], ['spring', 'storm']][alternates++ % 3];
      check(site, season, weather);
    }
    if (++checked % 25 === 0) console.error({ checked, alternates, pass, review, failed });
  }
  console.error({ checked, alternates, pass, review, failed });
  if (review && audit) process.exitCode = 2;
  if (failed || (shards === 1 && checked !== (args.size || DESTINATIONS.length))) process.exitCode = 1;
} finally {
  await vite.close();
}
