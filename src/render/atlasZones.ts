import canada from '../world/canadaBands.json';
import { ottawaZone, type CanadaZone, capitalZone, visitedCounties, type Reference, type Zone } from '../game/districtReferences';
import type { CountyProgress } from '../game/countyProgress';
import type { AtlasData } from '../world/atlas';
import type { RegionDef } from '../world/regions';
import { countyId } from '../world/districtInfo';
import bands from '../world/timeZoneBands.json';
import './atlasZones.css';

// Keep local boundaries visible even when a whole province earns just one stamp.
const caSplit: Partial<Record<string, CanadaZone[]>> = {
  BC: ['Mountain'], NU: ['Central','Mountain'], ON: ['Central'], QC: ['Atlantic'], NL: ['Atlantic'],
};
const split: Record<string, Zone> = {
  ID: 'Pacific', OR: 'Mountain', NV: 'Mountain', ND: 'Mountain', SD: 'Mountain',
  NE: 'Mountain', KS: 'Mountain', TX: 'Mountain', MI: 'Central', IN: 'Central',
  KY: 'Central', TN: 'Eastern', FL: 'Central',
};
const colors: Record<CanadaZone, string> = {
  Atlantic: '#76cfbf', Newfoundland: '#f49e89',
  Pacific: '#99c6e6', Mountain: '#f0c48a', Central: '#b0d1a0', Eastern: '#d3b4d6',
};
const zones: Zone[] = ['Pacific','Mountain','Central','Eastern'];
const caZones: CanadaZone[] = [...zones,'Atlantic','Newfoundland'];
type Credit = Pick<Reference,'verified'> & {zone:CanadaZone};
const swatch = (zone: CanadaZone, done: boolean, full = false) =>
  `<span class="zone-key${done ? ' earned' : ''}"><i style="background:${colors[zone]}">${done ? '✓' : ''}</i>${zone}${full ? ' Time' : ''}${done ? '<span class="sr-only"> complete</span>' : ''}</span>`;

export function stateZone(region: RegionDef, progress: CountyProgress, schematic: boolean) {
  const ca = ottawaZone(region.id);
  if (ca) {
    const more = schematic ? [] : caSplit[region.postal] ?? [];
    const refs = progress.ottawaReferences();
    const key = (z:CanadaZone) => swatch(z,refs.some(r=>r.zone===z && r.verified),!more.length);
    return `<div class="state-zone canada-zone">${[ca,...more].map(key).join('')}${more.length || region.postal === 'YT' ? '<span>Condemning '+region.name+' gives you credit for '+ca+' Time toward Ottawa.</span>' : ''}</div>`;
  }
  const zone = capitalZone(region.id);
  if (!zone) return '';
  const second = !schematic && split[region.postal];
  const refs = progress.districtReferences();
  const key = (z: Zone) => swatch(z, refs.some(r => r.zone === z && r.verified), !second);
  return `<div class="state-zone">${second ? `${key(zone)}${key(second)}<span>Condemning ${region.name} gives you credit for ${zone} Time.</span>` : key(zone)}</div>`;
}

/** The same projected cuts are clipped to the mainland or to one enlarged state.
 * The offline tile map has no geographic coordinates. Use each state's scoring zone there. */
export function zoneOverlay(atlas: AtlasData, regions: readonly RegionDef[], refs: Reference[], sheet = false, north: Credit[] = []) {
  const states = regions.filter(r => capitalZone(r.id));
  const provinces = regions.filter(r => ottawaZone(r.id));
  return draw(states,refs,false)+draw(provinces,north,true);
  function draw(states: readonly RegionDef[], refs: Credit[], ca:boolean):string {
  if (!states.length) return '';
  const yukon = ca && !atlas.schematic && states.find(r=>r.id==='CA-YT');
  if (yukon) states = states.filter(r=>r!==yukon);
  const land = states.map(r => atlas.regions[r.id]!.d).join('');
  const clip = sheet ? 'atlas-sheet-clip' : ca ? 'ca-zone-land' : 'zone-land';
  const defs = sheet ? '' : `<defs><clipPath id="${clip}"><path d="${land}"/></clipPath></defs>`;
  const drawn = (ca ? caZones : zones).map(zone => {
    const done = refs.some(r => r.zone === zone && r.verified);
    const assigned = (r:RegionDef) => (ca ? ottawaZone : capitalZone)(r.id) === zone;
    const d = atlas.schematic ? states.filter(assigned).map(r => atlas.regions[r.id]!.d).join('')
      : ca ? canada[zone] : bands[zone as Zone];
    if (!d) return '';
    const id = clip + '-' + zone;
    const borders = done ? `<clipPath id="${id}"><path d="${d}"/></clipPath><path class="earned-borders" d="${land}" clip-path="url(#${id})"/>` : '';
    return `<g data-time-zone="${zone}" class="zone-band${done ? ' earned' : ''}"><path class="zone-wash" fill="${colors[zone]}" d="${d}"/>${borders}</g>`;
  }).join('');
  // Yukon is on UTC-7 year round. Its campaign band follows British Columbia.
  const earned = refs.some(r=>r.zone==='Pacific' && r.verified);
  const yt = yukon ? `<g class="zone-overlay zone-band${earned?' earned':''}" aria-hidden="true"><path class="zone-wash" fill="${colors.Pacific}" d="${atlas.regions[yukon.id]!.d}"/>${earned?`<path class="earned-borders" d="${atlas.regions[yukon.id]!.d}"/>`:''}</g>` : '';
  return `${defs}<g aria-hidden="true" class="zone-overlay" clip-path="url(#${clip})">${drawn}</g>${yt}`;
  }
}

