import { checkpointPaint } from '../estateStreetscape';
import { islandSurveys } from './islandTerrain';
import type { CityPlan, CityPlanProp, PlanPoint } from '../cityPlan';

/**
 * Hawaiʻi authors all seven of its counties, one island place each, north at the top of every
 * plan. Each is played on its own campaign level, so the generator fills a valley with farmsteads
 * and a resort strip with mid-rises; the plan only draws the coast, the streets, the open ground
 * and the landmarks, and hangs one or two set pieces on things the dozer can break
 * (`CityPlanGimmick`, `sim/planGimmick.ts`).
 *
 * Each plan fits its own road profile and landform. Bluff cells still mark the no-drive
 * face of a pali, shelf or crater, while black sand and older lava remain traversable.
 */
const prop = (assetId: string, x: number, y: number, heading = 0): CityPlanProp => ({ assetId, x, y, heading });
const row = (assetId: string, points: readonly PlanPoint[]): CityPlanProp[] => points.map(([x, y]) => prop(assetId, x, y));

/**
 * County 1: Hanalei Valley, Kauaʻi. Hanalei Bay is the water along the north edge and the Hanalei
 * River runs up the valley at x = 120 to 132. Kūhiō Highway (y = 60) is the only way over it, on
 * the one-lane truss bridge: break a pier and the valley is cut in two. Flooded loʻi (taro
 * patches) lie in the valley floor south of Loʻi Lane (y = 120); their dike gates stand on the
 * lane side, and a broken gate turns the lane to mud. Pali close the valley west, south and east.
 */
const HANALEI_RIVER = { west: 120, east: 132 } as const;
const loi = (x: number, y: number): PlanPoint[] => [[x, y], [x + 16, y], [x + 16, y + 14], [x, y + 14]];

const HANALEI: CityPlan = {
  id: 'hanalei',
  fitTerrain: islandSurveys.hanalei,
  name: 'Hanalei Valley',
  width: 200,
  depth: 180,
  land: [[
    [0, 6], [12, 10], [41, 14], [62, 15], [89, 13], [112, 8], [136, 10],
    [171, 6], [200, 2], [200, 180], [0, 180],
  ]],
  water: [
    // The Hanalei River, from the head of the valley to the bay
    [
      [115, 6], [132, 6], [134, 27], [131, 44], [132, 57], [132, 64], [131, 86],
      [136, 117], [133, 151], [139, 180], [125, 180], [121, 150], [124, 116],
      [119, 86], [120, 64], [120, 57], [117, 40], [120, 23],
    ],
    // Loʻi terraces, two rows of three
    loi(34, 128), loi(54, 128), loi(74, 128), loi(34, 148), loi(54, 148), loi(74, 148),
  ],
  streets: [
    // Kūhiō Highway, over the river on the Hanalei Bridge
    { axis: 'x', at: 60, from: 0, to: 200, roadClass: 'rural' },
    // Weke Road, behind the beach
    { axis: 'x', at: 30, from: 10, to: 110 },
    // Aku Road and Malolo Road
    { axis: 'y', at: 40, from: 30, to: 60 },
    { axis: 'y', at: 80, from: 30, to: 60 },
    // Ohiki Road, up the west bank through the taro
    { axis: 'y', at: 100, from: 60, to: 172, roadClass: 'rural' },
    // Loʻi Lane, along the head of the terraces
    { axis: 'x', at: 120, from: 20, to: 100 },
    { axis: 'y', at: 20, from: 60, to: 120 },
    // Hanalei Plantation Road, on the east bank
    { axis: 'y', at: 160, from: 22, to: 172 },
  ],
  bridges: [
    { name: 'Hanalei Bridge', axis: 'x', at: 60, from: HANALEI_RIVER.west, to: HANALEI_RIVER.east, piers: [124, 128] },
  ],
  bluffs: [
    { name: 'Nāmolokama pali', x: 24, y: 170, w: 70, d: 9 },
    { name: 'Waiʻoli pali', x: 2, y: 128, w: 13, d: 42, tiers: 3 },
    { name: 'Hīhīmanu pali', x: 186, y: 64, w: 13, d: 104, tiers: 3 },
  ],
  // Jungle on the valley walls: round the foot of each pali and up both banks at the head of the valley.
  woods: [
    { name: 'Waiʻoli valley wall', x: 0, y: 124, w: 16, d: 56 },
    { name: 'Nāmolokama foot', x: 16, y: 164, w: 80, d: 16 },
    { name: 'Hanalei riverbank', x: 104, y: 130, w: 15, d: 50 },
    { name: 'Head of the valley', x: 134, y: 130, w: 20, d: 50 },
    { name: 'Hīhīmanu slopes', x: 172, y: 66, w: 28, d: 114 },
    { name: 'Princeville bluff', x: 168, y: 20, w: 32, d: 34 },
  ],
  // The valley floor is farmed: pineapple and fruit between the village and the loʻi, dryland kalo on the river bank.
  farms: [
    { name: 'Waiʻoli pineapple field', x: 48, y: 84, w: 46, d: 13, crop: 'pineapple' },
    { name: 'Waiʻoli banana patch', x: 48, y: 100, w: 22, d: 12, orchard: 'banana-plant' },
    { name: 'Waiʻoli coffee rows', x: 79, y: 100, w: 15, d: 12, orchard: 'coffee-shrub' },
    { name: 'Riverbank kalo', x: 104, y: 92, w: 13, d: 24, crop: 'taro' },
    { name: 'Plantation Road mangoes', x: 137, y: 31, w: 18, d: 13, orchard: 'mango-tree' },
  ],
  parks: [
    { name: 'Hanalei Beach', x: 10, y: 15, w: 100, d: 11, trees: 7, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Black Pot Beach', x: 134, y: 15, w: 22, d: 12, trees: 3, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Waiʻoli Green', x: 59, y: 65, w: 18, d: 14, trees: 4, tree: 'banyan' },
    { name: 'Riverbank Palm Grove', x: 104, y: 65, w: 14, d: 24, trees: 10, tree: 'coconut-palm' },
  ],
  landmarks: [
    { buildingId: 'valley-rice-mill', label: 'Haraguchi Rice Mill', x: 137, y: 66 },
    { buildingId: 'mission-hall', label: 'Waiʻoli Mission Hall', x: 45, y: 66 },
  ],
  props: [
    prop('outrigger-canoe', 22, 20), prop('outrigger-canoe', 70, 21), prop('surfboard-rack', 48, 23), prop('surfboard-rack', 96, 22),
    prop('fruit-stand', 152, 55), prop('shave-ice-stand', 88, 34.5),
  ],
  gimmicks: [
    { name: 'West loʻi dikes', triggers: row('loi-dike-gate', [[42, 126.4], [62, 126.4]]), flood: { fluid: 'mud', x: 20, y: 114, w: 48, d: 13 } },
    { name: 'East loʻi dike', triggers: row('loi-dike-gate', [[82, 126.4]]), flood: { fluid: 'mud', x: 68, y: 114, w: 36, d: 13 } },
  ],
  cores: [{ x: 70, y: 48, r: 40 }],
  fillCount: 11,
  dollarTarget: 4200,
  timeLimit: 95,
  block: { w: 56, d: 50 },
};

