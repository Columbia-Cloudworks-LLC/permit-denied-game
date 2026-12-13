import { contactPlane, heightAt, type Relief } from "../world/elevation";
import { worldToScreen } from "../world/iso";

type Point = { x: number; y: number; z?: number };

// Like the daylight scope, only synchronous ground paint sees this receiver.
// Building art, deck shadows and simulation always use their own coordinate frame.
let receiver: Relief | undefined;
export function onGround<T>(field: Relief, paint: () => T): T {
  const previous = receiver;
  receiver = field;
  try { return paint(); }
  finally { receiver = previous; }
}
export const currentGround = () => receiver;
let tangent: ((x: number, y: number) => number) | undefined;

/** A single contact plane keeps the track assembly rigid when cresting a bank. */
export function onTracks(field: Relief, d: { x: number; y: number; heading: number }, paint: () => void) {
  const { pitch, roll } = contactPlane(field, d.x, d.y, d.heading);
  const c = Math.cos(d.heading), s = Math.sin(d.heading), z = heightAt(field, d.x, d.y);
  const previous = tangent;
  tangent = (x, y) => z + (x - d.x) * (c * pitch - s * roll) + (y - d.y) * (s * pitch + c * roll);
  try { onGround(field, paint); }
  finally { tangent = previous; }
}

export const groundZ = (x: number, y: number) => tangent ? tangent(x, y) : receiver ? heightAt(receiver, x, y) : 0;
export const groundPoint = (x: number, y: number, z = 0) => worldToScreen(x, y, groundZ(x, y) + z);

/** Split outlines at a subcell cadence, including long lot boundaries and cut road shoulders. */
export function drape(points: readonly Point[], offset = 0): number[] {
  let a = points[points.length - 1];
  const result: number[] = [];
  for (const b of points) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const z = (a.z ?? 0) * (1 - t) + (b.z ?? 0) * t;
      const p = groundPoint(a.x + dx * t, a.y + dy * t, z + offset);
      result.push(p.x, p.y);
    }
    a = b;
  }
  return result;
}
