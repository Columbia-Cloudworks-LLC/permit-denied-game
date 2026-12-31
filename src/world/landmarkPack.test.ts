import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { createBuildingFromArchetype, stepStructures } from '../structure/building';
import { ARCHETYPES, archetypeById, validateBuildingDefinition } from './archetypes';
import { landmarkPackages } from './landmarkFiles';
import { LANDMARK_ARCHETYPES } from './landmarkPack';

const RAW = import.meta.glob<string>('./landmarkData/**/*.json', { eager: true, query: '?raw', import: 'default' });

describe('regional landmark pack', () => {
  it('retains every raw landmark byte and path in Vite order', () => {
    const expected = Object.entries(RAW).filter(([file]) => /\.(building|layout)\.json$/.test(file));
    expect(Object.entries(landmarkPackages)).toEqual(expected);
  });

  it('registers every package by id without joining the eager roster', () => {
    expect(LANDMARK_ARCHETYPES.length).toBeGreaterThanOrEqual(5);
    for (const a of LANDMARK_ARCHETYPES) {
      expect(archetypeById(a.id)).toBe(a);
      expect(ARCHETYPES.some(entry => entry.id === a.id)).toBe(false);
    }
  });

  it('keeps landmark JSON on LF line endings and under a sane size', () => {
    const files = Object.entries(RAW);
    expect(files.filter(([, text]) => text.includes('\r')).map(([file]) => file)).toEqual([]);
    // Keep the original pack's budget independent of the expedition additions.
    // These are source sizes. The production bundle has its own startup gate.
    let dubuque = 0, branson = 0, dc = 0, ottawa = 0;
    const expedition = new Set([
      'duluth-market', 'duluth-central', 'cabot-tower', 'nl-government-house', 'southcott-row', 'gower-terrace',
      'pittsburgh-glass', 'pittsburgh-freight', 'bisbee-library', 'copper-queen-hotel', 'muheim-block',
      'vancouver-lookout', 'vancouver-sails', 'vancouver-station',
      'cabildo-arcade', 'creole-court', 'pontalba-house', 'presbytere-hall', 'st-louis-cathedral',
    ]);
    let wind = 0, jordan = 0, eldorado = 0, housing = 0, uranium = 0, existing = 0, added = 0, austin = 0, nyc = 0, la = 0, houston = 0, seattle = 0;
    for (const [file, text] of files) {
      if (['uc-tower', 'uc-mill', 'uc-careers'].includes(file.split('/')[2])) eldorado += text.length;
      else if (file.split('/')[2] === 'uc-split') housing += text.length;
      else if (file.split('/')[2].startsWith('uc-')) uranium += text.length;
      else if (file.split('/')[2].startsWith('ott-')) ottawa += text.length;
      else if (file.split('/')[2].startsWith('dc-')) dc += text.length;
      else if (file.split('/')[2].startsWith('bmo-')) branson += text.length;
      else if (file.split('/')[2].startsWith('dbq-')) dubuque += text.length;
      else if (file.split('/')[2].startsWith('atx-')) austin += text.length;
      else if (file.split('/')[2].startsWith('nyc-')) nyc += text.length;
      else if (file.split('/')[2].startsWith('la-')) la += text.length;
      else if (expedition.has(file.split('/')[2])) added += text.length;
      else if (file.split('/')[2].startsWith('jv-')) jordan += text.length;
      else if (file.split('/')[2].startsWith('htx-')) houston += text.length;
      else if (file.split("/")[2].startsWith("sea-")) seattle += text.length;
      else if (file.split('/')[2].startsWith('wind-')) wind += text.length;
      else existing += text.length;
    }
    // Keep each regional addition separate from the original and expedition budgets.
    expect(wind).toBeLessThan(4_300);
    expect(jordan).toBeLessThan(12_000);
    expect(eldorado).toBeLessThan(3_600);
    expect(housing).toBeLessThan(2_000);
    expect(uranium).toBeLessThan(12_000);
    expect(austin).toBeLessThan(38_000);
    expect(ottawa).toBeLessThan(6_500);
    expect(dc).toBeLessThan(42_000);
    expect(branson).toBeLessThan(22_000);
    expect(dubuque).toBeLessThan(19_000);
    expect(houston).toBeLessThan(27_000);
    expect(seattle).toBeLessThan(19_000);
    expect(nyc).toBeLessThan(14_000);
    expect(la).toBeLessThan(14_000);
    expect(existing).toBeLessThan(180_000);
    expect(added).toBeLessThan(26_000);
  });

  it.each(LANDMARK_ARCHETYPES.map(a => [a.id, a] as const))('%s validates, never enters ordinary lots, and stands on its own', (_id, a) => {
    expect(validateBuildingDefinition(a)).toEqual([]);
    expect(Object.values(a.zones).every(weight => weight === 0)).toBe(true);
    expect(a.campaign?.landmarkOnly).toBe(true);
    for (const detail of a.facadeDetails ?? []) if (detail.text !== undefined) expect(detail.text).toMatch(/^[A-Z0-9 ]{1,16}$/);
    const b = createBuildingFromArchetype(a.id, 'TEST', 0, 0);
    const particles = new ParticlePool();
    for (let i = 0; i < 180; i++) stepStructures([b], 1 / 60, particles, []);
    expect(b.cells.every(cell => cell.state === 'intact')).toBe(true);
    expect(b.roofs.every(roof => roof.state === 'intact')).toBe(true);
  });
});
