import type { Destination } from './destinations';

// Stable GeoNames IDs. Primary and additional places entered the playable
// atlas in 6c63580 and d2fd764. Some named maps predate the atlas itself.
// Each pair records the first authored build and latest city-specific edit.
type Version = `${number}.${number}.${number}`;
const authored: Record<string, [Version, Version]> = {
  'gn-4887398': ['1.0.54', '1.0.91'], // Chicago
  'gn-5128581': ['1.0.54', '1.0.91'], // New York
  'gn-5506956': ['1.0.55', '1.0.90'], // Las Vegas
  'gn-5263045': ['1.0.56', '1.0.90'], // Milwaukee
  'gn-5074472': ['1.0.57', '1.0.90'], // Omaha
  'gn-5809844': ['1.0.57', '1.1.2'], // Seattle
  'gn-4671654': ['1.0.58', '2.0.6'], // Austin
  'gn-5855600': ['1.0.58', '1.0.90'], // Hanalei
  'gn-5847768': ['1.0.58', '1.0.90'], // Kalapana
  'gn-5847411': ['1.0.58', '1.0.90'], // Kahului
  'gn-5847486': ['1.0.58', '1.0.90'], // Kailua
  'gn-5854380': ['1.0.58', '1.0.90'], // Waikīkī
  'gn-5856195': ['1.0.58', '1.0.90'], // Honolulu
  'gn-5854788': ['1.0.58', '2.0.16'], // Washington Place
  'gn-5368361': ['1.0.59', '1.0.93'], // Los Angeles
  'gn-6173331': ['1.0.60', '1.0.90'], // Vancouver
  'gn-4335045': ['1.0.60', '1.0.90'], // New Orleans
  'gn-5284905': ['1.0.60', '1.0.90'], // Bisbee
  'gn-5206379': ['1.0.60', '1.0.90'], // Pittsburgh
  'gn-5024719': ['1.0.60', '1.0.90'], // Duluth
  'gn-6324733': ['1.0.60', '1.0.90'], // St. John’s
  'gn-4893384': ['1.0.82', '1.0.90'], // Galena
  'gn-6172763': ['1.0.92', '2.0.6'], // Uranium City
  'gn-6094817': ['2.0.0', '2.0.18'], // Ottawa
  'gn-4140963': ['1.1.16', '2.0.18'], // Washington, D.C.
  'gn-4378219': ['1.1.3', '2.0.14'], // Branson
  'gn-4854529': ['2.0.17', '2.0.17'], // Dubuque
  'gn-4699066': ['1.1.0', '2.0.6'], // Houston
  'gn-5734089': ['1.1.1', '2.0.14'], // Jordan Valley
};

// Contract changes can also affect a destination without an authored street plan.
const contracts: Partial<Record<string, Version>> = {
  'gn-4250542': '2.0.16', // Springfield offices
};

const versions = new Intl.Collator('en', { numeric: true });
export const compareVersions = versions.compare;

export function cityHistory(site: Destination) {
  const atlas = site.id === 'gn-4140963' ? '1.1.16' : site.primary ? '1.0.59' : '1.0.60';
  const [firstPlan, latest] = authored[site.id] ?? [];
  const introduced = firstPlan && compareVersions(firstPlan, atlas) < 0 ? firstPlan : atlas;
  return { introduced, firstPlan, updated: latest ?? contracts[site.id] ?? introduced };
}