/**
 * County 2: Kalapana and the Puna coast, Hawaiʻi Island. The sea is along the south. The coast
 * road (y = 84) runs the length of the map between the village and the cliffs; the 1990 flow
 * buried the east end of the village and lies there still as pāhoehoe. Crusts over old fissures
 * and standing crags line the road: break one and it vents steam and embers and drops basalt
 * onto the pavement.
 */
const COAST_ROAD = 84;

const KALAPANA: CityPlan = {
  id: 'kalapana',
  fitTerrain: islandSurveys.kalapana,
  name: 'Kalapana',
  width: 200,
  depth: 150,
  land: [[[0, 0], [200, 0], [200, 99], [188, 101], [181, 107], [166, 108], [151, 118],
    [141, 119], [129, 112], [119, 113], [108, 120], [92, 119], [77, 115],
    [65, 122], [37, 121], [28, 126], [0, 128]]],
  streets: [
    // The Kalapana–Kapoho coast road
    { axis: 'x', at: COAST_ROAD, from: 0, to: 200, roadClass: 'rural', offsets: [-.8, .16] },
    // The Pāhoa–Kalapana road, down to the coast
    { axis: 'y', at: 80, from: 0, to: COAST_ROAD, roadClass: 'rural' },
    { axis: 'x', at: 44, from: 20, to: 150 },
    { axis: 'x', at: 14, from: 40, to: 150 },
    { axis: 'y', at: 40, from: 14, to: COAST_ROAD },
    { axis: 'y', at: 120, from: 14, to: COAST_ROAD },
    { axis: 'y', at: 150, from: 14, to: COAST_ROAD },
  ],
  bluffs: [
    { name: 'Kupapaʻu sea cliff', x: 14, y: 102, w: 30, d: 11 },
    { name: 'Hākuma sea cliff', x: 84, y: 98, w: 28, d: 11 },
  ],
  // Puna rainforest, mauka of the village and down its west side.
  woods: [
    { name: 'Puna forest', x: 0, y: 0, w: 152, d: 9 },
    { name: 'Kupapaʻu forest', x: 0, y: 9, w: 20, d: 69 },
  ],
  // Puna smallholdings mauka of the village: papaya, cane and macadamia.
  farms: [
    { name: 'Kalapana papaya orchard', x: 23, y: 17, w: 12, d: 24, orchard: 'papaya-tree' },
    { name: 'Kalapana cane field', x: 43, y: 17, w: 17, d: 24, crop: 'sugarcane' },
    { name: 'Kaimū macadamia orchard', x: 126, y: 19, w: 17, d: 20, orchard: 'macadamia-tree' },
  ],
  parks: [
    { name: 'Kīpuka', x: 165, y: 52, w: 6, d: 8, trees: 3, tree: 'coconut-palm', cover: 'scrub' },
    { name: 'Kīpuka shoulder', x: 164, y: 54, w: 9, d: 3, cover: 'scrub' },
    { name: 'Pāhoehoe flow of 1990', x: 161, y: 0, w: 39, d: 78, cover: 'talus' },
    { name: 'North lobe', x: 156, y: 6, w: 5, d: 18, cover: 'talus' },
    { name: 'Road cut', x: 154, y: 34, w: 7, d: 14, cover: 'talus' },
    { name: 'South lobe', x: 157, y: 62, w: 4, d: 13, cover: 'talus' },
    { name: 'Hākuma shelf', x: 78, y: 109, w: 41, d: 5, cover: 'talus' },
    { name: 'Kupapaʻu shelf', x: 10, y: 113, w: 41, d: 6, cover: 'talus' },
    { name: 'Kaimū Black Sand Beach', x: 124, y: 92, w: 40, d: 13, trees: 9, tree: 'coconut-palm', cover: 'talus' },
  ],
  landmarks: [
    { buildingId: 'painted-church', label: 'Star of the Sea Painted Church', x: 86, y: 50 },
  ],
  props: [
    prop('fruit-stand', 70, 79), prop('shave-ice-stand', 112, 79), prop('tiki-torch', 128, 90), prop('tiki-torch', 160, 90),
    ...row('naupaka', [[157, 31], [159, 33], [163, 66], [169, 67], [172, 70], [179, 57]]),
    ...row('basalt-boulder', [[162, 20], [180, 40], [170, 62], [190, 12]]),
  ],
  gimmicks: [
    { name: 'Kupapaʻu crag', triggers: row('basalt-crag', [[30, 89.4]]), boulders: [[27, 84], [33, 84.4]] },
    { name: 'Coast road fissure', triggers: row('lava-crust', [[60, 90]]), steam: true, fires: [[60, 87.4]], boulders: [[56, 84], [62, 84.5], [66, 83.5]] },
    { name: 'Hākuma bluff', triggers: row('basalt-crag', [[100, 78.6]]), boulders: [[98, 84], [103, 83.6], [107, 84.4]] },
    { name: 'Flow-front fissure', triggers: row('lava-crust', [[172, 79.6]]), steam: true, fires: [[172, 81.6]], boulders: [[168, 84], [175, 84.2]] },
  ],
  cores: [{ x: 80, y: 50, r: 36 }],
  fillCount: 15,
  dollarTarget: 3800,
  timeLimit: 85,
  block: { w: 46, d: 42 },
};

