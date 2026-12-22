// Headless stock runs. Each worker writes one JSON record per destination.
// Run via scripts/stock-trials.mjs. The driver only issues controls, never damages or moves targets directly.
import { DESTINATIONS } from '../src/world/destinations.ts';
import { placementForRules, resolveCountyLink, countyAt } from '../src/game/overworld.ts';
import { parseSessionFromSearch } from '../src/game/session.ts';
import { createTown } from '../src/world/town.ts';
import { biomeById } from '../src/world/biomes.ts';
import { climateById, legalConditions } from '../src/world/climate.ts';
import { installExhibit } from '../src/world/exhibit.ts';
import { availableBuildingValue, availableTownValue } from '../src/game/campaignValue.ts';
import { createDozer, stepDozer } from '../src/vehicle/dozer.ts';
import { stepWorld } from '../src/sim/worldSim.ts';
import { Survival } from '../src/sim/survival.ts';
import { authorityProfile } from '../src/game/authority.ts';
import { createAuthority, towAuthorityWrecks } from '../src/sim/authority.ts';
import { trafficConfigFor, createTraffic } from '../src/vehicle/traffic.ts';
import { ParticlePool } from '../src/fx/particles.ts';
import { MapObjectives } from '../src/game/objectives.ts';
import { ArcadeRun, mapJob } from '../src/game/arcade.ts';
import { AustinMission } from '../src/game/austinMission.ts';
import { ChicagoMission } from '../src/game/chicagoMission.ts';
import { SIM_DT as dt, CRUISER_BOUNTY } from '../src/game/constants.ts';
import { STOCK_LOADOUT as stock, SalvageCombo } from '../src/game/career.ts';
import { weatherRisk } from '../src/game/weatherRisk.ts';
import { wrapAngle } from '../src/game/math.ts';
import { roadSurfaceAt } from '../src/world/roads.ts';
import { movementBlocked, terrainTraversalAt } from '../src/world/terrainFeatures.ts';
const [part = 0, parts = 1, cap = 600, ids = '', policy = 'direct', suite = 'clear'] = process.argv.slice(2);
const requested = new Set(ids.split(',').filter(Boolean));
const dist = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);
const center = (b) => ({ x: b.x + (b.w * b.cellSize) / 2, y: b.y + (b.d * b.cellSize) / 2 });
// Route to the perimeter through open ground, penalizing parked cars and other buildings.
// Allow breakable shortcuts, but never plan a drive through deep water.
function route(t, d, target) {
  const size = policy === 'careful' ? 1.1 : 1.5,
    w = 1 + Math.ceil((t.maxX - t.minX) / size),
    h = 1 + Math.ceil((t.maxY - t.minY) / size);
  const x = (p) => Math.round((p - t.minX) / size),
    y = (p) => Math.round((p - t.minY) / size);
  const key = (p) => x(p.x) + w * y(p.y);
  const at = (k) => ({ x: t.minX + (k % w) * size, y: t.minY + Math.floor(k / w) * size });
  const costs = new Float32Array(w * h);
  function mark(l, top, r, bot, v) {
    for (let j = Math.max(0, y(top)); j <= Math.min(h - 1, y(bot)); j++)
      for (let i = Math.max(0, x(l)); i <= Math.min(w - 1, x(r)); i++)
        costs[j * w + i] = Math.max(costs[j * w + i], v);
  }
  for (const b of t.buildings)
    if (b !== target && !b.fullyDown && !b.retired) {
      const r = b.x + b.w * b.cellSize,
        bot = b.y + b.d * b.cellSize;
      mark(b.x - 1.4, b.y - 1.4, r + 1.4, bot + 1.4, 3);
      mark(b.x, b.y, r, bot, 16);
    }
  for (const v of t.vehicles) mark(v.x - 1.4, v.y - 1.4, v.x + 1.4, v.y + 1.4, 6);
  for (const p of t.props) if (!p.broken) mark(p.x - 0.6, p.y - 0.6, p.x + p.w + 0.6, p.y + p.d + 0.6, 2.5);
  const start = key(d),
    finish = key(center(target)),
    parent = new Int32Array(w * h),
    g = new Float64Array(w * h).fill(Infinity);
  const q = [];
  function push(id, f) {
    let i = q.length;
    while (i && q[(i - 1) >> 1].f > f) {
      q[i] = q[(i - 1) >> 1];
      i = (i - 1) >> 1;
    }
    q[i] = { id, f };
  }
  function pop() {
    const id = q[0].id,
      end = q.pop();
    if (q.length) {
      let i = 0,
        j = 1;
      while (j < q.length) {
        if (j + 1 < q.length && q[j + 1].f < q[j].f) j++;
        if (q[j].f >= end.f) break;
        q[i] = q[j];
        i = j;
        j = 2 * i + 1;
      }
      q[i] = end;
    }
    return id;
  }
  g[start] = 0;
  push(start, 0);
  const closed = new Uint8Array(w * h);
  while (q.length) {
    const k = pop();
    if (k === finish) {
      const path = [];
      for (let p = k; p !== start; p = parent[p]) path.push(at(p));
      return path.reverse();
    }
    if (closed[k]) continue;
    closed[k] = 1;
    for (const n of [k - 1, k + 1, k - w, k + w, k - w - 1, k - w + 1, k + w - 1, k + w + 1]) {
      if (n < w || n >= w * (h - 1) || !(n % w) || n % w === w - 1 || closed[n]) continue;
      const p = at(n);
      if (movementBlocked(terrainTraversalAt(t.features, p.x, p.y, t.surface), t.frozen)) continue;
      const diag = n % w !== k % w && Math.floor(n / w) !== Math.floor(k / w);
      const val = g[k] + (diag ? 1.414 : 1) * (costs[n] || 1);
      if (val >= g[n]) continue;
      parent[n] = k;
      g[n] = val;
      push(n, val + Math.hypot((n % w) - (finish % w), Math.floor(n / w) - Math.floor(finish / w)));
    }
  }
  return [];
}
function session(site, season, condition) {
  const search = '?mode=challenge&season=' + season + '&weather=' + condition + '&destination=' + site.id;
  const r = parseSessionFromSearch(search);
  resolveCountyLink(r, search);
  return r;
}

