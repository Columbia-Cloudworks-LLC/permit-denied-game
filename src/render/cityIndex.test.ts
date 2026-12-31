// @vitest-environment happy-dom
import { cityHistory, compareVersions } from '../world/cityHistory';
import { version } from '../../package.json';
import { expect, it } from 'vitest';
import { countyAt } from '../world/counties';
import { DESTINATIONS, destinationById } from '../world/destinations';
import { showCityIndex } from './cityIndex';

function openIndex() {
  const host = document.createElement('div');
  showCityIndex(host);
  const body = host.querySelector('tbody')!;
  const rows = () => [...body.querySelectorAll('tr')];
  const sites = () => rows().map(row => destinationById(row.dataset.cityId!)!);
  const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
  const search = (value: string) => {
    const input = host.querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  return { host, rows, sites, click, search };
}

it('lists every atlas ID once and counts the layouts used by the game, including authored capitols', () => {
  const { host, rows } = openIndex();
  const all = rows();
  expect(all).toHaveLength(DESTINATIONS.length);
  const byId = new Map(all.map(row => [row.dataset.cityId, row]));
  const expected = DESTINATIONS.map(site => {
    const level = countyAt(site.regionId, site.index, site.id)!.level;
    const layout = site.planId ? 'Authored' : level.generation.topology === 'estate' ? 'Estate' : 'Procedural';
    expect(byId.get(site.id)?.children[4].textContent).toBe(layout);
    return layout;
  });
  for (const button of host.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
    const count = button.dataset.filter === 'All cities' ? expected.length : expected.filter(x => x === button.dataset.filter).length;
    expect(button.querySelector('strong')!.textContent).toBe(count.toLocaleString('en-US'));
  }
});

it('sorts numbers both ways, keeps unknowns last, and never reorders the game catalog', () => {
  const ids = DESTINATIONS.map(site => site.id);
  const { host, rows, sites, click } = openIndex();
  const known = DESTINATIONS.flatMap(site => site.population === null ? [] : [site.population]).sort((a, b) => a - b);
  const unknown = Array(DESTINATIONS.length - known.length).fill(null);
  expect(sites().map(s => s.population)).toEqual([...known].reverse().concat(unknown));
  expect(host.querySelector('th[aria-sort="descending"] [data-sort="population"]')).not.toBeNull();
  click('[data-sort="population"]');
  expect(sites().map(s => s.population)).toEqual(known.concat(unknown));
  if (unknown.length) expect(rows().at(-1)!.children[3].textContent).toBe('—');
  expect(DESTINATIONS.map(site => site.id)).toEqual(ids);
});

it('sorts the text columns and combines atlas search with the layout filters', () => {
  const { host, rows, sites, click, search } = openIndex();
  const collator = new Intl.Collator('en', { sensitivity: 'base' });
  for (const [key, index] of [['city', 0], ['region', 1], ['country', 2], ['layout', 4]] as const) {
    click(`[data-sort="${key}"]`);
    const values = rows().map(r => r.children[index].textContent!);
    expect(values).toEqual([...values].sort(collator.compare));
    expect(host.querySelectorAll('th[aria-sort]')).toHaveLength(1);
    expect(host.querySelector('th[aria-sort="ascending"] button')!.getAttribute('data-sort')).toBe(key);
  }
  search('Galena IL');
  expect(sites().map(s => s.name)).toEqual(['Galena']);
  click('[data-filter="Procedural"]');
  expect(rows()).toHaveLength(0);
  expect(host.querySelector<HTMLElement>('.city-empty')!.hidden).toBe(false);
  click('.city-empty button');
  expect(rows()).toHaveLength(DESTINATIONS.length);
  for (const label of ['Authored', 'Procedural', 'Estate']) {
    click(`[data-filter="${label}"]`);
    expect(new Set(rows().map(row => row.children[4].textContent))).toEqual(new Set([label]));
  }
});

it('tracks first play, authored promotion and last city changes separately', () => {
  const { rows, click } = openIndex();
  const all = rows();
  const byId = new Map(all.map(row => [row.dataset.cityId, row]));
  expect(byId.size).toBe(1001); // Review introduction versions when adding atlas sites.
  for (const site of DESTINATIONS) {
    const cells = byId.get(site.id)!.cells;
    const [introduced,updated] = [cells[5].textContent!,cells[6].textContent!];
    const plan = cells[4].dataset.version;
    expect(!!plan,site.name).toBe(!!site.planId);
    for (const v of [introduced,updated]) expect(v).toMatch(/^\d+\.\d+\.\d+$/);
    expect(compareVersions(introduced,plan ?? updated)).toBeLessThanOrEqual(0);
    expect(compareVersions(plan ?? introduced,updated)).toBeLessThanOrEqual(0);
    expect(compareVersions(updated,version)).toBeLessThanOrEqual(0);
  }
  const versions = (id: string) => Array.from(byId.get(id)!.cells).slice(5).map(c=>c.textContent);
  expect(cityHistory(destinationById('gn-4140963')!)).toEqual({
    introduced: '1.1.16', firstPlan: '1.1.16', updated: '2.0.19',
  });
  expect(cityHistory(destinationById('gn-6094817')!)).toEqual({
    introduced: '1.0.60', firstPlan: '2.0.0', updated: '2.0.19',
  });
  expect(versions('gn-5854788')).toEqual(['1.0.58', '2.0.16']);
  expect(versions('gn-4250542')).toEqual(['1.0.59', '2.0.16']);
  expect(versions('gn-6094817')).toEqual(['1.0.60', '2.0.19']);
  expect(versions('gn-4140963')).toEqual(['1.1.16', '2.0.19']);
  expect(versions('gn-5734089')).toEqual(['1.0.59','2.0.14']);
  expect(versions('gn-4378219')).toEqual(['1.0.60','2.0.14']);
  expect(versions('gn-4699066')).toEqual(['1.0.60','2.0.6']);
  expect(versions('gn-5368361')).toEqual(['1.0.59','1.0.93']);
  expect(compareVersions('1.1.10','1.1.9')).toBeGreaterThan(0);
  for (const key of ['introduced','updated']) {
    click('[data-sort="'+key+'"]');
    const values = rows().map(row => row.cells[key === 'updated' ? 6 : 5].textContent!);
    expect(values).toEqual([...values].sort(compareVersions).reverse());
  }
});