/**
 * County 3: Kahului Harbor and the Puʻunēnē mill, Maui. The harbour is the water along the north
 * with two piers standing into it, their cranes on the pier heads and the fuel farm on the shore
 * between them. Puʻunēnē Avenue (x = 100) runs south from the harbour road to the mill: the mill
 * house, its stack beside it, the molasses tanks in the yard and the cane railroad along the
 * south. The stack topples across whatever stands next to it; a broken molasses tank slicks the
 * yard and the street beside it; the fuel tanks simply go up.
 */
const KAHULUI: CityPlan = {
  id: 'kahului',
  fitTerrain: islandSurveys.kahului,
  name: 'Kahului Harbor & Puʻunēnē Mill',
  width: 200,
  depth: 170,
  land: [[[0, 30], [60, 30], [60, 12], [76, 12], [76, 30], [122, 30], [122, 8], [140, 8], [140, 30], [174, 30], [174, 18], [192, 18], [192, 30], [200, 30], [200, 170], [0, 170]]],
  streets: [
    // Kaʻahumanu Avenue, along the harbour
    { axis: 'x', at: 44, from: 0, to: 200, roadClass: 'arterial' },
    // Puʻunēnē Avenue, to the mill
    { axis: 'y', at: 100, from: 44, to: 170, roadClass: 'commercial' },
    { axis: 'x', at: 84, from: 0, to: 200 },
    { axis: 'x', at: 124, from: 0, to: 200 },
    { axis: 'y', at: 40, from: 44, to: 170 },
    // Hāna Highway
    { axis: 'y', at: 166, from: 44, to: 170, roadClass: 'rural' },
    // Cargo apron and the parallel inland distribution road.
    { axis: 'x', at: 64, from: 40, to: 166, roadClass: 'service' },
    { axis: 'y', at: 183, from: 23, to: 44, roadClass: 'service' },
    // Pier 1 and Pier 2 roads
    { axis: 'y', at: 68, from: 16, to: 44, roadClass: 'service' },
    { axis: 'y', at: 131, from: 12, to: 44, roadClass: 'service' },
  ],
  rails: [
    {
      name: 'Kahului Railroad cane spur', axis: 'x', at: 161, from: 0, to: 200,
      consists: [
        { at: 48, cars: ['boxcar', 'tank-car', 'tank-car'] },
        { at: 108, cars: ['tank-car', 'boxcar', 'boxcar', 'freight-locomotive'] },
      ],
    },
  ],
  // A thicket on the Hāna side, between the cross streets.
  woods: [
    { name: 'Kanahā thicket', x: 174, y: 90, w: 26, d: 29 },
  ],
  // Cane for the mill, on both sides of the camp west of Puʻunēnē Avenue.
  farms: [
    { name: 'Puʻunēnē cane, makai field', x: 3, y: 128, w: 33, d: 30, crop: 'sugarcane' },
    { name: 'Puʻunēnē cane, mill field', x: 60, y: 128, w: 34, d: 28, crop: 'sugarcane' },
  ],
  parks: [
    { name: 'Breakbulk apron', x: 100, y: 31, w: 19, d: 8, cover: 'gravel' },
    { name: 'Hoaloha Park', x: 146, y: 32, w: 30, d: 7, trees: 5, tree: 'coconut-palm' },
    { name: 'Mill yard', x: 136, y: 139, w: 26, d: 17, cover: 'gravel' },
  ],
  landmarks: [
    { buildingId: 'sugar-mill', label: 'Puʻunēnē Sugar Mill', x: 105, y: 130 },
    { buildingId: 'mill-smokestack', label: 'Puʻunēnē Mill Smokestack', x: 130, y: 132, clear: 1 },
  ],
  props: [
    ...row('mooring-bollard', [[175.5, 19.5], [190.5, 19.5]]),
    ...row('loading-dock-bumpers', [[106,143.5], [110,143.5], [120,143.5], [124,143.5]]),
    // The fuel farm
    ...row('harbor-fuel-tank', [[84, 36], [89, 36], [94, 36]]),
    // Pier cranes
    prop('pier-crane', 63.5, 20), prop('pier-crane', 72.5, 26), prop('pier-crane', 125.5, 14), prop('pier-crane', 136.5, 24),
    ...row('mooring-bollard', [[61, 14], [75, 14], [123.5, 10], [138.5, 10]]),
  ],
  gimmicks: [
    { name: 'North molasses tank', triggers: row('molasses-tank', [[142, 144]]), flood: { fluid: 'molasses', x: 128, y: 119, w: 36, d: 24 } },
    { name: 'South molasses tanks', triggers: row('molasses-tank', [[148, 151], [156, 151]]), flood: { fluid: 'molasses', x: 134, y: 143, w: 30, d: 16 } },
  ],
  cores: [{ x: 100, y: 84, r: 40 }],
  frontages: [
    { x: 42, y: 45, w: 120, d: 31, limit: 6, types: ['warehouse','steel-warehouse','contractor-workshop'] },
  ],
  fillCount: 28,
  dollarTarget: 5200,
  timeLimit: 115,
  block: { w: 42, d: 38 },
};

