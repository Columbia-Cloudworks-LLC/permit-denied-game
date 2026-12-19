import type { Archetype } from "./archetypes";
import { hashSeed, mixSeed } from "../game/rng";

interface SchoolPlan {
  name: string;
  roof: Archetype["roof"];
  wall: number;
  color: number;
  accent: number;
  westParking: boolean;
  // Elementary: depths of the three front rooms. High: gym inset at
  // back and front, then setback of the upper academic wing.
  wings: [number, number, number];
  mascot?: string;
  nearStands?: boolean;
}

const elementary: SchoolPlan[] = [
  { name: "Oak", roof: "flat", wall: 0xdfbb81, color: 0x167769, accent: 0xf2bd47, westParking: false, wings: [4,2,4] },
  { name: "Maple", roof: "gable", wall: 0xb55d45, color: 0x8b2834, accent: 0xf5cd79, westParking: true, wings: [4,4,4] },
  { name: "Mesa", roof: "flat", wall: 0xf2c592, color: 0x087580, accent: 0xfa7332, westParking: false, wings: [2,4,2] },
  { name: "Harbor", roof: "shed", wall: 0x95bbca, color: 0x264781, accent: 0xf0c13c, westParking: true, wings: [2,2,4] },
  { name: "Pine", roof: "gable", wall: 0xc6bb93, color: 0x205642, accent: 0xcfe493, westParking: false, wings: [4,3,2] },
  { name: "Sunny", roof: "flat", wall: 0xffcd55, color: 0x6b4297, accent: 0xffdf78, westParking: true, wings: [4,4,2] },
  { name: "Birch", roof: "shed", wall: 0xd5dfbf, color: 0x195946, accent: 0x93ce76, westParking: false, wings: [2,4,3] },
  { name: "Coral", roof: "flat", wall: 0xf4a283, color: 0x116985, accent: 0xff8768, westParking: true, wings: [3,2,4] },
  { name: "Brook", roof: "gable", wall: 0xb2d1e4, color: 0x2a4779, accent: 0x66ccec, westParking: false, wings: [4,2,3] },
  { name: "Cedar", roof: "sawtooth", wall: 0xbd6943, color: 0x823417, accent: 0xffbf38, westParking: true, wings: [3,4,4] },
  { name: "Lilac", roof: "flat", wall: 0xc7addd, color: 0x593275, accent: 0xefaed7, westParking: false, wings: [3,4,2] },
];
const secondary: SchoolPlan[] = [
  { name: "Central", roof: "flat", wall: 0xa65442, color: 0x254475, accent: 0xffc639, westParking: false, wings: [0,0,0], mascot: "HAWKS" },
  { name: "Lincoln", roof: "gable", wall: 0x983e33, color: 0x8a1d38, accent: 0xffdf91, westParking: true, wings: [2,0,0], mascot: "LIONS" },
  { name: "Summit", roof: "flat", wall: 0xe2ddd2, color: 0x553187, accent: 0xf4ad21, westParking: false, wings: [0,3,2], mascot: "STORM", nearStands: true },
  { name: "East Bay", roof: "shed", wall: 0x88b7ba, color: 0x02676a, accent: 0xff9042, westParking: true, wings: [1,2,1], mascot: "EAGLES" },
  { name: "Valley", roof: "gable", wall: 0xce9a67, color: 0x15502c, accent: 0xd6eb88, westParking: false, wings: [0,2,0], mascot: "VIPERS", nearStands: true },
  { name: "North Tech", roof: "sawtooth", wall: 0x9da5ac, color: 0x203449, accent: 0xf46b36, westParking: true, wings: [3,0,2], mascot: "KNIGHTS" },
  { name: "Ridge", roof: "gable", wall: 0xd5a679, color: 0x80212c, accent: 0xffa757, westParking: false, wings: [1,1,2], mascot: "RAMS" },
  { name: "Westport", roof: "flat", wall: 0xb0c9d6, color: 0x123d66, accent: 0x62ddca, westParking: true, wings: [0,1,0], mascot: "WAVES", nearStands: true },
  { name: "Falcon", roof: "sawtooth", wall: 0xb77055, color: 0x24293a, accent: 0xff4343, westParking: false, wings: [2,1,1], mascot: "FALCONS" },
  { name: "Briar", roof: "shed", wall: 0xe1d5b8, color: 0x17462f, accent: 0xebb52d, westParking: true, wings: [1,0,2], mascot: "BEARS" },
  { name: "Atlas", roof: "flat", wall: 0xe2c6a4, color: 0x362a74, accent: 0x93bfff, westParking: false, wings: [2,0,1], mascot: "COMETS", nearStands: true },
];

