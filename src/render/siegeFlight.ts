import type { Graphics } from 'pixi.js';
import type { Closing } from '../sim/capitolSiege';
import type { Dozer } from '../vehicle/dozer';
import { worldToScreen } from '../world/iso';
import { Flight, type Airframe } from './airframe';
import { helicopter, transportModel } from './airlift';
import { flightTransform } from './freewayFlight';
import { sling } from './airRigging';
import { headingOffset } from './drawIso';
import { airSupport, cannon, line } from './commandFlight';
import { clamp } from '../game/math';
import { clearance, ease, type Pilot } from './airRoute';

const transports: Airframe[] = [];
const release = 4.95;

function relief(g: Graphics, e: Closing, shadowOnly: boolean, driver: Pilot) {
  const t = e.time,
    approach = t * 16 - 43;
  const runway = clearance(e, -1.18, driver, 275, 147)({ x: e.x + approach * 0.41, y: e.y - approach }, e.z + 17.5);
  const f = new Flight(runway, runway.z, -1.18, 0.1 * Math.sin(t), 0.03, 0.59);
  const model = (transports[0] ??= transportModel(false));
  if (shadowOnly) f.shadow(g, model, e.z);
  else f.paint(g, model, t);
  if (t < 0.2 || t > 6.44) return;
  for (const side of [-1, 1]) {
    const axis = side > 0 ? -0.27 : Math.PI - 0.27;
    const p = clearance(
      e,
      axis,
      driver,
      163,
      98,
      side
    )(
      {
        x: e.x + (-41 + t * 12) * side,
        y: e.y + side * (8 - 1.3 * Math.cos(t)),
      },
      e.z + 8.5 + side * 0.62
    );
    const gunship = new Flight(p, p.z, axis, 0.11 * Math.sin(t * 1.5 + side), -0.13, 0.414);
    if (!shadowOnly && t > 1.7 && t < 5.7 && (t * 9) % 1 > 0.34)
      cannon(
        g,
        gunship.point(3.5, 0, -0.68),
        worldToScreen(e.x + 2.83 * Math.sin(t * 6), e.y, e.z + 0.63),
        Math.floor(t * 60),
        0xffaa46
      );
    helicopter(g, gunship, t, e.z, shadowOnly);
  }
}

// The two escorts trail the lifting boat. Preserve the real two-axis
// departure and sample it several ticks back to draw curved smoke in air.
function honorFlight(g: Graphics, e: Closing, d: Dozer, shadowOnly: boolean) {
  const t = e.time;
  const escort = (when: number, side: number) => {
    const approach = Math.max(0, 8.55 - when),
      peel = Math.max(0, when - 10.12);
    const fraction = Math.max(0, when - release) / (t - release);
    const origin = { x: e.x + (d.x - e.x) * fraction ** 2, y: e.y + (d.y - e.y) * fraction ** 2 };
    const height = (d.elev ?? e.z) - Math.min(15, 5.2 * (t - release)) + Math.min(15, 5.2 * (when - release));
    const q = headingOffset(
      origin.x,
      origin.y,
      -1.74,
      -3.18 - 9.8 * approach ** 2 + 5.4 * peel ** 2,
      side * (13.68 + 7.4 * peel ** 2)
    );
    const yaw = Math.atan2(14.8 * peel, (2 * Math.hypot(d.x - e.x, d.y - e.y)) / (t - release) + 10.8 * peel);
    const bank = side * (0.14 + 0.055 * Math.sin(when * 2.45) - 0.83 * ease(peel / 0.91));
    const z = height + 4.56 + 1.29 * side + 0.32 * Math.sin(when * 2 + side) + peel ** 2 * 2.26;
    return { ...q, z, angle: -1.74 + side * yaw, bank };
  };
  for (const side of [-1, 1]) {
    const lead = escort(t, side);
    if (!shadowOnly) {
      const point = (i: number) => {
        const tail = escort(t - i / 46, side);
        const p = headingOffset(tail.x, tail.y, tail.angle, -1.79, side * 0.07 * i);
        return worldToScreen(p.x, p.y, tail.z + 7.5 - 0.038 * i);
      };
      const paint = side > 0 ? 0xd44343 : 0x377eac;
      let last = point(0);
      for (let i = 1; i <= 19; i++) {
        const next = point(i),
          alpha = (1 - i / 20) ** 1.24 * ease((t - 6.18) * 2);
        line(g, last, next, paint, 4.7 + i * 1.53, alpha * 0.19);
        line(g, last, next, paint, 3.1 + i * 0.68, alpha * 0.71);
        line(g, last, next, 0xfff6e7, 0.81 + i * 0.22, alpha * 0.61);
        last = next;
      }
    }
    airSupport(g, { ...lead, ground: e.z, age: t * 60, kind: 'strafe' }, lead.bank, shadowOnly);
  }
}

