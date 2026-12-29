import { cityHistory, compareVersions } from '../world/cityHistory';
import { searchPlaces } from '../game/placeIndex';
import { CAPITOL_COUNTY_INDEX } from '../world/districtInfo';
import { DESTINATIONS, type Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import './cityIndex.css';

const columns = [
  ['city', 'City', 'City'], ['region', 'State / Province', 'Region'], ['country', 'Country', 'Country'],
  ['population', 'Population', 'Pop.'], ['layout', 'Layout', 'Layout'],
  ['introduced', 'Introduced', 'Added'], ['updated', 'Updated', 'Updated'],
] as const;
type Column = typeof columns[number][0];
const numbers = new Intl.NumberFormat('en-US');
const byName = new Intl.Collator('en', { sensitivity: 'base' });

function cityRow(site: Destination) {
  // An authored plan replaces the standard estate, even in a capitol district.
  const layout = site.status === 'authored' ? 'Authored' : site.index === CAPITOL_COUNTY_INDEX ? 'Fixed estate' : 'Procedural';
  const region = regionById(site.regionId)!.name;
  const country = site.country === 'US' ? 'United States' : 'Canada';
  const row = document.createElement('tr');
  row.dataset.cityId = site.id;
  row.dataset.layout = layout;
  row.insertCell().textContent = site.name;
  row.insertCell().textContent = region;
  row.insertCell().textContent = country;
  const population = row.insertCell();
  population.textContent = site.population === null ? '—' : numbers.format(site.population);
  if (site.population === null) {
    population.title = 'Population unavailable';
    population.setAttribute('aria-label', population.title);
  }
  const { introduced, firstPlan, updated } = cityHistory(site);
  const kind = row.insertCell();
  kind.textContent = layout;
  if (firstPlan) {
    kind.dataset.version = firstPlan;
    kind.setAttribute('aria-label', 'Authored in ' + firstPlan);
  }
  row.insertCell().textContent = introduced;
  row.insertCell().textContent = updated;
  return { site, introduced, updated, city: site.name, region, country, population: site.population, layout, row } as const;
}

type CityRow = ReturnType<typeof cityRow>;

function compare(a: CityRow, b: CityRow, key: Column, descending: boolean): number {
  const left = a[key], right = b[key];
  // An unknown population always belongs after the known estimates.
  if (left === null && right !== null) return 1;
  if (right === null && left !== null) return -1;
  const order = key === 'introduced' || key === 'updated'
    ? compareVersions(a[key], b[key])
    : typeof left === 'number' && typeof right === 'number'
    ? left - right : byName.compare(String(left), String(right));
  return (descending ? -order : order) || byName.compare(a.city, b.city) || byName.compare(a.region, b.region);
}

/** Read-only view of the same catalog as Play. Sort a private array and reuse its rows. */
export function showCityIndex(host: HTMLElement): void {
  const rows = DESTINATIONS.map(cityRow);
  const totals = { 'All cities': rows.length, Authored: 0, Procedural: 0, 'Fixed estate': 0 };
  for (const { layout } of rows) totals[layout]++;
  const groups = Object.keys(totals) as (keyof typeof totals)[];
  const progress = (totals.Authored / (rows.length || 1)).toLocaleString('en-US', { style: 'percent', maximumFractionDigits: 1 });
  let group: keyof typeof totals = 'All cities';
  let sort: Column = 'population';
  let descending = true;
  host.innerHTML = `
    <div class="city-tools">
      <div class="city-groups" role="group" aria-label="Filter by layout">
        ${groups.map(label => `<button type="button" data-filter="${label}"><strong>${numbers.format(totals[label])}</strong>${label}</button>`).join('')}
      </div>
      <label class="city-search">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" aria-label="Find a city, state or province" placeholder="City or region" autocomplete="off" spellcheck="false">
      </label>
    </div>
    <div class="city-scroll" role="region" aria-label="City list" tabindex="0">
      <table aria-label="Cities in the road atlas">
        <thead><tr>${columns.map(([key, label, short]) => `<th scope="col"><button type="button" data-sort="${key}" aria-label="${label}">
          <span>${label}</span><span>${short}</span><i aria-hidden="true"></i>
        </button></th>`).join('')}</tr></thead>
        <tbody></tbody>
      </table>
      <div class="city-empty" hidden>No cities match your filters. <button type="button">Clear filters</button></div>
    </div>
    <div class="city-notes">
      <output aria-live="polite"></output>
      <span>First playable release · Latest city-specific change · Population from <a href="/atlas/credits.txt" target="_blank" rel="noopener">GeoNames</a></span>
    </div>`;

  const filters = [...host.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const headers = [...host.querySelectorAll<HTMLButtonElement>('[data-sort]')];
  const search = host.querySelector('input')!;
  const scroll = host.querySelector<HTMLElement>('.city-scroll')!;
  const body = host.querySelector('tbody')!;
  const empty = host.querySelector<HTMLElement>('.city-empty')!;
  const output = host.querySelector('output')!;

  function filter(): void {
    const matches = search.value.trim() ? new Set(searchPlaces(search.value)) : undefined;
    const visible = rows.filter(r => (group === 'All cities' || group === r.layout) && (!matches || matches.has(r.site)));
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === group)));
    body.replaceChildren(...visible.map(r => r.row));
    scroll.scrollTop = 0;
    empty.hidden = visible.length > 0;
    output.textContent = group === 'All cities' && !matches
      ? `${numbers.format(totals.Authored)} of ${numbers.format(rows.length)} authored (${progress})`
      : `${numbers.format(visible.length)} of ${numbers.format(rows.length)} shown`;
  }

  function order(): void {
    for (const button of headers) {
      const active = button.dataset.sort === sort;
      const th = button.parentElement!;
      if (active) th.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
      button.querySelector('i')!.textContent = active ? descending ? '↓' : '↑' : '↕';
    }
    rows.sort((a, b) => compare(a, b, sort, descending));
    filter();
  }

  headers.forEach((button, i) => {
    button.onclick = () => {
      const key = columns[i][0];
      descending = key === sort ? !descending : key === 'population' || key === 'updated' || key === 'introduced';
      sort = key;
      order();
    };
  });
  filters.forEach((button, i) => {
    button.onclick = () => { group = groups[i]; filter(); };
  });
  search.oninput = filter;
  empty.querySelector('button')!.onclick = () => {
    search.value = '';
    group = 'All cities';
    filter();
    search.focus();
  };
  order();
}
