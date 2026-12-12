import { getAsset } from "./catalog";
import type { Household } from "./household";
import type { Frame, Plan, Space } from "./neighborhoods";
import { centered, overlaps, type Rect } from "./parcelSpace";

const quarter = Math.PI / 2;
const span = (box: Rect) => Math.max(box.w, box.d);

/** Shared even if the runs start at different corners or have unequal lengths.
 * End-to-end continuations on the same line are fine. */
export function parallelBoundary(a: Rect, b: Rect) {
  const east = a.w > a.d;
  if ((b.w > b.d) !== east) return false;
  const dx = Math.abs(a.x - b.x + (a.w - b.w) / 2);
  const dy = Math.abs(a.y - b.y + (a.d - b.d) / 2);
  return (east ? dy : dx) < 2 && (east ? dx : dy) < (span(a) + span(b)) / 2 - .001;
}

function oriented(x: number, y: number, length: number, width: number, heading: number) {
  return Math.abs(Math.sin(heading)) > .5 ? centered(x, y, width, length) : centered(x, y, length, width);
}

/** Side runs always face into the property (+local Y). Leave a pedestrian
 * approach beyond the end post and protect it from later garden dressing. */
export function gateClearance(box: Rect, heading: number, gate: 1 | -1) {
  const c = Math.round(Math.cos(heading)), s = Math.round(Math.sin(heading));
  const step = gate * (span(box) / 2 + .66);
  return oriented(box.x + box.w / 2 + c * step - s * .45, box.y + box.d / 2 + s * step + c * .45, 1.2, 1.02, heading);
}

/** Trace one open perimeter in order, from a street end to the back and
 * down the opposite side. Select a connected window within the prop budget.
 * This also covers clipped parcels and windows ending at an existing shed.
 * The first lot to build a shared run owns its only set of collision bodies. */
export function fenceRun(profile: Pick<Household, "fence" | "seed" | "maintenance">,
  f: Pick<Frame, "world" | "axis" | "width" | "depth">, space: Space, hand: number, budget: number, put: (p: Plan) => void) {
  const id = profile.fence!, t = getAsset(id).footprint.d;
  const variant = id === "privacy-fence" && profile.maintenance === "immaculate" ? 3 :
    profile.maintenance === "renovating" ? 2 : profile.seed % 3;
  const center = f.world(0, f.depth / 2);
  const lot = oriented(center.x, center.y, f.width, f.depth, f.axis * quarter);
  const near = space.panels.filter(p => overlaps(lot, p, 2));
  const sideDepth = Math.min(f.depth * .72, f.depth - 2.5);
  let best: Plan[] = [], score = 0;

  // Check a whole side, including its nominal edge, before subdividing it.
  // Moving the run inward to clear an obstruction cannot bypass the neighbour.
  function edge(side: number, inset: number, along: number) {
    const heading = (f.axis + side) * quarter;
    const at = (offset: number, length: number, margin: number) => {
      const half = f.width / 2 - margin;
      const a = f.world(side ? side * half : hand * (half - offset),
        f.depth - margin - (side ? offset + t / 2 : 0));
      return oriented(a.x, a.y, length, t, heading);
    };
    const n = Math.ceil(along / 3.32), length = along / n;
    if (along < 1.4 || length < 1.4) return [null];
    const edgeLength = side ? along : f.width - .48;
    const outer = at(edgeLength / 2, edgeLength, .24), inner = at(along / 2, along, inset);
    if (near.some(b => parallelBoundary(b, outer) || parallelBoundary(b, inner))) return [null];
    return Array.from({ length: n }, (_, i) => {
      const box = at(length * (i + .5), length - .008, inset);
      return space.clear(box, false, .035) ? { id, box, heading, variant } : null;
    });
  }

  for (const inset of [.24, .51, .82]) {
    if (f.width - inset * 2 < 2.1 || sideDepth < 1.4) continue;
    const path = [...edge(hand, inset, sideDepth).reverse(), ...edge(0, inset, f.width - inset * 2),
      ...edge(-hand, inset, sideDepth)];
    const run: Plan[] = [];
    for (const p of path) {
      if (!p) { run.length = 0; continue; }
      run.push(p);
      if (run.length > budget) run.shift();
      if (run.length < 2) continue;
      let value = -inset * 3;
      for (const [i, a] of run.entries()) {
        value += span(a.box) * (a.heading === f.axis * quarter ? 1.1 : 1);
        if (i && a.heading !== run[i - 1]!.heading) value += 2;
      }
      if (value > score) { score = value; best = run.slice(); }
    }
    if (best.length === budget && best.some(p => p.heading === f.axis * quarter)) break;
  }

  if (id !== "stone-wall" && best.length) {
    for (const p of [best[0]!, best[best.length - 1]!]) {
      if (p.heading === f.axis * quarter) continue;
      const gate = p.heading > f.axis * quarter ? -1 : 1;
      const { box, heading } = p;
      const length = Math.min(1.86, span(box)), shift = gate * (length - span(box)) / 2;
      const leaf = oriented(box.x + box.w / 2 + shift * Math.cos(heading),
        box.y + box.d / 2 + shift * Math.sin(heading), length, t, heading);
      // A clipped, side-only run can start at its rear end. Never shorten
      // that end away from its neighbour when trying the second candidate.
      const adjacent = p === best[0] ? best[1]! : best[best.length - 2]!;
      if (!overlaps(leaf, adjacent.box, .03)) continue;
      const approach = gateClearance(leaf, heading, gate);
      if (!space.clear(approach, false, .04) || best.some(q => q !== p && overlaps(q.box, approach))) continue;
      p.box = leaf;
      p.gate = gate;
      space.occupied.push(approach);
      break;
    }
  }
  for (const p of best) { put(p); space.panels.push(p.box); }
  return best.length;
}
