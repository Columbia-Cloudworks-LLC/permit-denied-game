import { describe, expect, it } from 'vitest';
import {
  AUTHORITY_UNITS, BRACE_FULL, RUN_BASE, COMMAND_HQ_IDS, DEGRADED_AT, RELIEF_MAX_ACTIVE, RELIEF_SECONDS,
  authorityNotice, chargeForce, authorityProfile, authorityReadout, frontState, responseLevel, waveInterval, waveStrength,
  type AuthorityCue,
} from './authority';
import { campaignBriefingText } from './campaignRun';
import { CAMPAIGN_LEVELS } from './campaign';
import { VEHICLES } from '../vehicle/definitions';

const counties = [1, 2, 3, 4, 5, 6, 7].map(index => authorityProfile(index));

describe('authority ladder', () => {
  it('climbs four tiers over the seven counties, each with its own Command HQ', () => {
    expect(counties.map(p => p.tier)).toEqual(['local', 'local', 'state', 'state', 'tactical', 'tactical', 'guard']);
    expect(counties.map(p => p.hq.buildingId)).toEqual([
      'sheriff-substation', 'sheriff-substation', 'state-patrol-barracks', 'state-patrol-barracks',
      'incident-command-post', 'incident-command-post', 'guard-fob',
    ]);
    expect(new Set(counties.map(p => p.hq.buildingId))).toEqual(new Set(COMMAND_HQ_IDS));
  });

  it('never eases off from one county to the next', () => {
    for (let i = 1; i < counties.length; i++) {
      expect(counties[i]!.maxActive, `county ${i + 1}`).toBeGreaterThan(counties[i - 1]!.maxActive);
      expect(counties[i]!.waveSize).toBeGreaterThanOrEqual(counties[i - 1]!.waveSize);
      expect(counties[i]!.waveInterval).toBeLessThanOrEqual(counties[i - 1]!.waveInterval);
      expect(counties[i]!.firstWave).toBeLessThanOrEqual(counties[i - 1]!.firstWave);
    }
  });

  it('halts dispatch outright in Counties 1-2 and leaves stragglers above them', () => {
    expect(counties.slice(0, 2).map(p => p.hqDown.maxActive)).toEqual([0, 0]);
    for (const p of counties.slice(2)) {
      expect(p.hqDown.maxActive, p.tier).toBeGreaterThan(0);
      expect(p.hqDown.maxActive).toBeLessThan(p.maxActive / 2);
      expect(p.hqDown.intervalMul).toBeGreaterThan(1);
    }
  });

  it('fields only vehicles that exist, ground units all', () => {
    const ids = new Set(VEHICLES.map(v => v.id));
    for (const p of counties) for (const [id] of p.units) {
      expect(ids.has(id), id).toBe(true);
      expect(AUTHORITY_UNITS[id], id).toBeDefined();
    }
    expect(counties.filter(p => p.spotter).map(p => p.county)).toEqual([5, 6]);
    expect(counties.filter(p => p.roadblocks > 0).map(p => p.county)).toEqual([3, 4, 5, 6, 7]);
  });

  it('answers harder in an authored city and clamps a stray county index', () => {
    const metro = authorityProfile(6, { metro: true });
    expect(metro.maxActive).toBe(counties[5]!.maxActive + 1);
    expect(metro.waveInterval).toBeLessThan(counties[5]!.waveInterval);
    expect(authorityProfile(0).county).toBe(1);
    expect(authorityProfile(99).county).toBe(7);
    expect(authorityProfile(Number.NaN).county).toBe(1);
  });

  it('runs the Guard relief clock only at a Time Challenge capitol', () => {
    expect(authorityProfile(7, { challenge: true }).relief).toBe(RELIEF_SECONDS);
    expect(authorityProfile(7).relief).toBeUndefined();
    expect(authorityProfile(6, { challenge: true }).relief).toBeUndefined();
  });
});

