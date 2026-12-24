/** Finite outdoor water supplies. Capacity is in m³ at the normal fill line,
 * independent of the visual splash radius and the size of the collision hull. */
export const tankSizes = [
  ['farm-standpipe', 2.24, 2.24, 6.4, 12.4, 1.36],
  ['farm-cistern', 1.65, 1.65, 2.1, 3.55, 0.88],
  ['irrigation-tank', 2.38, 1.65, 1.76, 4.15, 0.98],
  ['process-reservoir', 2.55, 2.55, 3.52, 15.4, 1.48],
  ['water-trailer', 2.4, 1.36, 1.62, 1.68, 0.74],
] as const;

export const supplies = new Map<string, { volume: number; radius: number }>([
  ...tankSizes.map(([id, , , , volume, radius]) => [id, { volume, radius }] as const),
  ['water-trough', { volume: 0.21, radius: 0.54 }],
  ['stock-tank', { volume: 0.78, radius: 0.71 }],
  ['rain-barrel', { volume: 0.19, radius: 0.41 }],
]);
