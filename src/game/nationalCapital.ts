// Both national stops have stable GeoNames IDs. Ottawa remains a sibling of Toronto
// for existing discovery links. Its national challenge never awards Ontario #7.
export const OTTAWA_ID = 'gn-6094817';
export const isNationalCapital = (region?: string, place?: string) => region === 'US-DC' || place === OTTAWA_ID;
