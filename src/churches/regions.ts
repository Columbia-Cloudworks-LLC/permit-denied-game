import { regionById } from '../world/regions';
import { south, type Church } from './catalog';
// A preferred region and a compatible settlement are separate requirements.
// LDS suburban and US pole-barn sites have a wider secondary range.
export function churchWeight(c: Church, region: string, setting: string) {
  const r = regionById(region);
  if (!r || !c.settings.includes(setting)) return 0;
  if (c.regions.includes(r.postal)) return 3;
  if (c.key === 'lds' && setting === 'suburban') return 1;
  if (c.key === 'metal' && r.country === 'US') return 1;
  if (c.key === 'mega' && ('CA AZ NV NM ' + south).split(' ').includes(r.postal)) return 3;
  return c.regions.includes('*') ? 1 : 0;
}
