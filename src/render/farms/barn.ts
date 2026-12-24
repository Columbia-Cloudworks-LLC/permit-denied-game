// Shared by the facade, the roof painter and the fire vents. Farm bays
// use their own openings rather than the generic residential window grid.
export function barnOpening(front: boolean, index: number) {
  if (front && (index === 3 || index === 4)) return 'door';
  if (front ? index === 1 || index === 6 : index % 2 === 1) return 'window';
  return 'boards';
}
export const barnSash = { sill: 0.8, height: 0.76, width: 0.68 };
export const barnCupola = (station: number) => station === 2 || station === 7;
export const barnPitch = (edge: number) => 0.48 + Math.min(edge, 1.5) * 1.87 + Math.max(0, edge - 1.5) * 0.52;
