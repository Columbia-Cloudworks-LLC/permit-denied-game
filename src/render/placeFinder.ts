import { recentPlaces, searchPlaces } from '../game/placeIndex';
import type { CountyProgress } from '../game/countyProgress';
import type { SessionKind } from '../game/session';
import { DESTINATIONS, type Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import { escapeHtml } from './overworldMap';

export function findPlace(progress: CountyProgress, mode: SessionKind, choose: (place: Destination) => void): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'place-finder';
  dialog.setAttribute('aria-label', 'Road atlas index');
  dialog.innerHTML = `<header><b>Road atlas index</b><button aria-label="Close search">×</button></header>
    <input autofocus type="search" aria-label="Find a place" placeholder="Town, state or province" autocomplete="off">
    <nav><button data-random>Surprise me</button><button data-plans aria-pressed="false">Authored</button></nav>
    <output></output><div class="places"></div>
    <a href="/atlas/credits.txt" target="_blank" rel="noopener">Places adapted from GeoNames (CC BY 4.0)</a>`;
  const input = dialog.querySelector('input')!;
  const results = dialog.querySelector<HTMLElement>('.places')!;
  const plans = dialog.querySelector<HTMLButtonElement>('[data-plans]')!;
  const unlocked = (d: Destination) => progress.isUnlocked(mode, d.regionId, d.index);
  const go = (d: Destination) => {
    dialog.close();
    choose(d);
  };
  let matches: readonly Destination[] = [];
  const refresh = () => {
    const recent = recentPlaces();
    const all = plans.ariaPressed === 'true' ? DESTINATIONS.filter(d => d.planId) :
      [...recent, ...DESTINATIONS.filter(d => !recent.includes(d))];
    matches = input.value.trim() ? searchPlaces(input.value).filter(d => plans.ariaPressed !== 'true' || d.planId) : all;
    dialog.querySelector('output')!.textContent = matches.length ? matches.length + (matches.length === 1 ? ' stop' : ' stops') : 'No stops found. Try a region code.';
    results.replaceChildren();
    results.scrollTop = 0;
    let offset = 0;
    function appendPage() {
      for (const d of matches.slice(offset, offset + 32)) {
        const row = document.createElement('button');
        row.innerHTML = `<span>${escapeHtml(d.name)}<small>${escapeHtml(regionById(d.regionId)!.name)} · ${d.regionId} · District ${d.index}</small></span>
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
          (results.children[offset - 32] as HTMLElement)?.focus();
        };
        results.append(more);
      }
    }
    appendPage();
  };
  input.oninput = refresh;
  plans.onclick = () => { plans.ariaPressed = String(plans.ariaPressed !== 'true'); refresh(); };
  dialog.querySelector<HTMLButtonElement>('header button')!.onclick = () => dialog.close();
  dialog.querySelector<HTMLButtonElement>('[data-random]')!.onclick = () => {
    const pool = matches.filter(unlocked);
    const fresh = pool.filter(d => !progress.visited(d.id));
    const choices = fresh.length ? fresh : pool;
    if (choices.length) go(choices[Math.floor(Math.random() * choices.length)]);
    else dialog.querySelector('output')!.textContent = 'No open stops. Try another search.';
  };
  dialog.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); dialog.close(); }
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Enter' && e.target === input && matches.length) {
      e.preventDefault();
      go(matches[0]);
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
