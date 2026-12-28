import station from '../world/data/buildings/civic/fire-station/garage.layout.json';
import { jet, spotterPaint } from '../render/scenery/air';
import { dronePaint } from '../render/quadcopter';
import { moosePaint } from '../render/spruceMoose';
import { linerPaint, trailerPaint } from '../render/scenery/landmarks';
import { servicePaint, engineHeight, pumper, racer, timberBed } from '../render/scenery/service';
import { marinaPaint as boat, marinaHull, rowboat } from '../render/scenery/boats';
import {
  streetPaint,
  hotDogs,
  streetcar,
  parcelVan,
  tacos,
  smoker,
  scooter,
  foodTrailer,
} from '../render/scenery/street';
import { yardModels } from '../render/scenery/yard';
import { skipPaint, skip, deliveryBed, scrapBed } from '../render/scenery/cargo';
import { crane, cranePaint } from '../render/scenery/cranes';
import { fieldEquipment, implementPaint } from '../render/farms/equipment';
import { waterPaint as water } from '../render/farms/supply';
import { gold, red, ivory, iron, type Model } from '../render/scenery/model';
import { moose, spotter, drone, landmark } from './displayModels';
import type { VehicleSource } from '../vehicle/definitions';

// Templates are local vehicle sources, never candidates for random traffic.
// Colors are the original unshaded materials. Geometry stays with each live painter.
export interface SpecialModel {
  id: string;
  name: string;
  family: VehicleSource['family'];
  mass: number;
  paint: number | number[];
  build: (m: Model, style: number) => void;
  styles?: string[];
  scale?: number;
  heightScale?: number;
}
const machines: SpecialModel[] = [
  {
    id: 'fire-engine',
    name: 'Fire engine',
    family: 'truck',
    mass: 8,
    paint: servicePaint.engine,
    heightScale: engineHeight(station.rooms.flatMap((r) => r.contents).find((f) => f.id === 'engine-0')!.h),
    styles: ['Bay 1', 'Bay 2', 'Bay 3'],
    build: pumper,
  },
  {
    id: 'kart',
    name: 'Indoor kart',
    family: 'passenger',
    mass: 0.55,
    paint: servicePaint.kart,
    styles: ['No. 7', 'No. 11'],
    build: (m, i) => racer(m, i === 1),
  },
  {
    id: 'flatbed',
    name: 'Lumber flatbed',
    family: 'truck',
    mass: 5,
    paint: servicePaint.flatbed,
    styles: ['Three beams', 'Empty bed', 'Full load'],
    build: (m, i) => timberBed(m, [3, 0, 8][i]),
  },
  {
    id: 'dc-delivery-van',
    name: 'H Street delivery van',
    family: 'truck',
    mass: 2.7,
    paint: ivory,
    scale: 0.75,
    build: (m) => parcelVan(m, [true, true, true, true], 1),
  },
  {
    id: 'streetcar',
    name: 'H Street streetcar',
    family: 'rail',
    mass: 9,
    paint: streetPaint.tram,
    build: streetcar,
  },
  {
    id: 'austin-scooter',
    name: 'Austin scooter',
    family: 'machine',
    mass: 0.35,
    paint: streetPaint.scooter,
    build: scooter,
  },
  {
    id: 'bicycle',
    name: 'Yard bicycle',
    family: 'machine',
    mass: 0.3,
    ...yardModels['bicycle'],
    styles: ['Road', 'Step-through', 'Rear rack'],
  },
  {
    id: 'dc-lunch-cart',
    name: 'Washington lunch cart',
    family: 'machine',
    mass: 0.75,
    paint: red,
    build: hotDogs,
  },
  {
    id: 'austin-tacos',
    name: 'Austin taco trailer',
    family: 'truck',
    mass: 3,
    paint: streetPaint.tacos,
    build: tacos,
  },
  {
    id: 'austin-smoker',
    name: 'Austin barbecue smoker',
    family: 'machine',
    mass: 1,
    paint: iron,
    build: (m) => smoker(m, false),
  },
  {
    id: 'villa-trailer',
    name: 'Marisol’s food trailer',
    family: 'truck',
    mass: 4,
    paint: streetPaint.food,
    build: (m) => foodTrailer(m, [true, true, true, true, true, true]),
  },
  {
    id: 'villa-smoker',
    name: 'El Buen Corte smoker',
    family: 'truck',
    mass: 7,
    paint: gold,
    build: (m) => smoker(m, true),
  },
  {
    id: 'mine-skip',
    name: 'Uranium City mine skip',
    family: 'machine',
    mass: 1.5,
    paint: skipPaint,
    build: skip,
  },
  {
    id: 'delivery',
    name: 'Home Yard delivery trailer',
    family: 'truck',
    mass: 3,
    paint: gold,
    styles: ['Open deck', 'Freight crate'],
    build: (m, i) => deliveryBed(m, !!i),
  },
  {
    id: 'salvage',
    name: 'Salvage trailer',
    family: 'truck',
    mass: 2,
    paint: gold,
    styles: ['Loading', 'Empty', 'Full • ramp up'],
    build: (m, i) => scrapBed(m, [14, 0, 20][i]),
  },
  {
    id: 'water-trailer',
    name: 'Water trailer',
    family: 'machine',
    mass: 2.5,
    paint: water,
    styles: ['Lake', 'Marine', 'Seafoam'],
    build: (m, i) => fieldEquipment(m, i, true),
  },
  { id: 'fuel-bowser', name: 'Fuel bowser', family: 'machine', mass: 2, ...yardModels['fuel-bowser'] },
  {
    id: 'farm-implement',
    name: 'Farm implement',
    family: 'machine',
    mass: 1.5,
    paint: implementPaint,
    styles: ['Red frame', 'Green frame'],
    build: (m, i) => fieldEquipment(m, i, false),
  },
  {
    id: 'wheelbarrow',
    name: 'Wheelbarrow',
    family: 'machine',
    mass: 0.3,
    ...yardModels['wheelbarrow'],
    styles: ['Soil', 'Shovel', 'Empty'],
  },
  {
    id: 'austin-crane',
    name: 'Austin tower crane',
    family: 'machine',
    mass: 18,
    paint: cranePaint.tower,
    build: (m) => crane(m, 'tower'),
  },
  {
    id: 'pier-crane',
    name: 'Pier crane',
    family: 'machine',
    mass: 15,
    ...yardModels['pier-crane'],
  },
  {
    id: 'houston-crane',
    name: 'Houston dock crane',
    family: 'machine',
    mass: 17,
    paint: cranePaint.channel,
    build: (m) => crane(m, 'channel'),
  },
  {
    id: 'branson-trailer',
    name: 'Phase Two site office',
    family: 'truck',
    mass: 4,
    paint: trailerPaint,
    build: (m) => landmark(m, false),
  },
  {
    id: 'boat-trailer',
    name: 'Fishing boat and trailer',
    family: 'truck',
    mass: 1.8,
    ...yardModels['boat-trailer'],
    styles: ['Vermilion', 'Lagoon', 'Sunflower'],
  },
  {
    id: 'kayak-rack',
    name: 'Kayak rack',
    family: 'boat',
    mass: 0.6,
    ...yardModels['kayak-rack'],
    styles: ['Red and gold', 'Gold and teal', 'Teal and red'],
  },
  {
    id: 'outrigger-canoe',
    name: 'Outrigger canoe',
    family: 'boat',
    mass: 0.5,
    ...yardModels['outrigger-canoe'],
  },
  { id: 'cloud-boat', name: 'Clearwater skiff', family: 'boat', mass: 0.8, paint: boat[0], build: rowboat },
  {
    id: 'sailboat',
    name: 'Washington sailboat',
    family: 'boat',
    mass: 4,
    paint: boat[1],
    build: (m) => marinaHull(m, 1, boat[1]),
  },
  {
    id: 'launch',
    name: 'Washington cabin launch',
    family: 'boat',
    mass: 5,
    paint: boat[2],
    build: (m) => marinaHull(m, 2, boat[2]),
  },
  {
    id: 'yacht',
    name: 'Washington motor yacht',
    family: 'boat',
    mass: 8,
    paint: boat[0],
    build: (m) => marinaHull(m, 0, boat[0]),
  },
  {
    id: 'branson-liner',
    name: 'Ozark Queen',
    family: 'boat',
    mass: 16,
    paint: linerPaint,
    build: (m) => landmark(m, true),
  },
  {
    id: 'spotter',
    name: 'Spotter helicopter',
    family: 'machine',
    mass: 3,
    paint: spotterPaint,
    build: spotter,
  },
  {
    id: 'drone',
    name: 'Salvage drone',
    family: 'machine',
    mass: 0.35,
    paint: dronePaint,
    styles: ['Carrying scrap', 'Unloaded'],
    build: drone,
  },
  { id: 'moose', name: 'Spruce Moose', family: 'machine', mass: 21, paint: moosePaint, build: moose },
  { id: 'airliner', name: 'Flyover airliner', family: 'machine', mass: 13, paint: ivory, build: jet },
];
export const specialModels = new Map(machines.map((m) => [m.id, m]));
// These models also appear as fixed scenery with prop-specific physics.
export function propModel(id: string) {
  return id === 'parked-school-bus' ? 'bus' : id === 'car' || specialModels.has(id) ? id : undefined;
}
export function factoryPaint(spec: SpecialModel, style: number) {
  return typeof spec.paint === 'number' ? spec.paint : spec.paint[style];
}
