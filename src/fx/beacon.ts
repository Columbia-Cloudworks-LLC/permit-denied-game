// An independently suspended beacon. Nothing on the control building powers
// or supports it. The same clock drives the lenses before and after collapse.
export const beaconOn = (clock: number) => (clock - Math.floor(clock)) < .5;

export function beaconLight(clock: number) {
  const phase = clock - Math.floor(clock);
  // The flasher is a square wave. A hot filament takes a few frames to cool.
  if (beaconOn(clock)) return 1 - .96 * Math.exp(-phase * 78);
  return Math.exp(-Math.max(0, phase - .5) * 37);
}
