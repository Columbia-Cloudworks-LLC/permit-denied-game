import { Grade, heightAt, type Relief } from "./elevation";
import type { Town } from "./town";

export function forBox(f: Relief, x0: number, y0: number, x1: number, y1: number,
  visit: (i: number, x: number, y: number) => void) {
  for (let y = Math.max(f.oy, Math.floor(y0)); y <= Math.min(y1, f.oy + f.rows - 1); y++)
    for (let x = Math.max(f.ox, Math.floor(x0)); x <= Math.min(x1, f.ox + f.cols - 1); x++)
      visit((y - f.oy) * f.cols + x - f.ox, x, y);
}

/** A shared lattice vertex cannot have two elevations. Resolve connected
 * party-wall pads together before grading the approaches. A quay touching
 * the water mask has a hard datum, just like the pier it stands on. */
export function weldPads(town: Town, f: Relief, keys?: Int32Array) {
  const pads = town.buildings.map(b => ({
    b, x: Math.floor(b.x), y: Math.floor(b.y),
    endX: Math.ceil(b.x + b.w * b.cellSize), endY: Math.ceil(b.y + b.d * b.cellSize),
  }));
  const unseen = new Set(pads);
  for (const pad of unseen) {
    const group = [pad];
    unseen.delete(pad);
    let wet = false, total = 0;
    for (const a of group) {
      total += a.b.elev;
      forBox(f, a.x, a.y, a.endX, a.endY, i => { if (f.grade[i] === Grade.Water) wet = true; });
      for (const b of unseen) {
        if (a.x > b.endX || b.x > a.endX || a.y > b.endY || b.y > a.endY) continue;
        unseen.delete(b);
        group.push(b);
      }
    }
    if (keys) {
      const key = (pad.y-f.oy)*f.cols + pad.x-f.ox;
      for (const a of group) forBox(f, a.x, a.y, a.endX, a.endY, i => { keys[i] = key; });
      if (wet) f.grade[key] = Grade.Water;
    }
    if (!wet && group.length === 1 && !keys) continue;
    const z = wet ? 0 : Math.fround(total / group.length);
    for (const a of group) {
      a.b.elev = z;
      forBox(f, a.x, a.y, a.endX, a.endY, i => { f.height[i] = z; });
    }
  }
}

/** A level pad can consume almost all the run to its uphill neighbor.
 * Compute the lower envelope of grade cones on the lattice, with zero
 * distance across each shared footing. The two sweep directions propagate
 * cuts through a whole block in one pass. Never raise a water sample. */
export function terrace(town: Town, f: Relief, keys: Int32Array, caps?: Float32Array) {
  const { cols, grade, height } = f;
  let changed = true;
  const constrain = (a: number, b: number, diagonal: boolean) => {
    const i = keys[a], j = keys[b];
    const road = grade[a] === Grade.Road || grade[b] === Grade.Road;
    const limit = caps ? (diagonal ? .8 : Math.min(caps[a], caps[b]))
      : diagonal ? 1.18 : road ? .405 : .82;
    if (Math.abs(height[i] - height[j]) <= limit + 1e-5) return;
    if (height[i] > height[j]) height[i] = height[j] + limit;
    else height[j] = height[i] + limit;
    changed = true;
  };
  for (let pass = 0; changed; pass++) {
    if (pass > cols + f.rows) throw Error("Terrain grading did not converge");
    changed = false;
    for (let k = 0; k < height.length; k++) {
      const i = pass % 2 ? height.length - k - 1 : k;
      if (i >= cols) constrain(i, i - cols, false);
      if (i % cols) {
        constrain(i, i - 1, false);
        if (i >= cols) constrain(i, i - cols - 1, true);
      }
    }
  }
  for (let i = 0; i < height.length; i++) height[i] = height[keys[i]];
  for (const b of town.buildings) b.elev = heightAt(f, Math.floor(b.x), Math.floor(b.y));
}
