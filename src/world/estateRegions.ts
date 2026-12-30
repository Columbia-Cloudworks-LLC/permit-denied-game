/**
 * Fictional resort communities for the last county. Distances are in world units.
 * Read from the residence outwards. The signed values set the direction and
 * amplitude of the private drive and the offset to the next public main street.
 */
export type Landscape = 'cape' | 'keys' | 'marsh' | 'mesa' | 'pass' | 'lakes' | 'river' | 'hills' | 'prairie';
type District = [land: Landscape, bend: number, offset: number, inner: string, outer?: string];

export const STATE_ESTATES: Readonly<Record<string, District>> = {
  AL: ['river', 23, -40, 'Magnolia Landing', 'Shoals Point'],
  AK: ['cape', -36, 42, 'Glacier Narrows', 'Spruce Sound'],
  AZ: ['mesa', 46, -44, 'Ocotillo Heights', 'Copper Arroyo'],
  AR: ['hills', -32, 26, 'Ozark Springs'],
  CA: ['cape', 42, -52, 'Cypress Bluff', 'Seacliff Village'],
  CO: ['pass', 48, -48, 'Aspen Crown', 'Silver Fork'],
  CT: ['river', -25, 36, 'Charter Landing'],
  DE: ['marsh', 16, -26, 'Brandywine Reach'],
  FL: ['keys', -18, 46, 'Sabal Key', 'Pelican Quay'],
  GA: ['hills', 30, -44, 'Laurel Terrace', 'Peachtree Glen'],
  // Hawaiʻi uses the authored Washington Place district and its own lagoon road.
  ID: ['pass', -38, 42, 'Sawtooth Lodge', 'White Pine Bend'],
  IL: ['prairie', 20, -48, 'Sangamon Bluffs', 'Prairie Oaks'],
  IN: ['river', -19, 32, 'Sycamore Bend', 'Wabash Green'],
  IA: ['prairie', -16, 34, 'Loess Ridge'],
  KS: ['prairie', 30, -32, 'Flint Hills Club'],
  KY: ['hills', -27, 38, 'Bluegrass Downs', 'Paddock Grove'],
  LA: ['marsh', -31, 52, 'Bayou Royale', 'Cypress Trace'],
  ME: ['cape', -32, 30, 'Granite Harbor'],
  MD: ['marsh', 26, -40, 'Oyster Point', 'Chesapeake Landing'],
  MA: ['cape', 24, -28, 'Beacon Cove', 'Saltbox Green'],
  MI: ['lakes', -30, 34, 'Mackinac Shores', 'Dune Club'],
  MN: ['lakes', 26, -50, 'Loon Narrows', 'Birchwater'],
  MS: ['marsh', 24, -34, 'Delta Oaks'],
  MO: ['river', 33, -46, 'Limestone Bend', 'Osage Bluffs'],
  MT: ['pass', 39, -26, 'Big Sky Meadows'],
  NE: ['prairie', -24, 46, 'Platte Overlook', 'Sandhill Green'],
  NV: ['mesa', -33, 40, 'Sagebrush Terrace'],
  NH: ['pass', -27, 28, 'Granite Notch'],
  NJ: ['keys', 22, -44, 'Dune Crest', 'Barnegat Inlet'],
  NM: ['mesa', 37, -30, 'Juniper Mesa'],
  NY: ['lakes', 34, -42, 'Adirondack Reach', 'Hemlock Bay'],
  NC: ['hills', -40, 48, 'Blue Ridge Crest', 'Rhododendron Vale'],
  ND: ['prairie', 16, -38, 'Cottonwood Reach'],
  OH: ['lakes', -19, 46, 'Buckeye Shores'],
  OK: ['prairie', -32, 28, 'Red Dirt Downs', 'Cross Timbers'],
  OR: ['cape', -44, 50, 'Basalt Head', 'Tidepool Bay'],
  PA: ['hills', 36, -30, 'Allegheny Heights', 'Laurel Run'],
  RI: ['keys', -26, 30, 'Gilded Sound'],
  SC: ['marsh', -20, 40, 'Palmetto Hammock', 'Heron Inlet'],
  SD: ['hills', 42, -34, 'Black Hills Retreat'],
  TN: ['hills', 34, -52, 'Smoky Ridge', 'Dogwood Hall'],
  TX: ['river', -38, 48, 'Limestone Springs', 'Live Oak Ranch'],
  UT: ['mesa', -44, 46, 'Vermilion Rim', 'Canyon Gate'],
  VT: ['hills', -22, 30, 'Sugar Maple Notch'],
  VA: ['river', 28, -34, 'Tidewater Hall', 'Foxhunt Landing'],
  WA: ['cape', 34, -46, 'Madrona Point', 'Orca Sound'],
  WV: ['pass', 34, -40, 'Rhododendron Gap', 'New River Bluff'],
  WI: ['lakes', -24, 38, 'Northwoods Point', 'Cedar Narrows'],
  WY: ['pass', -47, 36, 'Teton Divide'],
};

export interface Enclave {
  name: string;
  x: number;
  north: number;
  south: number;
  court?: { x: number; y: number };
}
export interface EstateApproach {
  /** The inspection barrier is centred on the private road. */
  gate: { x: number; y: number };
  /** Starting at the estate end. */
  villages: Enclave[];
}

export function estateSurvey([land, bend, offset, inner, outer]: District) {
  const hand = Math.sign(bend);
  const summit = land === 'pass' || land === 'mesa';
  const coast = land === 'keys' || land === 'cape' || land === 'marsh';
  const width = 252, center = width / 2;
  const portal = { x: center + hand * 15, y: 90 };
  const run = (summit ? 95 : coast ? 74 : 66) + Math.round(Math.abs(bend) * .46);
  const gate = { x: center - hand * 9, y: portal.y + run + 18 };
  const village = (name: string, x: number, north: number, length: number): Enclave =>
    ({ name, x, north, south: north + length });
  const villages = [village(inner, gate.x, gate.y + 28, outer ? 70 : Math.abs(offset) > 32 ? 107 : 92)];
  if (outer) {
    villages.push(village(outer, center + offset, villages[0].south + 44, Math.abs(offset) >= 42 ? 77 : 70));
  }
  const last = villages.at(-1)!;
  // Continue the approach behind the camera so the start is in the landscape.
  const spawn = { x: last.x, y: last.south + 25, heading: -Math.PI / 2 };
  const depth = spawn.y + 40;
  return { land, bend, offset, hand, summit, coast, width, depth, portal, gate, villages, spawn };
}
export type EstateSurvey = ReturnType<typeof estateSurvey>;
