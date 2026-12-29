import { expect } from 'vitest';
import type { CampaignLevelDef } from '../game/campaign';
import { availableTownValue, landmarkShare } from '../game/campaignValue';
import { validateTown } from './districts';
import { lotUseViolations } from './lotUseChecks';
import type { Town } from './town';

// These inputs receive two full builds in the cross-platform mode matrix.
export const MODE_SEEDS: readonly number[] = [19, 77];

export function expectPlayable(town: Town, level: CampaignLevelDef) {
  const label = `${level.id} seed ${town.seed}`;
  expect(lotUseViolations(town), label).toEqual([]);
  const report = validateTown(town);
  expect(report.ok, `${label} ${report.issues.map(i => i.detail).join('; ')}`).toBe(true);
  expect(availableTownValue(town), label).toBeGreaterThan(level.dollarTarget);
  expect(landmarkShare(town, level.landmark.structureIds), label).toBeLessThan(level.dollarTarget);
}
