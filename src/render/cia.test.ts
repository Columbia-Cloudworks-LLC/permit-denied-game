import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { authorityProfile } from '../game/authority';
import { SIM_DT } from '../game/constants';
import { CiaDetail } from '../sim/cia';
import { createAuthority } from '../sim/authority';
import { createDozer } from '../vehicle/dozer';
import { createTraffic } from '../vehicle/traffic';
import { makeCurveCrossFixture } from '../world/roads';
import { createTown } from '../world/town';
import { agentEmission, submitAgents } from './cia';
import type { Daylight } from './lighting';
import { TRIP_LIGHT } from './tripLight';

it('maps the actual trip choices to night, faint twilight and unlit daylight', () => {
  const output = Object.entries(TRIP_LIGHT).map(([sky, label]) => [label, agentEmission(sky as Daylight)]);
  const byName = Object.fromEntries(output);
  expect(byName.Night).toBe(1);
  expect(byName.Sunrise).toBeGreaterThan(0);
  expect(byName.Sunrise).toBeLessThanOrEqual(0.05);
  expect(byName.Sunset).toBe(byName.Sunrise);
  expect(byName.Day).toBe(0);
  for (const sky of ['overcast', 'default', 'morning', 'late-afternoon'] as const)
    expect(agentEmission(sky)).toBe(0);
});

it('caches lighting per pose, culls hidden agents and removes the luminous geometry on a return to day', () => {
  const town = createTown({ seed: 27, populate: (t) => t });
  town.regionId = 'US-DC';
  town.network = makeCurveCrossFixture();
  town.traffic = createTraffic(town, { civilians: 0, city: true }, true);
  town.authority = createAuthority(town, authorityProfile(6));
  const detail = CiaDetail.forTown(town)!;
  detail.step(town, createDozer(5, 10, 0), SIM_DT);
  expect(detail.agents.length).toBeGreaterThan(0);
  const view = (sky: Daylight, visible = true) => {
    const pieces: { width: number; depth: number; version?: string | number }[] = [];
    submitAgents(
      detail,
      sky,
      () => visible,
      (cmd) => {
        const g = new Graphics();
        cmd.run(g);
        pieces.push({ width: g.getLocalBounds().width, depth: cmd.depth, version: cmd.version });
        g.destroy();
      },
    );
    return pieces;
  };
  const day = view('midday'),
    dawn = view('early-morning'),
    night = view('night');
  expect(view('night', false)).toEqual([]);
  expect(night[0].width).toBeGreaterThan(day[0].width + 10);
  expect(night[0].depth).toBe(day[0].depth);
  expect(new Set([day[0].version, dawn[0].version, night[0].version]).size).toBe(3);
  expect(view('midday')).toEqual(day);
});
