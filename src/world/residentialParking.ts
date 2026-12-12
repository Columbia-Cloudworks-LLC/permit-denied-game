import { aabbOverlap } from '../game/math';
import type { Rng } from '../game/rng';
import type { Lot } from '../structure/types';
import { vehicleDefinition } from '../vehicle/definitions';
import { createVehicle } from '../vehicle/runtime';
import type { VehicleDefinition } from '../vehicle/types';
import { boxBounds } from '../vehicle/world';
import { indexNetwork } from './roads';
import type { Town } from './town';

type Box = { x: number; y: number; w: number; d: number };

/** Only civilian models. A short driveway can trade down to a compact. */
function chooseCar(rng: Rng, household: string, trucks: boolean): string {
  switch (household) {
    case 'renovator': return rng.pick(['pickup', 'panel-van']);
    case 'newcomer': return rng.chance(.25) ? 'box-truck' : 'panel-van';
    case 'angler': case 'homestead': return 'pickup';
    case 'camper': return rng.pick(['panel-van', 'pickup']);
    case 'mechanic': case 'neglected': case 'luxury': return 'car';
    case 'family': return rng.pick(['car', 'car', 'panel-van', 'hatchback']);
    default: return rng.chance(trucks ? .48 : .17) ? 'pickup' : rng.pick(['car', 'hatchback']);
  }
}

const PAINTS = [0x36576d, 0xaa3835, 0xd5cfb6, 0x869476, 0x576171, 0x99acb3];

function paintCar(town: Town, rng: Rng, def: VehicleDefinition, variant: number, x: number, y: number): number {
  const colors = [def.paints[variant]!, ...PAINTS];
  const first = rng.chance(.4) ? 0 : rng.int(0, colors.length - 1);
  for (let i = 0; i < colors.length; i++) {
    const paint = colors[(i + first) % colors.length]!;
    if (!town.vehicles.some(v => v.residential?.paint === paint &&
      v.definitionId === def.id && Math.hypot(v.x - x, v.y - y) < 20)) return paint;
  }
  return colors[first]!;
}

/**
 * Park from the house outward along the paved ribbon. Driveways run from the street
 * junction to the arrival point and often angle away from the parcel's own heading.
 * Keep the landing open, bias toward one edge for foot access, and fit a second car
 * in tandem only if its entire footprint clears the first car and the street.
 */
export function parkHousehold(
  town: Town, lot: Lot, household: string, region: string, rng: Rng, available: (box: Box) => boolean,
): Box[] {
  const driveway = indexNetwork(town.network).segmentById.get(lot.drivewayId);
  const dense = lot.urbanBand?.startsWith('downtown') || lot.urbanBand === 'borough-mixed';
  const work = ['mechanic', 'angler', 'renovator', 'newcomer'].includes(household);
  if (!driveway || driveway.roadClass !== 'driveway' || driveway.layer !== 0 ||
      !rng.chance(work ? .99 : dense ? .52 : household === 'minimalist' ? .38 : .77)) return [];

  const join = driveway.points[0]!, home = driveway.points.at(-1)!;
  const length = Math.hypot(join.x - home.x, join.y - home.y);
  const heading = Math.atan2(join.y - home.y, join.x - home.x);
  const f = Math.cos(heading), g = Math.sin(heading);
  let side = rng.chance(.5) ? 1 : -1;
  const building = town.buildings.find(b => b.lotId === lot.id);
  // A detached garage has an off-centre bay. Favour its approach over
  // the blank end of the wall when the drive reaches the loading face.
  if (building && g > .9) {
    const doors = building.cells.filter(c => !c.floor && c.loadingS);
    if (doors.length) {
      const bay = building.x + doors.reduce((sum, c) => sum + c.gx + .5, 0) * building.cellSize / doors.length;
      side = bay > home.x ? -1 : 1;
    }
  }
  const trucks = lot.urbanBand === 'rural' || town.climate.landscape === 'boreal' ||
    town.climate.landscape === 'prairie' || /-(TX|WI|MN|MT|AK|AB|SK)$/.test(region);
  const slots = rng.chance(dense ? .08 : household === 'family' || household === 'mechanic' ? .6 : .26) ? 2 : 1;
  const parked: Box[] = [];
  let start = rng.range(.64, .98);
  const fit = (model: string) => {
    const def = vehicleDefinition(model);
    const clearance = driveway.width - def.width - .1;
    if (clearance < .3) return;
    // The lot seed supplies a small independent steering error for each
    // driver, without consuming any traffic or vehicle-selection draws.
    const bits = (lot.household?.seed ?? 0) >>> (parked.length * 12);
    const yaw = bits ? ((bits & 31) - 15) * .002 : 0;
    const angle = heading + yaw;
    const room = clearance - Math.abs(yaw) * (def.length + .1);
    const offset = side * Math.min(room * .35, .115 + ((bits >>> 5) & 31) * .004);
    // A few forward nudges clear an angled porch or the previous car's corners.
    for (let gap = start; gap < start + 1.6 && gap + def.length < length; gap += .32) {
      const along = gap + def.length / 2;
      const x = home.x + f * along - g * offset, y = home.y + g * along + f * offset;
      const box = boxBounds({ x, y, w: def.length + .1, d: def.width + .1, heading: angle, z: 0, h: def.height });
      if (parked.some(p => aabbOverlap(p.x, p.y, p.w, p.d, box.x, box.y, box.w, box.d)) || !available(box)) continue;
      return { def, x, y, box, along, angle };
    }
  };

  for (let slot = 0; slot < slots; slot++) {
    const id = chooseCar(rng, slot ? 'ordinary' : household, trucks);
    const spot = fit(id) ?? (id !== 'hatchback' && fit('hatchback'));
    if (!spot) break;
    const { def, x, y, box, along, angle } = spot;
    const variant = rng.int(0, 1), paint = paintCar(town, rng, def, variant, x, y);
    const project = !slot && (household === 'mechanic' || household === 'neglected');
    const car = createVehicle(def.id, x, y, angle + (rng.chance(.64) ? Math.PI : 0), variant,
      { paint, project, snow: town.look === 'winter' });
    car.lotId = lot.id;
    car.elev = home.elev + (join.elev - home.elev) * along / length;
    town.vehicles.push(car);
    parked.push(box);
    start = along + def.length / 2 + .38;
  }
  return parked;
}