describe('hardy units and the brace', () => {
  const unit = (id: string) => AUTHORITY_UNITS[id]!;
  const TOP = 10;
  // `dozerPushMass` for a stock machine: 8, plus half again at full speed.
  const stock = (share: number, bladeDown = false, cut = 0, runUp = 1) => chargeForce(8 * (1 + share * 0.5), share * TOP, bladeDown, cut, TOP, runUp);

  it('makes the Guard tougher, heavier and harder-hitting than anything below it', () => {
    const cruiser = unit('police-cruiser');
    for (const id of ['guard-humvee', 'guard-troop-truck']) {
      expect(unit(id).hits, id).toBeGreaterThanOrEqual(cruiser.hits * 2);
      expect(unit(id).heft, id).toBeGreaterThanOrEqual(2);
      expect(unit(id).ram, id).toBeGreaterThan(unit('tactical-van').ram);
    }
    expect(unit('guard-troop-truck').brace).toBeGreaterThan(unit('tactical-van').brace);
    expect(unit('guard-humvee').recoil).toBeLessThan(cruiser.recoil);
    expect(unit('guard-humvee').flanks).toBe(true);
  });

  it('splits the roles: trucks and vans hold lines, Humvees and patrol cars hunt', () => {
    expect(Object.values(AUTHORITY_UNITS).filter(u => u.holds).map(u => u.id).sort()).toEqual(['guard-troop-truck', 'tactical-van']);
    for (const u of Object.values(AUTHORITY_UNITS)) if (u.holds) expect(u.brace, u.id).toBeGreaterThan(0);
  });

  it('keeps troop trucks for blocking: Guard waves are Humvees, the fastest unit there is', () => {
    expect(counties[6]!.units.map(([id]) => id)).toEqual(['guard-humvee']);
    expect(counties[6]!.garrison.unit).toBe('guard-troop-truck');
    const humvee = unit('guard-humvee');
    for (const u of Object.values(AUTHORITY_UNITS)) if (u !== humvee) expect(u.pace, u.id).toBeLessThan(humvee.pace);
    expect(humvee.pace).toBeGreaterThanOrEqual(1.3);
  });

  it('lets only the Humvee bully the dozer, and turn it by a few degrees at most', () => {
    expect(Object.values(AUTHORITY_UNITS).filter(u => u.shove > 0 || u.twist > 0).map(u => u.id)).toEqual(['guard-humvee']);
    expect(unit('guard-humvee').shove).toBeLessThanOrEqual(0.5);
    expect(unit('guard-humvee').twist).toBeLessThanOrEqual(0.08);
  });

  it('garrisons lines only in the tactical and Guard counties', () => {
    expect(counties.map(p => p.garrison.lines)).toEqual([0, 0, 0, 0, 2, 2, 4]);
    for (const p of counties) expect(!!unit(p.garrison.unit)?.holds, p.tier).toBe(p.garrison.lines > 0);
  });

  it('measures a charge against a stock dozer flat out with the blade up', () => {
    expect(BRACE_FULL).toBe(12);
    expect(stock(1)).toBeCloseTo(1, 5);
    expect(stock(0)).toBe(0);
    expect(chargeForce(12, -3, true, 0.5, TOP)).toBe(0);
  });

  it('stalls a slow dozer on a Guard truck and lets a fast one through', () => {
    const truck = unit('guard-troop-truck').brace, van = unit('tactical-van').brace;
    expect(stock(0.5)).toBeLessThan(truck);
    expect(stock(0.7)).toBeLessThan(truck);
    expect(stock(0.9)).toBeGreaterThanOrEqual(truck);
    // A van line is a lighter thing: a little over half speed carries it.
    expect(stock(0.4)).toBeLessThan(van);
    expect(stock(0.6)).toBeGreaterThanOrEqual(van);
  });

  it('wants a run-up: flat out from a standing start is under half a charge', () => {
    const truck = unit('guard-troop-truck').brace, van = unit('tactical-van').brace;
    expect(stock(1, false, 0, 0)).toBeCloseTo(RUN_BASE, 5);
    // No speed, blade or not, breaks a Guard truck or a van line from a standing start.
    expect(stock(1, true, 0, 0)).toBeLessThan(truck);
    expect(stock(1, false, 0, 0)).toBeLessThan(van);
    // Half a run-up does it with the blade down, and only just fails with it up.
    expect(stock(1, true, 0, 0.5)).toBeGreaterThanOrEqual(truck);
    expect(stock(0.9, false, 0, 0.4)).toBeLessThan(truck);
    // Enough Ballast & Torque shoves it aside anyway.
    expect(stock(1, true, 0.6, 0)).toBeGreaterThanOrEqual(truck);
  });

  it('counts a lowered blade and Ballast & Torque as force, so less speed will do', () => {
    const truck = unit('guard-troop-truck').brace;
    expect(stock(0.7, true)).toBeGreaterThanOrEqual(truck);
    expect(stock(0.55, false, 0.6)).toBeGreaterThanOrEqual(truck);
    expect(stock(0.3, true, 0.98)).toBeLessThan(truck);
  });
});

