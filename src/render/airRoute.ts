import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import { clamp } from '../game/math';
import type { Point } from '../game/worksSites';
import type { Dozer } from '../vehicle/dozer';
import { worldToScreen } from '../world/iso';
import { headingOffset } from './drawIso';
import { Flight } from './airframe';

export type Pilot = Pick<Dozer, 'x' | 'y' | 'elev'>;
export type Track = ReturnType<typeof flightTrack>;
export type Aircraft = 'hornet' | 'warthog' | 'spirit';
export const ease = (n: number) => {
  const t = clamp(n, 0, 1);
  return t * t * (3 - 2 * t);
};

// A correction must be on the same side throughout the flyby. Otherwise
// steering across a flight path could make the aircraft change lanes in a
// single frame. Keys belong to active orders only, never to the simulation.
const sides = new WeakMap<Point, Map<number, number>>();

/** Route a low pass around the cab in projection. Work in units of a
 * combined wing + cab footprint, not physical screen pixels. A side-on
 * pass can climb. A head-on pass has to bank out to clear the driver.
 * The correction is applied to the aircraft in world space, so its muzzle,
 * shadow, passengers and wakes follow the manoeuvre automatically. */
export function clearance(
  key: Point,
  heading: number,
  driver: Pilot | undefined,
  width: number,
  height: number,
  lane = 0
) {
  if (!driver) return (p: Point, z: number) => ({ ...p, z });
  const cab = worldToScreen(driver.x, driver.y, (driver.elev ?? 0) + 0.8);
  const travel = worldToScreen(Math.cos(heading), Math.sin(heading));
  const len = Math.hypot(travel.x / width, travel.y / height);
  const vx = travel.x / width / len,
    vy = travel.y / height / len;
  let plan = sides.get(key);
  if (!plan) sides.set(key, (plan = new Map()));
  return (p: Point, z: number) => {
    const here = worldToScreen(p.x, p.y, z);
    const dx = (here.x - cab.x) / width,
      dy = (here.y - cab.y) / height;
    const along = dx * vx + dy * vy;
    const across = dy * vx - dx * vy;
    // Keep the centre of the turn broad enough to read at 30 fps.
    const approach = ease((3.35 - Math.abs(along)) / 2.12);
    if (approach === 0) return { ...p, z };
    let side = plan.get(lane);
    if (side === undefined) {
      side = Math.abs(across) < 0.18 ? (vx > 0 ? -1 : 1) : Math.sign(across);
      plan.set(lane, side);
    }
    const room = across * side;
    const turn = side * approach * clamp(1.21 - room, 0, 2.5) * ease((room + 2.7) / 1.46);
    const horizontal = (-turn * vy * width) / (2 * ISO_W);
    const vertical = turn * vx * height;
    // A downward screen correction crosses in front of the driver on
    // the ground plane instead of diving an aircraft into a rooftop.
    const forward = Math.max(0, vertical) / (2 * ISO_H);
    return { x: p.x + horizontal + forward, y: p.y - horizontal + forward, z: z - Math.min(0, vertical) / ISO_Z };
  };
}

export interface Route {
  center: Point;
  ground: number;
  heading: number;
  type: Aircraft;
  driver?: Pilot;
  // Height and lateral separation are independent of the impact geometry.
  lane?: number;
  spread?: number;
  stagger?: number;
  tight?: boolean;
}

/** Time is in fixed simulation ticks relative to the centre impact. The
 * history is analytic, so a paused frame, a replay and a slow frame all
 * agree about where the wings and cannon were when a round departed. */
export function flightTrack(route: Route) {
  const { center, ground, heading, type, driver, lane = 0, spread = 0, stagger = 0, tight = false } = route;
  const wing = type === 'spirit',
    cf = type === 'hornet';
  const k = (wing ? 0.208 : cf ? 0.38 : 0.378) * (tight ? 0.91 : 1);
  // An end-on run can hide the detonation even with the cab safely
  // elsewhere. Plan the smaller impact corridor first. The driver has
  // final priority when the two protected areas meet.
  const mark = { x: center.x, y: center.y, elev: ground };
  const aim = clearance(mark, heading, mark, wing ? 170 : 135, wing ? 95 : 81);
  const clear = clearance(center, heading, driver, wing ? 227 : 174, wing ? 125 : 105, lane);
  const position = (frame: number) => {
    // The heavy wing accelerates into release, staying clear of the first
    // fighters as it enters a second, independently scheduled strike.
    const entry = 3.6 * ease((-frame - 42) / 58);
    const x = (wing ? (frame + 42) * 0.49 - 5.8 + entry : frame * 0.5 - (cf ? 7.62 : 7.45)) + stagger;
    const outbound = Math.max(0, x - 0.6);
    const inbound = Math.min(0, x + 8);
    const side = spread < 0 ? -1 : 1;
    const bend = side * (wing ? -0.0039 : 0.0094) * outbound ** 2;
    const y = (wing ? -0.5 : -1.08) + spread + bend;
    const floor = (wing ? 14.35 : cf ? 11.36 : 10.46) + lane;
    const z = ground + floor + (wing ? 0.0084 : 0.011) * outbound ** 2 + (wing ? 0.003 : 0.007) * inbound ** 2;
    const line = aim(headingOffset(center.x, center.y, heading, x, y), z);
    return clear(line, line.z);
  };
  const pose = (frame: number) => {
    const p = position(frame);
    const before = position(frame - 2),
      after = position(frame + 2);
    const dx = after.x - before.x,
      dy = after.y - before.y;
    const yaw = Math.atan2(dy, dx);
    const dive = Math.atan2(after.z - before.z, Math.hypot(dx, dy));
    const phase = frame + stagger * 2;
    const attack = wing ? 0 : (1 - ease((phase - 6) / 19)) * 0.148;
    const pitch = clamp(dive - attack, -0.37, 0.46);
    const peel = ease((phase - 11) / 25);
    const bank = wing
      ? -0.19 + 0.32 * Math.sin((phase + 42) / 28) + peel * 0.24
      : (spread < 0 ? -1 : 1) * ((cf ? 0.46 : 0.34) * Math.sin(phase * 0.042 + 0.74) - peel * 0.65);
    return new Flight(p, p.z, yaw, bank, pitch, k);
  };
  // Choose a side from the midpoint before sampling any wake or shadow.
  position(0);
  return { position, pose };
}
