import type { CampaignLevelDef } from '../game/campaign';
import { Rng } from '../game/rng';
import type { Building, Lot } from '../structure/types';
import { archetypeById, type Archetype } from './archetypes';
import { pickWeighted } from './campaignPlacement';
import { archetypeFootprint } from './parcels';
import { regionalWeight, type RegionalPlacement } from './regionalPlacement';
import { linePoints, pt, RoadBuilder, type RoadNode } from './roads';
import { meanRoadCost, type SurfaceGrid } from './terrain';

/** Keep the district's original civic, commercial and skyline program as its core.
 * The outer streets need house lots even in a county of large agricultural parcels. */
function townParcels(level: CampaignLevelDef) {
  const parcel = level.generation.parcel;
  if (parcel.minFront <= 10) return parcel;
  return {
    ...parcel, minFront: 8.4, maxFront: 13.8, minDepth: 10.2, maxDepth: 14.2,
    lotGap: .75, junctionClear: 3, setbackFront: [1, 1.7], setbackRear: [1, 1.6], setbackSide: [.7, 1.2],
    lotClasses: [
      { id: 'compact', weight: 5, minFront: 8.4, maxFront: 10, minDepth: 10.2, maxDepth: 11.5 },
      { id: 'standard', weight: 4, minFront: 10, maxFront: 12, minDepth: 11.2, maxDepth: 13.2 },
      { id: 'wide', weight: 3, minFront: 12, maxFront: 15, minDepth: 13, maxDepth: 15 },
    ],
  } satisfies typeof parcel;
}

// Survey dimensions depend only on the destination, even when a frontage retry is needed.
function townSurvey(level: CampaignLevelDef, seed: number) {
  const rng = new Rng(seed ^ 0x591AC);
  const cols = rng.int(8, 9);
  const rows = 16 - cols;
  const width = Math.min(44, level.generation.parcel.blockW);
  const depth = Math.min(40, level.generation.parcel.blockD);
  return { cols, rows, width, depth, minX: -24, minY: -24, maxX: cols * width + 32, maxY: rows * depth + 32 };
}

export type Survey = ReturnType<typeof townSurvey>;

/** Continuous cross-town streets plus shorter side streets. Each row touches the spine.
 * Pick the cheapest additional cross links first so rough slopes and water tend to
 * become long blocks. All junctions share nodes before the lots are subdivided. */
function townStreets(area: Survey, grid: SurfaceGrid, seed: number, retry: number) {
  const b = new RoadBuilder();
  const rng = new Rng(seed ^ 0x76b91);
  const { cols, rows, width, depth } = area;
  const spine = Math.floor(cols / 2) + rng.int(-1, 1);
  const main = Math.floor(rows / 2) + rng.int(-1, 1);
  const xs = Array.from({ length: cols + 1 }, (_, i) => 4 + width * i + rng.range(-3, 3));
  const ys = Array.from({ length: rows + 1 }, (_, i) => 4 + depth * i + rng.range(-2, 2));
  const trim = () => retry >= 2 ? 0 : rng.int(0, 2);
  let prev = new Map<number, RoadNode>();
  for (let r = 0; r <= rows; r++) {
    const row = new Map<number, RoadNode>();
    const edge = r === 0 || r === rows;
    const start = r === main ? 0 : edge ? trim() : Math.min(1, trim());
    const end = cols - (r === main ? 0 : edge ? trim() : Math.min(1, trim()));
    const links = [];
    for (let c = start; c <= end; c++) {
      const node = b.node(xs[c]!, ys[r]!);
      row.set(c, node);
      const west = row.get(c - 1);
      if (west) b.segment(west, node, linePoints(pt(west), pt(node)), {
        roadClass: r === main ? 'commercial' : edge ? 'rural' : 'residential',
      });
      const north = prev.get(c);
      if (!north) continue;
      const points = linePoints(pt(north), pt(node));
      const cost = meanRoadCost(grid, points);
      links.push({ c, north, node, points, score: cost.reject * 12 + cost.mean + rng.range(0, 2) });
    }
    links.sort((a, b) => a.score - b.score);
    const keep = links.length - (retry >= 2 ? 0 : rng.int(1, edge ? 3 : 2));
    links.forEach(({ c, north, node, points }, i) => {
      if (c === spine || i < keep) b.segment(north, node, points, { roadClass: c === spine ? 'rural' : 'residential' });
    });
    prev = row;
  }
  // Every cross street was joined at its shared endpoint. No interior crossings to split.
  return b;
}

