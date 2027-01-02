import { contactPlane, heightAt, type Relief } from "../world/elevation";
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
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
export function onTracks(
  field: Relief | undefined,
  d: { x: number; y: number; heading: number; elev?: number; deckId?: string; gradePitch?: number },
  paint: () => void,
  bed?: { z: number; pitch: number; roll: number },
) {
  const plane = d.deckId || !field ? { pitch: d.gradePitch ?? 0, roll: 0 } : contactPlane(field, d.x, d.y, d.heading);
  const pitch = plane.pitch + (bed?.pitch ?? 0), roll = plane.roll + (bed?.roll ?? 0);
  const c = Math.cos(d.heading), s = Math.sin(d.heading);
  const z = (d.deckId ? d.elev! : field ? heightAt(field, d.x, d.y) : 0) + (bed?.z ?? 0);
  const previous = tangent;
  tangent = (x, y) => z + (x - d.x) * (c * pitch - s * roll) + (y - d.y) * (s * pitch + c * roll);
  try {
    if (field) onGround(field, paint);
    else paint();
  } finally { tangent = previous; }
}

export const groundZ = (x: number, y: number) => tangent ? tangent(x, y) : receiver ? heightAt(receiver, x, y) : 0;
export const groundPoint = (x: number, y: number, z = 0) => worldToScreen(x, y, groundZ(x, y) + z);

/** Clip in plan before projection. Clamping only the height sampler
 * leaves pavement, striping and cast shadows hanging beyond the cut. */
function clipped(points: readonly Point[], f: Relief) {
  const xmax = f.ox + f.cols - 1, ymax = f.oy + f.rows - 1;
  let inside = 0;
  for (; inside < points.length; inside++) {
    const p = points[inside];
    if (p.x < f.ox || p.x > xmax || p.y < f.oy || p.y > ymax) break;
  }
  if (inside === points.length) return points;
  for (const [axis, bound, sign] of [["x",f.ox,1],["x",xmax,-1],["y",f.oy,1],["y",ymax,-1]] as const) {
    const out: Point[] = [];
    let a = points.at(-1)!;
    for (const b of points) {
      const da = sign * (a[axis] - bound), db = sign * (b[axis] - bound);
      if (da * db < 0) {
        const t = da / (da - db);
        out.push({x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, z:(a.z ?? 0)*(1-t)+(b.z ?? 0)*t});
      }
      if (db >= 0) out.push(b);
      a = b;
    }
    if (out.length < 3) return [];
    points = out;
  }
  return points;
}

/** Split outlines at a subcell cadence, including long lot boundaries and cut road shoulders. */
export function drape(points: readonly Point[], offset = 0, out?: number[]): number[] {
  if (receiver && !tangent) points = clipped(points, receiver);
  return drapeUnclipped(points, offset, out);
}

/** Visual continuations can cross the survey line. Height still clamps to the edge. */
export function drapeUnclipped(points: readonly Point[], offset = 0, result: number[] = []): number[] {
  let a = points[points.length - 1];
  let cursor = 0;
  for (const b of points) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2));
    const za = a.z ?? 0, zb = b.z ?? 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const z = za * (1 - t) + zb * t;
      const x = a.x + dx * t, y = a.y + dy * t;
      result[cursor++] = (x-y)*ISO_W;
      result[cursor++] = (x+y)*ISO_H - (groundZ(x,y) + (z + offset))*ISO_Z;
    }
    a = b;
  }
  if (result.length !== cursor) result.length = cursor;
  return result;
}
