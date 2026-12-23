import { dressSite } from './siteArt';
import { Rng } from '../../game/rng';
import { sidewalkProp } from './sidewalkProp';
import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';

function grade(x: number, y: number) {
  return 1 + 5 * smooth((66 - x) / 55) + 4 * smooth((46 - y) / 42)
    + 3 * smooth((x - 193) / 38) * smooth((100 - y) / 62);
}

// North up. Expand the numbered blocks between Fission, Nuclear and Fredette.
export const URANIUM_CITY: CityPlan = {
  standardJob: {
    destinationId: 'gn-6172763', title: 'The Three-Year Warranty',
    objective: 'Clear CANDU High, both workshops and both gyms. Spare Ben McIntyre School.',
  },
  id: 'uranium-city', name: 'Uranium City', width: 236, depth: 196,
  land: [[[0,0],[236,0],[236,196],[0,196]]],
  water: [[[155,0],[151,22],[154,51],[151,68],[156,94],[159,111],[177,128],
    [183,141],[181,156],[186,171],[173,180],[169,196],[236,196],[236,166],
    [218,170],[205,166],[193,172],[189,156],[191,139],[184,123],[166,107],
    [164,94],[158,68],[161,52],[158,24],[164,0]]],
  ground: ['scrub','grass','gravel','scrub','dirt'],
  streets: [
    { axis: 'y', at: 18, from: 26, to: 76, roadClass: 'service' },
    { axis: 'x', at: 26, from: 0, to: 130, roadClass: 'rural', offsets: [-3,2] },
    { axis: 'x', at: 52, from: 66, to: 130 },
    { axis: 'x', at: 78, from: 66, to: 130 },
    { axis: 'x', at: 104, from: 32, to: 130, roadClass: 'commercial' },
    { axis: 'y', at: 66, from: 26, to: 104 },
    { axis: 'y', at: 98, from: 26, to: 166 },
    { axis: 'y', at: 130, from: 26, to: 166, offsets: [1,1] },
    // Uranium Road bends toward the school. Saskatchewan closes the loop.
    { axis: 'y', at: 32, from: 104, to: 196, roadClass: 'rural', offsets: [4,3,-2] },
    { axis: 'x', at: 135, from: 98, to: 130 },
    { axis: 'x', at: 166, from: 32, to: 130, offsets: [2,3] },
    { axis: 'x', at: 104, from: 130, to: 205, roadClass: 'rural', offsets: [2,0,-5,-6] },
    { axis: 'x', at: 104, from: 205, to: 236, roadClass: 'rural', offsets: [1,4] },
    { axis: 'y', at: 205, from: 0, to: 153, roadClass: 'rural', offsets: [-4,-3,2] },
  ],
  parks: [
    { name: 'Fay salvage yard', x: 172, y: 78, w: 26, d: 7, cover: 'gravel' },
    { name: 'Mill loading apron', x: 211, y: 91, w: 18, d: 8, cover: 'gravel' },
    { name: 'Waterworks yard', x: 134, y: 67, w: 15, d: 8, cover: 'gravel' },
    { name: 'Old rink slab', x: 9, y: 83, w: 17, d: 12, cover: 'gravel' },
    { name: 'Float base apron', x: 196, y: 154, w: 24, d: 9, cover: 'gravel' },
  ],
  frontages: [
    { x: 42, y: 76, w: 98, d: 44, limit: 6, types: ['storefront','corner-shop','telephone-exchange'] },
    { x: 42, y: 10, w: 98, d: 66, limit: 9, types: ['ranch','cottage','manufactured-home','detached-garage'] },
    { x: 26, y: 120, w: 112, d: 64, limit: 7, types: ['cottage','porch-house','detached-garage'] },
  ],
  landmarks: [
    { buildingId: 'uc-main', label: 'CANDU High School', x: 31, y: 34 },
    { buildingId: 'uc-split', label: 'Fission 1', x: 73, y: 10 },
    { buildingId: 'uc-split', label: 'Fission 2', x: 73, y: 34 },
    { buildingId: 'uc-split', label: 'Fission 3', x: 73, y: 60 },
    { buildingId: 'uc-split', label: 'Nuclear 1', x: 105, y: 10 },
    { buildingId: 'uc-split', label: 'Nuclear 2', x: 105, y: 34 },
    { buildingId: 'uc-split', label: 'Nuclear 3', x: 105, y: 60 },
    { buildingId: 'uc-art', label: 'CANDU Art Studio', x: 25, y: 49 },
    { buildingId: 'uc-shop', label: 'CANDU Woodworking', x: 25, y: 61 },
    { buildingId: 'uc-west', label: 'CANDU West Gym', x: 49, y: 48 },
    { buildingId: 'uc-east', label: 'CANDU East Gym', x: 49, y: 63 },
    { buildingId: 'uc-annex', label: 'Retired Water Annex', x: 137, y: 57 },
    { buildingId: 'uc-fill', label: 'Settlement Shop Jug Fill', x: 138, y: 83 },
    { buildingId: 'uc-mill', label: 'Beaverlodge Mill', x: 212, y: 82 },
    { buildingId: 'uc-tower', label: 'Retired TV Repeater', x: 190, y: 86 },
    { buildingId: 'uc-careers', label: 'Eldorado Recruitment', x: 213, y: 114 },
    { buildingId: 'uc-hoist', label: 'Beaverlodge Mining Exhibit', x: 174, y: 86 },
    { buildingId: 'public-works-office', label: 'Permanent Temporary Office', x: 74, y: 112 },
    { buildingId: 'small-grocery', label: 'Parkes General Store', x: 105, y: 85 },
    { buildingId: 'school-classroom-wing', label: 'Ben McIntyre School', x: 5, y: 137 },
    { buildingId: 'cottage', label: 'First Street Cottage', x: 105, y: 113 },
    { buildingId: 'porch-house', label: 'First Street House', x: 114, y: 113 },
    { buildingId: 'roadside-diner', label: 'Dixie Diner', x: 49, y: 111 },
  ],
  spawn: { x: 40, y: 26, heading: Math.PI / 2 },
  cores: [{ x: 98, y: 98, r: 22 }],
  shortBlocks: 'narrow', tightLots: true, fillCount: 14, block: { w: 32, d: 30 },
  timeLimit: 270, dollarTarget: 3000,
  fitTerrain(town) {
    gradeTown(town, (x, y) => grade(x, y) + .6 * Math.sin(x / 6) * Math.cos(y / 7), grade);
    // Keep each notice on a clear verge, outside road and driveway collision.
    const notices = [
      [135, 52], [126, 38], [111, 30], [90, 22], [69, 43],
      [63, 70], [83, 74], [102, 65], [117, 82], [137, 99],
      [184, 94], [201, 123], [124, 109], [95, 117], [55, 100],
    ];
    for (const [x, y] of notices) {
      for (let i = 0; i < 49; i++) {
        const radius = Math.sqrt(i)*.85;
        const p = sidewalkProp(town, 'stop-sign', x + radius*Math.cos(i*2.4), y + radius*Math.sin(i*2.4));
        if (p) {
          p.waterFixture = 'notice';
          break;
        }
      }
    }
    for (const [kind,x,y] of [['chlorine',140,71],['reserve',148,85]] as const) {
      const tank = sidewalkProp(town, 'molasses-tank', x, y);
      if (tank) tank.waterFixture = kind;
    }
    const brochures = sidewalkProp(town, 'boxes', 211, 119);
    if (brochures) brochures.mineFixture = 'brochures';
    const relay = sidewalkProp(town, 'mailbox', 72, 110);
    if (relay) relay.mineFixture = 'relay';
    // Salvage siding and occupied front steps. Reserve the route to the pink
    // flyers, the piling strips and the water crew's tank before adding clutter.
    for (const [kind, asset, x, y] of [
      ['washer','boxes',188,94], ['end','yard-sign',199,94],
      ['reel','boxes',181,82], ['reel','boxes',183,82],
      ['skip','garden-bench',189,82], ['skip','garden-bench',192,82],
      ['skip','garden-bench',222,94], ['skip','garden-bench',225,94],
      ['reel','boxes',215,94], ['reel','boxes',217,94],
      ['hours','boxes',108,96],
      ['groceries','boxes',110,96],
    ] as const) {
      const p = sidewalkProp(town, asset, x, y);
      if (p) p.townFixture = kind;
    }
    for (const b of town.buildings) {
      const sign = b.regionalSignature === 'Dixie Diner' ? 'DIXIE DINER'
        : b.regionalSignature === 'Parkes General Store' ? 'PARKES' : undefined;
      if (sign) {
        b.facadeDetails = b.facadeDetails.map(d => d.kind === 'signboard' ? { ...d, text: sign } : d);
      }
      if (b.kind !== 'house' || b.y < 78) continue;
      const logs = sidewalkProp(town, 'garden-bench', b.x+1.5, b.y+b.d*b.cellSize+1.1)
        ?? sidewalkProp(town, 'garden-bench', b.x-1.3, b.y+1);
      if (logs) logs.townFixture = 'wood';
    }
    for (const x of [73,105]) for (const y of [10,34,60]) {
      sidewalkProp(town, 'pine-sapling', x+8.8, y+1);
      sidewalkProp(town, 'pine-sapling', x+9.6, y+3.4);
      sidewalkProp(town, 'pine', x+10.8, y+1.6);
    }
    for (const x of [173,176,180,186,194,196,212,216,219,222,224,227])
      sidewalkProp(town, x%3 ? 'pine-sapling' : 'pine', x, 76 + x%4);
    for (const x of [171,174,177,180,183,186,189,192])
      sidewalkProp(town, 'chain-fence', x, 79);
    dressSite('gn-6172763', town);
    sidewalkProp(town, 'pine-sapling', 32, 43);
    sidewalkProp(town, 'pine-sapling', 46, 43);
    town.sceneryLimit = 540;
    for (const x of [70, 102]) for (const y of [18, 42, 68])
      sidewalkProp(town, 'fire-hydrant', x, y);
    for (let x = 10; x < 26; x += 2.5) {
      sidewalkProp(town, 'chain-fence', x, 83);
      if (x < 18) sidewalkProp(town, 'chain-fence', x, 95);
    }
    const rng = new Rng(town.seed);
    for (let i = 0; i < 85; i++) {
      const cx = rng.range(5, 231), cy = rng.range(5, 191);
      if (cx > 46 && cx < 140 && cy > 21 && cy < 120 && i % 2) continue;
      for (let j = 0; j < 7; j++) {
        const x = cx + rng.range(-4, 4), y = cy + rng.range(-4, 4);
        if (town.props.length >= town.sceneryLimit) return;
        // Leave space to line up the old tank and collect jugs at the counter.
        if (x > 170 && y > 78 && y < 123) continue;
        if (x>134 && x<150 && y>54 && y<93) continue;
        if (URANIUM_CITY.parks.some(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.d)) continue;
        sidewalkProp(town, rng.next() < .8 ? 'pine' : 'pine-sapling', x, y);
      }
    }
  },
};
