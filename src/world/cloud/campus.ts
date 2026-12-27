import './packages';
import type { SessionRules } from '../../game/session';
import type { WeatherDetail } from '../season';
import type { CityPlan, CityPlanLandmark, CityPlanStreet } from '../cityPlan';
import type { RegionalPlacement } from '../regionalPlacement';
import { dressCampus } from './grounds';

export function rules(weatherDetail: WeatherDetail): SessionRules {
  return {
    kind: 'sandbox',
    cloud: true,
    district: 'd30',
    level: 'township',
    seed: 0xc10d,
    season: 'summer',
    seasonExplicit: true,
    weatherDetail,
    weather: 'clear',
    ranchFocus: false,
    biomeId: 'agricultural-plain',
    climateId: 'temperate',
    traffic: 'deserted',
  };
}

const pin = (buildingId: string, label: string, x: number, y: number): CityPlanLandmark => ({ buildingId, label, x, y });
const street = (axis: 'x' | 'y', at: number, from: number, to: number): CityPlanStreet => ({
  axis,
  at,
  from,
  to,
  roadClass: 'residential',
});

const pump = pin('pump-house', 'Trade Secret Water Co', 66, 10);
const tower = pin('cloud-cooling-tower', 'Net Zero Cooling', 47, 31);
const plan: CityPlan = {
  id: 'the-cloud',
  name: 'The Cloud',
  width: 184,
  depth: 172,
  land: [
    [
      [0, 0],
      [184, 0],
      [184, 172],
      [0, 172],
    ],
  ],
  water: [
    [
      [26, 5],
      [35, 4],
      [43, 6],
      [40, 8],
      [32, 10],
      [27, 9],
    ],
  ],
  ground: ['scrub', 'dirt', 'sand', 'dirt', 'scrub'],
  block: { w: 31, d: 27 },
  cores: [],
  fillCount: 10,
  dollarTarget: 0,
  timeLimit: 0,
  spawn: { x: 75, y: 108, heading: -Math.PI / 2 },
  streets: [
    street('x', 20, 0, 184),
    street('x', 48, 21, 184),
    street('x', 74.5, 0, 184),
    street('x', 109, 0, 184),
    street('y', 21, 0, 172),
    street('y', 127, 0, 172),
    street('y', 59.5, 20, 109),
    street('y', 91.5, 20, 109),
    street('y', 75, 98, 172),
    street('x', 134, 0, 184),
    street('y', 153, 20, 109),
    street('y', 53, 134, 172),
    street('x', 158, 21, 127),
    street('y', 102, 134, 158),
  ],
  parks: [
    { name: 'Tax abatement district', x: 25, y: 23, w: 99, d: 81, cover: 'gravel' },
    { name: 'Outsourcing annex', x: 130, y: 23, w: 51, d: 47, cover: 'gravel' },
    { name: 'Pioneer cemetery', x: 155, y: 78, w: 24, d: 23 },
    { name: 'Mill tramway', x: 77, y: 113, w: 21, d: 17, cover: 'dirt' },
    { name: 'Riverside school', x: 3, y: 93, w: 14, d: 12 },
    { name: 'Labor day green', x: 25, y: 114, w: 21, d: 16 },
    { name: 'First growth', x: 2, y: 137, w: 15, d: 28, trees: 14, tree: 'oak' },
    { name: 'Former lake', x: 24, y: 1, w: 40, d: 16, cover: 'sand' },
  ],
  farms: [
    { name: 'Last harvest', x: 132, y: 137, w: 49, d: 31, crop: 'wheat' },
    { name: 'Dry Run', x: 132, y: 2, w: 49, d: 14, crop: 'corn' },
    { name: 'Future expansion', x: 2, y: 2, w: 15, d: 14, crop: 'wheat' },
  ],
  commandPost: [108, 116],
  landmarks: [
    pin('cloud-factory', 'Slop Factory', 63, 79),
    pump,
    tower,
    pin('data-hall', 'Infinite Scroll', 31, 53),
    pin('cloud-factory', 'Reply All', 96, 53),
    pin('data-hall', 'Auto Complete', 63, 26),
    pin('ccgt-hall', 'Temporary Gas Plant', 28, 28),
    pin('ccgt-condenser', 'Forever Cooling', 31, 40),
    pin('campus-office', 'Human Experience Center', 46, 89),
    pin('telephone-exchange', 'Prompt Routing', 30, 80),
    pin('ranch', 'Last Well', 10, 36),
    pin('cottage', 'Noise Complaint', 11, 52),
    pin('ranch', 'Ratepayer', 7, 61),
    pin('cottage', 'House For Sale', 12, 82),
    pin('gable-barn', 'Bought For Expansion', 133, 82),
    pin('farmhouse-rear-wing', 'Past Due', 133, 95),
    pin('township-hall', 'Clearwater Town Hall', 35, 116),
    pin('elementary-school', 'Closed Computer Lab', 5, 94),
    pin('elevated-water-tower', 'Clearwater Herons', 26, 116),
    pin('bakery', 'Ruths Bakery', 49, 118),
    pin('corner-shop', 'Five and Dime', 57, 121),
    pin('roadside-diner', 'Blue Heron Diner', 61, 142),
    pin('hardware-store', 'Willow Hardware', 29, 140),
    pin('brick-brewpub', 'Local 208', 40, 141),
    pin('sawtooth-factory', 'Clearwater Tool and Die', 80, 115),
    pin('manufactured-home', 'Mill Row', 82, 144),
    pin('side-by-side-duplex', 'Pension Lane', 108, 145),
    pin('greenhouse', 'Water Rationing', 136, 115),
    pin('grain-elevator', 'Last Harvest', 155, 118),
    pin('feed-store', 'Gone Fishing', 6, 5),
    pin('stable-block', 'Left Behind', 79, 8),
    pin('printing-works', 'Content Farm', 133, 29),
    pin('branch-library', 'Creative Commons Extraction', 160, 30),
    pin('public-works-office', 'Human Replacement', 133, 56),
    pin('community-hall', 'Customer Service', 160, 55),
    pin('parking-garage', 'Executive Parking', 159, 83),
    pin('permit-office', 'Municipal Processing', 98, 5),
    pin('warehouse', 'Truth Refinery', 115, 5),
  ],
  gimmicks: [
    {
      name: 'Water returned',
      landmark: 1,
      triggers: [{ assetId: 'fire-hydrant', x: 63, y: 12 }],
      flood: { x: 27, y: 4, w: 35, d: 11, fluid: 'water' },
    },
    {
      name: 'Coolant leak',
      triggers: [
        { assetId: 'hvac', x: 84, y: 96.5 },
        { assetId: 'hvac', x: 65, y: 96.5 },
      ],
      flood: { x: 63, y: 92, w: 24, d: 7, fluid: 'water' },
    },
    {
      name: 'Backup power',
      triggers: [{ assetId: 'fuel-bowser', x: 68, y: 65 }],
      fires: [
        [69, 65],
        [72, 65],
        [75, 65],
        [78, 65],
        [81, 65],
      ],
    },
  ],
};

const neutral = { boosts: {}, signatures: [] };
export const placement: RegionalPlacement = {
  cityPlan: plan,
  flavor: neutral,
  archetype: neutral,
  dressTown: (town) => dressCampus(town, plan.streets),
};

/** Look down the driveway from the gate, then ease back to normal tracking. */
export function approach(focus: { x: number; y: number }, x: number, y: number, zoom: number, w: number, h: number) {
  const t = Math.max(0, 1 - Math.hypot(x - 75, y - 108) / 30);
  focus.x += Math.min(w * 0.21, 218 * zoom) * t;
  focus.y -= Math.min(h * 0.16, 161 * zoom) * t;
}

export { dispatch } from './systems';
