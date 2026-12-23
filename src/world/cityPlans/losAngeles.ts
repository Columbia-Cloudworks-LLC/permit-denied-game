import { losAngelesLife } from '../../render/losAngelesLife';
import type { CityPlan, PlanPoint } from '../cityPlan';
import { fitStudy, studies } from '../terrainStudies';
import { losAngelesArchitecture } from '../../render/losAngelesArchitecture';
import { harborInterchange } from './harborInterchange';
import { basinStreets, levelRiverCrossings } from './basinStreets';
import { smooth } from '../grading';
import { losAngelesPerimeter } from '../../render/losAngelesPerimeter';

const lee = studies.hollywood;

// Level out below the canyon mouth. The old unconstrained grade would
// continue past sea level under the new southern blocks.
function basin(x: number, y: number) {
  const h = lee.road(x, y);
  const street = h > 3.4 ? h : 3.4 / (1 + (3.4 - h) / 3.4);
  const shoulder = smooth((Math.abs(x - 166) - 3) / 6);
  return shoulder * (1.4 + (street - 1.4) * smooth((158 - x) / 32));
}

function slopes(x: number, y: number, phase: number) {
  const z = basin(x, y);
  return z + (lee.shape(x, y, phase) - z) * smooth((102 - y) / 30) * smooth((158 - x) / 28);
}

// Reserve the four ramp corridors before cutting frontage. The final spans
// fit their approach elevations to the graded streets once lots are set.
function slipRoad(dx: number, dy: number): PlanPoint[] {
  const bend = (t: number) => 17 * (1 - t) ** 2 + 26 * t * (1 - t);
  return Array.from({ length: 21 }, (_, i) => [44 + dx * bend(i / 20), 198 + dy * bend(1 - i / 20)]);
}

/** The summit approach remains the study's original alignment. In particular no new
 * intersection can split the offset spline north of the Beachwood entrance. */
