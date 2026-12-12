import { Rng } from "../game/rng";
import type { Building } from "../structure/types";
import type { Household } from "./household";
import type { Plan, Space } from "./neighborhoods";
import { centered } from "./parcelSpace";

/** One breakable strip per bed. The facade determines available spans,
 * the household determines the planting, and the parcel limits its extent. */
export function plantFoundation(b: Building, home: Household, space: Space, dry: boolean, rain: boolean,
  count: number, put: (p: Plan) => void) {
  if (!count) return;
  const { age, maintenance, interest, community, seed } = home;
  const rng = new Rng(seed ^ 0x65a48);
  const style = maintenance === "renovating" ? 7 : dry ? 4 : maintenance === "neglected" ? 5 :
    interest === "gardener" ? 1 : age === "new" ? 6 : maintenance === "immaculate" ?
      rng.pick([0, 0, 1, 2]) : rain && rng.chance(.62) ? 8 : maintenance === "weathered" ? 3 :
      community === "estate" ? 0 : community === "rural" ? 3 : rng.pick([0, 1, 2, 3, 6]);
  const cs = b.cellSize;
  const ground = b.grid[0]!;
  const faces = ["south", "east", "west", "north"] as const;
  for (const face of faces) {
    const along = face === "north" || face === "south", far = face === "south" || face === "east";
    const length = along ? b.w : b.d, depth = along ? b.d : b.w;
    // Only plant under real bays on the outer edge, never across a recess.
    const wall = (far ? depth - 1 : 0);
    const free = (i: number) => {
      const c = along ? ground[i]?.[wall] : ground[wall]?.[i];
      return c?.exterior[face] && (face !== "south" || !(c.doorS || c.loadingS));
    };
    const spans = [];
    for (let i = 0; i < length;) {
      if (!free(i)) { i++; continue; }
      const start = i++;
      while (i < length && free(i)) i++;
      spans.push({ start: start * cs, width: (i - start) * cs });
    }
    spans.sort((a, b) => b.width - a.width);
    nextFace: for (const { start, width } of spans) {
      const side = rng.chance(.5) ? 1 : -1;
      const longest = Math.min(width - .18, rng.range(2.5, 3.98));
      for (const len of [longest, 1.75, 1.08, .76]) {
        if (len > longest) continue;
        const thick = len < 1.2 || home.compact ? .49 : len < 2 ? .61 : .8;
        const across = (far ? depth * cs : 0) + (far ? 1 : -1) * (thick / 2 + .094);
        for (const end of [side, -side, 0]) {
          const offset = start + width / 2 + end * (width - len - .18) / 2;
          const box = along ? centered(b.x + offset, b.y + across, len, thick) :
            centered(b.x + across, b.y + offset, thick, len);
          if (!space.clear(box)) continue;
          put({ id: "foundation-bed", box, heading: along ? 0 : Math.PI / 2, variant: style });
          if (!--count) return;
          break nextFace;
        }
      }
    }
  }
}
