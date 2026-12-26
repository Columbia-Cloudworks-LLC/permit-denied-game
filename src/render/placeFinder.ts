import { journal } from '../game/journal';
import { matchesHome, recentPlaces, searchPlaces } from '../game/placeIndex';
import type { CountyProgress } from '../game/countyProgress';
import type { SessionKind } from '../game/session';
import { DESTINATIONS, type Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import { escapeHtml } from './overworldMap';

export function findPlace(progress: CountyProgress, mode: SessionKind, choose: (place: Destination) => void, home: () => void): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'place-finder';
  dialog.setAttribute('aria-label', 'Road atlas index');
  dialog.innerHTML = `<header><b>Road atlas index</b><button aria-label="Close search">×</button></header>
    <input autofocus type="search" aria-label="Find a place" placeholder="Town, state or province" autocomplete="off">
    <nav><button data-random>Surprise me</button><select aria-label="Browse stops">
      <option value="all">All places</option><option value="favorites">★ Favorites</option><option value="recent">Recent</option>
      <option value="fresh">Unvisited</option><option value="authored">Authored</option><option value="generated">Generated</option>
      <option value="done">Completed</option></select></nav>
    <output></output><div class="places"></div>
    <a href="/atlas/credits.txt" target="_blank" rel="noopener">Places adapted from GeoNames (CC BY 4.0)</a>`;
  const input = dialog.querySelector('input')!;
  const results = dialog.querySelector<HTMLElement>('.places')!;
  const filter = dialog.querySelector('select')!;
  const { visits, favorites } = journal();
  const visited = (d: Destination) => visits.has(d.id) || progress.visited(d.id);
  const seen = DESTINATIONS.filter(visited);
  const regions = new Set(seen.map(d => d.regionId)).size;
  const completed = seen.filter(d => progress.visited(d.id)).length;
  const unlocked = (d: Destination) => progress.isUnlocked(mode, d.regionId, d.index, d.id);
  const go = (d: Destination) => {
    dialog.close();
    choose(d);
  };
  const yard = document.createElement('button');
  yard.innerHTML = '<span>Villa Porvenir<small>México · MX</small></span><em>Home Yard</em>';
  yard.onclick = () => { dialog.close(); home(); };
  let matches: readonly Destination[] = [];
  const refresh = () => {
    const recent = recentPlaces();
    const all = input.value.trim() ? searchPlaces(input.value) : [...recent, ...DESTINATIONS.filter(d => !recent.includes(d))];
    matches = all.filter(d => {
      switch (filter.value) {
        case 'all': return true;
        case 'favorites': return favorites.has(d.id);
        case 'recent': return recent.includes(d);
        case 'fresh': return !visited(d);
        case 'done': return progress.visited(d.id);
        default: return d.status === filter.value;
      }
    });
    const stats = seen.length && !input.value && filter.value === 'all' ?
      ' · ' + seen.length + ' visited · ' + completed + ' cleared · ' + regions + (regions === 1 ? ' region' : ' regions') : '';
    dialog.querySelector('output')!.textContent = matches.length ? matches.length + (matches.length === 1 ? ' stop' : ' stops') + stats :
      filter.value === 'favorites' && !input.value ? 'Star a postcard to keep it here.' : 'No stops found. Try another search.';
    results.replaceChildren();
    const showHome = filter.value === 'all' && matchesHome(input.value);
    if (showHome) {
      results.append(yard);
      const output = dialog.querySelector('output')!;
      output.textContent = 'Home Yard' + (matches.length ? ' · ' + output.textContent : '');
    }
    results.scrollTop = 0;
    let offset = 0;
    function appendPage() {
      for (const d of matches.slice(offset, offset + 32)) {
        const row = document.createElement('button');
        row.innerHTML = `<span>${favorites.has(d.id) ? '★ ' : ''}${escapeHtml(d.name)}<small>${escapeHtml(regionById(d.regionId)!.name)} · ${d.regionId}${d.id === 'gn-6094817' ? ' · National capital' : d.regionId === 'US-DC' ? ' · Federal district' : ' · District ' + d.index}</small></span>
          <em>${!unlocked(d) ? 'Locked' : progress.visited(d.id) ? 'Cleared' : recent.includes(d) ? 'Recent' : d.planId ? 'Authored' : ''}</em>`;
        row.onclick = () => go(d);
        results.append(row);
      }
      offset += 32;
      if (offset < matches.length) {
        const more = document.createElement('button');
        more.textContent = 'More places ↓';
        more.onclick = () => {
          more.remove();
          appendPage();
          (results.children[offset - 32 + Number(showHome)] as HTMLElement)?.focus();
        };
        results.append(more);
      }
    }
    appendPage();
  };
  input.oninput = refresh;
  filter.onchange = refresh;
  dialog.querySelector<HTMLButtonElement>('header button')!.onclick = () => dialog.close();
  dialog.querySelector<HTMLButtonElement>('[data-random]')!.onclick = () => {
    const pool = matches.filter(unlocked);
    const fresh = pool.filter(d => !visited(d));
    const choices = fresh.length ? fresh : pool;
    if (choices.length) go(choices[Math.floor(Math.random() * choices.length)]);
    else dialog.querySelector('output')!.textContent = 'No open stops. Try another search.';
  };
  dialog.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); dialog.close(); }
    e.stopPropagation();
    if (e.isComposing || e.target === filter) return;
    if (e.key === 'Enter' && e.target === input && results.firstElementChild) {
      e.preventDefault();
      (results.firstElementChild as HTMLButtonElement).click();
    } else if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const node = e.target as HTMLElement;
      const next = results.contains(node) ? e.key === 'ArrowDown' ? node.nextElementSibling : node.previousElementSibling : results.firstElementChild;
      ((next ?? input) as HTMLElement).focus();
    }
  };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  refresh();
  dialog.showModal();
}
