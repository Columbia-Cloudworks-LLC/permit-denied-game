import type { DetailPen } from "./facadeDetails";
import type { Building } from "../structure/types";

export type Station =
  "hip" | "monitor" | "vault" | "butterfly" | "tower" | "gable" | "mansard";
interface PublicBuilding {
  station?: Station;
  masonry: number;
  trim: number;
  label: string;
  start: number;
  width: number;
  windows: "arch" | "ribbon" | "pier" | "sash";
  peak?: number;
  detail?(g: import("pixi.js").Graphics, b: Building, foreground: boolean): void;
  courtyard?: boolean;
  storefront?(p: DetailPen, index: number, floor: number, front: boolean, glass: number): boolean;
  canopy?: boolean;
  recess?: number;
  bay?(p: DetailPen, index: number, floor: number, front: boolean, glass: number): boolean;
  panel?(p: DetailPen, b: Building, x: number, y: number, floor: number, snow: boolean): (() => void) | void;
}

// Portico dimensions use the original front grid, independent of breaches.
// Keep these explicit. Several regional monuments reuse the civic theme.
export const civicStyles: Record<string, PublicBuilding> = {
  "county-sheriff-office": {
    masonry: 0xa85b3e,
    trim: 0x355f54,
    label: "SHERIFF",
    start: 8,
    width: 3,
    windows: "arch",
    peak: 0.85,
    station: "hip",
  },
  "district-police-station": {
    masonry: 0xb1bbbf,
    trim: 0x30577f,
    label: "POLICE",
    start: 8,
    width: 3,
    windows: "ribbon",
    station: "monitor",
  },
  "guard-fob": {
    masonry: 0x9b9975,
    trim: 0x515b41,
    label: "GUARD",
    start: 6,
    width: 3,
    windows: "sash",
    station: "vault",
  },
  "incident-command-post": {
    masonry: 0xe2e4df,
    trim: 0xba562a,
    label: "COMMAND",
    start: 3,
    width: 3,
    windows: "ribbon",
    station: "butterfly",
  },
  "police-headquarters": {
    masonry: 0x9eacaf,
    trim: 0x203e5d,
    label: "POLICE",
    start: 3,
    width: 3,
    windows: "pier",
    station: "tower",
  },
  "sheriff-substation": {
    masonry: 0xceaa73,
    trim: 0x644337,
    label: "SHERIFF",
    start: 5,
    width: 3,
    windows: "sash",
    peak: 0.79,
    station: "gable",
  },
  "state-patrol-barracks": {
    masonry: 0x948274,
    trim: 0x3b5368,
    label: "PATROL",
    start: 8,
    width: 3,
    windows: "pier",
    station: "mansard",
  },
  "city-hall": {
    masonry: 0xd6be96,
    trim: 0x36786e,
    label: "CITY HALL",
    start: 4,
    width: 4,
    windows: "arch",
    peak: 1.06,
  },
  "clock-hall": {
    masonry: 0x994e36,
    trim: 0x36485b,
    label: "CLOCK HALL",
    start: 4,
    width: 3,
    windows: "arch",
  },
  "community-hall": {
    masonry: 0xc8b277,
    trim: 0x3c6254,
    label: "COMMUNITY",
    start: 3,
    width: 3,
    windows: "arch",
    peak: 0.86,
  },
  civic: {
    masonry: 0xc4916f,
    trim: 0x43546a,
    label: "ANNEX",
    start: 1,
    width: 2,
    windows: "pier",
  },
  "permit-office": {
    masonry: 0xe1cb9f,
    trim: 0x326463,
    label: "PERMITS",
    start: 3,
    width: 3,
    windows: "ribbon",
  },
  "post-office": {
    masonry: 0xaa5340,
    trim: 0x28476d,
    label: "POST OFFICE",
    start: 2,
    width: 3,
    windows: "sash",
  },
  "township-hall": {
    masonry: 0xb5b499,
    trim: 0x6a4136,
    label: "TOWNSHIP",
    start: 2,
    width: 4,
    windows: "sash",
    peak: 0.8,
  },
  "village-hall": {
    masonry: 0xe1dabc,
    trim: 0x486376,
    label: "VILLAGE",
    start: 3,
    width: 3,
    windows: "sash",
    peak: 0.82,
  },
  "civic-records-tower": {
    masonry: 0x9b9482,
    trim: 0x2e4e57,
    label: "RECORDS",
    start: 2,
    width: 2,
    windows: "pier",
  },
  "branch-library": {
    masonry: 0xab5b42,
    trim: 0x335d4c,
    label: "LIBRARY",
    start: 3,
    width: 3,
    windows: "arch",
    peak: 0.9,
  },
  "neighborhood-clinic": {
    masonry: 0xd9e4dd,
    trim: 0x227e80,
    label: "CLINIC",
    start: 3,
    width: 3,
    windows: "ribbon",
  },
  "school-classroom-wing": {
    masonry: 0xa05a42,
    trim: 0x385774,
    label: "SCHOOL",
    start: 6,
    width: 3,
    windows: "ribbon",
  },
};

export function civic(b: Building): PublicBuilding | undefined {
  if (b.archetypeId.startsWith("synagogue-")) {
    const width = b.archetypeId === "synagogue-storefront" ? 6 : 3;
    return {
      masonry: b.wallColor!, trim: b.fasciaColor!, label: "", windows: "arch",
      start: b.archetypeId === "synagogue-campus" ? 2 : (b.w - width) / 2, width,
    };
  }
  return civicStyles[b.archetypeId];
}

export function civicEntryMounted(b: Building, floor = 0) {
  const style = civic(b);
  if (!style) return false;
  for (let i = style.start; i < style.start + style.width; i++) {
    const c = b.grid[floor]?.[i]?.[b.d - 1 - (style.recess ?? 0)];
    if (
      c?.state !== "intact" ||
      c.sag ||
      c.cladding?.hp === 0 ||
      !c.exterior.south
    )
      return false;
  }
  return true;
}

// Raised sanctuary roofs can span several merged decks. Their last
// painter owns the entire skin even when its own rectangle is offscreen.
export function sanctuaryBounds(b: Building, z: number) {
  const pad = .15; // Include the outer deck's eave overhang.
  return {
    x: b.x - pad, y: b.y - pad,
    w: b.w * b.cellSize + 2 * pad, d: b.d * b.cellSize + 2 * pad,
    z0: z - .2, z1: z + 4.5,
  };
}
