import type { Building } from "../structure/types";
import { trimRoll, trimSeed } from "../structure/facadeTrim";

// Rows run along the original footprint, never along a surviving wall run.
// B = balcony, L = continuous gallery, V = vertical pier, D = dormer,
// C = chimney, P = covered porch. A split or breach cannot shift a bay.
type Elevation = [paint: number, roof: number, front: string, side?: string];
const elevations: Record<string, Elevation> = {
  ranch: [0xc6ae87, 0x67564d, "..P.C"],
  cottage: [0x96ac9a, 0x465463, ".DC"],
  colonial: [0xe3d9be, 0x4f505a, "DC.D"],
  "porch-house": [0x95afbd, 0x505d63, "PPC."],
  "side-by-side-duplex": [0xc4ac90, 0x6e5247, ".D.C.D.."],
  "manufactured-home": [0xb6ced1, 0x96a5a9, ".........."],
  "farmhouse-rear-wing": [0xede2c4, 0x885045, ".D.C.D."],
  "boarding-house": [0xb49578, 0x515765, "........", "BB...BB"],
  "detached-garage": [0x9a6960, 0x545456, "...."],
  walkup: [0xc69376, 0x58463f, ".."],
  "stepped-house": [0xc9b493, 0x404d50, "BB......"],
  "rowhouse-unit": [0x9d5239, 0x423c3d, ".BB"],
  fourplex: [0xb77155, 0x695049, ".BB.VV.BB.", "..BB.."],
  "walkup-block": [0x984c3a, 0x4f4944, "V..BB", "..BB..V."],
  "motel-room-block": [0xe8d4aa, 0x127e82, "LLLLLLLLLLLL", "V....V."],
  "avenue-apartments": [0xb4aa94, 0x3b6664, "BB.V.V.BB", ".V..BB"],
  "corner-apartments": [0x965949, 0x573c35, ".BB..VBB", ".BB..VBB"],
  "courtyard-apartment": [0xaa7255, 0x704034, "BB.LLLLLL.BB", "V..V.LLLLLLL"],
  "courtyard-midrise": [0xb57057, 0x405259, ".BBVVVBB.", ".BB..BB.."],
  "garden-apartment-block": [
    0xc8be99,
    0x42634e,
    ".BB.LLLL.BB.",
    "..BB...V.BB.",
  ],
  "terrace-apartments": [0xd6c6ac, 0x4a7986, "..VBBB", ".BB..BB."],
  "stepped-apartments": [0xc8c5af, 0x6b655a, ".BBB.BBB.", "V.BB.BB"],
  "apartment-tower": [0xc6b697, 0x385769, "BB.V.BB", "V.BBB.V"],
  "residence-tower": [0xd1c7b1, 0x365868, "V.BBB.V", "BB...BB"],
  "crown-apartments": [0xc7b99b, 0x9a7546, ".VBBBBV.", "..VBBV.."],
  "twin-residence": [0xadaeac, 0x3b555e, "VBB.V.BBV", ".BBVBB."],
};
export function elevation(b: Building) {
  return b.kind === "house" ? elevations[b.archetypeId] : undefined;
}
export function address(b: Building, salt = 0) {
  return trimRoll(trimSeed(b), salt + 377);
}