export const LOS_ANGELES: CityPlan = {
  ...lee.plan,
  timeLimit: 240,
  id: 'los-angeles',
  width: 228,
  depth: 226,
  // The regional, flavor-only generator needs Downtown-sized blocks for
  // this mix when no authored street network is attached.
  block: { w: 40, d: 36 },
  land: [
    [
      [0, 0],
      [228, 0],
      [228, 226],
      [0, 226],
    ],
  ],
  name: 'Los Angeles',
  perimeter: losAngelesPerimeter,
  water: [
    [
      [163, 0],
      [169, 0],
      [169, 226],
      [163, 226],
    ],
  ],
  streets: [
    lee.plan.streets[0],
    { axis: 'y', at: 77, from: 88, to: 226 },
    { axis: 'x', at: 88, from: 0, to: 228 },
    // Hollywood and Sunset frame the entertainment district.
    { axis: 'x', at: 115, from: 0, to: 228, roadClass: 'commercial' },
    { axis: 'x', at: 140, from: 0, to: 228, roadClass: 'arterial' },
    { axis: 'x', at: 168, from: 0, to: 228, roadClass: 'commercial' },
    { axis: 'x', at: 198, from: 0, to: 228, roadClass: 'highway' },
    { axis: 'y', at: 16, from: 88, to: 226 },
    { axis: 'y', at: 44, from: 88, to: 168, roadClass: 'arterial' },
    { axis: 'y', at: 44, from: 168, to: 226, roadClass: 'highway' },
    { axis: 'y', at: 106, from: 66, to: 226 },
    { axis: 'y', at: 136, from: 66, to: 226 },
    { axis: 'y', at: 185, from: 0, to: 226, roadClass: 'service' },
    { axis: 'x', at: 60, from: 185, to: 228, roadClass: 'service' },
    { axis: 'y', at: 214, from: 0, to: 226, roadClass: 'service' },
    // Foothill loop below the ridgeline, east of Beachwood.
    { axis: 'x', at: 66, from: 106, to: 136, offsets: [-3.5, -6, -4], roadClass: 'residential' },
  ],
  ramps: [slipRoad(-1, -1), slipRoad(-1, 1), slipRoad(1, -1), slipRoad(1, 1)],
  landmarks: [
    { buildingId: 'la-broadcast', label: 'Enlightenment Broadcasting', x: 49, y: 95, clear: 1, view: 11 },
    ...lee.plan.landmarks,
    { buildingId: 'la-west', label: 'Graffiti Towers West', x: 82, y: 176, clear: 1 },
    { buildingId: 'la-central', label: 'Graffiti Towers Central', x: 94, y: 175, clear: 1 },
    { buildingId: 'la-east', label: 'Graffiti Towers East', x: 111, y: 176, clear: 1 },
    { buildingId: 'la-griddle', label: 'The Original Griddle', x: 123, y: 174, clear: 1, view: 6 },
    { buildingId: 'la-palazzo', label: 'Palazzo di Freeway', x: 111, y: 205, clear: 1 },
    { buildingId: 'la-bureau', label: 'Bureau of Bus Shelter Approvals', x: 52, y: 122, clear: 1, view: 10 },
    { buildingId: 'la-glare', label: 'Sunburn Media', x: 51, y: 147, clear: 1 },
    { buildingId: 'la-tiki', label: 'The Tipsy Tiki', x: 65, y: 103, clear: 1, view: 13 },
    { buildingId: 'la-market', label: 'Somewhere Organics', x: 25, y: 122, clear: 1 },
    { buildingId: 'vine-record-studios', label: 'Vine Street Studios', x: 81, y: 92, clear: 1 },
    { buildingId: 'hollywood-movie-palace', label: 'Hollywood Theatre', x: 88, y: 102, clear: 1 },
    { buildingId: 'wilshire-sail', label: 'Wilshire Grand', x: 82, y: 149, clear: 1 },
    { buildingId: 'bunker-hill-tower', label: 'U.S. Bank Tower', x: 111, y: 146, clear: 1 },
    { buildingId: 'grand-concert-hall', label: 'Walt Disney Concert Hall', x: 115, y: 122, clear: 1 },
    { buildingId: 'spring-city-hall', label: 'Los Angeles City Hall', x: 141, y: 119, clear: 1 },
  ],
  cores: [{ x: 101, y: 151, r: 38 }],
  ballfields: [
    { x: 189, y: 4, size: 21, home: 'nw' },
    { x: 189, y: 33, size: 21, home: 'se' },
  ],
  parks: [
    { name: 'Elysian diamonds', x: 188, y: 2, w: 23, d: 54, cover: 'grass' },
    ...lee.plan.parks,
    { name: 'Griffith slopes', x: 99, y: 0, w: 61, d: 55, cover: 'scrub' },
    { name: 'River banks', x: 158, y: 0, w: 16, d: 226, cover: 'gravel' },
    { name: 'Harbor interchange', x: 25, y: 179, w: 38, d: 38, cover: 'scrub' },
    { name: 'Vine forecourt', x: 80, y: 101, w: 7, d: 11, cover: 'gravel' },
  ],
  frontages: [
    { x: 8, y: 99, w: 60, d: 64, limit: 6, types: ['stepped-house', 'fourplex', 'storefront', 'corner-shop'] },
    { x: 172, y: 40, w: 56, d: 176, limit: 4, types: ['warehouse', 'auto-repair-shop', 'steel-warehouse'] },
    { x: 0, y: 53, w: 144, d: 46, limit: 4, types: ['ranch', 'colonial', 'cottage'] },
  ],
  fillCount: 44,
  fitTerrain(town) {
    fitStudy(town, lee, basin, slopes);
    town.pavedWalks = true;
    levelRiverCrossings(town);
    harborInterchange(town);
    basinStreets(town);
    losAngelesArchitecture(town);
    losAngelesLife(town);
  },
};
