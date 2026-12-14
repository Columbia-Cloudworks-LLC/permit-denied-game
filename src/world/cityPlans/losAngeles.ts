import type { CityPlan } from '../cityPlan';
import { fitStudy, studies } from '../terrainStudies';
import { boulevardGround, hollywoodWall } from '../../render/boulevards';
import { sidewalkProp } from './sidewalkProp';

const lee = studies.hollywood;

// Level out below the canyon mouth. The old unconstrained grade would
// continue past sea level under the new southern blocks.
function basin(x: number, y: number) {
  const h = lee.road(x, y);
  return h > 3.4 ? h : 3.4 / (1 + (3.4 - h) / 3.4);
}

/** The summit approach remains the study's original alignment. In particular no new
 * intersection can split the offset spline north of the Beachwood entrance. */
export const LOS_ANGELES: CityPlan = {
  ...lee.plan,
  id: 'los-angeles',
  width: 160,
  depth: 160,
  land: [[[0, 0], [160, 0], [160, 160], [0, 160]]],
  name: 'Los Angeles',
  streets: [
    ...lee.plan.streets.slice(0, 2),
    { axis: 'x', at: 88, from: 0, to: 160 },
    // Hollywood and Sunset frame the entertainment district.
    { axis: 'x', at: 115, from: 0, to: 160, roadClass: 'commercial' },
    { axis: 'x', at: 140, from: 0, to: 160, roadClass: 'arterial' },
    { axis: 'y', at: 16, from: 88, to: 140 },
    { axis: 'y', at: 44, from: 88, to: 140 },
    { axis: 'y', at: 106, from: 66, to: 140 },
    { axis: 'y', at: 136, from: 66, to: 140 },
    // Foothill loop below the ridgeline, east of Beachwood.
    { axis: 'x', at: 66, from: 106, to: 136, offsets: [-3.5, -6, -4], roadClass: 'residential' },
  ],
  landmarks: [
    ...lee.plan.landmarks,
    { buildingId: 'vine-record-studios', label: 'Vine Street Studios', x: 81, y: 92, clear: 1 },
    { buildingId: 'hollywood-movie-palace', label: 'Hollywood Theatre', x: 88, y: 102, clear: 1 },
  ],
  cores: [{ x: 27, y: 132, r: 29 }, { x: 143, y: 145, r: 13 }],
  parks: [
    ...lee.plan.parks,
    { name: 'Griffith slopes', x: 99, y: 0, w: 61, d: 55, cover: 'scrub' },
    { name: 'Vine forecourt', x: 80, y: 101, w: 7, d: 11, cover: 'gravel' },
  ],
  frontages: [
    { x: 106, y: 115, w: 30, d: 24, limit: 2, types: ['storefront', 'corner-shop'] },
    { x: 0, y: 53, w: 144, d: 46, limit: 5, types: ['ranch', 'colonial', 'cottage'] },
  ],
  fillCount: 30,
  fitTerrain(town) {
    fitStudy(town, lee, basin);
    // Keep the paved arrival court clear of the study's scattered hillside scrub.
    town.props = town.props.filter(p => !(p.x > 79 && p.x < 87 && p.y > 100 && p.y < 112
      && ['oak-shrub', 'palmetto-scrub', 'yucca-scrub', 'sandstone-rock'].includes(p.assetId)));
    for (let x = 7; x < 155; x += 6) {
      for (const side of [-1, 1]) sidewalkProp(town, 'sabal-palm', x, 115 + side * 4.1);
    }
    for (const x of [73.7, 80.3]) {
      for (const y of [84, 92, 98, 104, 110]) sidewalkProp(town, 'sabal-palm', x, y);
    }
    town.placeGround = boulevardGround;
    for (const building of town.buildings) building.placeWall = hollywoodWall;
  },
};
