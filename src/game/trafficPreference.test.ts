import { describe, expect, it } from 'vitest';
import { parseSessionFromSearch } from './session';
import { isDensity, preferredTraffic, rememberTraffic, TRAFFIC, trafficDemand } from './trafficPreference';

describe('traffic demand', () => {
  it('accepts only known sandbox values and never applies a saved override to a challenge', () => {
    for (const choice of Object.keys(TRAFFIC)) {
      const rules = parseSessionFromSearch('?mode=sandbox&region=US-IL&county=6&traffic=' + choice);
      expect(rules.traffic).toBe(choice);
      expect(trafficDemand(28, 'challenge', rules.traffic)).toBe(28);
      expect(parseSessionFromSearch('?mode=challenge&traffic=' + choice).traffic).toBeUndefined();
    }
    expect(isDensity('constructor')).toBe(false);
    expect(trafficDemand(28, 'sandbox')).toBe(28);
    expect(trafficDemand(28, 'sandbox', 'deserted')).toBe(0);
    expect(trafficDemand(28, 'sandbox', 'rush')).toBe(42);
    expect(trafficDemand(6, 'sandbox', 'rush')).toBe(9);
    expect(parseSessionFromSearch('?mode=sandbox&traffic=400').traffic).toBeUndefined();
  });
  it('still works without storage', () => {
    rememberTraffic('quiet');
    expect(preferredTraffic()).toBe('normal');
  });
});
