import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { authorityProfile } from '../game/authority';
import { SIM_DT } from '../game/constants';
import { parseSessionFromSearch } from '../game/session';
import { trafficDemand } from '../game/trafficPreference';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, policeActive, trafficConfigFor } from '../vehicle/traffic';
import { biomeById } from '../world/biomes';
import { climateById } from '../world/climate';
import { countyAt, countyEnvironment } from '../world/counties';
import { regionalPlacement } from '../world/regionalCatalog';
import { regionById } from '../world/regions';
import { roadSurfaceAt } from '../world/roads';
import { traversalAt } from '../world/terrain';
import { createTown } from '../world/town';
import { createAuthority } from './authority';
import { stepWorld } from './worldSim';

describe('Time Challenge access on authored streets', () => {
  for (const [state, index, preference] of [['IL', 6, 'deserted'], ['HI', 4, 'gridlock']] as const) {
    it(state + index + ' admits a mobile response with ordinary traffic and keeps spawn clear', () => {
      const region = regionById('US-' + state)!;
      const { seed, level } = countyAt(region.id, index)!;
      const env = countyEnvironment(region, index);
      const town = createTown({
        seed, district: 'd10', campaign: level, season: 'summer', weather: 'clear',
        biome: biomeById(env.biomeId), climate: climateById(env.climateId), regional: regionalPlacement(region, index),
      });
      const rules = parseSessionFromSearch('?mode=challenge&region=' + region.id + '&county=' + index + '&traffic=' + preference);
      const config = trafficConfigFor(town);
      expect(rules.traffic).toBeUndefined();
      const civilians = trafficDemand(config.civilians, rules.kind, preference);
      expect(civilians).toBe(config.civilians);
      town.traffic = createTraffic(town, { ...config, civilians });
      expect(town.traffic).toBeTruthy();
      const response = authorityProfile(level.index, { metro: !!town.cityDecor && level.id === 'city-downtown', challenge: true });
      const dispatch = createAuthority(town, response);
      town.authority = dispatch;
      const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
      const particles = new ParticlePool();
      const units = () => town.vehicles.filter(v => v.traffic?.role === 'police');
      expect(town.vehicles.some(v => v.traffic?.role === 'civilian')).toBe(true);
      expect(policeActive(town)).toBe(0);
      if (response.garrison.lines) expect(units().length).toBeGreaterThan(0);
      for (const v of units()) {
        expect(Math.hypot(v.x - d.x, v.y - d.y)).toBeGreaterThan(15);
        expect(traversalAt(town.surface, v.x, v.y)).toBe('open');
      }

      // Start at dispatch, keeping civilian vehicles, posted defenders and all gateway checks.
      dispatch.waveT = 0;
      const entered = new Map<number, {x: number; y: number}>();
      let moving = false;
      for (let i = 0; i < 2 / SIM_DT && !moving; i++) {
        stepWorld(town, d, particles, SIM_DT);
        for (const v of units()) {
          if (v.traffic!.post) continue;
          const start = entered.get(v.id);
          if (start) {
            if (Math.hypot(v.x - start.x, v.y - start.y) > 2) moving = true;
            continue;
          }
          expect(Math.hypot(v.x - d.x, v.y - d.y)).toBeGreaterThan(10);
          expect(traversalAt(town.surface, v.x, v.y)).toBe('open');
          expect(roadSurfaceAt(town.network, v.x, v.y).on).toBe(true);
          entered.set(v.id, { x: v.x, y: v.y });
        }
      }
      expect(dispatch.waves).toBe(1);
      expect(entered.size).toBeGreaterThan(0);
      expect(entered.size).toBeLessThanOrEqual(response.waveSize);
      expect(moving).toBe(true);
    });
  }
});
