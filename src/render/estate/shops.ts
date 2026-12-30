import type { Graphics } from 'pixi.js';
import type { Building, Lot } from '../../structure/types';
import { Masonry } from '../../world/cityPlans/districtStone';
import { estateTemplate } from '../../world/estateTemplate';
import { depthKey } from '../../world/iso';
import type { Town } from '../../world/town';
import { Exterior } from './exterior';
import { residence, type EstateDesign } from './residences';
import { drawShop } from './shopfront';

// Short painted fascias use the game's five-row sign alphabet.
type Goods = 'ski' | 'clay' | 'surf' | 'couture' | 'floral';
const streets: Record<string, [string, string, string, Goods]> = {
  AL: ['AZALEA', 'GULF', 'PECAN', 'floral'],
  AK: ['FROST', 'HALIBUT', 'AURORA', 'ski'],
  AZ: ['OCHRE', 'MESQUITE', 'AGAVE', 'clay'],
  AR: ['OPAL', 'OZARK', 'HONEY', 'clay'],
  CA: ['PACIFIC', 'ABALONE', 'CITRUS', 'surf'],
  CO: ['ALPINE', 'EMBER', 'ASPEN', 'ski'],
  CT: ['PEARL', 'OYSTER', 'ELM', 'couture'],
  DE: ['DUNE', 'SALT', 'BAY', 'couture'],
  FL: ['CORAL', 'MARLIN', 'PALM', 'couture'],
  GA: ['SILK', 'SAGE', 'PEACH', 'couture'],
  HI: ['MAKAI', 'AHI', 'KONA', 'surf'],
  ID: ['SUMMIT', 'TROUT', 'CEDAR', 'ski'],
  IL: ['STATE', 'RIVER', 'LAKE', 'couture'],
  IN: ['LINEN', 'HICKORY', 'MILL', 'couture'],
  IA: ['BLOOM', 'HARVEST', 'WREN', 'floral'],
  KS: ['PRAIRIE', 'FLINT', 'WHEAT', 'floral'],
  KY: ['DERBY', 'BARREL', 'MINT', 'couture'],
  LA: ['FLEUR', 'ROUX', 'CREME', 'couture'],
  ME: ['LOOM', 'LOBSTER', 'SPRUCE', 'couture'],
  MD: ['SAIL', 'CRAB', 'PIER', 'couture'],
  MA: ['HARBOR', 'SCALLOP', 'COD', 'couture'],
  MI: ['SHORE', 'PERCH', 'CHERRY', 'clay'],
  MN: ['NORTH', 'WALLEYE', 'BIRCH', 'ski'],
  MS: ['IRIS', 'DELTA', 'PLUM', 'floral'],
  MO: ['LACE', 'SMOKE', 'OAK', 'couture'],
  MT: ['PEAK', 'BISON', 'LARCH', 'ski'],
  NE: ['WEAVE', 'PLATTE', 'RYE', 'couture'],
  NV: ['NEON', 'SILVER', 'SOL', 'couture'],
  NH: ['RIDGE', 'FLUME', 'MAPLE', 'ski'],
  NJ: ['BOARD', 'CLAM', 'COVE', 'surf'],
  NM: ['ADOBE', 'CHILE', 'PINON', 'clay'],
  NY: ['VOGUE', 'HUDSON', 'POMME', 'couture'],
  NC: ['LAUREL', 'BROOK', 'PINE', 'clay'],
  ND: ['FLAX', 'BLADE', 'FARGO', 'couture'],
  OH: ['ROSE', 'WALNUT', 'GROVE', 'floral'],
  OK: ['SUEDE', 'RANCH', 'RED', 'couture'],
  OR: ['FERN', 'TRUFFLE', 'MOSS', 'floral'],
  PA: ['VELVET', 'STONE', 'PEAR', 'couture'],
  RI: ['SATIN', 'QUAHOG', 'TIDE', 'couture'],
  SC: ['MYRTLE', 'HERON', 'SWEET', 'floral'],
  SD: ['BLOOM', 'BADLANDS', 'GOLD', 'floral'],
  TN: ['DENIM', 'CREEK', 'SMOKY', 'couture'],
  TX: ['HIDE', 'BRISKET', 'STAR', 'couture'],
  UT: ['GLIDE', 'CANYON', 'SLOPE', 'ski'],
  VT: ['SNOW', 'SUGAR', 'FIR', 'ski'],
  VA: ['REED', 'BRIAR', 'FIG', 'couture'],
  WA: ['RAIN', 'SALMON', 'BEAN', 'ski'],
  WV: ['SHALE', 'RAMPS', 'MIST', 'clay'],
  WI: ['CHALET', 'CURD', 'MALT', 'ski'],
  WY: ['TETON', 'ELK', 'WILLOW', 'ski'],
};

