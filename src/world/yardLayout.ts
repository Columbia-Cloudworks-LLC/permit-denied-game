import type { VehicleState } from '../vehicle/types';
import { PileField } from '../sim/pile';
import { emptyTerrain, RoadBuilder, linePoints, pt } from './roads';
import { bayBuildings, bayProps, bayVehicles, discoverYardAssets, yardAssetIssue, instantiateBay, layoutYard, type YardAsset, type YardBay, type YardBox } from './yardCatalog';
import type { Town } from './town';
import type { TestMapRequest } from './testMapRequest';
import { createBuildingFromArchetype } from '../structure/building';
import { spawnAsset } from './catalog';
import { SCALE_CONTRACT } from './scaleContract';
import type { ClimateEnvelope } from './climate';
import type { Building } from '../structure/types';
import { townSeasonState } from './groundCondition';
import { resolveWeather, type SeasonId } from './season';
import { stampRegionalExterior } from '../structure/regionalExterior';

export interface TestYard { /** Climate preset the yard is dressed for; absent keeps every asset as authored. */ climate?: ClimateEnvelope; request: TestMapRequest; assets: YardAsset[]; bays: YardBay[]; sequence: number; baselineEnd: number; issues: string[]; loads?: {vehicle:VehicleState;z:number;vz:number}[]; scaleBay?: YardBox }
export function populateTestYard(town: Town, request: TestMapRequest = { kind: 'yard' }): Town {
  if (request.kind === 'asset') return populateFocusedTest(town, request);
  const assets = discoverYardAssets(), bays = layoutYard(assets);
  const catalogMaxX = Math.max(...bays.map(b => b.x + b.w)) + 12;
  const baselineEnd = Math.max(...bays.map(b => b.y + b.d)) + 10;
  const scaleX = catalogMaxX;
  const scaleY = 12;
  const scaleW = 40;
  const scaleD = 28;
  const maxX = scaleX + scaleW;
  const maxY = baselineEnd + 280;
  town.vehicles = []; town.roadCar=null; town.buildings = []; town.props = []; town.lots = []; town.ground = [];
  town.minX = 0; town.minY = 0; town.maxX = maxX; town.maxY = maxY;
  town.pile = new PileField(0, 0, maxX + 2, maxY + 2);
  town.terrain = emptyTerrain(0, 0, maxX + 2, maxY + 2);
  town.yard = { request, assets, bays, sequence: 0, baselineEnd, issues: assets.map(yardAssetIssue).filter((i): i is string => !!i) };
  town.debrisOwnerAt = (x, y) => ownerAt(town, x, y);
  town.pile.ownerAt = town.debrisOwnerAt;
  for (const bay of bays) {
    try { addBay(town, bay); } catch (error) { town.yard.issues.push(`${bay.asset.id}: ${String(error)}`); }
    town.ground.push({ x: bay.x, y: bay.y, w: bay.w, d: bay.d, heading: 0, cover: 'gravel', seed: town.seed, z: .01 });
    if(bay.vehicle){const v=bay.vehicle,cx=v.x,cy=v.y+7;
      for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,x=cx+Math.cos(a)*7,y=cy+Math.sin(a)*7,ex=cx+Math.cos(b)*7,ey=cy+Math.sin(b)*7;
        town.ground.push({x:(x+ex)/2-1.1,y:(y+ey)/2-1.1,w:2.2,d:2.2,heading:0,cover:'parking',seed:town.seed,z:.02});}
    }
  }
  const roads = new RoadBuilder(), a = roads.node(2, 4), b = roads.node(maxX - 2, 4);
  roads.segment(a, b, linePoints(pt(a), pt(b)), { roadClass: 'rural', width: 3.2 });
  const ruralA = roads.node(scaleX + 4, scaleY + 16);
  const ruralB = roads.node(scaleX + 4 + SCALE_CONTRACT.lane.rural * 4, scaleY + 16);
  roads.segment(ruralA, ruralB, linePoints(pt(ruralA), pt(ruralB)), { roadClass: 'rural' });
  const resA = roads.node(scaleX + 4, scaleY + 20);
  const resB = roads.node(scaleX + 4 + SCALE_CONTRACT.lane.residential * 4, scaleY + 20);
  roads.segment(resA, resB, linePoints(pt(resA), pt(resB)), { roadClass: 'residential' });
  const comA = roads.node(scaleX + 4, scaleY + 24);
  const comB = roads.node(scaleX + 4 + SCALE_CONTRACT.lane.commercial * 4, scaleY + 24);
  roads.segment(comA, comB, linePoints(pt(comA), pt(comB)), { roadClass: 'commercial' });
  town.network = roads.finish(); town.roads = [{ x: 2, y: 2.4, w: maxX - 4, d: 3.2 }];
  const ranch = createBuildingFromArchetype('ranch', 'SCALE RANCH', scaleX + 2, scaleY);
  town.buildings.push(ranch);
  town.props.push(spawnAsset('car', scaleX + 2 + ranch.w * ranch.cellSize + 3.2, scaleY + 3.4, 0, 0));
  town.ground.push({
    x: scaleX,
    y: scaleY,
    w: scaleW,
    d: scaleD,
    heading: 0,
    cover: 'lot',
    seed: town.seed,
    z: 0.005,
  });
  town.yard.scaleBay = { x: scaleX, y: scaleY, w: scaleW, d: scaleD };
  town.roadSpawnX = 5; town.roadSpawnY = 4; town.roadSpawnHeading = 0;
  town.spawnX = bays[0]!.x + bays[0]!.w / 2; town.spawnY = bays[0]!.y - 2; town.spawnHeading = Math.PI / 2;
  return town;
}