/** The winch passes above the machine on the simulation's snap tick.
 * From that instant the aircraft leads the accelerating load along its
 * actual river or county departure bearing. No second copy of the dozer. */
export function rescueFlight(e: Closing, d: Dozer) {
  const t = e.time,
    inbound = Math.max(0, release - t),
    outbound = Math.max(0, t - release);
  const turn = 1 - Math.exp(-outbound * 0.93);
  const bearing = e.north ? Math.atan2(-5.5, -0.95) : -Math.PI * 0.75;
  const h = -1.46 + (bearing + 1.46) * turn;
  const lead = 0.42 - 5.2 * inbound - 4.22 * inbound * inbound + 4.84 * (1 - Math.exp(-outbound * 1.13));
  const sway = 0.53 * Math.sin(outbound * 2.47) * Math.exp(-outbound * 0.42);
  const bank = 0.093 * Math.sin(t * 1.42) + 0.214 * Math.sin(turn * Math.PI);
  const pitch = -0.045 + 0.151 * turn;
  // Resolve the belly hardpoint first. After contact the bridle eye and
  // the winch stay one cable length apart as the aircraft pulls ahead.
  const length = 9.43;
  const drop = inbound
    ? Math.sqrt(length ** 2 - 0.42 ** 2) + inbound * 1.34
    : Math.sqrt(length ** 2 - lead ** 2 - sway ** 2);
  const winch = headingOffset(d.x, d.y, h, lead, sway);
  const block = (d.elev ?? 0) + 0.81 + 2.05;
  const local = new Flight({ x: 0, y: 0 }, 0, h, bank, pitch, 0.64).hardpoint(0, 0, -2.26);
  return new Flight({ x: winch.x - local.x, y: winch.y - local.y }, block + drop - local.z, h, bank, pitch, 0.64);
}

export function flyover(g: Graphics, e: Closing, d: Dozer, escort = false, shadowOnly = false) {
  const t = e.time;
  if (!e.won) return relief(g, e, shadowOnly, d);
  if (t <= 2.1) return;
  if (escort && t > 6.1) honorFlight(g, e, d, shadowOnly);
  const f = rescueFlight(e, d);
  const model = (transports[1] ??= transportModel(true));
  if (shadowOnly) {
    f.shadow(g, model, e.z);
    const lift = (t - release) / 0.89;
    if (lift > 0 && lift < 1)
      for (let i = 0; i < 14; i++) {
        const q = headingOffset(e.x, e.y, i * 2.39996, 1.4 + lift * (1.2 + (i % 4)), 0);
        const p = worldToScreen(q.x, q.y, e.z + 0.31 * lift);
        const size = 6 + 15 * lift;
        g.ellipse(p.x, p.y, size, size * 0.47).fill({
          color: i % 2 ? 0xdbc99b : 0xdce9eb,
          alpha: 0.22 * Math.sin(Math.PI * lift),
        });
      }
    return;
  }
  if (t > 3.58) {
    const u = ease((t - 3.58) / (release - 3.58));
    const lift = d.fall && flightTransform(d);
    sling(
      g,
      f.point(0, 0, -2.26),
      d,
      d.heading,
      (d.elev ?? 0) + 0.81,
      0.75,
      0.62,
      u,
      2.05,
      ease((t - 3.69) / 0.64),
      lift && ((x,y,z)=>{
        const corner=lift(x,y,z-(d.elev ?? 0));
        return worldToScreen(corner.x,corner.y,corner.z);
      })
    );
    const snap = clamp(1 - Math.abs(t - release) / 0.14, 0, 1);
    if (snap > 0) {
      const p = worldToScreen(d.x, d.y, (d.elev ?? 0) + 2.86);
      g.circle(p.x, p.y, 6 + snap * 4).fill({ color: 0xffde82, alpha: 0.51 * snap });
    }
  }
  f.paint(g, model, t);
  f.lamp(g, [-1.01, -16.95, 1.94], 0xff544b);
  f.lamp(g, [-1.01, 16.95, 1.94], 0x64ffce);
}
