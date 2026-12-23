import { campaignLevelById } from '../../game/campaign';
import { Rng } from '../../game/rng';
import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';

const road = (x: number, y: number) =>
  .55 + 4 * smooth((61 - y) / 61) + 2 * smooth((64 - x) / 57) * smooth((118 - y) / 32);
const ground = (x: number, y: number) => road(x, y)
  + (8 + Math.sin(y / 4) + Math.cos(x / 6)) * smooth((59 - x) / 29) * smooth((y - 35) / 24) * smooth((113 - y) / 28)
  + 5 * smooth((x - 133) / 27) * smooth((110 - y) / 72)
  + .35 * Math.sin(x / 5) * Math.cos(y / 6);

// North up. Stretch the Main Street blocks for a stock blade. Keep the turn
// onto Yturri at mile zero, then bend US 95 southwest across Jordan Creek.
export const JORDAN_VALLEY: CityPlan = {
  standardJob: {
    destinationId: 'gn-5734089', title: 'Turn Left at the Blinking Light',
    objective: 'My sign spoils the view? Drop Onion Reload, Scenic and Traffic. Leave the light blinking.',
  },
  id: 'jordan-valley', name: 'Jordan Valley', width: 164, depth: 156,
  land: [[[0,0],[164,0],[164,156],[0,156]]],
  water: [[[0,119],[21,116],[38,122],[55,126],[76,130],[95,128],[112,134],[131,132],[150,136],[164,134],
    [164,139],[151,142],[130,137],[111,139],[94,133],[76,135],[54,131],[36,127],[21,121],[0,125]]],
  ground: ['gravel', 'scrub', 'dirt', 'scrub'],
  streets: [
    { axis: 'y', at: 76, from: 0, to: 112, roadClass: 'arterial' },
    { axis: 'x', at: 32, from: 23, to: 123, roadClass: 'rural' },
    { axis: 'x', at: 64, from: 76, to: 142 },
    { axis: 'y', at: 123, from: 32, to: 112 },
    { axis: 'x', at: 112, from: 76, to: 164, roadClass: 'rural', offsets: [0,1,3] },
    { axis: 'y', at: 44, from: 146, to: 156, roadClass: 'arterial' },
  ],
  connectorClass: 'arterial',
  ramps: [[[76,112],[75,117],[72,121],[67,125],[58,131],[50,136],[46,140],[44,146]]],
  bluffs: [{ name: 'Pharmacy Hill', x: 41, y: 56, w: 11, d: 28, tiers: 2 }],
  parks: [
    { name: 'Big Loop Arena', x: 28, y: 11, w: 26, d: 17, cover: 'dirt' },
    { name: 'Main Street pullout', x: 55, y: 44, w: 15, d: 20, cover: 'gravel' },
    { name: 'Jordan Creek hay meadow', x: 5, y: 96, w: 43, d: 17, trees: 5 },
    { name: 'Creek bottom', x: 83, y: 119, w: 27, d: 8, trees: 7 },
    { name: 'Irrigated pasture', x: 76, y: 141, w: 48, d: 13, trees: 4 },
  ],
  landmarks: [
    { buildingId: 'jv-traffic', label: 'Traffic Management Center', x: 61, y: 100, clear: 4 },
    { buildingId: 'jv-rope', label: 'Rope Inspection Annex', x: 59, y: 20, clear: 3 },
    { buildingId: 'jv-stands', label: 'Big Loop Grandstand', x: 34, y: 7 },
    { buildingId: 'jv-onion', label: 'Onion Reload', x: 84, y: 44, clear: 3 },
    { buildingId: 'roadside-diner', label: 'Main Street Pizza', x: 101, y: 44 },
    { buildingId: 'jv-rec', label: 'Recreation Planning', x: 84, y: 74, clear: 2 },
    { buildingId: 'jv-fronton', label: 'Jordan Valley Ko Frontoia', x: 95, y: 72, view: 4 },
    { buildingId: 'jv-scenic', label: 'Scenic Corridor Office', x: 61, y: 78, clear: 3 },
    { buildingId: 'motel-room-block', label: 'Owyhee Motel', x: 85, y: 13 },
  ],
  frontages: [
    { x: 106, y: 6, w: 53, d: 102, limit: 5, types: ['ranch','cottage','porch-house','detached-garage'] },
  ],
  cores: [{ x: 91, y: 64, r: 18 }], block: { w: 36, d: 32 },
  shortBlocks: 'narrow', tightLots: true, fillCount: 4, timeLimit: 140, dollarTarget: 4200,
  spawn: { x: 76, y: 10, heading: Math.PI / 2 },
  fitTerrain(town) {
    gradeTown(town, ground, road);
    // No rooftop machinery on open-air terraces or the unfinished depot.
    for (const b of town.buildings) {
      if (['jv-fronton','jv-stands','jv-onion','jv-scenic','jv-rope'].includes(b.archetypeId)) b.rooftop = [];
      if (b.regionalSignature === 'Main Street Pizza') {
        for (const d of b.facadeDetails) if (d.kind === 'signboard') d.text = 'PIZZA';
      }
    }
    // Keep the arena floor clear of generic scrub and lot clutter.
    town.props = town.props.filter(p => !(p.x > 28 && p.x < 54 && p.y > 11 && p.y < 27));
    const budget = campaignLevelById('county').generation.dressingBudget;
    const place = (asset: string, x: number, y: number) => {
      if (town.props.length < budget) sidewalkProp(town, asset, x, y);
    };
    for (const x of [29, 33, 38, 42, 47, 52]) place('hay-bale-square', x, 27);
    for (const x of [9, 15, 21, 28, 35, 42]) place('hay-bale-round', x, 104);
    for (const [x,y] of [[61,108],[67,108],[82,56],[94,51],[58,25],[92,76],[57,81],[55,78]])
      place('traffic-barrel', x, y);
    const rng = new Rng(town.seed);
    for (let i = 0; i < 110 && town.props.length < budget; i++) {
      const x = rng.range(3,161), y = rng.range(3,115);
      if ((x > 56 && x < 119) || (x < 55 && y < 34) || (x > 40 && x < 52 && y > 54 && y < 86)) continue;
      place(i % 5 ? 'sagebrush' : 'basalt-rock', x, y);
    }
    dressSite('gn-5734089', town);
  },
};