/**
 * County 4: Kailua and Lanikai, Oʻahu. The sea is along the east with the two Mokulua islets
 * offshore. Kalāheo Avenue (x = 130) runs behind the beach; everything east of it is deep sand,
 * which drags on tracks and tyres off the pavement. Three open pavilions stand on the sand, each
 * ringed with tiki torches: bring one down and burning torches scatter round it.
 */
const KALAHEO = 130;
const PAVILION_AT = [41.5, 89, 124] as const;
const torchRing = (y: number): PlanPoint[] => [[136.6, y - 1], [147.4, y - 1], [136.6, y + 7], [147.4, y + 7]];

const KAILUA: CityPlan = {
  id: 'kailua',
  fitTerrain: islandSurveys.kailua,
  name: 'Kailua & Lanikai',
  width: 190,
  depth: 160,
  land: [
    [[0, 0], [150, 0], [156, 40], [152, 90], [160, 130], [166, 160], [0, 160]],
    // Nā Mokulua
    [[172, 94], [182, 92], [187, 103], [177, 108]],
    [[176, 116], [185, 115], [187, 124], [178, 127]],
  ],
  streets: [
    // Kalāheo Avenue, behind the beach
    { axis: 'y', at: KALAHEO, from: 0, to: 160 },
    // Kailua Road
    { axis: 'x', at: 80, from: 0, to: KALAHEO, roadClass: 'commercial' },
    { axis: 'x', at: 20, from: 0, to: KALAHEO },
    { axis: 'x', at: 50, from: 0, to: KALAHEO },
    { axis: 'x', at: 110, from: 0, to: KALAHEO },
    { axis: 'x', at: 140, from: 0, to: KALAHEO },
    { axis: 'y', at: 20, from: 0, to: 160 },
    { axis: 'y', at: 56, from: 0, to: 160 },
    { axis: 'y', at: 92, from: 0, to: 160 },
    // The inland leg of the Kaʻelepulu / ʻAʻalapapa–Mokulua loop.
    { axis: 'y', at: 114, from: 80, to: 140 },
    { axis: 'x', at: 123, from: 114, to: 130 },
    { axis: 'x', at: 34, from: 92, to: 130 },
  ],
  // The foot of the Koʻolau, behind the town.
  woods: [
    { name: 'Koʻolau foothills', x: 0, y: 0, w: 16, d: 160 },
  ],
  parks: [
    { name: 'Koʻolau trail reserve', x: 10, y: 1, w: 2, d: 158, cover: 'scrub' },
    { name: 'Kailua Beach', x: 134, y: 3, w: 16, d: 36, trees: 6, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Kalama Beach', x: 134, y: 50, w: 17, d: 37, trees: 6, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Lanikai Beach', x: 134, y: 97, w: 17, d: 25, trees: 5, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Mokulua Sands', x: 134, y: 132, w: 24, d: 26, trees: 5, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Kailua District Park', x: 60.5, y: 84.5, w: 14, d: 12, trees: 6, tree: 'banyan' },
  ],
  landmarks: [
    { buildingId: 'district-police-station', label: 'Kailua District Police Station', x: 97, y: 86 },
    { buildingId: 'beach-pavilion', label: 'Kailua Beach Pavilion', x: 138, y: PAVILION_AT[0] },
    { buildingId: 'beach-pavilion', label: 'Kalama Beach Pavilion', x: 138, y: PAVILION_AT[1] },
    { buildingId: 'beach-pavilion', label: 'Lanikai Beach Pavilion', x: 138, y: PAVILION_AT[2] },
  ],
  props: [
    ...row('stone-wall', [[98, 98.5], [100.4, 98.5], [106.4, 98.5], [108.8, 98.5]]),
    ...row('hedge', [[97.6, 99.4], [99.3, 99.4], [107.5, 99.4], [109.2, 99.4]]),
    ...PAVILION_AT.flatMap(y => row('tiki-torch', torchRing(y))),
    prop('surfboard-rack', 140, 12), prop('surfboard-rack', 141, 64), prop('surfboard-rack', 141, 108), prop('outrigger-canoe', 145, 24),
    prop('outrigger-canoe', 146, 76), prop('outrigger-canoe', 150, 146), prop('shave-ice-stand', 125.6, 75), prop('fruit-stand', 125.6, 104),
  ],
  gimmicks: PAVILION_AT.map((y, index) => ({
    name: `Pavilion torches ${index + 1}`, landmark: index + 1,
    fires: [[135.4, y + 3], [149, y + 3], [142, y - 2.2], [142, y + 8.2], [137, y + 8.6], [147, y - 2.6]] as PlanPoint[],
  })),
  cores: [{ x: 92, y: 80, r: 44 }],
  fillCount: 39,
  dollarTarget: 5200,
  timeLimit: 135,
  block: { w: 36, d: 30 },
};

