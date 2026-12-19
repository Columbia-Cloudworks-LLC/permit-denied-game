import type { School } from "./schoolVariants";
import type { GroundPatch, Lot, Prop } from "../structure/types";
import { spawnAsset } from "./catalog";

/** North is the recreation end. Both plans share the same street approach. */
export function dressSchool(lot: Lot, school: School) {
  const { high, index, westParking, nearStands } = school;
  const props: Prop[] = [], patches: GroundPatch[] = [];
  const { x, y, w, d } = lot;
  function put(id: string, dx: number, dy: number, variant = 0) {
    const prop = spawnAsset(id, x + dx, y + dy, 0, variant);
    if (westParking) prop.x = x + w - dx - prop.w;
    prop.lotId = lot.id;
    props.push(prop);
  }
  function pad(dx: number, dy: number, width: number, depth: number, cover: GroundPatch["cover"], campus?: GroundPatch["campus"]) {
    patches.push({ schoolId: school.id, x: x + (westParking ? w - dx - width : dx), y: y + dy, w: width, d: depth, z: patches.length * .002,
      heading: 0, seed: 37 + patches.length, cover, campus });
  }
  pad(0, 0, w, d, "grass");
  pad(1, d - 7, 10.2, 1.35, "concrete");
  pad(11.15, d - 12, .75, 6.4, "concrete");
  pad(11, d - 3, 6, 2.1, "parking");
  pad(11.15, d - 6.9, 1.4, .8, "concrete");
  pad(12.4, d - 12, 8.6, 11.1, "parking", "parking");
  pad(.6, d - 5.8, 11.6, 5.4, "driveway", "loop");
  put("parked-school-bus", 4.4, d - 5.48);
  const spaces = [[0,1,3,5,6], [0,2,3,4,5,6], [1,2,4,6], [0,1,2,3,5], [0,2,4,5], [1,2,3,4,5,6],
    [0,2,3,6], [1,3,4,5,6], [0,1,2,4,6], [1,2,3,5], [0,1,4,5,6]];
  for (const [i, row] of spaces[index]!.entries()) {
    put("car", i % 2 ? 18.88 : 12.82, d - 11.6 + row * 1.24, i + index);
  }
  put("sapling", 1, d - 1.65);
  if (high) {
    const fieldY = nearStands ? .65 : 2.55;
    pad(11.15, nearStands ? 11.55 : 11, .75, nearStands ? 2.45 : 3, "concrete");
    pad(1.5, fieldY, 19, 8.45, "grass", "field");
    const stands = [[3.6,8.7,13.8], [1.4,6.4,15.3], [1,6,15.5], [2,10,15], [1.8,6.6,15.4], [2.2,8.7,15.2],
      [1,5.9,15.9], [1,6,15.8], [1,10.9,15.8], [1.4,6.2,15.9], [1.2,6,15.4]];
    for (const offset of stands[index]!) {
      put("field-bleachers", offset, nearStands ? 9.75 : .5);
      if (nearStands) props[props.length - 1]!.heading = Math.PI;
    }
    if (index >= 6) put("field-scoreboard", index === 8 ? 6.65 : 11.95, nearStands ? 10.4 : .9);
    for (const offset of [1.18, 20.5]) put("football-upright", offset, fieldY + 2.975);
    put("vending", 10.25, d - 6.36);
  } else {
    pad(11.15, 5.2, .75, 1.8, "concrete");
    pad(1, .65, 14.6, 4.55, "concrete", "playground");
    const tower = [2, 3, 6, 9].includes(index) ? 5.8 : 2.2;
    const twin = [5, 7, 9].includes(index);
    put("play-tower", tower, twin ? 1.15 : 2);
    if (twin) put("play-tower", tower, 3.3);
    const swings = tower > 5 ? 2.6 : 7;
    put("swing-set", swings, 1.4);
    put("swing-set", swings, 3.5, 1);
    put("picnic-table", 16.7, 1.5);
    put("picnic-table", 16.7, 3.65);
    put("sapling", 19.7, 3);
  }
  return { props, patches };
}
