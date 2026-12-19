import { expect, it } from 'vitest';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { ChicagoMission, chicagoSalvage } from './chicagoMission';

function fixture() {
  const buildings = ['river-mart', 'willis-bundle-tower', 'hancock-taper-tower'].map(archetypeId => ({
    archetypeId, cells: Array.from({ length: 10 }, () => ({ state: 'standing' })), roofs: [], floorTiles: [],
  })) as unknown as Building[];
  const authority = { level: 'full-alert', waveT: 8, roadblocksLeft: 0, roadblockT: 10 } as NonNullable<Town['authority']>;
  return { mission: new ChicagoMission(buildings), authority };
}

for (const order of ['012','021','102','120','201','210']) {
  it('requires all three settled sites in order ' + order, () => {
    const { mission, authority } = fixture();
    [...order].forEach((digit, i) => {
      const b = mission.targets[Number(digit)].building;
      b.cells.slice(0, 9).forEach(cell => cell.state = 'gone');
      b.cells[9].state = 'falling';
      mission.step(i, authority);
      expect(mission.down).toBe(i);
      b.cells[9].state = 'gone';
      mission.step(i, authority);
      expect(mission.down).toBe(i + 1);
      expect(mission.ready).toBe(i === 2);
      expect(authority.waveT).toBe(0);
      expect(authority.roadblocksLeft).toBe(i ? 1 : 0);
    });
    expect(mission.notices).toHaveLength(5);
    expect(mission.progress).toBe(1);
  });
}

it('credits simultaneous 90% collapses once and respects offline dispatch', () => {
  const { mission, authority } = fixture();
  authority.level = 'offline';
  for (const t of mission.targets.slice(0, 2)) {
    t.building.cells.slice(0, 9).forEach(cell => cell.state = 'gone');
  }
  mission.step(1, authority);
  mission.step(5, authority);
  expect(mission.down).toBe(2);
  expect(mission.notices[0]).toContain('spelling');
  expect(authority.waveT).toBe(8);
  expect(authority.roadblocksLeft).toBe(0);
});

it('tapers Chicago escrow at each bracket without rounding away small credits', () => {
  expect([0, 14_999, 15_000, 15_009, 15_010, 165_000, 165_100, 1_665_000, 2_000_000]
    .map(chicagoSalvage)).toEqual([0, 14_999, 15_000, 15_000, 15_001, 30_000, 30_001, 45_000, 45_000]);
});
