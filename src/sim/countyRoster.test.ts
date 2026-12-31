import { describe, it, expect } from 'vitest';
import { CaseFile, department, districtSignature, tactics } from './countyRoster';
describe('The incident file', () => {
  it.each(tactics)('learns %s, escalates on repeat, cools when the operator goes quiet', (k) => {
    const f = new CaseFile(2, 'US-WI');
    f.observe(k);
    const before = f.rank;
    expect(f.choose(0)).toBe(({ sweep: 'signs', flush: 'brine', trip: 'camera', tow: 'hook' } as const)[k]);
    f.observe(k);
    expect(f.rank).toBeGreaterThan(before);
    f.observe(k);
    f.observe(k);
    expect(f.rank).toBe(4);
    for (let i = 0; i < 3600; i++) f.age(1 / 60);
    expect(f.focus).toBeUndefined();
    expect(f.rank).toBe(0);
    expect(f.peak).toBe(4);
  });
  it('selects local equipment and only deploys military departments at the capitol', () => {
    expect(districtSignature('CA-QC').move).toBe('cones');
    expect(districtSignature('CA-MB').move).toBe('ice');
    expect(districtSignature('US-NY').move).toBe('grease');
    for (const ca of [true, false]) {
      for (let t = 1; t < 7; t++) expect(department(t, ca)).not.toMatch(/Guard|Defence/);
      expect(department(7, ca)).toMatch(/Guard|Defence/);
    }
  });
});
