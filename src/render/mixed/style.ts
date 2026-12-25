import { impactWear, type Cell, type Building } from "../../structure/types";
import { address } from "../homeStyles";

export const bakery = "bakery-walkup",
  brew = "brick-brewpub",
  corner = "corner-shop",
  tap = "corner-taproom",
  hotel = "hotel-podium",
  lofts = "laundry-lofts",
  market = "market-apartments",
  river = "rivertown",
  shop = "storefront";
export const iron = 0x233239,
  shadow = 0x19232c,
  brass = 0xe2ad53,
  limestone = 0xf2dfb7,
  slate = 0x485762,
  copper = 0x49877d,
  oak = 0xb97847,
  ivory = 0xffefd2,
  terra = 0xab5036,
  leaf = 0x678447;
export interface Finish {
  brick: number;
  paint: number;
  trim: number;
  sign: string;
  door: number;
}
function finish(brick: number, paint: number, trim: number, sign: string, door: number): Finish {
  return { brick, paint, trim, sign, door };
}
const tenants = [
  finish(0xc48756, 0x2c6373, limestone, "BOOKS", 2),
  finish(0xddd0a5, 0x96382e, 0xebe3ca, "DELI", 1),
  finish(0x894437, 0x22665c, 0xd8bb8a, "FLORA", 2),
  finish(0x96765d, 0x425466, 0xe4c788, "MART", 2),
];
const styles = new Map<string, Finish>([
  [bakery, finish(0xb9593c, 0x24635e, 0xf2dbab, "BREAD", 2)],
  [brew, finish(0xcf965e, 0x413132, 0xf1cf90, "BREW", 1)],
  [corner, finish(0xd09051, 0xa83928, 0xf9e6bc, "FOOD", 0)],
  [tap, finish(0xede2c3, 0x17594b, 0xf4c472, "TAP", 1)],
  [hotel, finish(0xd4b791, 0x19505c, 0xffedce, "HOTEL", 5)],
  [lofts, finish(0x914d39, 0x207590, 0xc0aa87, "WASH", 4)],
  [market, finish(0xdaac74, 0x286440, 0xf7dda8, "FRESH", 3)],
  [river, finish(0x9f4132, 0x254d50, 0xffe6b3, "WHARF", 2)],
  [shop, tenants[0]!],
]);
export function has(b: Building) {
  return styles.has(b.archetypeId);
}
// Glass gives way before the frame. Use the same thresholds as the facade cache.
export function openBay(c: Cell) {
  return !c.floor && (c.exterior.south || c.exterior.east) && (c.state === "cracked" || impactWear(c.hp, c.maxHp) > 0);
}
export function openShop(b: Building) {
  return b.cells.some(c => c.hp > 0 && openBay(c));
}
export function style(b: Building) {
  if (b.archetypeId !== shop) return styles.get(b.archetypeId)!;
  if (b.name.includes("STATION")) return tenants[3]!;
  return tenants[Math.floor(address(b, 45) * tenants.length)]!;
}
