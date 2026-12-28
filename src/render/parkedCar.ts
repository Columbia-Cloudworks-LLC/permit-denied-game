import type { Graphics } from 'pixi.js';
import type { InteriorFixture, Prop } from '../structure/types';
import { displayVehicle } from '../vehicle/runtime';
import { vehicleDefinition } from '../vehicle/definitions';
import { drawWorldPoly } from './drawIso';
import { daylight } from './lighting';
import { vehicleFaces } from './modularVehicle';
import { shade } from './palette';

// Parked props retain their original supports, impact boxes and salvage rules.
// Only the artwork is shared. Resolve depth once for repeated parking stalls.
const hues = [0xa3372b, 0xe7e5d9, 0x307199, 0x56616b, 0xd19a39, 0x627c61];
const cache = new Map<string, ReturnType<typeof vehicleFaces>>();
let light = '';
function parked(
  g: Graphics,
  id: 'car' | 'hatchback' | 'pickup' | 'bus',
  heading: number,
  paint: number | undefined,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  height: number,
  crush: number,
  alpha: number,
  tint = 1,
) {
  const sun = daylight().key;
  if (light !== sun) {
    cache.clear();
    light = sun;
  }
  const key = [id, heading, paint].join(':');
  let faces = cache.get(key);
  if (!faces) {
    const model = displayVehicle(id, heading);
    if (paint !== undefined) model.residential = { paint, project: false, snow: false };
    faces = vehicleFaces(model, undefined, true);
    // Props can be nudged to arbitrary angles. Keep only a small set of stills.
    if (cache.size >= 32) cache.delete(cache.keys().next().value!);
    cache.set(key, faces);
  }
  const body = vehicleDefinition(id),
    k = Math.min(Math.max(w, d) / body.length, Math.min(w, d) / body.width),
    up = Math.min(k, height / body.height) * (1 - crush * 0.55);
  for (const face of faces) {
    const corners = face.points.map((p) => ({ x: x + p.x * k, y: y + p.y * k, z: z + p.z * up }));
    drawWorldPoly(g, corners, tint === 1 ? face.color : shade(face.color, tint), alpha);
  }
}

export function drawParkedProp(g: Graphics, p: Prop, art?: import('../world/catalog').VehicleArt) {
  const school = p.assetId === 'parked-school-bus',
    display = p.assetId === 'interior-show-car';
  const h = p.heading + p.pose.roll + (display ? Math.PI / 2 : 0);
  parked(
    g,
    school ? 'bus' : 'car',
    h,
    art?.color ?? (school ? undefined : display ? 0xb52c26 : hues[Math.abs(p.id) % hues.length]),
    p.x + p.w / 2 + p.pose.leanX * p.pose.lean * 0.35,
    p.y + p.d / 2 + p.pose.leanY * p.pose.lean * 0.35,
    p.elev,
    p.w,
    p.d,
    (school ? 1.47 : display ? 1.5 : 0.9) * (art?.sz ?? 1),
    p.pose.crush,
    1,
    p.scorched ? 0.31 : 1,
  );
}
export function drawParkedFixture(g: Graphics, f: InteriorFixture, z: number, alpha: number) {
  const display = f.kind === 'show-car',
    n = Math.abs(f.id + f.floor * 2);
  const heading = display ? f.heading + Math.PI / 2 : (f.d > f.w ? Math.PI / 2 : 0) + (n % 2 ? 0 : Math.PI);
  parked(
    g,
    display ? 'car' : n % 3 === 0 ? 'pickup' : n % 3 === 1 ? 'car' : 'hatchback',
    heading,
    display ? 0xb52c26 : hues[n % hues.length],
    f.x + f.w / 2,
    f.y + f.d / 2,
    z,
    f.w,
    f.d,
    f.h,
    f.pose.crush,
    alpha,
  );
}