// Compare the strongest storm, dry heat and mixed dust penalties independently.
// Break equal storm ties in favour of winter so snow and frozen crossings are exercised.
function scenarios(site) {
  if (suite === 'clear') return [session(site, 'summer', 'clear')];
  const climate = climateById(session(site, 'summer', 'clear').climateId);
  const picks = new Map();
  for (const season of ['winter', 'summer', 'spring', 'autumn']) {
    for (const condition of legalConditions(climate, season)) {
      if (!['storm', 'heat', 'dust'].includes(condition) || (suite !== 'worst' && condition !== suite))
        continue;
      const risk = weatherRisk(season, condition, climate);
      const prev = picks.get(condition)?.risk;
      if (!prev || risk.slip > prev.slip || risk.track > prev.track || risk.heat > prev.heat)
        picks.set(condition, { season, risk });
    }
  }
  return Array.from(picks, ([condition, { season }]) => session(site, season, condition));
}

function trial(site, r) {
  const begin = performance.now();
  const regional = placementForRules(r),
    level = countyAt(r.regionId, r.countyIndex, r.destinationId).level;
  const t = createTown({
    seed: r.seed,
    district: r.district,
    campaign: level,
    regional,
    season: r.season,
    weather: r.weather,
    biome: biomeById(r.biomeId),
    climate: climateById(r.climateId),
  });
  const job = mapJob(site.id);
  installExhibit(t, site.id, job);
  const d = createDozer(t.spawnX, t.spawnY, t.spawnHeading);
  const traffic = trafficConfigFor(t);
  if (regional.trafficScale) traffic.civilians = Math.round(traffic.civilians * regional.trafficScale);
  t.traffic = createTraffic(t, traffic);
  t.authority = createAuthority(
    t,
    authorityProfile(level.index, { metro: !!t.cityDecor && level.id === 'city-downtown', challenge: true }),
  );
  const a = new ArcadeRun(t, t.exhibit ? job : 'standard', site.id);
  const chi = site.planId === 'chicago' ? new ChicagoMission(t.buildings) : undefined;
  const austin = site.planId === 'austin' ? new AustinMission(t) : undefined;
  const list = new MapObjectives(t, a, level, site.planId, chi, austin);
  const survival = new Survival(t.seed, d, stock.survival),
    fx = new ParticlePool(),
    combo = new SalvageCombo();
  const risk = weatherRisk(t.season, t.weather.condition, t.climate);
  if (t.weather.condition !== r.weather || t.season !== r.season) throw Error('Unexpected weather');
  const targets = austin ? austin.projects.flatMap(job => job.parts.map(p => p.building)) : [...new Set(list.required.map((task) => task.target).filter(Boolean))];
  let prev = d;
  const jobs = targets.map((b) => {
    const p = center(b),
      metres = Math.round(dist(prev, p));
    prev = p;
    return {
      name: b.name,
      type: b.archetypeId,
      metres,
      cells: b.cells.length,
      ground: b.cells.filter((c) => !c.floor).length,
      value: Math.floor(availableBuildingValue(b)),
    };
  });
  const clock = a.timeLimit(level.timeLimit);
  const result = {
    policy,
    season: r.season,
    weather: r.weather,
    climate: r.climateId,
    hazard: t.weather.hazard ?? r.weather,
    risk,
    id: site.id,
    name: site.name,
    region: site.regionId,
    index: site.index,
    plan: site.planId,
    job: a.job,
    clock,
    goal: level.dollarTarget,
    value: Math.floor(availableTownValue(t)),
    jobs,
    generated: Math.round(performance.now() - begin),
  };
  let cash = 0,
    bonus = 0,
    elapsed = 0,
    outcome = 'limit',
    stall = 0,
    reverse = 0,
    cool = false,
    steer = 0,
    throttle = 1,
    blade = false,
    old = { ...d },
    lastCash = 0,
    panic = 0,
    peakHeat = 0,
    peakTrack = 0;
  const wrecks = () =>
    t.vehicles.filter((v) => !v.residential && v.status === 'wreck' && v.traffic?.role === 'police').length;
  const times = list.required.map(() => null),
    thresholds = [];
  let extraTime = null;
  const closest = () =>
    a.properties
      .filter((b) => !b.retired && !b.fullyDown && !a.isDown(b))
      .sort((b, c) => dist(d, center(b)) - dist(d, center(c)))[0];
  let extra,
    active,
    path = [],
    since = 0,
    lastPoint = { ...d },
    startCash = 0;
  for (let tick = 0; tick < cap * 60; tick++) {
    if (tick % 6 === 0) {
      if (!extra || extra.fullyDown || a.isDown(extra)) extra = list.next?.target ? undefined : closest();
      const first = policy === 'landmark' && list.required.find((t) => !t.done && t.target?.campaignLandmark);
      const b = (first && first.target) || list.next?.target || extra;
      let aim = b ? center(b) : d;
      if (active !== b) {
        active = b;
        path = b ? route(t, d, b) : [];
        since = 0;
      }
      while (path.length && dist(d, path[0]) < 3.3) path.shift();
      if (path.length && dist(d, aim) > (Math.hypot(b.w, b.d) * b.cellSize) / 2 + 3) aim = path[0];
      else if (b) {
        path = [];
        let best = Infinity;
        for (const c of b.cells) {
          if (c.floor || c.state === 'gone' || c.state === 'falling') continue;
          const p = { x: b.x + (c.gx + 0.5) * b.cellSize, y: b.y + (c.gy + 0.5) * b.cellSize };
          const score = dist(d, p) + 0.55 * Math.abs(wrapAngle(Math.atan2(p.y - d.y, p.x - d.x) - d.heading));
          if (score < best) {
            best = score;
            aim = p;
          }
        }
      }
      if (dist(d, old) < 0.12 && lastCash === cash && throttle > 0) stall++;
      else stall = 0;
      old = { x: d.x, y: d.y };
      lastCash = cash;
      if (stall >= (policy === 'careful' ? 8 : 12)) {
        reverse = 9;
        panic++;
        stall = 0;
      }
      if (dist(lastPoint, d) > 4 || cash - startCash > 50) {
        since = 0;
        lastPoint = { ...d };
        startCash = cash;
      }
      if (++since > 50) {
        panic++;
        reverse = 14;
        since = 0;
        if (b) path = route(t, d, b);
      }
      if (d.heat > 59 && !cool) reverse = 9;
      if (d.heat > 59 || d.track > 76) cool = true;
      if (d.heat < 24 && d.track < 36) cool = false;
      const delta = wrapAngle(Math.atan2(aim.y - d.y, aim.x - d.x) - d.heading);
      steer = Math.max(-1, Math.min(1, delta * (policy === 'gentle' ? 1.5 : 3.6)));
      throttle = Math.abs(delta) > 1.18 ? 0 : 1;
      blade = !cool && throttle === 1 && (policy !== 'careful' || path.length < 2);
      if (reverse > 0) {
        reverse--;
        steer = (panic % 2 ? 1 : -1) * 0.65;
        throttle = -1;
        blade = false;
      }
      if (cool && throttle > 0) {
        throttle = 0;
        blade = false;
      }
    }
    const heat = d.heat,
      track = d.track,
      police = wrecks();
    stepDozer(
      d,
      {
        throttle,
        steer,
        blade,
        topSpeed: stock.topSpeed,
        accel: stock.accel,
        turnMul: stock.turnMul,
        grip: risk.slip && !roadSurfaceAt(t.network, d.x, d.y).on ? 1 - risk.slip : 1,
      },
      dt,
    );
    const out = stepWorld(t, d, fx, dt);
    if (d.heat > heat) d.heat += (d.heat - heat) * risk.heat;
    if (d.track > track && t.pile.heightAt(d.x, d.y) > 0.05) d.track += (d.track - track) * risk.track;
    const bounty = Math.max(0, wrecks() - police) * CRUISER_BOUNTY;
    survival.step(t, d, out.events, dt);
    if ((survival.engine <= 0 || d.heat >= 100) && survival.restart()) d.heat = 35;
    towAuthorityWrecks(t, d);
    combo.hit(out.events.filter((e) => e.kind === 'breach').length, stock.comboWindow);
    combo.step(dt);
    cash += (out.cash + bounty) * combo.multiplier(stock.salvageMul);
    elapsed = (tick + 1) * dt;
    a.step(dt, clock + bonus - elapsed <= dt);
    chi?.step(elapsed, t.authority);
    austin?.step(elapsed, d);
    const award = list.step(Math.floor(cash) + list.bonusPaid);
    if (award.seconds) extraTime = +elapsed.toFixed(2);
    bonus += award.seconds;
    while (cash >= (thresholds.length + 1) * 500 && thresholds.length < 50)
      thresholds.push(+elapsed.toFixed(2));
    list.required.forEach((task, i) => {
      if (task.done && times[i] === null) times[i] = +elapsed.toFixed(2);
    });
    peakHeat = Math.max(peakHeat, d.heat);
    peakTrack = Math.max(peakTrack, d.track);
    if (list.ready && elapsed < clock + bonus) {
      outcome = 'win';
      break;
    }
    if (survival.engine <= 0 || d.heat >= 100 || d.track >= 100 || elapsed >= clock + bonus) {
      outcome = survival.engine <= 0 ? 'engine' : d.heat >= 100 ? 'heat' : d.track >= 100 ? 'track' : 'clock';
      break;
    }
  }
  return {
    ...result,
    thresholds,
    extraTime,
    outcome,
    elapsed: +elapsed.toFixed(2),
    bonus,
    cash: Math.floor(cash),
    times,
    next: list.next?.short,
    detail: list.next?.detail,
    stalls: panic,
    peakHeat: Math.round(peakHeat),
    peakTrack: Math.round(peakTrack),
    engine: survival.engine,
    ms: Math.round(performance.now() - begin),
  };
}
{
  const sites = DESTINATIONS.filter((site) => !requested.size || requested.has(site.id)).sort(
    (a, b) => Number(!!b.planId) - Number(!!a.planId) || a.seed - b.seed,
  );
  if (requested.size && sites.length !== requested.size) throw Error('Unknown destination ID');
  const cases = sites.flatMap((site) => scenarios(site).map((r) => ({ site, r })));
  if (!cases.length) throw Error('No selected destination supports this weather');
  for (const [i, { site, r }] of cases.entries())
    if (i % parts === +part) {
      try {
        console.log(JSON.stringify(trial(site, r)));
      } catch (e) {
        console.log(JSON.stringify({ id: site.id, weather: r.weather, error: String(e.stack) }));
        process.exitCode = 1;
      }
    }
}