/**
 * County 5: Waikīkī and Diamond Head, Oʻahu. The sea is along the south-west with the beach in
 * front of the resort row on Kalākaua Avenue (y = 96). The Ala Wai Canal (y = 28 to 36) cuts the
 * strip off from the town north of it; its south wall stands along the bank, and a breach washes
 * the canal across Ala Wai Boulevard. The pool deck beside the Pink Palace does the same to
 * Kalākaua. Diamond Head is the ring of tuff at the east end: the fire-control station stands at
 * the foot of its west rim, and bringing it down sends scree across Monsarrat Avenue.
 */
const ALA_WAI = { north: 28, south: 36 } as const;
const KALAKAUA = 96;

const WAIKIKI: CityPlan = {
  id: 'waikiki',
  fitTerrain: islandSurveys.waikiki,
  name: 'Waikīkī & Diamond Head',
  width: 210,
  depth: 170,
  land: [[[0, 0], [210, 0], [210, 162], [150, 162], [120, 128], [0, 120]]],
  water: [
    [[0, ALA_WAI.north], [150, ALA_WAI.north], [150, ALA_WAI.south], [0, ALA_WAI.south]],
  ],
  streets: [
    // Kapiʻolani Boulevard, north of the canal
    { axis: 'x', at: 14, from: 0, to: 210 },
    // Ala Wai Boulevard
    { axis: 'x', at: 44, from: 0, to: 156 },
    // Kūhiō Avenue
    { axis: 'x', at: 70, from: 0, to: 156, roadClass: 'commercial' },
    // Kalākaua Avenue
    { axis: 'x', at: KALAKAUA, from: 0, to: 156, roadClass: 'commercial' },
    { axis: 'y', at: 20, from: 44, to: KALAKAUA },
    // McCully Street, over the canal
    { axis: 'y', at: 56, from: 0, to: KALAKAUA },
    { axis: 'y', at: 92, from: 44, to: KALAKAUA },
    // Kapahulu Avenue, over the canal
    { axis: 'y', at: 128, from: 0, to: KALAKAUA, roadClass: 'arterial' },
    // Lewers / Beach Walk connection between the hotel and shopping streets.
    { axis: 'y', at: 38, from: 70, to: 96 },
    { axis: 'y', at: 110, from: 44, to: 70 },
    // Monsarrat Avenue, round the foot of the crater
    { axis: 'y', at: 156, from: 14, to: 152, roadClass: 'rural' },
  ],
  bluffs: [
    { name: 'Diamond Head west rim', x: 167, y: 70, w: 9, d: 70, tiers: 3 },
    { name: 'Diamond Head north rim', x: 176, y: 70, w: 30, d: 9, tiers: 3 },
    { name: 'Lēʻahi summit rim', x: 197, y: 79, w: 9, d: 61, tiers: 3 },
    { name: 'Diamond Head south rim', x: 176, y: 131, w: 12, d: 9, tiers: 3 },
  ],
  // The lower slopes of Diamond Head, outside the rim.
  woods: [
    { name: 'Diamond Head north slope', x: 166, y: 40, w: 44, d: 30 },
    { name: 'Diamond Head east slope', x: 206, y: 70, w: 4, d: 70 },
    { name: 'Diamond Head south slope', x: 164, y: 140, w: 46, d: 22 },
  ],
  parks: [
    { name: 'Hotel pool terrace', x: 82.4, y: 101, w: 8, d: 9, cover: 'sand' },
    { name: 'Waikīkī Beach', x: 4, y: 115, w: 112, d: 7, trees: 8, tree: 'coconut-palm', cover: 'sand' },
    { name: 'Kapiʻolani Park', x: 132, y: 100.5, w: 18, d: 27, trees: 9, tree: 'banyan' },
    { name: 'Fort DeRussy', x: 2.5, y: 74.5, w: 13, d: 17, trees: 6, tree: 'coconut-palm' },
    { name: 'Diamond Head Crater', x: 177, y: 80, w: 19, d: 50, cover: 'scrub' },
  ],
  landmarks: [
    { buildingId: 'pink-palace-hotel', label: 'The Pink Palace', x: 62, y: 101.5, clear: 1 },
    { buildingId: 'crater-rim-bunker', label: 'Diamond Head Fire Control Station', x: 160.6, y: 100 },
  ],
  props: [
    prop('surfboard-rack', 30, 117), prop('surfboard-rack', 58, 117.6), prop('surfboard-rack', 100, 119), prop('outrigger-canoe', 44, 118),
    prop('outrigger-canoe', 88, 119), prop('shave-ice-stand', 124, 100.6), ...row('tiki-torch', [[60, 115], [84, 115], [86, 100], [60, 100]]),
  ],
  gimmicks: [
    { name: 'Ala Wai canal wall', triggers: row('canal-wall', [[70, 37.2], [80, 37.2], [104, 37.2], [114, 37.2]]), flood: { fluid: 'water', x: 60, y: ALA_WAI.south, w: 64, d: 14 } },
    { name: 'Pink Palace pool deck', triggers: row('pool-coping', [[88, 101], [88, 104.4]]), flood: { fluid: 'water', x: 78, y: 89, w: 26, d: 14 } },
    { name: 'Crater-rim scree', landmark: 1, boulders: [[156, 96], [157, 103], [155.4, 109], [151, 99], [150.4, 106]] },
  ],
  cores: [{ x: 74, y: 76, r: 40 }],
  frontages: [
    { x: 15, y: 73, w: 107, d: 22, limit: 5, types: ['terrace-apartments','avenue-apartments','stepped-apartments'] },
  ],
  fillCount: 40,
  dollarTarget: 12500,
  timeLimit: 190,
  block: { w: 36, d: 26 },
};

