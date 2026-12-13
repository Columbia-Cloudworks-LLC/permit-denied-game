import type { Destination } from '../world/destinations';
import { AUTHORED_VERSIONS, PHOTOS } from './photoIndex';

/** The always-cached district prints are explicitly examples, never site photos. */
export function postcard(d: Destination) {
  const fallback = '/atlas/prints/district-' + d.index + '.webp';
  const version = d.planId ? AUTHORED_VERSIONS[d.id] : PHOTOS[d.id];
  if (!version) return { fallback, src: fallback, version: undefined };
  const path = d.planId && d.primary ? 'prints/' + d.regionId + '-' + d.index : 'photos/' + d.id;
  return { fallback, version, src: '/atlas/' + path + '.webp?v=' + version };
}
