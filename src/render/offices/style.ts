import { style as tower } from "../skyline/style";
import type { Building } from "../../structure/types";

export const slab = "office-slab-eight",
  twins = "twin-office-building",
  court = "stepped-office-block",
  archive = "office-compact-twelve",
  exchange = "office-stepped-ten",
  studio = "mid-rise-office-slab";
export const ink = 0x18232c,
  graphite = 0x38414b,
  gold = 0xeab75d,
  pale = 0xfff0cb,
  white = 0xe0edf0,
  steel = 0x97aab2,
  cedar = 0xb9643e,
  jade = 0x398681,
  ochre = 0xc58740;

function finish(frame: number, face: number, glass: number, trim: number, lobby: number, carpet: number) {
  return { frame, face, glass, trim, lobby, carpet };
}
const palette = new Map([
  [slab, finish(0xb7d7d5, 0x31898a, 0x7cc4c4, 0xf1fff5, 0x2a837d, 0x527989)],
  [twins, finish(0x2e3742, 0x16232f, 0x537897, 0xbd985c, 0xc95c37, 0x455c72)],
  [archive, finish(0xc75d38, 0x8d392b, 0x55808d, 0xffbf73, 0x165458, 0x797c67)],
  [exchange, finish(0xf1dcb1, 0xb59a78, 0x53747b, 0x4da292, 0x9a4231, 0x6d727b)],
  [studio, finish(0xe2ceb2, 0x8c857a, 0x596773, 0xe57537, 0xc25531, 0x7a858e)],
  [court, finish(0xcd9a6c, 0x6c463a, 0x437474, 0xdac296, 0x427460, 0x6d8172)],
]);
export const has = (b: Building) => palette.has(b.archetypeId);
export const finishOf = (b: Building) => palette.get(b.archetypeId) ?? tower(b);

// These six concrete cores have one rectangular run per storey. Reuse the
// authored setbacks even after local damage has split the wall spans.
export function bounds(b: Building, f: number) {
  return b.coreCollapse!.floors[f]!;
}
export const mid = (b: Building) => Math.floor(b.w / 2);
export function core(b: Building) {
  const x = mid(b),
    y = Math.floor((b.d - 1) / 2);
  return { x, y };
}
