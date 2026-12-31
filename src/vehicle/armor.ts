/** Shared by the tracked contact model, procedural body and muzzle effects.
 * The gun overhang is not a second collision bumper. */
export const ARMOR = {
  id: 'siege-armor',
  length: 3.26, width: 1.72, height: 1.43,
  deck: .84, axis: 1.09, muzzle: 2.55,
  chiefScale: 1.09,
} as const;