/**
 * County 6: downtown Honolulu and the harbour, Oʻahu. The harbour is along the south with three
 * piers into it and a drydock cut into the east shore. Aloha Tower stands on the middle pier at
 * the foot of Bishop Street's towers; Chinatown is the low west end. The freeway crosses the north
 * of the map on a viaduct. A barge lies in the slip east of the tower pier, held by the bollards
 * on the pier and the crane across the slip: break one and it drives up the slip into the seawall.
 */
const NIMITZ = 142;
const SHORE = 150;

const HONOLULU: CityPlan = {
  id: 'honolulu',
  fitTerrain: islandSurveys.honolulu,
  name: 'Honolulu',
  width: 190,
  depth: 200,
  land: [[
    [0, 0], [190, 0], [190, SHORE], [152, SHORE], [152, 178], [134, 178], [134, SHORE], [106, SHORE], [106, 182], [84, 182], [84, SHORE],
    [42, SHORE], [42, 172], [24, 172], [24, SHORE], [0, SHORE],
  ]],
  water: [
    // The drydock
    [[162, 146], [184, 146], [184, SHORE], [162, SHORE]],
  ],
  streets: [
    // Beretania, Hotel, King and Queen Streets
    { axis: 'x', at: 30, from: 0, to: 190 },
    { axis: 'x', at: 58, from: 0, to: 190, roadClass: 'commercial' },
    { axis: 'x', at: 86, from: 0, to: 190, roadClass: 'commercial' },
    { axis: 'x', at: 114, from: 0, to: 190 },
    // Nimitz Highway, along the waterfront
    { axis: 'x', at: NIMITZ, from: 0, to: 190, roadClass: 'arterial' },
    // River, Maunakea and Nuʻuanu Streets
    { axis: 'y', at: 14, from: 0, to: NIMITZ },
    { axis: 'y', at: 48, from: 0, to: NIMITZ },
    { axis: 'y', at: 82, from: 0, to: NIMITZ },
    // Bishop Street
    { axis: 'y', at: 116, from: 0, to: NIMITZ, roadClass: 'commercial' },
    // Alakea and Richards Streets
    { axis: 'y', at: 148, from: 0, to: NIMITZ },
    { axis: 'y', at: 178, from: 0, to: NIMITZ },
    // Produce loading lane and two working wharf spurs.
    { axis: 'x', at: 100, from: 14, to: 82, roadClass: 'service' },
    { axis: 'y', at: 36, from: NIMITZ, to: 166, roadClass: 'service' },
    { axis: 'y', at: 140, from: NIMITZ, to: 173, roadClass: 'service' },
    // Aloha Tower Drive, out along the pier
    { axis: 'y', at: 89, from: NIMITZ, to: 176, roadClass: 'service' },
  ],
  monorails: [
    { name: 'H-1 viaduct', axis: 'x', at: 10, pylons: [20, 31, 42, 54, 65, 76, 88, 99, 110, 122, 132, 142, 154, 163, 172] },
  ],
  ferries: [{ name: 'Harbor barge', axis: 'y', x: 120, y: 167 }],
  // Mauka of the freeway, the slopes run up to Punchbowl.
  woods: [
    { name: 'Punchbowl slopes', x: 0, y: 0, w: 190, d: 6 },
  ],
  parks: [
    { name: 'Chinatown Gateway Park', x: 18.5, y: 62.5, w: 12, d: 10, trees: 5, tree: 'banyan' },
    { name: 'Tamarind Park', x: 120.5, y: 90.5, w: 12, d: 10, trees: 5, tree: 'banyan' },
    { name: 'Irwin Park', x: 154, y: 118.5, w: 20, d: 12, trees: 7, tree: 'coconut-palm' },
  ],
  landmarks: [
    { buildingId: 'aloha-tower', label: 'Aloha Tower', x: 95, y: 158, clear: 2 },
  ],
  props: [
    // Pier cranes and the seawall at the head of the slip
    prop('pier-crane', 31, 160), prop('pier-crane', 145, 158), prop('pier-crane', 145, 170),
    ...row('canal-wall', [[110, 148.8], [115, 148.8], [120, 148.8], [125, 148.8], [130, 148.8]]),
    ...row('mooring-bollard', [[26, 170], [40, 170], [150, 176], [86, 180]]),
  ],
  gimmicks: [
    {
      name: 'Barge moorings', triggers: [...row('mooring-bollard', [[104.6, 160], [104.6, 174]]), prop('pier-crane', 136.4, 166)],
      castOff: { ferry: 0, dx: 0, dy: -1 },
    },
  ],
  cores: [{ x: 116, y: 80, r: 36 }, { x: 48, y: 72, r: 12 }],
  frontages: [
    { x: 5, y: 43, w: 71, d: 64, limit: 8, types: ['corner-shop','storefront','brick-brewpub','bakery-walkup'] },
    { x: 83, y: 39, w: 88, d: 71, limit: 6, types: ['needle-office','residence-tower','mid-rise-office-slab'] },
  ],
  shortBlocks: true,
  fillCount: 54,
  dollarTarget: 15000,
  timeLimit: 155,
  block: { w: 34, d: 28 },
};

