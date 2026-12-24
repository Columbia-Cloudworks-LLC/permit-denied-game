import type { LooseKind } from '../sim/stores';
// Shared by site planning and the first ground-floor breach.
const loads = new Map<string, [LooseKind, number]>([
  ['feed-store', ['feedPellet', 16]],
  ['valley-rice-mill', ['rice', 66]],
  ['sugar-mill', ['sugar', 52]],
  ['brewery-brickworks', ['spentGrain', 35]],
  ['brick-brewpub', ['malt', 6]],
]);
export function storeLoad(region: string | undefined, id: string) {
  return region === 'US-ID' && id === 'orchard-packing-shed' ? (['potato', 112] as const) : loads.get(id);
}