describe('response level', () => {
  it('goes Full Alert, Degraded, then Offline only once the HQ has settled', () => {
    expect(responseLevel(0, false)).toBe('full-alert');
    expect(responseLevel(DEGRADED_AT, false)).toBe('degraded');
    expect(responseLevel(1, false)).toBe('degraded');
    expect(responseLevel(1, true)).toBe('offline');
  });

  it('slows the cadence as the HQ comes down and speeds it under a spotter', () => {
    const p = counties[4]!;
    expect(waveInterval(p, 'degraded', false)).toBeGreaterThan(waveInterval(p, 'full-alert', false));
    expect(waveInterval(p, 'offline', false)).toBeGreaterThan(waveInterval(p, 'degraded', false));
    expect(waveInterval(p, 'full-alert', true)).toBeLessThan(waveInterval(p, 'full-alert', false));
  });

  it('sizes waves by state, and by the relief convoy once it lands', () => {
    const p = counties[6]!;
    expect(waveStrength(p, 'full-alert')).toEqual({ maxActive: p.maxActive, waveSize: p.waveSize });
    expect(waveStrength(p, 'offline')).toEqual(p.hqDown);
    expect(waveStrength(p, 'full-alert', true).maxActive).toBe(RELIEF_MAX_ACTIVE);
    expect(waveStrength(counties[0]!, 'offline').maxActive).toBe(0);
  });
});

describe('demolition front', () => {
  it('reads a region from its clears', () => {
    expect(frontState(0, false)).toBe('untouched');
    expect(frontState(1, false)).toBe('contested');
    expect(frontState(5, false)).toBe('contested');
    expect(frontState(6, false)).toBe('holdout');
    expect(frontState(6, true)).toBe('cleared');
    // A Sandbox-era capitol clear with outer counties standing is still a front, not a finished region.
    expect(frontState(0, true)).toBe('contested');
  });
});

describe('dispatch copy', () => {
  const cues: AuthorityCue[] = ['wave', 'roadblock', 'hq-hit', 'degraded', 'offline', 'spotter-up', 'spotter-down', 'relief-beaten', 'relief-arrived', 'line-held', 'line-breach', 'line-moving'];

  it('has a short line for every cue in every tier, and none of the banned words', () => {
    for (const p of counties) for (const c of cues) {
      const line = authorityNotice(c, p);
      expect(line.length, `${p.tier} ${c}`).toBeGreaterThan(8);
      expect(line.length).toBeLessThanOrEqual(48);
      expect(line).toBe(line.toUpperCase());
      expect(line).not.toMatch(/heemeyer|granby|manifesto|wanted|star/i);
    }
  });

  it('says dispatch is offline where it halts and stragglers where it does not', () => {
    expect(authorityNotice('offline', counties[0]!)).toBe('SHERIFF SUBSTATION DOWN · DISPATCH OFFLINE');
    expect(authorityNotice('offline', counties[6]!)).toBe('GUARD FOB DOWN · STRAGGLERS ONLY');
  });

  it('shows the HQ, its state and the relief clock on the HUD', () => {
    expect(authorityReadout(counties[0]!, 'full-alert')).toBe('SHERIFF SUBSTATION · FULL ALERT');
    expect(authorityReadout(counties[6]!, 'degraded', 95.4)).toBe('GUARD FOB · DEGRADED · RELIEF 1:35');
    expect(authorityReadout(counties[6]!, 'offline', 0)).toBe('GUARD FOB · OFFLINE');
  });

  it('names the response and its HQ in every county briefing', () => {
    expect(campaignBriefingText(CAMPAIGN_LEVELS[0]!)).toContain('Response: Local Law Enforcement. Level the SHERIFF SUBSTATION to take dispatch offline.');
    expect(campaignBriefingText(CAMPAIGN_LEVELS[6]!)).toContain('Response: National Guard. Level the GUARD FOB to thin dispatch to stragglers.');
  });
});
