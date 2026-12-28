import { describe, expect, it } from 'vitest';
import { authorityNotice, authorityProfile } from '../game/authority';
import { SIM_DT } from '../game/constants';
import { createBuildingFromArchetype } from '../structure/building';
import { createDozer } from '../vehicle/dozer';
import { createTraffic } from '../vehicle/traffic';
import { DISTRICT, REGIONS } from '../world/regions';
import { RoadBuilder } from '../world/roads';
import { SEASONS } from '../world/season';
import { createTown } from '../world/town';
import { createAuthority, stepAuthority } from './authority';
import { CiaDetail } from './cia';
import { PileField } from './pile';

function street() {
  const town = createTown({ seed: 27, populate: (t) => t });
  town.regionId = 'US-DC';
  const b = new RoadBuilder();
  const a = b.node(0, 16),
    z = b.node(32, 16);
  b.segment(a, z, [a, z], { roadClass: 'commercial', width: 5.6 });
  town.network = b.finish();
  town.pile = new PileField(0, 0, 32, 32);
  const traffic = (town.traffic = createTraffic(town, { civilians: 0, city: true }, true)!);
  const radio = (town.authority = createAuthority(town, authorityProfile(6)));
  const detail = (radio.cia = CiaDetail.forTown(town)!);
  const d = createDozer(5, 16, 0);
  const advance = (seconds: number) => {
    for (let n = 0; n < Math.round(seconds / SIM_DT); n++) stepAuthority(town, d, SIM_DT);
  };
  advance(SIM_DT);
  return { town, d, detail, radio, traffic, advance };
}

describe('CIA foot surveillance', () => {
  it('is exclusive to the District, in every season, even on deserted streets', () => {
    const { town, detail } = street();
    expect(detail.agents).toHaveLength(2);
    for (const season of SEASONS) {
      town.season = season;
      for (const region of [...REGIONS, DISTRICT]) {
        town.regionId = region.id;
        expect(!!CiaDetail.forTown(town)).toBe(region.id === 'US-DC');
      }
    }
    for (const region of ['US-WA', 'CA-ON', 'US-VA', 'US-MD', 'DC', 'Washington', undefined]) {
      town.regionId = region;
      expect(CiaDetail.forTown(town)).toBeUndefined();
    }
    town.regionId = DISTRICT.id;
    expect(CiaDetail.forTown({ ...town, authority: undefined })).toBeUndefined();
    expect(CiaDetail.forTown({ ...town, traffic: null })).toBeUndefined();
  });
  it('walks the pavement before the driver moves and shares one report and cooldown', () => {
    const { d, detail, radio, advance, traffic } = street();
    const before = detail.agents.map((p) => p.x);
    advance(3);
    for (const [i, p] of detail.agents.entries()) {
      expect(p.x).not.toBe(before[i]);
      expect(p.path.kind).toBe('sidewalk');
      expect(p.watch).toBe(0);
    }
    const next = radio.waveT;
    d.odo = 1;
    advance(2.1);
    expect(detail.agents.filter((p) => p.watch)).toHaveLength(1);
    expect(detail.reports).toBe(0);
    advance(0.4);
    expect(detail.reports).toBe(1);
    expect(radio.waveT).toBeCloseTo(next - 2.5 - 3);
    expect(radio.cues).toContain('cia-report');
    expect(authorityNotice('cia-report', radio.profile)).toContain('CIA');
    expect(traffic.policeQueued).toBe(0);
    advance(3);
    expect(detail.reports).toBe(1);
  });
  it('cancels a sighting behind real cover and requires a fresh continuous view', () => {
    const { d, detail, town, advance } = street();
    d.odo = 1;
    advance(1.75);
    expect(detail.agents.some((p) => p.watch > 1.5)).toBe(true);
    const wall = createBuildingFromArchetype('bakery', 'COVER', 7, 13);
    town.buildings.push(wall);
    advance(1.1);
    expect(detail.agents.every((p) => p.watch === 0)).toBe(true);
    expect(detail.reports).toBe(0);
    wall.retired = true;
    advance(1.6);
    expect(detail.reports).toBe(0);
    advance(1.1);
    expect(detail.reports).toBe(1);
  });
  it('respects rubble, elevated decks and disappearing sightlines on the transmission step', () => {
    const { d, town, advance, detail } = street();
    d.odo = 2;
    advance(2.38);
    town.pile.height.fill(1);
    advance(0.2);
    expect(detail.reports).toBe(0);
    town.pile.height.fill(0);
    d.deckId = 'overpass';
    advance(3);
    expect(detail.reports).toBe(0);
    d.deckId = undefined;
    d.x = 31;
    d.y = 1;
    advance(0.5);
    expect(detail.agents.every((p) => !p.watch && Math.hypot(p.x - d.x, p.y - d.y) > 14)).toBe(true);
  });
  it('breaks observation and runs when the dozer closes in', () => {
    const { d, advance, detail } = street();
    d.odo = 2;
    advance(1.6);
    const p = detail.agents.find((p) => p.watch)!;
    d.x = p.x - 2;
    d.y = p.y;
    const gap = p.x - d.x;
    advance(0.48);
    expect(p.watch).toBe(0);
    expect(p.evade).toBeGreaterThan(0);
    expect(p.x - d.x).toBeGreaterThan(gap);
    expect(detail.reports).toBe(0);
  });
  it('withdraws with command HQ offline and cannot call reinforcements', () => {
    const { d, advance, radio, detail, traffic } = street();
    d.odo = 2;
    advance(2);
    radio.level = 'offline';
    radio.waves++;
    advance(1.5);
    expect(detail.agents).toHaveLength(0);
    expect(detail.reports).toBe(0);
    expect(traffic.policeQueued).toBe(0);
  });
});
