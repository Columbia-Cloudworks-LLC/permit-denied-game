import { facadeDetailSupports, onRoof, type FacadeDetailDef } from "../../structure/facadeDetails";
import { roofCoverage } from "../../structure/roof";
import { cellPresent, type Building } from "../../structure/types";
export { fixtureSupported } from "../../structure/interior";
export { has } from "./style";
export { wall, fallingWall } from "./elevations";
export { fallingFloor } from "../offices/wreck";
export { panel, frame, mountDepth } from "./roof";
export { floor, lining, grounds } from "./rooms";
export { fixture } from "./stock";

export function sections() {
  return [];
}
export function shell() {
  return false;
}

// The original lettering and regional colourways stay with their mounts.
// Independently tilting sheets cannot carry a single rigid sign together.
export function retain(b: Building, d: FacadeDetailDef, roofs: boolean) {
  if (!onRoof(d)) {
    if (d.kind !== "signboard" && d.kind !== "marquee") return false;
    const mounts = facadeDetailSupports(b, d);
    return mounts.length === d.width && mounts.every(cellPresent);
  }
  if (!roofs || d.kind !== "rooftop-sign") return false;
  for (let i = 0; i < d.width; i++) {
    const x = d.gx + (d.side === "south" ? i : 0),
      y = d.gy + (d.side === "east" ? i : 0);
    if (
      !b.roofs.some(
        (r) =>
          r.floor === d.floor && r.state === "intact" && roofCoverage(r).some((c) => c.gx === x && c.gy === y),
      )
    )
      return false;
  }
  return true;
}
