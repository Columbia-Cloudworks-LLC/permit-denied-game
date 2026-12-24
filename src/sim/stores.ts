import { hashSeed, mixSeed } from '../game/rng';
import type { Town } from '../world/town';
import type { SeasonId } from '../world/season';

// Arcade coefficients. Slope is rise/run, weight and rolling reach are
// relative to shelled corn. Wet fibre sticks, fines lift and pellets escape.
export type GrainShape =
  'grain' | 'husk' | 'disc' | 'round' | 'bean' | 'tuber' | 'powder' | 'fibre' | 'pellet' | 'chip' | 'stone';
type Calendar = 'fall' | 'early' | 'summer' | 'potato' | 'feed' | 'winter' | 'plant';
function material(
  ridge: number,
  glint: number,
  shape: GrainShape,
  slope: number,
  weight: number,
  roll = 0,
  dust = 0,
  moisture = 0,
  calendar: Calendar = 'fall',
) {
  const drag = weight * (0.78 + 0.4 * slope + 0.35 * moisture);
  return { ridge, glint, shape, slope, weight, roll, dust, moisture, calendar, drag };
}
export const bulk = {
  grain: material(0xe4ad4d, 0xffdf8c, 'grain', 0.55, 1),
  wheat: material(0xc49b64, 0xffe6b6, 'husk', 0.5, 0.95, 0, 0.1, 0, 'early'),
  soy: material(0xb9ac72, 0xefe5a8, 'round', 0.46, 0.87, 0.52),
  canola: material(0x493f53, 0xb29bad, 'grain', 0.48, 0.89),
  potato: material(0xb37b4a, 0xffca85, 'tuber', 0.65, 1.05, 1, 0, 0.19, 'potato'),
  sunflower: material(0x454344, 0xddd5bf, 'husk', 0.58, 0.61),
  sorghum: material(0xac492f, 0xed9366, 'round', 0.5, 1, 0.44),
  rice: material(0xe3c98f, 0xfff4d7, 'husk', 0.6, 0.76),
  barley: material(0xe1b358, 0xffebac, 'husk', 0.57, 0.87, 0, 0.18, 0, 'summer'),
  oats: material(0xd2bf95, 0xfcf4d3, 'husk', 0.62, 0.6, 0, 0.36, 0, 'summer'),
  rye: material(0x959b71, 0xd6d7a6, 'husk', 0.53, 0.93, 0, 0.14, 0, 'early'),
  flax: material(0x984c32, 0xed9f64, 'disc', 0.36, 0.88),
  greenPea: material(0x6f963c, 0xd7e982, 'round', 0.36, 1, 1.22, 0, 0, 'summer'),
  yellowPea: material(0xf3cb37, 0xffef85, 'round', 0.37, 1, 1.16, 0, 0, 'summer'),
  lentil: material(0x918b4e, 0xd4cb81, 'disc', 0.54, 1.01, 0, 0, 0, 'summer'),
  redLentil: material(0xc35732, 0xffae75, 'disc', 0.51, 1.02, 0, 0, 0, 'summer'),
  chickpea: material(0xd49962, 0xffe1ae, 'bean', 0.47, 1, 0.76),
  blackBean: material(0x362b3e, 0xa18c9c, 'bean', 0.48, 0.97, 0.56),
  pinto: material(0xad735a, 0xffc99d, 'bean', 0.49, 0.92, 0.53),
  mustard: material(0xd3a11c, 0xffe461, 'grain', 0.4, 0.91),
  buckwheat: material(0x705040, 0xbe9577, 'stone', 0.64, 0.85),
  millet: material(0xe4c678, 0xffefaa, 'grain', 0.46, 0.9),
  cornSilage: material(0x878336, 0xdcc95e, 'fibre', 1.11, 0.88, 0, 0, 0.92, 'feed'),
  alfalfa: material(0x426037, 0x95aa4b, 'fibre', 1.25, 0.8, 0, 0, 0.96, 'feed'),
  feedPellet: material(0x976843, 0xd4a576, 'pellet', 0.54, 0.84, 0.68, 0.11, 0, 'feed'),
  soyMeal: material(0xe6cb81, 0xffedb6, 'powder', 0.69, 0.78, 0, 0.8, 0.04, 'feed'),
  groundCorn: material(0xd59b26, 0xffdb6f, 'powder', 0.63, 0.83, 0, 0.55, 0, 'feed'),
  woodPellet: material(0xad7749, 0xefbd85, 'pellet', 0.62, 0.84, 0.68, 0.17, 0, 'winter'),
  sawdust: material(0xca905a, 0xffddb0, 'powder', 0.77, 0.32, 0, 1, 0, 'plant'),
  bark: material(0x654032, 0xbd8355, 'chip', 0.91, 0.49, 0, 0.2, 0.3, 'plant'),
  woodChip: material(0xd0a266, 0xffda96, 'chip', 0.86, 0.41, 0, 0.26, 0.1, 'plant'),
  cement: material(0x929594, 0xd5d8d4, 'powder', 0.68, 1.68, 0, 1, 0, 'plant'),
  gravel: material(0x948979, 0xc0b6a7, 'stone', 0.78, 1.28, 0, 0.12, 0, 'plant'),
  sand: material(0xd1ad7b, 0xf4d7a0, 'grain', 0.64, 1.15, 0, 0.13, 0, 'plant'),
  limestone: material(0xb6b4a5, 0xe8e6d9, 'stone', 0.84, 1.66, 0, 0.28, 0, 'plant'),
  salt: material(0xdfe9e7, 0xffffff, 'stone', 0.68, 1.4, 0, 0.19, 0, 'winter'),
  resin: material(0xd7d4bc, 0xfffbed, 'pellet', 0.39, 0.66, 0.95, 0, 0, 'plant'),
  blueResin: material(0x397ba7, 0x87ddf5, 'pellet', 0.39, 0.66, 0.95, 0, 0, 'plant'),
  redResin: material(0xb44a3a, 0xff9990, 'pellet', 0.39, 0.66, 0.95, 0, 0, 'plant'),
  sugar: material(0xf3e8d0, 0xffffff, 'grain', 0.56, 1.13, 0, 0.15, 0, 'plant'),
  flour: material(0xede3cf, 0xfffcf1, 'powder', 0.76, 0.72, 0, 1, 0, 'plant'),
  malt: material(0xb37433, 0xedb966, 'husk', 0.62, 0.82, 0, 0.12, 0, 'plant'),
  spentGrain: material(0x70422c, 0xb0794d, 'fibre', 1.05, 1.12, 0, 0, 0.89, 'plant'),
};
export type LooseKind = keyof typeof bulk;
export interface Inventory {
  kind: LooseKind;
  capacity: number;
  initial: number;
  remaining: number;
  holes: { angle: number; z: number }[];
  drained?: boolean;
}
const fill: Record<Calendar, Record<SeasonId, number>> = {
  fall: { spring: 0.6, summer: 0.36, autumn: 0.89, winter: 0.81 },
  early: { spring: 0.38, summer: 0.88, autumn: 0.82, winter: 0.61 },
  summer: { spring: 0.43, summer: 0.73, autumn: 0.92, winter: 0.72 },
  potato: { spring: 0.55, summer: 0.26, autumn: 0.94, winter: 0.8 },
  feed: { spring: 0.38, summer: 0.55, autumn: 0.96, winter: 0.71 },
  winter: { spring: 0.29, summer: 0.51, autumn: 0.87, winter: 0.93 },
  plant: { spring: 0.74, summer: 0.8, autumn: 0.76, winter: 0.66 },
};
function rotation(r: string, seed: number): LooseKind | undefined {
  const crops: LooseKind[] = /^(CA-(SK|AB|MB)|US-(MT|ND|SD|MN))$/.test(r)
    ? [
        'barley',
        'lentil',
        'redLentil',
        'greenPea',
        'yellowPea',
        'mustard',
        'sunflower',
        'flax',
        'oats',
        'rye',
        'canola',
        'chickpea',
      ]
    : /^US-(AR|LA|MS|CA)$/.test(r)
      ? ['rice', 'rice', 'rice', 'sorghum', 'soy']
      : /^US-(KS|TX|OK|CO|NE|NM)$/.test(r)
        ? ['sorghum', 'millet', 'pinto', 'sunflower', 'sorghum']
        : /^US-(ID|WA|OR)$/.test(r)
          ? ['barley', 'chickpea', 'greenPea', 'lentil']
          : ['rye', 'oats', 'buckwheat', 'blackBean', 'pinto', 'barley', 'sunflower'];
  return crops[seed % crops.length];
}
export function stockFor(
  t: Town,
  x: number,
  y: number,
  capacity: number,
  first = true,
  contract = false,
  assigned?: LooseKind,
): Inventory {
  const seed = hashSeed(t.seed + '@' + x + ',' + y);
  const roll = mixSeed(seed) % 10;
  const swing = t.season === 'summer' && (roll === 3 || roll === 9);
  let kind: LooseKind = swing ? 'wheat' : roll < 4 ? 'grain' : roll < 7 ? 'wheat' : roll < 9 ? 'soy' : 'canola';
  if (t.regionId && roll >= 2 && roll < 6) kind = rotation(t.regionId, seed) ?? kind;
  if (t.regionId === 'US-ID' && (first || roll < 6)) kind = 'potato';
  if (assigned) kind = assigned;
  if (contract) kind = 'grain';
  const level = contract
    ? 0.93
    : Math.min(0.985, fill[bulk[kind].calendar][t.season] + 0.15 * (seed / 4294967296 - 0.5));
  const initial = capacity * level;
  return { kind, capacity, initial, remaining: initial, holes: [] };
}

// Only a newly lost support can roll this chance. No repeated dice every
// frame, no consumption of the world's debris or weather random streams.
export function seamFails(t: Town, x: number, y: number, angle: number, bin: Inventory) {
  const pressure = bin.remaining / bin.capacity;
  return (
    pressure > 0.38 &&
    mixSeed(hashSeed([t.seed, x, y, Math.round((angle * 4) / Math.PI)].join('/'))) / 4294967296 < 0.34 * pressure
  );
}