function populateFocusedTest(town: Town, request: Extract<TestMapRequest, { kind: 'asset' }>): Town {
  const assets = discoverYardAssets(), asset = assets.find(a => a.id === request.assetId);
  town.yard = { request, assets, bays: [], sequence: 0, baselineEnd: 0, issues: [] };
  const issue = !asset ? `Unknown asset: ${request.assetId || '(empty ID)'}. Select an asset in the catalog and choose Test This Asset.`
    : yardAssetIssue(asset) ?? (!Number.isInteger(request.variant) || request.variant < 0 || request.variant >= asset.variants
      ? `Invalid variant for ${asset.name}. Choose 0–${asset.variants - 1} in the catalog and launch again.` : undefined);
  if (issue) town.yard.issues.push(issue);
  let maxX = 32, maxY = 32;
  if (asset && !issue) {
    // Include the complete rotational envelope, including articulated attachments.
    const reach = asset.vehicle ? Math.max(...asset.vehicle.parts.map(p => Math.hypot(p.x, p.y) + Math.hypot(p.length, p.width) / 2)) : 0;
    const margin = Math.max(12, asset.clearance, reach + 14);
    const focusedAsset = { ...asset, clearance: margin };
    const bay: YardBay = { key: `baseline:${asset.id}`, asset: focusedAsset, variant: request.variant, baseline: true, focused: true,
      x: 0, y: 0, w: asset.w + margin * 2, d: asset.d + margin * 2 };
    addBay(town, bay); town.yard.bays.push(bay);
    maxX = bay.w; maxY = bay.d;
    town.spawnX = margin + asset.w / 2; town.spawnY = margin + asset.d + 5;
    if (bay.vehicle) {
      // Approach from outside the near edge of the loop, keeping the subject
      // close enough to see while the parked dozer leaves the route clear.
      town.spawnY = bay.vehicle.y - reach - 4; town.spawnHeading = Math.PI / 2;
    }
  }
  town.maxX = maxX; town.maxY = maxY;
  town.yard.baselineEnd = maxY;
  town.pile = new PileField(0, 0, maxX + 2, maxY + 2);
  town.terrain = emptyTerrain(0, 0, maxX + 2, maxY + 2);
  town.ground = [{ x: 0, y: 0, w: maxX, d: maxY, heading: 0, cover: 'concrete', seed: town.seed, z: 0 }];
  town.debrisOwnerAt = () => town.yard?.bays[0]?.key;
  town.pile.ownerAt = town.debrisOwnerAt;
  return town;
}
/**
 * Dress a test map for a climate zone and season: its sky and ground, and every building's
 * regional roof, rooftop kit and wall palette. Bays restored or added later take the same dress.
 */
export function applyYardClimate(town: Town, climate: ClimateEnvelope, season: SeasonId): void {
  Object.assign(town, { climate, ...townSeasonState(season, climate), weather: resolveWeather(season, town.seed, climate) });
  if (town.yard) town.yard.climate = climate;
  dressForClimate(town, town.buildings);
  town.visualRevision++;
}
export function dressForClimate(town: Town, buildings: readonly Building[]): void {
  if (town.yard?.climate) stampRegionalExterior(buildings, town.yard.climate, town.seed);
}
function addBay(town: Town, bay: YardBay): void {
  instantiateBay(bay);
  dressForClimate(town, bayBuildings(bay));
  town.buildings.push(...bayBuildings(bay));
  town.props.push(...bayProps(bay));
  for(const v of bayVehicles(bay)){v.yardOwner=bay.key;town.vehicles.push(v);}
}
function ownerAt(town: Town, x: number, y: number): string | undefined {
  const moving = town.yard?.bays.find(b => bayProps(b).some(p => x >= p.x - .2 && x <= p.x + p.w + .2 && y >= p.y - .2 && y <= p.y + p.d + .2));
  if (moving) return moving.key;
  return town.yard?.bays.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.d)?.key;
}
