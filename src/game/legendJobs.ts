import { regionById } from '../world/regions';

export const legendJobs = {
  bison: { title: 'Right of Herd', tip: 'Guide five bison into the amber corral.', reward: 650 },
  goose: {
    title: 'The Honk Treaty',
    tip: 'Stop short of the crossing and let the family pass.',
    reward: 350,
  },
  gator: { title: 'Back It Up', tip: 'Wake the gator and lure it back to the blue pen.', reward: 500 },
  bigfoot: { title: 'Camera Shy', tip: 'Follow the giant tracks and hold still for a photo.', reward: 750 },
  moth: {
    title: 'The Red-Eye Shift',
    tip: 'Break a wall, then signal the visitor with your blade.',
    reward: 900,
  },
} as const;
export type Legend = keyof typeof legendJobs;

export function legendFor(id?: string): Legend | undefined {
  const region = regionById(id);
  if (!region) return;
  if (region.country === 'CA') return 'goose';
  switch (id) {
    case 'US-ND':
    case 'US-SD':
    case 'US-NE':
    case 'US-KS':
    case 'US-OK':
    case 'US-WY':
    case 'US-MT':
    case 'US-CO':
      return 'bison';
    case 'US-FL':
    case 'US-LA':
    case 'US-MS':
    case 'US-AL':
    case 'US-GA':
      return 'gator';
    case 'US-WA':
    case 'US-OR':
    case 'US-ID':
    case 'US-AK':
      return 'bigfoot';
    case 'US-WV':
      return 'moth';
  }
}
