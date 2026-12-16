import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import type { Building, RooftopFixture } from "../structure/types";
import { rooftopPose } from "../structure/rooftop";
import type { DetailPen } from "./facadeDetails";
import { civic, type Station } from "./civicStyle";
import { shade } from "./palette";
import { address } from "./homeStyles";

// Absolute grid lines of the original upper wings. Never recenter the
// ridge when an adjacent bay disappears or the deck changes its batching.
export function stationRoof(b: Building, floor: number) {
  const s = civic(b)?.station;
  if (floor === 1 && s !== "tower" && b.roofForm?.id !== "adobe-flat") return s;
}

function height(s: Station, x: number, y: number) {
  switch (s) {
    case "hip":
      return 0.22 + 0.8 * Math.min(x - 1, 11 - x, y - 1, 5 - y);
    case "vault":
      return 0.32 + 1.54 * Math.sqrt(Math.max(0, 1 - ((x - 6) / 3) ** 2));
    case "gable":
      return 0.24 + 0.74 * Math.min(x - 4, 9 - x);
    case "monitor":
      return [0.25, 0.6, 1.52, 0.46, 0.22][y]!;
    case "butterfly":
      return 0.28 + 0.4 * Math.abs(x - 5);
    case "mansard":
      return (
        0.28 + Math.min(1.38, Math.min(x - 6, 12 - x, y - 1, 5 - y) * 1.12)
      );
    default:
      return 0;
  }
}
function profile(
  s: Station,
  x: number,
  y: number,
): [number, number, number, number] {
  return [
    height(s, x, y),
    height(s, x + 1, y),
    height(s, x + 1, y + 1),
    height(s, x, y + 1),
  ];
}

// Only the visual mount is raised. Once detached the fixture follows
// its own physical fall. While riding the deck both use the same hinge.
export function gearPose(b: Building, f: RooftopFixture) {
  const pose = rooftopPose(b, f),
    s = stationRoof(b, f.floor);
  if (pose && !f.fallen && utilities?.has(b)) return { ...pose, z: pose.z + utilities.gearLift(b,f) };
  if (pose && !f.fallen && farms?.farm(b)) return { ...pose, z: pose.z + farms.gearLift(b, f) };
  if (!pose || !s || f.fallen > 0) return pose;
  const lift = f.state === "falling" ? 1 - f.fallT * f.fallT : 1;
  return {
    ...pose,
    z: pose.z + lift * (Math.max(...profile(s, f.gx, f.gy)) + 0.064),
  };
}

export function stationPanel(
  p: DetailPen,
  b: Building,
  s: Station,
  x: number,
  y: number,
  snow: boolean,
  gear: boolean,
) {
  const trim = civic(b)!.trim;
  const [a, q, c, d] = profile(s, x, y);
  const tone = snow
    ? 0xe5edef
    : s === "butterfly"
      ? 0x657480
      : s === "gable"
        ? 0x995638
        : trim;
  const at = p.point;
  const pts = [at(0, a, 0), at(1, q, 0), at(1, c, 1), at(0, d, 1)];
  // Roof section returns double as the exposed truss on a broken edge.
  for (const i of [1, 2]) {
    const j = i + 1,
      edge = i === 1,
      ax = 1,
      ay = edge ? 0 : 1,
      bx = edge ? 1 : 0;
    const h = edge ? q : c,
      k = edge ? c : d;
    p.world(
      [at(ax, 0, ay), at(bx, 0, 1), pts[j]!, pts[i]!],
      shade(trim, edge ? 0.85 : 0.65),
    );
    const line = (z: number, v: number, t: number, color: number) =>
      p.world(
        [at(ax, z, ay), at(bx, v, 1), at(bx, v + t, 1), at(ax, z + t, ay)],
        color,
      );
    line(h - 0.1, k - 0.1, 0.085, 0xe8dabb);
    if (Math.min(h, k) > 0.62) {
      line(
        0.13,
        0.13,
        0.32,
        s === "monitor" || s === "butterfly" ? 0x80a6b0 : 0x26343b,
      );
      line(0.24, 0.24, 0.042, 0xb3b397);
      line(0.09, 0.43, 0.041, 0xc1aa85);
    }
  }
  // Split the non-planar hip cells along their high diagonal.
  const tint = 0.99 + address(b, 110 + x * 37 + y) * 0.06;
  const facet = (i: number, j: number, k: number, dx: number, dy: number) =>
    p.world(
      [pts[i]!, pts[j]!, pts[k]!],
      shade(tone, tint + dx * 0.19 - dy * 0.13),
    );
  if (a + c >= q + d) {
    facet(0, 1, 2, q - a, c - q);
    facet(0, 2, 3, c - d, d - a);
  } else {
    facet(0, 1, 3, q - a, d - a);
    facet(1, 2, 3, c - d, c - q);
  }
  const rib = (j: number, u: number, v: number, h: number, k: number) =>
    p.world(
      [pts[0]!, pts[j]!, at(u, k + 0.045, v), at(0, h + 0.045, 0)],
      shade(tone, 1.34),
    );
  if (s === "hip" || s === "monitor" || s === "mansard") rib(3, 0, 1, a, d);
  else rib(1, 1, 0, a, q);
  if (gear) {
    const top = Math.max(a, q, c, d);
    p.box(
      0.14,
      0.14,
      Math.min(a, q, c, d),
      0.72,
      0.72,
      top - Math.min(a, q, c, d) + 0.064,
      0x404a4c,
    );
  }
}
