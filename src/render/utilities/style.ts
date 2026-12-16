import type { Building } from "../../structure/types";
import { address } from "../homeStyles";
export const office = "campus-office",
  works = "public-works-office",
  pump = "pump-house",
  exchange = "telephone-exchange",
  hall = "data-hall",
  storage = "self-storage-row",
  tower = "elevated-water-tower";
const buildings = new Set([office, works, pump, exchange, hall, storage]);
export const has = (b: Building) => buildings.has(b.archetypeId);
export const cream = 0xeadcbc,
  zinc = 0xb6c2c0,
  steel = 0x455660,
  glass = 0x34596a,
  dark = 0x202d38,
  copper = 0x427d73,
  amber = 0xefad37,
  marine = 0x235375,
  terra = 0xb35332;
export function campus(b: Building) {
  if (b.name.includes("MOTEL")) return { name: "MOTEL", color: terra };
  if (b.name.includes("STORAGE")) return { name: "RENT", color: marine };
  if (b.name.includes("FACTORY")) return { name: "WORKS", color: 0xa9692e };
  return { name: "OPS", color: copper };
}
export function accent(b: Building) {
  switch (b.archetypeId) {
    case storage:
      return [0xc45624, 0x277b86, 0x365e90][Math.floor(address(b, 74) * 3)]!;
    case works:
      return copper;
    case exchange:
      return 0x916544;
    case hall:
      return address(b, 18) < 0.5 ? marine : 0x246977;
    case pump:
      return 0x9f4634;
    default:
      return campus(b).color;
  }
}
