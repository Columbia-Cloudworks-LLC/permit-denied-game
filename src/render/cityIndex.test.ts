// @vitest-environment happy-dom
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
    const layout = site.planId ? 'Authored' : level.generation.topology === 'estate' ? 'Fixed estate' : 'Procedural';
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
  for (const label of ['Authored', 'Procedural', 'Fixed estate']) {
    click(`[data-filter="${label}"]`);
    expect(new Set(rows().map(row => row.children[4].textContent))).toEqual(new Set([label]));
  }
});
