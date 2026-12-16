import type { Building } from "../../structure/types";
import { address } from "../homeStyles";

export const barn = "gable-barn",
  stable = "stable-block",
  dairy = "dairy-building",
  shed = "farm-equipment-shed",
  feed = "feed-store",
  garden = "garden-center-shop",
  glass = "greenhouse",
  elevator = "grain-elevator",
  orchard = "orchard-packing-shed",
  poultry = "poultry-house";

export const ivory = 0xf8ebcd,
  ink = 0x283138,
  iron = 0x45535c,
  zinc = 0xb8c5bf,
  oak = 0xb7814c,
  straw = 0xe8b852;
const materials: Record<string, readonly [wall: number, roof: number, accent: number]> = {
  [barn]: [0xb33426, 0x56636b, ivory],
  [stable]: [0xe3cfad, 0x376257, 0x265344],
  [dairy]: [0xe9e2c7, 0x73969a, 0x286779],
  [shed]: [0x416a75, 0x97a19b, 0xf6bf54],
  [feed]: [0xb74930, 0x4a5858, 0xf8d989],
  [garden]: [0x477160, 0x527e6c, 0xf3dcaa],
  [glass]: [0x85bfc5, 0x91ced7, 0xf1f5df],
  [elevator]: [0xd8caae, 0x53646c, 0xb64932],
  [orchard]: [0xb08456, 0x9e4937, 0x425244],
  [poultry]: [0xccc6ae, 0xc2c6ba, 0x943c2c],
};
export function farm(b: Building) {
  return Object.hasOwn(materials, b.archetypeId) ? materials[b.archetypeId] : undefined;
}
export function finish(b: Building) {
  const [paint, cover, trim] = farm(b)!;
  const id = b.archetypeId,
    weathered = address(b, 67) < 0.33;
  const wall = weathered
    ? id === barn
      ? 0x932e24
      : id === shed
        ? 0x5d7055
        : id === stable
          ? 0xc09a6e
          : paint
    : paint;
  const roof = weathered
    ? id === barn
      ? 0x555959
      : id === orchard
        ? 0x657771
        : id === shed
          ? 0x94877a
          : cover
    : cover;
  return { wall, roof, trim };
}
