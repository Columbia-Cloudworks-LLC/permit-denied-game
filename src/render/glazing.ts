import type { Building, Cell } from "../structure/types";
import { mixHex } from "./drawIso";
import { daylight, type WallFace } from "./lighting";
import { PAL } from "./palette";

// The reflection field is continuous in building coordinates. The two waves
// suggest a sloping skyline and a broad vertical break in the street opposite.
// Neither depends on the camera, the visibility of the neighbours or span splits.
export function glazing(b: Building, face: WallFace, floor: number, bay: number, cracked = false) {
  if (cracked || b.powerOut) return { base: cracked ? PAL.glass : PAL.glassDead, glint: 0, blind: 0 };
  const sun = daylight(), south = face === "south";
  const facing = south ? sun.y : sun.x;
  const height = (floor + .5) / b.floors;
  const phase = b.x * .83 + b.y * 1.37 + (south ? 0 : 3);
  const sky = Math.sin(bay * .54 + floor * .27 + phase);
  const reveal = Math.max(0, Math.sin(bay * .82 - floor * .14 + phase * 2));
  const industrial = b.kind === "industrial";
  const retail = floor === 0 && (b.theme === "storefront" || b.theme === "corner");
  const office = b.floors >= 5 || b.construction.skin === "glass";
  const row = Math.floor(bay / (office ? 4 : 2));
  const room = Math.sin(phase + floor * 4.37 + row * 2.31);
  const blind = industrial || retail || room < .61 ? 0 : room > .92 ? .43 : .23;
  const reflect = .18 + .36 * height + .105 * sky + .072 * room + (retail ? .09 : 0);
  const inside = room < -.79 ? 0x172736 : industrial ? 0x354441 : office ? 0x23384e : 0x303d49;
  const blue = mixHex(inside, south ? 0x89b5cf : 0x9fd0dd, reflect);
  // Break the warm band into groups. At grazing incidence even an empty
  // office reflects the sun, while the opposite face still reads as sky.
  const beam = Math.max(0, Math.min(1, facing * 2.7)) * sun.direct;
  const amber = beam * sun.warmth * (.14 + reveal * reveal * (.42 + .46 * height));
  const base = mixHex(blue, 0xffbe65, Math.min(.9, amber));
  const glint = mixHex(0xcbe9f5, 0xffebaa, Math.min(1, beam * sun.warmth * 1.6));
  return { base, glint, blind };
}

export function windowPane(b: Building, c: Cell, face: WallFace) {
  return glazing(b, face, c.floor, face === "south" ? c.gx : c.gy, c.state !== "intact");
}
