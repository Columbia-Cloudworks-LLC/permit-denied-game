import { gradeTown, smooth } from '../grading';
import type { CityPlan } from '../cityPlan';
import type { Town } from '../town';
import { islandWalls } from './islandWalls';
import { islandGround } from './islandGround';

type Profile = (x: number, y: number) => number;
const { abs, cos, sin, exp, hypot, max } = Math;
const hill = (u: number) => exp(-u * u);
const climb = (u: number, run: number, rise: number) => rise * smooth(u / run);

// All measurements in game units. Keep the breakable span and flood polygons
// on the water datum. The field bunds rise between locked wet cells.
const valley: Profile = (x, y) => (
  climb(x - 134, 41, 3.9) * smooth((y - 14) / 26) +
  climb(82 - x, 73, 1.7) * smooth((y - 14) / 32) * smooth((99 - y) / 25)
);
const hanalei: Profile = (x, y) => {
  const seam = y + sin(x * .26) * 3;
  const gullies = 1.8 * abs(sin(seam / 5)) + 2.4 * abs(sin(x * .36 + y * .12));
  const east = smooth((x - 175 - 2 * cos(y / 6)) / 23) * (21 - gullies + 2 * sin(y / 11));
  const west = smooth((20 - x) / 20) * smooth((y - 113) / 30) * (17 - gullies);
  const back = smooth((y - 163) / 16) * smooth((113 - x) / 33) * (12 - gullies);
  const bank = smooth((y - 127) / 2) * smooth((163 - y) / 2);
  const dikes = bank * (.48 * hill((y - 145) / 1.9) * smooth((99 - x) / 8) +
    .42 * [32, 52, 72, 92].reduce((sum, i) => sum + hill((x - i) / 1.5), 0));
  return valley(x,y) + smooth((y - 14) / 23) * max(east, west, back) + dikes;
};

const puna: Profile = (x, y) => 1.35 + climb(78 - y, 70, 6.1) + .45 * cos(x / 30);
const coast: Profile = (x, y) => {
  const flow = smooth((x - 151) / 12) * smooth((83 - y) / 6);
  const bank = 125 - y - max(0, x - 80) * .22;
  const rock = smooth((y - 90) / 12) * smooth((bank - 3) / 9);
  const lobe = x + 2.6 * cos(y / 6) + sin(y / 2);
  return smooth(bank / 9) * (puna(x,y) + flow * (1.3 + sin(lobe * .65) * .52 + cos(y * 1.3 + lobe * .4) * .3) +
    rock * (1.3 + 2.5 * hill((x - 99) / 16) + 1.7 * hill((x - 32) / 20) + .35 * cos(x)) +
    climb(17 - y, 15, 4) * (1 + .28 * sin(x / 4)));
};

// One low coastal saddle. The cane tramway, both tank flood basins and the
// quays remain level, with a shallow rise inland of the port.
const maui: Profile = (x, y) => climb(y - 33, 60, 2.65) *
  smooth((149 - y) / 39) * (1 - smooth((x - 81) / 31) * smooth((y - 70) / 32));
const harbour: Profile = (x, y) => maui(x,y) +
  smooth((x - 174) / 22) * hill((y - 104) / 14) * (3.8 + cos(y * .6)) +
  smooth((y - 126) / 9) * smooth((157 - y) / 11) * smooth((95 - x) / 50) * (.6 + .24 * sin(x / 4));

const kailua: Profile = (x, y) => .26 + climb(127 - x, 108, 5.8) +
  2.2 * hill((x - 74) / 27) * smooth((y - 84) / 48);
const windward: Profile = (x, y) => {
  if (x > 168) {
    // The north islet has twin shoulders. Leave both offshore and unbuilt.
    return max(6.2 * hill(hypot(x - 180, y - 99) / 5), 4.6 * hill(hypot(x - 183, y - 103) / 3.2),
      4.1 * hill(hypot(x - 182, y - 121) / 4));
  }
  const spur = sin(y * .13) + sin(y * .39 + x * .23);
  return kailua(x,y) + smooth((18 - x) / 16) * (13 + 2.5 * spur - 2.2 * abs(sin((x + y) * .35))) +
    5.8 * hill((x - 74 - spur) / 8) * smooth((y - 98) / 34);
};

const strip: Profile = (x, y) => climb(26 - y, 24, 1.15) + climb(x - 132, 32, 1.85) * smooth((y - 35) / 22);
const leahi: Profile = (x, y) => {
  const dx = (x - 186) / 15, dy = (y - 105) / 30;
  const radial = hypot(dx, dy);
  const fold = .06 * sin(y * .31 + x * .36) + .04 * cos(y * .16 - x * .43);
  const rim = hill((radial - .97 + fold) / .46);
  const saddle = hill((x - 192) / 6) * hill((y - 135) / 10);
  const peak = hill((x - 175) / 14) * hill((y - 124) / 17);
  const cone = 2.5 * smooth((2 - radial) / 1.3) +
    rim * (10 + 9.5 * peak - 7 * saddle + .75 * sin((x - y) * .88));
  return strip(x,y) + cone * smooth((x - 160) / 10);
};

const town: Profile = (_x, y) => climb(135 - y, 123, 8.4);
const punchbowl: Profile = (x, y) => town(x,y) + climb(9 - y, 9, 5.6) * (1 + .28 * sin(x / 8));
const capitol: Profile = (_x, y) => climb(48 - y, 43, 3.3);
const gardens: Profile = (x, y) => capitol(x,y) + climb(8 - y, 8, 4) * (1 + .28 * cos(x / 6)) +
  12 * hill((x - 37) / 21) * hill((y - 185) / 22) +
  8 * hill((x - 146) / 15) * hill((y - 185) / 19) +
  1.2 * hill((x - 82) / 28) * hill((y - 111) / 8) * smooth((y - 101) / 5);

function survey(id: string, shape: Profile, road: Profile): CityPlan['fitTerrain'] {
  return (site: Town) => {
    const relief = gradeTown(site, shape, road);
    relief.stone = id === 'waikiki' ? 'tuff' : id === 'kalapana' ? 'pahoehoe' : 'basalt';
    site.placeGround = islandGround(id);
    const facade = islandWalls(id);
    for (const building of site.buildings) building.placeWall = facade;
  };
}

export const islandSurveys = {
  hanalei: survey('hanalei', hanalei, valley),
  kalapana: survey('kalapana', coast, puna),
  kahului: survey('kahului', harbour, maui),
  kailua: survey('kailua', windward, kailua),
  waikiki: survey('waikiki', leahi, strip),
  honolulu: survey('honolulu', punchbowl, town),
  capitol: survey('capitol', gardens, capitol),
};