/**
 * County 7: Washington Place and ʻIolani Palace, the capitol district of Honolulu. Beretania
 * Street (y = 50) runs between the Governor's house on its north side and the State Capitol on its
 * south; the palace stands in its grounds beyond the Capitol mall, facing King Street (y = 130).
 * The Capitol's reflecting pools lie either side of it: break the coping and the pool floods the
 * mall, which slows everything the county sends across it. Washington Place carries its roof on
 * the lanai columns round it, so the columns are the way to bring the roof down.
 */
// A fictional lagoon community and a single causeway lead into the historic core.
const lagoon = { gate: { x: 83, y: 209 }, villages: [{ name: 'Orchid Lagoon', x: 83, north: 242, south: 318 }] };
const CAPITOL_DISTRICT: CityPlan = {
  id: 'honolulu-capitol',
  estateApproach: lagoon,
  fitTerrain(town) {
    islandSurveys.capitol!(town);
    checkpointPaint(town, lagoon);
  },
  name: 'Washington Place & ʻIolani Palace',
  width: 170,
  depth: 390,
  spawn: { x: 83, y: 342, heading: -Math.PI / 2 },
  commandPost: [91, 216],
  land: [
    [[0,0],[170,0],[170,151],[147,161],[111,150],[91,150],[75,151],[45,149],[18,159],[0,151]],
    // The ridge curls around a sheltered inlet, then narrows at the guard post.
    [[71,139],[102,139],[109,157],[104,169],[91,182],[88,195],[78,195],[75,179],[82,161],[82,154]],
    [[78,190],[88,190],[96,196],[112,197],[116,221],[104,230],[91,230],[91,247],
      [76,247],[75,230],[63,228],[62,218],[64,199],[74,196]],
    [[15,233],[33,218],[55,220],[79,235],[94,239],[119,220],[137,219],
      [149,233],[150,256],[160,269],[162,296],[147,314],[149,332],[122,344],[97,332],
      [91,352],[91,390],[74,390],[74,349],[57,344],[33,344],[14,327],[19,301],[5,278],[15,254]],
    [[9,175],[26,158],[46,162],[68,186],[56,211],[28,214],[12,196]],
    [[123,176],[145,160],[169,176],[160,202],[139,211],[124,194]],
  ],
  water: [
    // Two brackish ponds inside the shore roads and two inlets behind the arrival beach.
    [[102,256],[113,254],[117,262],[123,274],[124,284],[120,293],[116,303],
      [108,301],[106,291],[108,284],[112,280],[109,271],[101,267]],
    [[55,260],[62,255],[67,262],[67,270],[62,276],[62,286],[68,296],[64,305],
      [55,304],[50,299],[53,290],[52,281],[49,273]],
    [[128,326],[142,321],[157,290],[170,270],[170,344],[138,360],[115,350],
      [108,334]],
    [[41,326],[49,333],[67,336],[73,351],[18,351],[12,324],[21,302],[26,294],
      [31,299],[32,316]],
    // The Capitol's reflecting pools
    [[60, 58], [71, 58], [71, 76], [60, 76]],
    [[95, 58], [106, 58], [106, 76], [95, 76]],
  ],
  streets: [
    // Vineyard Boulevard
    { axis: 'x', at: 10, from: 0, to: 170 },
    // Beretania Street
    { axis: 'x', at: 50, from: 0, to: 170, roadClass: 'arterial' },
    // King Street
    { axis: 'x', at: 130, from: 0, to: 170 },
    { axis: 'y', at: 83, from: 130, to: 192, roadClass: 'rural', offsets: [14, 2] },
    // The crossing hugs Orchid Lagoon. Keep the two causeway ends on axis.
    { axis: 'y', at: 83, from: 192, to: 242, roadClass: 'rural' },
    { axis: 'y', at: 83, from: 242, to: 318, roadClass: 'rural', offsets: [6, 1, -4] },
    { axis: 'y', at: 83, from: 318, to: 390, roadClass: 'rural' },
    { axis: 'x', at: 242, from: 42, to: 83, offsets: [-3] },
    { axis: 'x', at: 242, from: 83, to: 124, offsets: [3] },
    { axis: 'x', at: 318, from: 42, to: 83, offsets: [3] },
    { axis: 'x', at: 318, from: 83, to: 124, offsets: [-3] },
    { axis: 'y', at: 42, from: 242, to: 318, offsets: [-8] },
    { axis: 'y', at: 124, from: 242, to: 318, offsets: [9] },
    // Richards and Punchbowl Streets
    { axis: 'y', at: 20, from: 0, to: 150 },
    { axis: 'y', at: 150, from: 0, to: 150 },
  ],
  // Volcanic islets off the causeway and Punchbowl above Vineyard Boulevard.
  woods: [
    { name: 'West lagoon', x: 17, y: 177, w: 40, d: 19 },
    { name: 'West ridge', x: 28, y: 166, w: 19, d: 41 },
    { name: 'East lagoon', x: 130, y: 177, w: 31, d: 16 },
    { name: 'East ridge', x: 138, y: 169, w: 14, d: 32 },
    { name: 'Punchbowl slopes', x: 24, y: 0, w: 122, d: 6 },
  ],
  parks: [
    { name: 'Washington Place west grounds', x: 50, y: 20, w: 18, d: 24, trees: 6, tree: 'banyan' },
    { name: 'Capitol Mall', x: 60, y: 80, w: 46, d: 18, trees: 6, tree: 'coconut-palm' },
    { name: 'ʻIolani Palace Grounds West', x: 38, y: 100, w: 30, d: 24, trees: 8, tree: 'banyan' },
    { name: 'ʻIolani Palace Grounds East', x: 98, y: 100, w: 30, d: 24, trees: 8, tree: 'banyan' },
    { name: 'Washington Place Garden', x: 90, y: 24, w: 22, d: 20, trees: 7, tree: 'banyan' },
  ],
  landmarks: [
    { buildingId: 'washington-place', label: 'Washington Place', x: 70, y: 29, clear: 1 },
    { buildingId: 'volcano-capitol', label: 'Hawaiʻi State Capitol', x: 74, y: 57.6, clear: 1 },
    { buildingId: 'iolani-palace', label: 'ʻIolani Palace', x: 74, y: 104, clear: 1 },
  ],
  props: [
    ...row('camera', [[77, 206], [89, 206], [77, 236], [89, 236]]),
    ...row('light', [[78, 198], [88, 198], [78, 215], [88, 215]]),
    // Open ceremonial axis from King Street, smaller garden entry opposite the pools.
    ...[0,1,2,3,4,5,6,7].flatMap(i => row('chain-fence', [[78.6-i*2.4,123.8],[86.6+i*2.4,123.8]])),
    ...row('stone-wall', [[78.6,123.65],[86.6,123.65],[74.1,44.5],[80.9,44.5]]),
    ...row('hedge', [[72,44.5],[70.3,44.5],[83,44.5],[84.7,44.5]]),
    ...row('tiki-torch', [[68, 44], [88, 44], [72, 120], [94, 120]]),
    ...row('pool-coping', [[62, 57.4], [68, 57.4], [98, 57.4], [104, 57.4]]),
  ],
  gimmicks: [
    { name: 'West reflecting pool', triggers: row('pool-coping', [[62.4, 76.6], [68.4, 76.6]]), flood: { fluid: 'water', x: 52, y: 76, w: 32, d: 24 } },
    { name: 'East reflecting pool', triggers: row('pool-coping', [[97.4, 76.6], [103.4, 76.6]]), flood: { fluid: 'water', x: 84, y: 76, w: 32, d: 24 } },
  ],
  cores: [{ x: 83, y: 70, r: 44 }],
  shortBlocks: true,
  tightLots: true,
  frontages: [
    { x: 15, y: 230, w: 139, d: 101, limit: 24, types: ['porch-house','colonial','ranch','colonial','stepped-house','corner-shop','cottage'] },
  ],
  fillCount: 30,
  dollarTarget: 6000,
  timeLimit: 165,
  block: { w: 52, d: 48 },
};

/** Hawaiʻi's seven counties by county index. */
export const HAWAII_COUNTIES: Readonly<Record<number, CityPlan>> = {
  1: HANALEI,
  2: KALAPANA,
  3: KAHULUI,
  4: KAILUA,
  5: WAIKIKI,
  6: HONOLULU,
  7: CAPITOL_DISTRICT,
};
