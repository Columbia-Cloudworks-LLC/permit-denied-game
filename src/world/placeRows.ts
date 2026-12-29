import type { PlaceRow } from './destinations';
import { PLACES } from './places';

// The federal district does not occupy a county in either neighboring state.
const capital: PlaceRow = [4140963, 'Washington, D.C.', 'US-DC', 6, -77.03637, 38.89511,
  838.8, 632.3, 0, 'PPLC', ['Washington DC', 'D.C.', 'District of Columbia', 'Washington'], true];
export const placeRows: readonly PlaceRow[] = [...PLACES, capital];