function roster(plans: SchoolPlan[], high: boolean) {
  const base = high ? "high-school" : "elementary-school";
  return plans.map((plan, index) => ({
    ...plan, high, base, index,
    id: index ? base + "-" + plan.name.toLowerCase().replace(" ", "-") : base,
  }));
}
export const elementarySchools = roster(elementary, false);
export const highSchools = roster(secondary, true);
export type School = typeof highSchools[number];
export const schools = [...elementarySchools, ...highSchools];
export const schoolById = new Map(schools.map(s => [s.id, s]));

/** Independent streams keep the two school types from always appearing in pairs. */
export function pickSchool(high: boolean, seed: number, region: string, level: string) {
  const choices = high ? highSchools : elementarySchools;
  return choices[mixSeed(hashSeed([region, level, seed, high].join("/"))) % choices.length]!;
}

/** Reuse furniture recipes and circulation links. Rebuild the occupancy mask
 * from the resized rooms so the roof, floor tiles and simulation agree. */
export function schoolVariant(base: Archetype, school: School): Archetype {
  const a = structuredClone(base);
  const { high, name, roof, color, accent, index, wings } = school;
  const sign = name.toUpperCase() + (high ? " HIGH" : " ELEMENTARY");
  a.id = school.id;
  a.label = sign + " SCHOOL";
  a.wallColor = school.wall;
  a.fasciaColor = color;
  a.roof = roof;
  a.roofAxis = index <= 2 || index === 6 || index === 9 ? "x" : "y";
  a.features.parapet = roof === "flat";
  a.windowStride = index % 2 ? 2 : 1;
  const room = (id: string) => a.layout.rooms.find(r => r.id === id)!;
  const resize = (id: string, y: number, depth: number) => {
    const r = room(id);
    r.y = y / a.d;
    r.d = depth / a.d;
  };
  if (high) {
    const [back, front, setback] = wings;
    resize("gym", back, a.d - front - back);
    resize("library", 8, 4 - setback);
    resize("art", 8, 4 - setback);
    a.openings[1]!.cell = { x: 12, y: 11 - front };
  } else {
    resize("media-center", 6, wings[0]);
    resize("reception", 6, wings[1]);
    resize("lunchroom", 6, wings[2]);
    a.openings[0]!.cell = { x: 6, y: 5 + wings[1] };
  }
  for (const detail of a.facadeDetails!) {
    if (detail.side === "south") {
      if (high) detail.gy -= detail.floor ? wings[2] : detail.gx >= 9 ? wings[1] : 0;
      else detail.gy = 5 + wings[Math.floor(detail.gx / 4)]!;
    }
    if (detail.text) {
      detail.text = high && detail.floor === 0 ? "GO " + school.mascot : sign.length > 16 ? name.toUpperCase() + " ELEM" : sign;
      detail.faceColor = color;
      detail.trimColor = accent;
    }
  }
  const mask = a.footprint.map(layer => layer.map(row => Array<string>(row.length).fill(".")));
  for (const r of a.layout.rooms) {
    for (let y = Math.round(r.y * a.d); y < Math.round((r.y + r.d) * a.d); y++) {
      mask[r.floor]![y]!.fill("#", Math.round(r.x * a.w), Math.round((r.x + r.w) * a.w));
    }
  }
  a.footprint = mask.map(layer => layer.map(row => row.join("")));
  return a;
}