const homes = ['porch-house', 'cottage', 'colonial', 'ranch', 'stepped-house', 'manufactured-home', 'side-by-side-duplex'];
const terraces = ['rowhouse-unit', 'fourplex', 'walkup', 'boarding-house', 'side-by-side-duplex', 'garden-apartment-block'];
const shops = ['corner-shop', 'bakery-walkup', 'storefront', 'small-grocery', 'roadside-diner', 'laundromat', 'hardware-store', 'corner-taproom'];
const trades = ['auto-repair-shop', 'contractor-workshop', 'printing-works', 'steel-warehouse', 'self-storage-row'];
const farms = ['farmhouse-rear-wing', 'stable-block', 'gable-barn', 'feed-store', 'farm-equipment-shed', 'greenhouse'];

/** Fill both sides of neighborhood streets together. Prefer denser housing near
 * the center, a strip of shops on the main roads and a service district at one edge. */
function neighborhoods(pool: Lot[], b: RoadBuilder, area: Survey, seed: number, regional: RegionalPlacement, level: CampaignLevelDef) {
  const rng = new Rng(seed ^ 0x7a198);
  const land = new Map(b.segments.map(s => [s.id, { road: s.roadClass, bias: rng.next(), priority: rng.next() }]));
  const east = rng.next() > .5;
  const rural = level.index <= 2;
  const urban = level.index >= 5;
  const cx = area.width * area.cols / 2 + 4;
  const cy = area.depth * area.rows / 2 + 4;
  const lots = pool.map(lot => {
    const street = land.get(lot.frontage.segmentId)!;
    const x = (lot.x + lot.w / 2 - cx) / cx;
    const y = (lot.y + lot.d / 2 - cy) / cy;
    const dist = Math.hypot(x, y);
    const corridor = street.road === 'commercial' || street.road === 'rural';
    const workshops = (east ? x : -x) > .58 && street.bias < .58;
    const stock = workshops ? (rural ? farms : trades)
      : corridor && rng.next() < .72 || rng.next() < .06 ? shops
      : street.bias < (urban ? .85 : rural ? .29 : .57) - .34 * dist ? terraces : homes;
    const priority = street.priority + dist * .46 + rng.next() * .1 - (corridor ? .25 : 0);
    return { lot, stock, priority, dist, corridor, workshops };
  });
  const core = lots.slice().sort((a, b) => a.dist - b.dist).slice(0, Math.max(60, level.generation.buildingCount * 3)).map(l => l.lot);
  return {
    core,
    streets: lots.sort((a, b) => a.priority - b.priority),
    communityLots(def: Archetype, kept: readonly Lot[], buildings: readonly Building[]) {
      const market = def.id.startsWith('grocer-');
      const worship = /^(church|mosque|synagogue)-/;
      const nearby = buildings.filter(b => market
        ? b.archetypeId.startsWith('grocer-')
        : worship.test(def.id) ? worship.test(b.archetypeId) : b.archetypeId === 'branch-library');
      const occupied = new Set(kept.map(l => l.id));
      // Spread services across neighborhoods. Keep a less ideal site in
      // consideration when a wider building needs a particularly long frontage.
      return lots.filter(s => !s.workshops && !s.lot.openSpaceName && !occupied.has(s.lot.id))
        .map(({ lot, priority, dist, corridor }) => {
          const x = lot.x + lot.w / 2, y = lot.y + lot.d / 2;
          const close = nearby.some(b => Math.hypot(b.x + b.w * b.cellSize / 2 - x,
            b.y + b.d * b.cellSize / 2 - y) < 55);
          const rank = priority + dist * (market ? .1 : .6) - (corridor ? (market ? 1 : .25) : 0);
          return { lot, rank: rank + (close ? 3 : 0) };
        }).sort((a, b) => a.rank - b.rank).slice(0, 80);
    },
    pick(stock: string[], lot: Lot, random: Rng, tried: ReadonlySet<string>) {
      const fitting = (ids: string[]) => ids.map(archetypeById).filter(def => {
        if (tried.has(def.id)) return false;
        const size = archetypeFootprint(def);
        return size.w + .08 <= lot.buildable.w && size.d + .08 <= lot.buildable.d;
      });
      const candidates = fitting(stock);
      return pickWeighted(candidates.length ? candidates : fitting(homes), def => regionalWeight(regional, def.id),
        (min, max) => random.range(min, max));
    },
  };
}

// Loaded with the atlas profile, so legacy levels and the title can keep
// using the shared layout engine without loading the neighborhood planner.
export function townGrowth(total: number, community: Archetype[]) {
  return { total, community, parcels: townParcels, survey: townSurvey, streets: townStreets, neighborhoods };
}