const icons = {
  city: '<circle r="10" fill="#244659"/><path fill="#fff5db" d="M-7 5v-7h4v7h1V-6h4V5h1v-9h4v9Z"/><path stroke="#244659" stroke-width="1.2" d="M-1-3h2M-1 0h2M-6 1h2M4-1h2"/>',
  fire: '<circle r="10" fill="#973120"/><path fill="#ff7625" d="M-5-5q1 3 2 3Q0-5-1-10q6 4 5 9l2-3Q10 6 1 8Q-9 9-5-5"/><path fill="#fff08a" d="M-1 0q1 3 3 2l1-2Q6 7 0 7Q-5 7-1 0"/>',
  rubble: '<circle r="10" fill="#47392e"/><path fill="#ffdfa1" d="M-8 4l2-5 4 1 1 5zm8 1L-1 1l5-3 4 6zm-4-7 1-5 5 1 1 3-4 2Z"/><path stroke="#fff4de" d="M-6 6h12"/>',
};
export type CityStatus = keyof typeof icons;
const labels = {city: 'Not visited', fire: 'Unfinished', rubble: 'Cleared'};

export function citySymbol(status: CityStatus) {
  return `<svg class="place-symbol" viewBox="-11 -11 22 22" aria-hidden="true">${icons[status]}</svg>`;
}
const types = Object.keys(icons) as CityStatus[];

export function atlasKey(refs: Reference[], north: Credit[] = []) {
  const legend = types.map(k => `<span>${citySymbol(k)}${labels[k]}</span>`).join('');
  return `<div class="atlas-guide"><div class="city-key">${legend}</div><h3>U.S. time zones</h3>
    <div class="zone-list">${zones.map(zone => swatch(zone, refs.some(r => r.zone === zone && r.verified))).join('')}</div>
    ${north.length ? `<h3>Canadian time zones</h3><div class="zone-list canadian">${caZones.map(zone=>swatch(zone,north.some(r=>r.zone===zone&&r.verified))).join('')}</div>` : ''}
    <p>Green borders show completed time zones.</p></div>`;
}

export function countyMarkers(atlas: AtlasData, regions: readonly RegionDef[], progress: CountyProgress) {
  const visited = visitedCounties();
  const defs = types.map(k => `<g id="map-${k}"><circle r="11" fill="#fff9ec"/>${icons[k]}</g>`).join('');
  const marks = regions.map(({ id }) => {
    const { counties } = atlas.regions[id]!;
    return counties.map(({ label: [x,y] }, i) => {
      const key = countyId(id, i + 1);
      const status = progress.isCleared(id, i + 1) ? 'rubble' : visited.has(key) ? 'fire' : 'city';
      const gap = Math.min(...counties.filter((_, j) => j !== i).map(c => Math.hypot(c.label[0]-x, c.label[1]-y)));
      const size = Math.min(status === 'city' ? 7.4 : 11, gap * .79);
      return `<g transform="translate(${x} ${y})" data-marker="${key}" data-city="${status}"><g transform="scale(${(size/22).toFixed(3)})"><use href="#map-${status}"/></g></g>`;
    }).join('');
  }).join('');
  return `<defs>${defs}</defs><g class="map-cities" aria-hidden="true">${marks}</g>`;
}
