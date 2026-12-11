import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { bayBuildings } from '../world/yardCatalog';
import { ALL_BUILDING_FILES, listCatalog, openCatalogItem, searchCatalog } from './catalog';
import { applyDamageStage, lotStatus } from './damage';
import { authoringSnippet, exportManifest, repoDirectory } from './exporter';
import { addConstructionFile, canonicalFiles, cloneDraft, draftFromFiles, parseDraft, type Subject } from './package';
import { canonicalJson, fitFootprint, toggleFootprintCell } from './schema';
import { createSmash, createSubjectLot, stepSmash } from './smash';

const catalog = listCatalog();
const item = (id: string) => catalog.find(entry => entry.id === id)!;
const subjectOf = (id: string): Subject => {
  const result = parseDraft(openCatalogItem(item(id)), ALL_BUILDING_FILES);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.subject;
};

describe('asset editor catalog', () => {
  it('lists buildings, special structures and vehicles, and every one opens and validates', () => {
    for (const group of ['buildings', 'special', 'vehicles'] as const) expect(searchCatalog(catalog, group, '').length).toBeGreaterThan(5);
    const failures = catalog.flatMap(entry => {
      const result = parseDraft(openCatalogItem(entry), ALL_BUILDING_FILES);
      return result.ok ? [] : [`${entry.id}: ${result.issues[0]}`];
    });
    expect(failures).toEqual([]);
  });

  it('searches by id, label and trait', () => {
    expect(searchCatalog(catalog, 'buildings', 'porch').some(entry => entry.id === 'porch-house')).toBe(true);
    expect(searchCatalog(catalog, 'vehicles', 'zzz-nothing')).toEqual([]);
  });
});

describe('asset editor schema helpers', () => {
  it('writes canonical JSON regardless of the order keys were edited in', () => {
    const a = canonicalJson('main.vehicle.json', { cash: 40, name: 'Van', id: 'van', zeta: 1, alpha: 2 });
    const b = canonicalJson('main.vehicle.json', { alpha: 2, zeta: 1, id: 'van', name: 'Van', cash: 40 });
    expect(a).toBe(b);
    expect(Object.keys(JSON.parse(a) as object)).toEqual(['id', 'name', 'cash', 'alpha', 'zeta']);
    expect(a.endsWith('}\n')).toBe(true);
  });

  it('fits a footprint to new dimensions and keeps upper floors supported', () => {
    expect(fitFootprint([['#.', '##']], 3, 2, 2)).toEqual([['#.#', '###'], ['#.#', '###']]);
    const cleared = toggleFootprintCell([['##'], ['##']], 0, 1, 0);
    expect(cleared).toEqual([['#.'], ['#.']]);
    expect(toggleFootprintCell(cleared, 1, 1, 0)).toEqual([['##'], ['##']]);
  });
});

describe('asset editor drafts', () => {
  it('clones a building under a new id and exports files the game parser accepts', () => {
    const draft = cloneDraft(openCatalogItem(item('porch-house')), 'draft-cabin');
    const result = parseDraft(draft, ALL_BUILDING_FILES);
    expect(result.ok && result.subject.definition.id).toBe('draft-cabin');
    expect(repoDirectory(draft)).toBe('src/world/data/buildings/residential/draft-cabin');
    const round = parseDraft(draftFromFiles(canonicalFiles(draft)), ALL_BUILDING_FILES);
    expect(round.ok && round.subject.definition.id).toBe('draft-cabin');
    expect(exportManifest(draft).every(row => row.bytes > 0 && row.path.startsWith('src/world/data/buildings/'))).toBe(true);
    const script = authoringSnippet(draft);
    expect(script).toContain("'main.building.json': {");
    expect(script).toContain('JSON.stringify(value, null, 2)');
  });

  it('gives a cloned custom material palette its own construction id', () => {
    const custom = addConstructionFile(cloneDraft(openCatalogItem(item('porch-house')), 'draft-a'), 'timber-house', ALL_BUILDING_FILES);
    const copy = cloneDraft(custom, 'draft-b');
    const ids = (draft: typeof copy) => draft.files.filter(file => file.name.endsWith('.construction.json')).map(file => (JSON.parse(file.text) as { id: string }).id);
    expect(ids(custom)).toEqual(['draft-a-construction']);
    expect(ids(copy)).toEqual(['draft-b-construction']);
    expect(copy.files.some(file => file.name === 'draft-b-construction.construction.json')).toBe(true);
    const result = parseDraft(copy, ALL_BUILDING_FILES);
    expect(result.ok && result.subject.kind === 'building' && result.subject.definition.construction.id).toBe('draft-b-construction');
  });

  it('reports each problem of an invalid draft instead of throwing', () => {
    const draft = openCatalogItem(item('porch-house'));
    const file = draft.files.find(entry => entry.name.endsWith('.building.json'))!;
    file.text = JSON.stringify({ ...JSON.parse(file.text) as object, floors: 0 });
    const result = parseDraft(draft, ALL_BUILDING_FILES);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.length).toBeGreaterThan(0);
  });

  it('clones and validates a vehicle, and rejects a bad one', () => {
    const draft = cloneDraft(openCatalogItem(item('pickup')), 'draft-pickup');
    const result = parseDraft(draft);
    expect(result.ok && result.subject.kind === 'vehicle' && result.subject.definition.parts.length).toBeGreaterThan(0);
    draft.files[0]!.text = JSON.stringify({ ...JSON.parse(draft.files[0]!.text) as object, length: -1 });
    expect(parseDraft(draft).ok).toBe(false);
  });
});

describe('asset editor damage states', () => {
  it('walks a building from intact to collapsed', () => {
    const standing = (stage: Parameters<typeof applyDamageStage>[1]) => {
      const lot = createSubjectLot(subjectOf('porch-house'));
      applyDamageStage(lot, stage, new ParticlePool());
      return lotStatus(lot).standing;
    };
    const intact = standing('intact');
    expect(standing('cracked')).toBe(intact);
    expect(standing('breach')).toBeLessThan(intact);
    expect(standing('multi-breach')).toBeLessThan(standing('breach'));
    expect(standing('collapse')).toBe(0);
  });

  it('builds a lot for a monument and for a vehicle', () => {
    expect(bayBuildings(createSubjectLot(subjectOf('liberty-statue')).bay)[0]?.monument).toBeTruthy();
    expect(createSubjectLot(subjectOf('pickup')).town.vehicles).toHaveLength(1);
  });
});

describe('Test Smash sandbox', () => {
  it('drives the dozer into the building, pays out, and resets to a fresh lot', () => {
    const subject = subjectOf('porch-house'), particles = new ParticlePool();
    const session = createSmash(subject);
    const total = lotStatus(session.lot).total;
    for (let tick = 0; tick < 60 * 12; tick++) stepSmash(session, { throttle: 1, steer: 0, blade: true }, particles);
    expect(lotStatus(session.lot).standing).toBeLessThan(total);
    expect(session.cash).toBeGreaterThan(0);
    const fresh = createSmash(subject);
    expect(fresh.cash).toBe(0);
    expect(fresh.ticks).toBe(0);
    expect(lotStatus(fresh.lot).standing).toBe(total);
  });
});
