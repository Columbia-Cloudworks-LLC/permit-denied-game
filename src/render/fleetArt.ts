import type { VehicleState } from '../vehicle/types';
import type { PartSkin } from './modularVehicle';
import { Model, roadWheel } from './fleetGeometry';
import { commercial } from './commercialVehicles';
import { infrastructure } from './railAndWater';
import { equipment } from './equipmentVehicles';

export function drawFleetPart(m: PartSkin, v: VehicleState, road: boolean): boolean {
  const { id, family } = m.d;
  if (
    id === 'car' ||
    id === 'pickup' ||
    id === 'hatchback' ||
    id === 'state-interceptor' ||
    id === 'police-cruiser'
  )
    return false;
  if (m.s.detached && (m.p.role === 'glass' || m.p.shape === 'wheel')) return false;
  if (m.p.shape === 'wheel' && (family === 'truck' || id === 'forklift')) {
    roadWheel(m, v, road);
    return true;
  }
  const model = new Model(m, v, road);
  const painted =
    family === 'rail' || family === 'boat'
      ? infrastructure(model)
      : family === 'truck'
        ? commercial(model)
        : equipment(model);
  model.finish();
  return painted;
}