export interface Shop {
  house: Building;
  lot: Lot;
  design: EstateDesign;
  use: 'boutique' | 'dining' | 'cafe';
  name: string;
  side: string;
  goods: Goods;
  cloth: number;
  paint: number;
}

// Enamel and canvas are paired. Let each business stand out along a block
// while keeping the roof and joinery in the same family as local villas.
function livery(form: EstateDesign['form'], use: Shop['use']) {
  const i = use === 'boutique' ? 0 : use === 'dining' ? 1 : 2;
  switch (form) {
    case 'cedar':
    case 'lodge':
      return [
        [0x17483f, 0xc94731],
        [0x652b24, 0xda8239],
        [0x224154, 0x409a96],
      ][i];
    case 'hacienda':
    case 'pueblo':
      return [
        [0x10575a, 0x18aaa0],
        [0x722e26, 0xe55e30],
        [0x244866, 0xf3a832],
      ][i];
    case 'riviera':
    case 'lanai':
    case 'modern':
      return [
        [0x0e5a67, 0x11b3b0],
        [0x163d5d, 0xf56754],
        [0x7c3937, 0xf7ae36],
      ][i];
    case 'creole':
    case 'gallery':
      return [
        [0x513455, 0xb96586],
        [0x174c49, 0x32977d],
        [0x5f3128, 0xde5444],
      ][i];
    case 'federal':
    case 'manor':
    case 'shingle':
      return [
        [0x273859, 0x5587b0],
        [0x532834, 0xcb3946],
        [0x21443f, 0x418367],
      ][i];
    default:
      return [
        [0x383752, 0xad718c],
        [0x2b4542, 0xcf5827],
        [0x533021, 0xd5a139],
      ][i];
  }
}

const blocks = new WeakMap<Town, Shop[]>();
export function shops(t: Town): Shop[] {
  const cached = blocks.get(t);
  if (cached) return cached;
  const design = residence(t),
    villages = t.estateApproach?.villages;
  const state = estateTemplate(t.regionId);
  if (!design || !villages?.length || !state) return [];
  const [store, restaurant, cafe, goods] = streets[state];
  const lots = new Map(t.lots.map((l) => [l.id, l]));
  const result: Shop[] = [];
  for (const b of t.buildings) {
    if (b.kind !== 'shop' || !b.lotId || b.campaignLandmark || b.commandHq) continue;
    const lot = lots.get(b.lotId);
    const village = villages.findIndex((v) => b.y >= v.north - 16 && b.y < v.south + 14);
    if (!lot || village < 0) continue;
    // The drive starts at the south end. The uphill stop has a coffee
    // house and a second dining room. Orchid Lagoon has six small shops.
    const island = state === 'HI';
    const upper = island ? result.length >= 3 : village !== villages.length - 1;
    const use = island
      ? (['boutique', 'dining', 'cafe'] as const)[result.length % 3]
      : b.floors !== 2
        ? 'dining'
        : upper
          ? 'cafe'
          : 'boutique';
    const [paint, cloth] = livery(design.form, use);
    const name =
      use === 'boutique'
        ? upper
          ? 'LEI'
          : store
        : use === 'cafe'
          ? upper && island
            ? 'GUAVA'
            : cafe
          : upper
            ? island
              ? 'TARO'
              : cafe + ' BAR'
            : restaurant;
    const side =
      use === 'boutique'
        ? villages.length === 1 && !island
          ? 'CAFE'
          : upper
            ? 'FLORA'
            : 'SHOP'
        : use === 'cafe'
          ? 'CAFE'
          : b.floors > 2
            ? 'INN'
            : upper
              ? 'BAR'
              : 'GRILL';
    result.push({
      house: b,
      lot,
      design,
      use,
      name,
      side,
      goods: upper && island ? 'floral' : goods,
      paint,
      cloth: upper && island ? design.bloom : cloth,
    });
  }
  blocks.set(t, result);
  return result;
}

export function outfitShops(t: Town) {
  const snow = t.groundCondition === 'snow';
  for (const shop of shops(t)) {
    const b = shop.house;
    const part = (far: boolean) => ({
      key: 'shopfront:' + b.id + (far ? ':far' : ''),
      version: t.regionId + ':' + shop.name + ':' + shop.side + ':' + snow,
      retain: true,
      depth: depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize, 4),
      run(g: Graphics) {
        drawShop(new Exterior(new Masonry(g, b.x, b.y), shop.design, snow, far), shop);
      },
    });
    b.placeRoofHeight = 3.65;
    b.placeModel = { ...part(false), distant: part(true) };
  }
}
