import { searchPlaces } from '../game/placeIndex';
import { DESTINATIONS } from '../world/destinations';
import { escapeHtml } from '../render/overworldMap';

export function mountInspector(root: HTMLElement): void {
  const authored = DESTINATIONS.filter(d => d.planId).length;
  const regions = new Set(DESTINATIONS.map(d => d.regionId)).size;
  const districts = new Set(DESTINATIONS.map(d => d.districtId)).size;
  root.innerHTML = `<p class="geo-count">${regions} regions · ${districts} districts<br>${authored} authored / ${DESTINATIONS.length - authored} generated</p>
    <input type="search" placeholder="Place, region or ID" aria-label="Inspect place">
    <select aria-label="Matches"></select><article></article>`;
  const input = root.querySelector('input')!;
  const picker = root.querySelector('select')!;
  const details = root.querySelector('article')!;
  function inspect() {
    const d = DESTINATIONS.find(d => d.id === picker.value);
    if (!d) { details.textContent = 'No matches'; return; }
    const print = d.planId ? d.regionId + '-' + d.index : 'district-' + d.index;
    const rows = [
      ['Place', d.id], ['District', d.districtId], ['Lat / lon', d.latitude + ', ' + d.longitude],
      ['Atlas', d.point.join(', ')], ['Seed', String(d.seed)], ['Research', d.research],
      ['Plan', d.planId ?? 'Generated'], ['Print', d.planId ? 'On location' : 'District sample'],
    ];
    details.innerHTML = `<img alt="" src="/atlas/prints/${print}.webp"><dl>${rows.map(([key, value]) =>
      `<dt>${key}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>
      <a href="/?mode=sandbox&amp;debug=1&amp;region=${d.regionId}&amp;county=${d.index}" target="_blank" rel="noopener">Open Sandbox in new tab ↗</a>
      <a href="${d.source}" target="_blank" rel="noopener noreferrer">GeoNames ↗</a>`;
  }
  function filter() {
    const query = input.value.trim().toLowerCase();
    const matches = /^(gn-|.*#)/.test(query) ? DESTINATIONS.filter(d =>
      d.id.includes(query) || d.districtId.toLowerCase().includes(query)) : searchPlaces(query);
    picker.replaceChildren(...matches.map(d => new Option(d.name + ' · ' + d.districtId, d.id)));
    inspect();
  }
  input.oninput = filter;
  picker.onchange = inspect;
  filter();
}
