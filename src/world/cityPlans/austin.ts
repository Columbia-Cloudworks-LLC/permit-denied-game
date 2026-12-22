import { fitAustin } from './central/terraces';
import type { CityPlan } from '../cityPlan';

/**
 * Downtown Austin in miniature, north at the top of the plan. Lady Bird Lake (the Colorado
 * River) crosses the whole map between y = 146 and y = 168, and four streets bridge it: Lamar
 * Boulevard (x = 20), South 1st Street (x = 46), Congress Avenue (x = 98) and the interstate
 * (x = 150). Congress Avenue runs north from the south edge, over the lake on the Ann W. Richards
 * bridge, the one crossing the dozer can drop, and ends at 11th Street (y = 60) at the foot of the
 * Capitol grounds. The Capitol stands on the avenue's axis in the superblock north of that, and the
 * university tower on the same axis in the superblock beyond it. Sixth Street (y = 112) and Cesar
 * Chavez Street (y = 138) carry the downtown core; the power plant is on the lake at the west end
 * of it, with the retaining wall on the shore below.
 *
 * Three outcrops on the lower banks keep their traversability as standing
 * rock: Shoal Creek's on the north bank west of Lamar, Zilker's across the lake from it, and the
 * Travis Heights bluff east of the interstate. Four moonlight towers stand in the squares and
 * parks either side of the lake.
 */
const LAKE = { north: 146, south: 168 } as const;
const CONGRESS = 98;

export const AUSTIN: CityPlan = {
  id: 'austin',
  name: 'Austin',
  width: 176,
  depth: 216,
  land: [
    [[0, 0], [176, 0], [176, 216], [0, 216]],
  ],
  water: [
    // Lady Bird Lake
    [[0, LAKE.north], [176, LAKE.north], [176, LAKE.south], [0, LAKE.south]],
    // Shoal Creek, behind the turbine hall, upstream of the outlet.
    [[36,83],[38,83],[39,98],[42,109],[44,124],[44,140],[42,146],[39,146],
      [42,139],[42,116],[40,109],[37,98]],
  ],
  streets: [
    // A quieter parallel between Sixth and the shore through the east blocks.
    { axis: 'x', at: 125, from: 124, to: 150, roadClass: 'service' },
    // Lamar Boulevard, over the lake
    { axis: 'y', at: 20, from: 0, to: 216, roadClass: 'arterial' },
    // Guadalupe Street, and South 1st Street over the lake
    { axis: 'y', at: 46, from: 0, to: 216 },
    // Lavaca Street, and its line again on the south bank
    { axis: 'y', at: 72, from: 0, to: 138 },
    { axis: 'y', at: 72, from: 176, to: 216 },
    // Congress Avenue, from the Capitol grounds over the bat bridge to South Congress
    { axis: 'y', at: CONGRESS, from: 60, to: 216, roadClass: 'commercial' },
    // San Jacinto Boulevard, and its line again on the south bank
    { axis: 'y', at: 124, from: 0, to: 138 },
    { axis: 'y', at: 124, from: 176, to: 216 },
    // The interstate, over the lake
    { axis: 'y', at: 150, from: 0, to: 216, roadClass: 'arterial' },
    // Dean Keeton Street and Martin Luther King Boulevard, either side of the campus
    { axis: 'x', at: 8, from: 0, to: 176 },
    { axis: 'x', at: 34, from: 0, to: 176 },
    // 11th Street, along the foot of the Capitol grounds
    { axis: 'x', at: 60, from: 0, to: 176 },
    // 8th Street
    { axis: 'x', at: 86, from: 0, to: 176 },
    // Sixth Street
    { axis: 'x', at: 112, from: 0, to: 176, roadClass: 'commercial' },
    // Cesar Chavez Street, along the north shore
    { axis: 'x', at: 138, from: 0, to: 176 },
    // Riverside Drive, along the south shore
    { axis: 'x', at: 176, from: 0, to: 176 },
    // Oltorf Street
    { axis: 'x', at: 202, from: 0, to: 176 },
  ],
  bridges: [
    { name: 'Ann W. Richards Congress Avenue Bridge', axis: 'y', at: CONGRESS, from: LAKE.north, to: LAKE.south, piers: [150.4, 154.8, 159.2, 163.6], bats: true },
  ],
  bluffs: [
    { name: 'Shoal Creek bluff', x: 2, y: 118, w: 13, d: 16, tiers: 3 },
    { name: 'Zilker bluff', x: 2, y: 180, w: 13, d: 18, tiers: 3 },
    { name: 'Travis Heights bluff', x: 158, y: 180, w: 15, d: 18 },
  ],
  parks: [
    { name: 'South Mall', x: 90, y: 21, w: 16, d: 9, trees: 8 },
    { name: 'Capitol Great Walk', x: 86, y: 50.4, w: 24, d: 6.6, trees: 10 },
    { name: 'Capitol Grounds West', x: 75.5, y: 38, w: 8.5, d: 19, trees: 8 },
    { name: 'Capitol Grounds East', x: 112, y: 38, w: 8.5, d: 19, trees: 8 },
    { name: 'Wooldridge Square', x: 50.5, y: 65, w: 12, d: 16, trees: 8 },
    { name: 'Republic Square', x: 50.5, y: 116, w: 14, d: 12, trees: 7 },
    { name: 'Auditorium Shores', x: 50, y: 168.6, w: 44, d: 4.8, trees: 6 },
    { name: 'Zilker Park', x: 25, y: 185, w: 17, d: 12, trees: 9 },
  ],
  landmarks: [
    { buildingId: 'sunset-granite-capitol', label: 'Texas State Capitol', x: 85.9, y: 39, clear: 1, view: 16 },
    { buildingId: 'university-main-tower', label: 'UT Tower', x: 92.8, y: 14 },
    { buildingId: 'folded-crown-tower', label: 'Frost Bank Tower', x: 103, y: 118 },
    { buildingId: 'deco-power-plant', label: 'Seaholm Power Plant', x: 23.8, y: 120 },
    { buildingId: 'bluff-retaining-wall', label: 'Lady Bird Lake Retaining Wall', x: 52, y: 142.6 },
    { buildingId: 'moonlight-tower', label: 'Wooldridge Square Moonlight Tower', x: 64, y: 72 },
    { buildingId: 'moonlight-tower', label: 'Zilker Park Moonlight Tower', x: 32, y: 180 },
    { buildingId: 'moonlight-tower', label: 'East Side Moonlight Tower', x: 162, y: 70 },
    { buildingId: 'moonlight-tower', label: 'South Congress Moonlight Tower', x: 104, y: 183 },
  ],
  cores: [
    // Congress Avenue and Sixth Street
    { x: CONGRESS, y: 104, r: 34 },
    // South Congress
    { x: CONGRESS, y: 190, r: 10 },
  ],
  shortBlocks: true,
  fitTerrain: fitAustin,
  frontages: [
    { x: 52, y: 40, w: 86, d: 86, limit: 8, types: ['residence-tower','needle-office','crown-apartments'] },
    { x: 101, y: 97, w: 71, d: 29, limit: 6, types: ['corner-shop','bakery-walkup','brick-brewpub','laundry-lofts'] },
    { x: 70, y: 178, w: 50, d: 35, limit: 5, types: ['storefront','rivertown','market-apartments'] },
  ],
  fillCount: 51,
  dollarTarget: 16000,
  timeLimit: 165,
  block: { w: 26, d: 26 },
};
