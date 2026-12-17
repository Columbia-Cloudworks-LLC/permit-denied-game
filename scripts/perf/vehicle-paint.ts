/** Paired Node CPU probe. Same live poses, full-detail vs county-scale geometry
 * reuse. Excludes simulation, culling, unrelated artwork and GPU submission. */
import { writeFileSync } from 'node:fs';
import { ParticlePool } from '../../src/fx/particles';
import { authorityProfile } from '../../src/game/authority';
import { SIM_DT } from '../../src/game/constants';
import { DrawCache, type CachedDraw } from '../../src/render/drawCache';
import { setSunlight, sunlightFor } from '../../src/render/lighting';
import { drawVehicleAssembly, vehiclePaint, vehicleRenderGroups } from '../../src/render/modularVehicle';
import { ShadowLayer } from '../../src/render/shadowLayer';
import { createAuthority } from '../../src/sim/authority';
import type { WorldEvent } from '../../src/structure/types';
import { createDozer } from '../../src/vehicle/dozer';
import { createTraffic, settleTraffic, stepTraffic, trafficConfigFor } from '../../src/vehicle/traffic';
import type { VehicleState } from '../../src/vehicle/types';
import { stepVehicleWorld } from '../../src/vehicle/world';
import { biomeById } from '../../src/world/biomes';
import { climateById } from '../../src/world/climate';
import { countyAt, countyEnvironment } from '../../src/world/counties';
import { screenAabbVisible, worldToScreen } from '../../src/world/iso';
import { placementForRules } from '../../src/game/overworld';
import { regionById } from '../../src/world/regions';
import { createTown } from '../../src/world/town';

const regionId = 'US-MN', county = 6, warm = 40, n = 180, mult = 1.5;
const width = 1600, height = 900, zoom = .86;
const region = regionById(regionId)!;
const env = countyEnvironment(region, county);
const { level, seed } = countyAt(regionId, county)!;
const town = createTown({
    seed, district: 'd30', campaign: level, biome: biomeById(env.biomeId), climate: climateById(env.climateId),
    regional: placementForRules({ regionId: region.id, countyIndex: county }), season: 'summer', weather: 'clear',
});
const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
const particles = new ParticlePool();
const config = trafficConfigFor(town);
config.civilians = Math.round(config.civilians * mult);
town.traffic = createTraffic(town, config);
if (!town.traffic) throw Error('No traffic exits');
town.authority = createAuthority(town, authorityProfile(level.index, { metro: false, challenge: false }));
setSunlight(sunlightFor(town.climate, town.weather, town.look, 'golden-hour'));
const aim = worldToScreen(dozer.x, dozer.y, .4);
const visible = (group: ReturnType<typeof vehicleRenderGroups>[number], pad?: number) =>
    screenAabbVisible(group.bounds, width, height, aim.x * zoom, aim.y * zoom, zoom, pad);

interface Subject { v: VehicleState; groups: ReturnType<typeof vehicleRenderGroups> }
function probe(standard: boolean) {
    const cache = new DrawCache(), shadows = new ShadowLayer();
    const trace: { visible: number; casters: number; repainted: number; prepareMs: number; shadowMs: number }[] = [];
    function frame(subjects: Subject[], measure: boolean) {
        const start = performance.now();
        const commands: (CachedDraw & { depth: number })[] = [];
        for (const { v, groups } of subjects) {
            // The close-up branch repaints from the exact pose and rolling spoke.
            const { model, version, offsetX, offsetY } = vehiclePaint(v, standard ? zoom : 2, dozer);
            shadows.vehicle(model, version, offsetX, offsetY);
            for (const { roots, depth } of groups) {
                commands.push({ key: v.id + ':' + roots.join(','), version, offsetX, offsetY, depth,
                    run: g => drawVehicleAssembly(g, model, roots, model !== v) });
            }
        }
        const before = performance.now();
        shadows.submit(zoom);
        const after = performance.now();
        cache.draw(commands.sort((a, b) => a.depth - b.depth));
        const end = performance.now();
        if (measure) trace.push({ visible: commands.length, casters: subjects.length, repainted: cache.rebuilt,
            prepareMs: before - start + end - after, shadowMs: after - before });
    }
    function report() {
        cache.clear();
        shadows.clear();
        cache.root.destroy();
        shadows.root.destroy({ children: true });
        const mean = (key: keyof typeof trace[number]) => trace.reduce((sum, t) => sum + t[key], 0) / trace.length;
        return { visible: mean('visible'), casters: mean('casters'), repainted: mean('repainted'),
            prepareMs: mean('prepareMs'), shadowMs: mean('shadowMs'), trace };
    }
    return { frame, report };
}

const full = probe(false), countyView = probe(true);
for (let i = 0; i < warm + n; i++) {
    const batch: WorldEvent[] = [];
    stepTraffic(town, dozer, SIM_DT);
    stepVehicleWorld(town, dozer, particles, batch, SIM_DT);
    settleTraffic(town, dozer, batch, SIM_DT);
    const subjects: Subject[] = [];
    for (const v of town.vehicles) if (v.traffic) {
        const groups = vehicleRenderGroups(v);
        if (groups.some(g => visible(g, 240))) subjects.push({ v, groups: groups.filter(g => visible(g)) });
    }
    for (const run of i % 2 ? [full, countyView] : [countyView, full]) run.frame(subjects, i >= warm);
}
const result = { regionId, county, seed, warm, n, mult, width, height, zoom, config, node: process.version,
    full: full.report(), countyView: countyView.report() };
const json = JSON.stringify(result);
if (process.env.OUT) writeFileSync(process.env.OUT, json);
else console.log(json);
