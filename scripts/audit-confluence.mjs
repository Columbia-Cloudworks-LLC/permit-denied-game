// node scripts/audit-confluence.mjs [shard=0] [shards=1] [limit]
// The default probes a low breach or a service-yard flame before venting
// the water. DRIVE=1 runs a stock machine down the approach instead.
// SITES=gn-6174844,gn-4847460 limits the destination set. Use SEASON and
// WEATHER to repeat layouts. Lines beginning with @@ contain one JSON result.
// ROLE or ASSET selects the first matching property, including secondary
// objects. STRADDLE=1 aims the blade between a pair on the same property.
// CPU time measures solver cost in the probe, full fixed steps in DRIVE mode.
// Neither measures GPU frame time. LAYOUT_ONLY=1 checks siting without discharges.
import { createServer } from 'vite';
const v = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});
const load = (name) => v.ssrLoadModule('/src/' + name + '.ts');
try {
  const { mapJob } = await load('game/arcade');
  const { createTown } = await load('world/town');
  const { DESTINATIONS } = await load('world/destinations');
  const { placementForRules, resolveCountyLink, countyAt, installExhibit } = await load('game/overworld');
  const { regionalLevel } = await load('world/regionalPlacement');
  const { parseSessionFromSearch } = await load('game/session');
  const { biomeById } = await load('world/biomes');
  const { climateById } = await load('world/climate');
  const { siloPose } = await load('structure/silos');
  function make(site, season = 'autumn', weather = 'clear') {
    const search = '?mode=challenge&season=' + season + '&weather=' + weather + '&destination=' + site.id;
    const r = parseSessionFromSearch(search);
    resolveCountyLink(r, search);
    if (site.seed !== r.seed) throw Error('Seed mismatch');
    const regional = placementForRules(r);
    const county = countyAt(r.regionId, r.countyIndex, r.destinationId);
    const town = createTown({
      deferConfluence: true,
      seed: r.seed,
      district: r.district,
      campaign: regionalLevel(county.level, regional),
      regional,
      season: r.season,
      weather: r.weather,
      biome: biomeById(r.biomeId),
      climate: climateById(r.climateId),
    });
    const job = mapJob(site.id);
    if (site.id === 'gn-6172763' && ['shutdown', 'water', 'deposit'].includes(job)) {
      const [x, y] = { shutdown: [192, 99], water: [131, 62], deposit: [66, 26] }[job];
      town.spawnX = x;
      town.spawnY = y;
    } else if (job !== 'standard') installExhibit(town, site.id, job);
    return town;
  }

  const { planConfluence } = await load('world/confluence');
  const { destroyProp } = await load('sim/assets');
  const { lightGroundFire } = await load('sim/fuse');
  const { stepWorld } = await load('sim/worldSim');
  const { applyAssetHit } = await load('sim/assets');
  const { createDozer, stepDozer } = await load('vehicle/dozer');
  const { ParticlePool } = await load('fx/particles');
  const { rupture, openStore, AREA } = await load('sim/loose');
  const { buildingOccupy } = await load('world/dressing');
  const { landings } = await load('world/parcelSpace');
  const { aabbContainedInPoly } = await load('world/parcels');
  const { DRESSING } = await load('game/constants');
  const { sceneryBudgetIssue } = await load('world/sceneryBudget');
  const { campaignLevelById } = await load('game/campaign');
  const { traversalAt, intersectsWater } = await load('world/terrain');
  const { pointOnRoad } = await load('world/roads');
  const { heightAt } = await load('world/elevation');
  const { WATER_LIMIT } = await load('sim/deluge');
  const dist = (q, p) => Math.hypot(p.x - q.x, p.y - q.y);
  const cpu = () => {
    const t = process.threadCpuUsage();
    return (t.user + t.system) * 0.001;
  };
  const round = (n) => Math.round(n * 1000) / 1000;
  const overlap = (p, q) => p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.d && p.y + p.d > q.y;
  const pc = (p) => ({ x: p.x + p.w / 2, y: p.y + p.d / 2 });
  function probe(t, a, b, props) {
    const { x, y, dx, dy, gap } = a;
    const p = props[0];
    if (!p || a.role === 'fire') return {};
    const fx = new ParticlePool(),
      d = createDozer(t.spawnX, t.spawnY, t.spawnHeading);
    const hit = { x: x - dx * gap, y: y - dy * gap };
    const target = props[1] ? pc(props[1]) : { x: hit.x + 0.67 * dx, y: hit.y + 0.67 * dy };
    const grain = a.role === 'storage';
    if (grain) {
      if (b.silos?.length) {
        const s = [...b.silos].sort((a, b1) => dist(siloPose(b, a), hit) - dist(siloPose(b, b1), hit))[0];
        rupture(t, b, s, dx, dy, false, 0.55);
      } else openStore(t, b, hit.x, hit.y);
      for (let k = 0; k < 96; k++) t.loose?.step(t, d, 1 / 60);
    }
    // Place a finite test flame only at a real receiver, never at the outlet.
    if (!grain || a.tier === 'compound') lightGroundFire(t, target.x, target.y, 0.55, 8);
    applyAssetHit(p, 100, -dx, -dy, t);
    if (p.hp > 0) throw Error('Indestructible source ' + p.assetId);
    destroyProp(t, p, fx, [], x + dx, y + dy);
    if (!t.water) throw Error('No discharge ' + p.assetId);
    const water = t.water;
    let wet = 0,
      peak = 0,
      qty = 0,
      put = 0,
      steps = [];
    for (let k = 0; k < 150; k++) {
      const start = cpu();
      t.loose?.step(t, d, 1 / 60);
      t.water?.step(t, d, fx, 1 / 60);
      steps.push(cpu() - start);
      wet = Math.max(wet, water.cells.size);
      if (t.loose?.cargo.length) {
        peak = Math.max(peak, t.loose.cargo.length);
        qty = Math.max(qty, AREA * t.loose.cargo.reduce((n, q) => n + q.h, 0));
      }
      put = Math.max(put, water.putOut);
    }
    if (wet > WATER_LIMIT) throw Error('Exceeded flood limit');
    return {
      wet,
      peak,
      qty: round(qty),
      put,
      stock: t.loose && [...new Set([...t.loose.cells.values()].map((c) => c.kind))],
      p95: round(steps.sort((a, b) => a - b)[142]),
      worst: round(steps.at(-1)),
    };
  }
  // A separate, more expensive player-order audit. No artificial damage,
  // placed fire, cuts or outlets. Only starting location and controls vary.
  function drive(t, a, _b, props) {
    const [source, other] = props;
    if (!source) return {};
    const { x, y, dx, dy } = a;
    const pair = other && process.env.STRADDLE === '1' ? pc(other) : undefined;
    const side = pair ? ((pair.y - y) * dx - (pair.x - x) * dy) * 0.56 : 0;
    const d = createDozer(x + dx * 5 - side * dy, y + dy * 5 + side * dx, Math.atan2(-dy, -dx));
    d.elev = t.network.grade ? heightAt(t.network.grade, d.x, d.y) : 0;
    const fx = new ParticlePool();
    const times = [];
    let first = -1,
      breach = -1,
      peak = 0,
      qty = 0,
      wet = 0,
      put = 0,
      hot = 0;
    for (let i = 0; i < 305; i++) {
      const throttle = breach < 0 || i < breach + 17 ? 1 : i < breach + 87 ? -1 : 0;
      const start = cpu();
      stepDozer(d, { throttle, steer: 0, blade: true }, 1 / 60);
      stepWorld(t, d, fx, 1 / 60);
      times.push(cpu() - start);
      if (first < 0 && source.broken) first = i;
      const contact =
        a.role === 'storage'
          ? t.loose?.sources.length
          : source.broken && (!pair || other.broken || i - first >= 50);
      if (breach < 0 && contact) breach = i;
      const w = t.water,
        l = t.loose,
        h = t.hazards;
      hot = Math.max(hot, (h?.pools.length ?? 0) + (h?.fires.length ?? 0) + (h?.burn.hot.length ?? 0));
      wet = Math.max(wet, w?.cells.size ?? 0);
      put = Math.max(put, w?.putOut ?? 0);
      if (l?.cargo.length) {
        peak = Math.max(peak, l.cargo.length);
        qty = Math.max(qty, AREA * l.cargo.reduce((n, q) => n + q.h, 0));
      }
    }
    if (wet > WATER_LIMIT) throw Error('Exceeded flood limit');
    return {
      first,
      breach,
      other: other?.broken,
      wet,
      peak,
      put,
      hot,
      qty: round(qty),
      mean: round(times.reduce((a, b) => a + b, 0) / times.length),
      p95: round(times.sort((a, b) => a - b)[289]),
      worst: round(times.at(-1)),
    };
  }
  function measure(site, t) {
    const n = t.buildings.length,
      props = t.props.length,
      budget = t.sceneryLimit ?? campaignLevelById(t.campaignLevel).generation.dressingBudget,
      inherited = sceneryBudgetIssue(t, budget),
      start = cpu();
    planConfluence(t);
    const cost = round(cpu() - start);
    const sites = t.confluence;
    const issue = sceneryBudgetIssue(t, budget);
    if (issue && (issue !== inherited || t.props.length > props)) throw Error(issue);
    // Some hand-dressed cities ship above the generic cap. Keep those
    // visible in the audit and fail on any additional overage.
    if (inherited) console.error('Inherited scenery budget', site.id, inherited);
    if (new Set(t.props.map((p) => p.id)).size !== t.props.length) throw Error('Duplicate prop');
    if (sites.filter((q) => ['large', 'compound'].includes(q.tier)).length > 1) throw Error('Heavy cluster');
    const boxes = [...t.buildings.flatMap(buildingOccupy), ...t.buildings.flatMap(landings)];
    const rec = sites.map((a) => {
      if (sites.some((b) => a !== b && dist(a, b) < 20)) throw Error('Crowded cluster');
      const b = t.buildings.find((b) => b.id === a.building);
      const pp = a.ids.map((id) => t.props.find((q) => q.id === id));
      for (const p of pp) {
        if (
          !p ||
          boxes.some((q) => overlap(p, q)) ||
          t.props.some((q) => q !== p && overlap(p, q)) ||
          intersectsWater(t.surface, p)
        )
          throw Error('Collision ' + p?.assetId);
        const lot = t.lots.find((l) => l.id === p.lotId);
        if (lot) {
          if (t.props.filter((q) => q.lotId === lot.id).length > DRESSING.perLotMax) throw Error('Full lot');
          if (lot.household && (!p.parcelAligned || !aabbContainedInPoly(p, lot.boundary)))
            throw Error('Bad parcel');
        }
        for (let i = 0; i <= 2; i++)
          for (let j = 0; j <= 2; j++) {
            const x = p.x + (i * p.w) / 2,
              y = p.y + (j * p.d) / 2;
            if (pointOnRoad(t.network, x, y) || traversalAt(t.surface, x, y) !== 'open')
              throw Error('Blocked pad');
          }
      }
      if (a.role === 'roof' && !b.rooftop.some((f) => f.cistern)) throw Error('Missing roof');
      const { dx, dy, x, y } = a;
      const approach = { x: x + dx * 5, y: y + dy * 5 };
      if (pp.length && traversalAt(t.surface, approach.x, approach.y) !== 'open') throw Error('No approach');
      return {
        ...a,
        name: b.archetypeId,
        assets: pp.map((p) => p.assetId),
        distance: round(dist(a, { x: t.spawnX, y: t.spawnY })),
        drop: t.network.grade
          ? round(heightAt(t.network.grade, x, y) - heightAt(t.network.grade, x - dx * a.gap, y - dy * a.gap))
          : 0,
      };
    });
    const { ROLE, ASSET } = process.env;
    const index = rec.findIndex((r) => (!ROLE || r.role === ROLE) && (!ASSET || r.assets.includes(ASSET)));
    const a =
      ROLE || ASSET
        ? sites[index]
        : (sites.find((a) => a.role === 'storage') ??
          sites.find((a) => a.role === 'service') ??
          (driving ? sites.find((a) => a.role === 'fire') : undefined));
    const trial =
      a && process.env.LAYOUT_ONLY !== '1'
        ? (driving ? drive : probe)(
            t,
            a,
            t.buildings.find((b) => b.id === a.building),
            a.ids.map((id) => t.props.find((q) => q.id === id)),
          )
        : {};
    return {
      id: site.id,
      name: site.name,
      region: site.regionId,
      primary: site.primary,
      job: mapJob(site.id),
      n,
      props,
      inherited,
      delta: t.props.length - props,
      cost,
      sites: rec,
      trial: { ...trial, i: sites.indexOf(a) },
    };
  }
  const [shard = '0', n = '1', limit = '5000'] = process.argv.slice(2);
  const driving = process.env.DRIVE === '1';
  const requested = new Set(process.env.SITES?.split(',') ?? []);
  const list = DESTINATIONS.filter((s) => !requested.size || requested.has(s.id));
  let state = 193911;
  for (let i = list.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    let j = state % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  const t0 = performance.now();
  console.error('total', list.length, 'shard', shard);
  for (let i = +shard, j = 0; i < list.length && j < +limit; i += +n, j++) {
    const site = list[i],
      start = performance.now();
    try {
      const r = measure(site, make(site, process.env.SEASON, process.env.WEATHER));
      r.ms = Math.round(performance.now() - start);
      console.log('@@' + JSON.stringify(r));
      if (j < 3 || j % 15 === 0)
        console.error(
          'n',
          j + 1,
          site.name,
          r.ms,
          r.n,
          r.sites.length,
          r.trial.qty,
          Math.round(performance.now() - t0),
          Math.round(process.memoryUsage().rss / 1e6),
        );
    } catch (e) {
      console.error('FAILED', site.id, e.stack);
      process.exitCode = 1;
    }
  }
} finally {
  await v.close();
}
