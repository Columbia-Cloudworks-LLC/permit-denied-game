/**
 * Regions whose Downtown county (County 6) is an authored city, with the city's real
 * [longitude, latitude]. The atlas build (`scripts/build-atlas-data.mjs`) seeds County 6 there, the
 * way County 7 is seeded at the capitol. Keep this module free of imports: the build script loads
 * it directly. Every key needs a plan in `cityPlans/`.
 */
export const CITY_SITES: Readonly<Record<string, readonly [lon: number, lat: number]>> = {
  'US-CA': [-118.2437, 34.0522],
  // Honolulu is also the capitol, which seeds County 7 at the city's own point: Downtown is seeded up the shore at Pearl City.
  'US-HI': [-157.97, 21.4],
  'US-IL': [-87.6298, 41.8781],
  'US-NE': [-95.9345, 41.2565],
  'US-NV': [-115.14, 36.17],
  'US-NY': [-74.006, 40.7128],
  // Austin is also the capitol, which seeds County 7 at the city's own point. Two seeds on one spot
  // leave one county no cell, so Downtown is seeded a little down the Colorado (near La Grange).
  'US-TX': [-96.88, 29.9],
  'US-WA': [-122.3321, 47.6062],
  'US-WI': [-87.9065, 43.0389],
};
