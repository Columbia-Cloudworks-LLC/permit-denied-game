import { afterEach, expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { ArcadeRun } from '../game/arcade';
import { MapObjectives } from '../game/objectives';
import { authorityProfile } from '../game/authority';
import { createAuthority } from '../sim/authority';
import { createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { archetypeById, validateBuildingDefinition } from './archetypes';
import { distanceToGround } from './estateGround';
import { estateHouse } from './estatePlans';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { countyAt as countyCard } from './countyCards';
import { countyAt, countyEnvironment } from './counties';
import { DESTINATIONS } from './destinations';
import { applyProfile } from './placeProfiles';
import { validateTown } from './districts';
import { regionalPlacement } from './regionalCatalog';
import { REGIONS } from './regions';
import { publicStreetsReachable } from './roads';
import { SURFACE_ID } from './terrain';
import { createTown, type Town } from './town';

// A full run generates the maps synchronously. Give the Vitest worker a
// turn between maps to receive the runner's progress acknowledgments.
afterEach(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

// An open route must exist even with liquid water. Then remove each town or
// inspection lane in turn and look for off-road shortcuts, including over ice.
function reachable(t: Town, cut?: { x: number; y: number; radius: number }) {
  const { surface, ox, oy, cols, rows } = t.surface;
  const start = Math.floor(t.spawnX - ox) + Math.floor(t.spawnY - oy) * cols;
  const goal = t.buildings.find(b => b.campaignLandmark)!;
  const seen = new Uint8Array(surface.length), queue = new Int32Array(surface.length);
  const frozen = cut && t.climate.allowsSnow;
  let head = 0, tail = 1;
  queue[0] = start;
  seen[start] = 1;
  while (head < tail) {
    const i = queue[head++], x = i % cols, y = Math.floor(i / cols);
    if (y + oy <= goal.y + goal.d * goal.cellSize && Math.abs(x + ox - goal.x) < 4) return true;
    for (const j of [x ? i - 1 : -1, x + 1 < cols ? i + 1 : -1, i - cols, i + cols]) {
      if (j < 0 || j >= rows * cols || seen[j]) continue;
      seen[j] = 1;
      if (cut && Math.floor(j / cols) + oy === cut.y && Math.abs(j % cols + ox - cut.x) <= cut.radius) continue;
      const id = surface[j];
      if (id === SURFACE_ID.rock || id === SURFACE_ID['forest-core'] || (!frozen && id === SURFACE_ID.water)) continue;
      queue[tail++] = j;
    }
  }
  return false;
}

it('keeps the compact standalone challenge accessible without a rear street', () => {
  const campaign = campaignLevelById('governors-mansion');
  const t = createTown({ district: 'd30', campaign, seed: 19 });
  expect(t.estateApproach).toBeUndefined();
  expect.soft(t.buildings).toHaveLength(campaign.generation.buildingCount + 1);
  expect.soft(validateTown(t).issues).toEqual([]);
  const publicRoads = t.network.segments.filter(seg => seg.roadClass !== 'driveway');
  const nodes = new Set(publicRoads.flatMap(seg => [seg.startId, seg.endId]));
  expect.soft(publicRoads.length).toBe(nodes.size - 1);
});

const capitols = DESTINATIONS.filter(site => site.index === 7 && (site.primary || site.country === 'CA'));
it.each(capitols)('$name preserves the destination and its approach', site => {
  const region = REGIONS.find(r => r.id === site.regionId)!;
  const c = countyAt(region.id, 7, site.id)!, env = countyEnvironment(region, 7, site.id);
  const regional = regionalPlacement(region, 7);
  if (site.primary && site.planId) expect(regional.cityPlan?.id).toBe(site.planId);
  applyProfile(regional, site);
  const t = createTown({ district: 'd30', campaign: c.level, seed: c.seed, regional,
    biome: biomeById(env.biomeId), climate: climateById(env.climateId) });
  expect(t.regionId).toBe(region.id);
  if (region.country === 'CA') {
    expect(countyCard(region.id, 7, site.id)?.level.timeLimit).toBe(c.level.timeLimit);
    expect(t.buildings.find(b => b.campaignLandmark)?.archetypeId).toBe(c.level.landmark.buildingId);
    if (site.planId) {
      expect(regional.cityPlan?.id).toBe(site.planId);
      expect(t.estatePlan).toBeUndefined();
      expect(validateTown(t).issues).toEqual([]);
      return;
    }
    expect(c.level.timeLimit).toBe(225);
  }
  const { gate, villages } = t.estateApproach!;
  const report = validateTown(t);
  expect.soft(t.diagnostic.issues).toEqual([]);
  expect.soft(report.issues).toEqual([]);
  expect.soft(report.footprintIssues).toEqual([]);
  expect.soft(publicStreetsReachable(t.network, t.spawnX, t.spawnY)).toBe(true);
  expect.soft(t.spawnY).toBeGreaterThan(villages.at(-1)!.south);
  expect.soft(reachable(t), 'estate access').toBe(true);
  expect.soft(reachable(t, { x: gate.x, y: gate.y - 17, radius: 7 }), 'gate bypass').toBe(false);

  const island = region.id === 'US-HI';
  const objectives = new MapObjectives(t, new ArcadeRun(t), c.level, island ? 'honolulu-capitol' : undefined);
  const office = objectives.required.find(task => task.short === 'Permit office')?.target;
  expect.soft(office?.y, 'permit office on the grounds').toBeLessThan(gate.y);
  if (!island) expect.soft(office?.archetypeId).toBe('mansion-admin-wing');

  t.traffic = createTraffic(t, trafficConfigFor(t), true);
  const guard = createAuthority(t, authorityProfile(7));
  const home = t.buildings.find(b => b.campaignLandmark)!;
  const sentries = guard.lines.filter(l => l.target === home).flatMap(l => l.slots.filter(s => s.unit));
  expect.soft(sentries.length, 'residence defended').toBeGreaterThan(0);
  if (!island) {
    const { X, Y, w, d, arms, pads, landscape } = t.estatePlan!;
    const estateRoads = t.network.segments.filter(seg => seg.points.some(p => p.y < Y + 57.9));
    expect.soft(estateRoads.every(seg => seg.roadClass === 'driveway'), 'road behind residence').toBe(true);
    expect.soft(estateRoads.length).toBe(landscape.driveIds.length);
    const ends = new Set(estateRoads.flatMap(seg => [seg.startId, seg.endId]));
    expect.soft(ends.size, 'private drives must form a tree').toBe(estateRoads.length + 1);
    const outside = landscape.lanes.flatMap(l => l.points).filter(p => p.y < 49 &&
      distanceToGround(t.estatePlan!, X + p.x, Y + p.y) > -0.7);
    expect.soft(outside, 'drive crosses the wall').toEqual([]);
    expect.soft(landscape.lanes).toHaveLength(7);
    const clipped = landscape.lanes.flatMap(l => l.points).some(p =>
      t.buildings.some(b => X+p.x > b.x && X+p.x < b.x+b.w*b.cellSize &&
        Y+p.y > b.y && Y+p.y < b.y+b.d*b.cellSize));
    expect.soft(clipped, 'private lane through a building').toBe(false);
    expect.soft(sentries.some(s => Math.abs(s.post.y - Y - 51) < 1), 'south apron').toBe(true);
    expect.soft(sentries.some(({post}) => post.y > Y + 5 && post.y < Y + 47), 'vehicles in gardens').toBe(false);
    expect.soft([home.w, home.d]).toEqual([w,d]);
    const def = estateHouse(t.estatePlan!, archetypeById(home.archetypeId));
    expect.soft(validateBuildingDefinition(def)).toEqual([]);
    const cells = def.footprint[0].join('').replaceAll('.', '').length;
    expect.soft(cells).toBe(8 * 7 + arms.reduce((sum, r) => sum + r.w * r.d, 0));
    expect.soft(cells).toBeLessThan(w * d);
    expect.soft(arms.length).toBeGreaterThanOrEqual(2);
    for (const pad of Object.values(pads)) {
      expect.soft(t.buildings.some(b => Math.hypot(b.x - X - pad.x, b.y - Y - pad.y) < .01), 'missing outbuilding').toBe(true);
    }
  }
  const deployed = (x: number, y: number) => guard.lines.some(l => l.slots.some(s =>
    !!s.unit && Math.hypot(s.post.x - x, s.post.y - y) < 6));
  const barrier = (x: number, y: number) => t.props.some(p => p.assetId === 'chain-link-gate' &&
    Math.hypot(p.x + p.w / 2 - x, p.y + p.d / 2 - y) < 1);
  expect.soft(deployed(gate.x, gate.y + 10), 'checkpoint crew').toBe(true);
  expect.soft(barrier(gate.x, gate.y) && barrier(gate.x, gate.y - 17), 'double barrier').toBe(true);
  expect.soft(Math.abs(guard.hq!.y - gate.y)).toBeLessThan(18);
  for (const v of villages) {
    const homes = t.buildings.filter(b => b.y > v.north - 14 && b.y < v.south + 14);
    expect.soft(homes.length, v.name).toBeGreaterThanOrEqual(14);
    // Reject straight through streets and rows of homes copied along a grid.
    const main = t.network.segments.filter(s => s.roadClass === 'rural').flatMap(s => s.points)
      .filter(p => p.y > v.north && p.y < v.south);
    expect.soft(main.some(p => Math.abs(p.x - v.x) > 2), v.name + ' bend').toBe(true);
    const centers = homes.map(b => Math.round(b.x + b.w * b.cellSize / 2));
    expect.soft(new Set(centers).size, v.name + ' frontage').toBeGreaterThan(8);
    if (!island) {
      const onCourt = t.props.filter(p => Math.abs(p.x + p.w / 2 - v.court!.x) < 5.8 &&
        Math.abs(p.y + p.d / 2 - v.court!.y) < 3.5);
      expect.soft(onCourt.map(p => p.assetId), v.name + ' court').toEqual([]);
    }
    expect.soft(deployed(v.x, v.south - 9), v.name + ' crew').toBe(true);
    expect.soft(barrier(v.x, v.north - 5), v.name + ' barrier').toBe(true);
    expect.soft(reachable(t, { x: v.x, y: v.north + 12, radius: 68 }), v.name + ' bypass').toBe(false);
  }
}, 30000);
