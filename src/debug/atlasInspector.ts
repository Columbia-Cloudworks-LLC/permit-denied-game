import { searchPlaces } from '../game/placeIndex';
import { sharedCountyProgress } from '../game/countyProgress';
import { journal } from '../game/journal';
import { DESTINATIONS, destinationById } from '../world/destinations';
import { loadAtlas, type AtlasData } from '../world/atlas';
import { profileFor } from '../world/placeProfiles';
import { postcard } from '../render/postcard';
import { escapeHtml } from '../render/overworldMap';

export function mountInspector(root: HTMLElement): void {
  const authored = DESTINATIONS.filter(d => d.planId).length;
  const regions = new Set(DESTINATIONS.map(d => d.regionId));
  const districts = new Set(DESTINATIONS.map(d => d.districtId)).size;
  const seeds = new Set<number>(), duplicate = new Set<number>();
  for (const d of DESTINATIONS) {
    if (seeds.has(d.seed)) duplicate.add(d.seed);
    seeds.add(d.seed);
  }
  const prints = DESTINATIONS.filter(d => postcard(d).version).length;
  const progress = sharedCountyProgress();
  const options = (values: string[]) => values.map(v => '<option>' + escapeHtml(v) + '</option>').join('');
  root.innerHTML = `<p class="geo-count">${regions.size} regions · ${districts} districts<br>${authored} authored / ${DESTINATIONS.length - authored} generated<br>${prints} photos · ${duplicate.size} duplicate seeds</p>
    <input type="search" placeholder="Place, region, district or ID" aria-label="Inspect place">
    <select aria-label="Region"><option value="">All regions</option>${options([...regions].sort())}</select>
    <select aria-label="District"><option value="">All districts</option>${options('1234567'.split(''))}</select>
    <select aria-label="Show"><option value="">All stops</option>${options(['Authored','Generated','Missing photo','Completed','Duplicate seed','Cluster','Shoreline','Outside district','Missing profile'])}</select>
    <select aria-label="Matches"></select><article></article>`;
  const input = root.querySelector('input')!;
  const [region, district, show, picker] = root.querySelectorAll('select');
  const details = root.querySelector('article')!;
  const ctx = document.createElement('canvas').getContext('2d');
  let atlas: AtlasData | undefined;
  const flags = new Map<string, string[]>();
  function audit() {
    const paths = new Map<string, Path2D>();
    function inside(path: string, x: number, y: number) {
      if (!paths.has(path)) paths.set(path, new Path2D(path));
      return ctx!.isPointInPath(paths.get(path)!, x, y, 'evenodd');
    }
    for (const d of DESTINATIONS) {
      const list = [];
      if (duplicate.has(d.seed)) list.push('Duplicate seed');
      if (!profileFor(d).id) list.push('Missing profile');
      const shape = atlas?.regions[d.regionId];
      if (shape && !atlas?.schematic && ctx) {
        if (!inside(shape.d, ...d.point)) list.push('Shoreline');
        if (!inside(shape.counties[d.index-1].d, ...d.point)) list.push('Outside district');
        const width = shape.bbox[2] - shape.bbox[0];
        if (DESTINATIONS.some(p => p.regionId === d.regionId && p.id !== d.id &&
          Math.hypot(p.point[0]-d.point[0], p.point[1]-d.point[1]) < width / 10)) list.push('Cluster');
      }
      flags.set(d.id, list);
    }
  }
  function inspect() {
    const d = destinationById(picker.value);
    if (!d) { details.textContent = 'No matches'; return; }
    const photo = postcard(d);
    const shape = atlas?.regions[d.regionId];
    let coverage = '';
    if (shape && !atlas?.schematic) {
      const [x,y,right,bottom] = shape.bbox;
      const pad = Math.max(right-x, bottom-y) * .055;
      const dots = DESTINATIONS.filter(p => p.regionId === d.regionId && p.id !== d.id)
        .map(p => `<circle cx="${p.point[0]}" cy="${p.point[1]}" r="${pad * .22}" fill="${postcard(p).version ? '#276350' : '#bd7028'}"/>`).join('');
      coverage = `<svg role="img" aria-label="Stop coverage. Selected red, photographed green, sample amber." width="100%" height="115"
        viewBox="${x-pad} ${y-pad} ${right-x+2*pad} ${bottom-y+2*pad}">
        <path d="${shape.d}" fill="#d2bd90" stroke="#695234" vector-effect="non-scaling-stroke"/>
        ${dots}<circle cx="${d.point[0]}" cy="${d.point[1]}" r="${pad * .39}" fill="#ba2717" stroke="#fff8df" vector-effect="non-scaling-stroke"/></svg>`;
    }
    const rows = [
      ['Place', d.id], ['District', d.districtId + (d.primary ? ' · primary' : '')], ['Lat / lon', d.latitude + ', ' + d.longitude],
      ['Atlas', d.point.join(', ')], ['Seed', String(d.seed)], ['Research', d.research],
      ['Plan', d.planId ?? 'Generated'], ['Profile', profileFor(d).id],
      ['Progress', progress.visited(d.id) ? 'Cleared' : journal().visits.has(d.id) ? 'Visited' : 'Unvisited'],
      ['Print', photo.version ?? 'District sample'],
      ['Check', flags.get(d.id)?.join(' · ') || (atlas && !atlas.schematic ? 'OK' : 'Geometry unavailable')],
    ];
    details.innerHTML = `<img alt="" src="${photo.src}">${coverage}<dl>${rows.map(([key, value]) =>
      `<dt>${key}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>
      <button type="button">Copy ID</button>
      <a href="/?mode=sandbox&amp;debug=1&amp;region=${d.regionId}&amp;county=${d.index}&amp;destination=${d.id}" target="_blank" rel="noopener">Open Sandbox in new tab ↗</a>
      <a href="${d.source}" target="_blank" rel="noopener noreferrer">GeoNames ↗</a>`;
    const copy = details.querySelector('button')!;
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(d.id); copy.textContent = 'Copied'; }
      catch { copy.textContent = d.id; }
    };
    const img = details.querySelector('img')!;
    img.onerror = () => { img.alt = 'Print file missing'; };
  }
  function filter() {
    const query = input.value.trim().toLowerCase();
    const places = /^(gn-|.*#)/.test(query) ? DESTINATIONS.filter(d =>
      d.id.includes(query) || d.districtId.toLowerCase().includes(query)) : searchPlaces(query);
    const matches = places.filter(d => (!region.value || d.regionId === region.value) &&
      (!district.value || d.index === Number(district.value)) &&
      (!show.value || show.value.toLowerCase() === d.status ||
        (show.value === 'Missing photo' && !postcard(d).version) ||
        (show.value === 'Completed' && progress.visited(d.id)) || flags.get(d.id)?.includes(show.value)));
    const previous = picker.value;
    picker.replaceChildren(...matches.map(d => new Option(d.name + ' · ' + d.districtId, d.id)));
    if (matches.some(d => d.id === previous)) picker.value = previous;
    inspect();
  }
  input.oninput = region.onchange = district.onchange = show.onchange = filter;
  picker.onchange = inspect;
  filter();
  void loadAtlas().then(data => { atlas = data; audit(); filter(); });
}
