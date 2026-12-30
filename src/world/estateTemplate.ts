// Interim matches for Canadian capitol districts. Share the survey, site and
// render palette without changing the actual county, climate or objective.
// Keep the large survey tables out of the startup path for the challenge clock.
const shared: Readonly<Partial<Record<string, string>>> = {
  'CA-AB': 'CO',
  'CA-BC': 'WA',
  'CA-MB': 'MN',
  'CA-NB': 'CT',
  'CA-NL': 'ME',
  'CA-NS': 'MA',
  'CA-ON': 'MI',
  'CA-PE': 'RI',
  'CA-QC': 'NH',
  'CA-SK': 'ND',
  'CA-NT': 'WI',
  'CA-NU': 'AK',
  'CA-YT': 'ID',
};

/** State design key only. Keep the original region ID on the town and its signs. */
export function estateTemplate(regionId?: string): string | undefined {
  if (regionId?.startsWith('US-')) return regionId.slice(3);
  if (regionId?.startsWith('CA-')) return shared[regionId];
}
