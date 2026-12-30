import type { Building } from "../../structure/types";

export const court = "apartment-tower",
  crown = "crown-apartments",
  needle = "needle-office",
  plaza = "plaza-office-tower",
  wave = "residence-tower",
  deco = "setback-office-tower",
  pair = "twin-residence",
  union = "union-tower";

function finish(
  frame: number,
  face: number,
  glass: number,
  trim: number,
  lobby: number,
  carpet: number,
  threshold: number,
  home = false,
) {
  return { frame, face, glass, trim, lobby, carpet, threshold, home };
}
// Threshold is the first shaft storey above a podium or entrance.
const finishes = new Map([
  [court, finish(0xe4ae72, 0xad4d32, 0x57858a, 0xffe2ac, 0x215c57, 0xb58157, 1, true)],
  [crown, finish(0xffedc5, 0x4d9191, 0x47979b, 0xe2ad5f, 0x346762, 0xd4a26c, 3, true)],
  [needle, finish(0x698993, 0x192c41, 0x286087, 0xc7ded9, 0xcc6136, 0x466477, 2)],
  [plaza, finish(0xf4f5df, 0x366865, 0x50afa7, 0xc5e4dc, 0x286961, 0x718785, 3)],
  [wave, finish(0xe7f9f7, 0x224864, 0x327aa8, 0xc8e7f0, 0x226986, 0xb98b68, 1, true)],
  [deco, finish(0xebbc79, 0xae7042, 0x427775, 0xffe7ac, 0x256559, 0x866d5d, 4)],
  [pair, finish(0xf8da98, 0xa05237, 0x596778, 0x5bb19c, 0x8f3c33, 0xb47655, 1, true)],
  [union, finish(0xd2934c, 0x293965, 0x4b77ae, 0xffdb89, 0xc74930, 0x626583, 2)],
]);
// The same metal skin stays on the crown when a section tears free.
export function roofSkin(id: string, top: boolean, snow: boolean) {
  return snow ? 0xdeecef : !top ? 0xb1a18e : id === wave ? 0x859fa7 : id === deco ? 0x507974 : 0x6d737a;
}

export const has = (b: Building) => finishes.has(b.archetypeId);
export const style = (b: Building) => finishes.get(b.archetypeId)!;
export function bank(b: Building, f = 0) {
  switch (b.archetypeId) {
    case needle:
      return { x: 3, y: 3 };
    case plaza:
      return { x: 5, y: 3 };
    case union:
      return { x: 7, y: 5 };
    case deco:
      return { x: 5, y: f >= 14 ? 4 : 3 };
    case pair:
      return { x: 5, y: 6 };
    case crown:
      return { x: 4, y: 6 };
    default:
      return { x: 5, y: 6 };
  }
}
