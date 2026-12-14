import type { CityPlan } from '../world/cityPlan';
import { basinBackdrop } from './basinBackdrop';
import { warning, band } from './boundaryTape';
export { tapeAlpha } from './boundaryTape';

export const losAngelesPerimeter: NonNullable<CityPlan['perimeter']> = {
  backdrop: basinBackdrop,
  tape: (g, f, x, y, inset) =>
    warning(g, f, x, y, inset, { minX: f.ox, minY: f.oy, maxX: f.ox + f.cols - 1, maxY: f.oy + f.rows - 1 }),
  band,
};
