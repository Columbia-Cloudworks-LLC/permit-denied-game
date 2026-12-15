import type { Building } from "../structure/types";

interface PublicBuilding {
  masonry: number;
  trim: number;
  label: string;
  start: number;
  width: number;
  windows: "arch" | "ribbon" | "pier" | "sash";
  peak?: number;
}

// Portico dimensions use the original front grid, independent of breaches.
// Keep these explicit. Several regional monuments reuse the civic theme.
const styles: Record<string, PublicBuilding> = {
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
  return styles[b.archetypeId];
}

export function civicEntryMounted(b: Building, floor = 0) {
  const style = civic(b);
  if (!style) return false;
  for (let i = style.start; i < style.start + style.width; i++) {
    const c = b.grid[floor]?.[i]?.[b.d - 1];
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
