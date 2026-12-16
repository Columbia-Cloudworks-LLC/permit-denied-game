import type { Graphics } from "pixi.js";
import type { DebugView } from "../../debug/view";
import type { Building, FloorFinish, InteriorFixture } from "../../structure/types";
import { roomAt } from "../../structure/construction";
import { fixtureSupported } from "../../structure/interior";
import { floorIndex } from "../../structure/floorIndex";
import type { DetailPen as Pen } from "../facadeDetails";
import { drawTopCap } from "../drawIso";
import { homeFixture, roomSurface } from "../homeInterior";
import { shade } from "../palette";
import { address } from "../homeStyles";
import type { LocalFade } from "../interiorDraw";
import { bounds, gold, graphite, ink, pale, steel, white } from "../offices/style";
import { sections as renderSections } from "../offices/sections";
import { fixture as workplace, coffee, dispatch, meeting, welcome, work } from "../offices/furniture";
import { bank, crown, deco, plaza, style, union } from "./style";
import { pot } from "./windows";
export { lining } from "../offices/rooms";

export function floor(
  g: Graphics,
  b: Building,
  gx: number,
  gy: number,
  f: number,
  z: number,
  a: number,
  _finish: FloorFinish,
) {
  const s = style(b),
    cs = b.cellSize,
    x = b.x + gx * cs,
    y = b.y + gy * cs;
  const rect = (u: number, v: number, w: number, d: number, c: number, op = 1) =>
    drawTopCap(g, x + u * cs, y + v * cs, w * cs, d * cs, z, c, a * op);
  const tier = bounds(b, f),
    room = roomAt(b, gx, gy, f);
  const home = s.home && f >= s.threshold && room?.kind !== "storage";
  const entry = gy >= bank(b, f).y && (gx === Math.floor(b.w / 2) || gx === Math.floor(b.w / 2) - 1);
  const corridor = gy === bank(b, f).y || (s.home && gy === tier.y + tier.d - 1);
  const lobby = f < s.threshold || corridor;
  const base = lobby
    ? b.archetypeId === deco
      ? 0xe7ce9c
      : 0xd8d3bc
    : room?.kind === "storage"
      ? 0x908b83
      : s.carpet;
  rect(0, 0, 1.002, 1.002, shade(base, 0.783));
  rect(0.012, 0.012, 0.977, 0.977, shade(base, 0.951 + 0.096 * address(b, gx + 17 * gy + 233 * f)));
  if (lobby) {
    if (entry && !f) {
      rect(0, 0, 1, 1, s.lobby);
      rect(gx === Math.floor(b.w / 2) ? 0.871 : 0.092, 0, 0.038, 1, gold);
    } else if (corridor) rect(0, 0.844, 1, 0.074, s.lobby);
    else {
      rect(0.018, 0.016, 0.122, 0.124, s.face);
      if (b.archetypeId === deco) rect(0.398, 0.397, 0.204, 0.201, 0x725747);
    }
  } else if (home)
    roomSurface(g, room?.kind === "bathroom" || room?.kind === "kitchen" ? "tile" : "plank", x, y, cs, z, a);
  else if ((gx + tier.y) % 3 === 0) rect(0.047, 0, 0.066, 1, s.face, 0.57);
  if (gx === tier.x) rect(0, 0, 0.22, 1, ink, 0.31);
  if (gy === tier.y) rect(0, 0, 1, 0.186, ink, 0.29);
}

function lockers(p: Pen, b: Building, parcel: boolean) {
  const t = style(b);
  p.box(0.018, 0.039, 0, 0.954, 0.429, 1.546, t.face);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const u = 0.057 + 0.303 * i,
        z = 0.187 + 0.332 * j;
      p.rect(u, z, 0.274, 0.296, parcel ? steel : graphite, 0.481);
      p.rect(u + 0.055, z + 0.171, 0.141, 0.038, parcel ? ink : b.powerOut ? steel : gold, 0.498);
      p.rect(u + 0.077, z + 0.066, 0.114, 0.045, pale, 0.501);
    }
  p.box(0.001, 0.013, 1.532, 0.99, 0.488, 0.069, t.frame);
}
function turbine(p: Pen, b: Building) {
  p.box(0.043, 0.076, 0, 0.916, 0.832, 0.112, graphite);
  p.box(0.106, 0.14, 0.107, 0.778, 0.667, 1.273, steel);
  for (let j = 0; j < 6; j++) p.rect(0.163, 0.267 + j * 0.139, 0.64, 0.081, ink, 0.821);
  p.rect(0.423, 1.147, 0.192, 0.119, b.powerOut ? graphite : gold, 0.829);
  p.box(0.309, 0.213, 1.377, 0.404, 0.421, 0.316, white);
  p.box(0.221, 0.188, 1.693, 0.536, 0.576, 0.046, graphite);
}

function fit(b: Building, f: number, x: number, y: number): ((p: Pen) => void) | undefined {
  const id = b.archetypeId,
    s = style(b),
    t = bounds(b, f);
  const i = x - t.x,
    j = y - t.y,
    south = j === t.d - 2,
    west = i === 1,
    east = i === t.w - 2;
  if (f === b.floors - 1 && (!s.home || id === crown)) {
    if (j === 1 || j === t.d - 2) return (p) => turbine(p, b);
    if (j === 0 && i % 2) return (p) => lockers(p, b, false);
    return;
  }
  if (f < s.threshold && (!s.home || id === crown)) {
    if (j === 0 && i >= 2 && i < t.w - 2) return (p) => lockers(p, b, id === crown);
    if (j === 2 && i > 0 && i < t.w - 1 && i !== Math.floor(t.w / 2)) {
      if (f === 0) return (p) => (i % 2 ? coffee(p, b) : welcome(p, b, false));
      return (p) => work(p, b, false, true, i % 2 === 0);
    }
    if ((east || west) && south) return (p) => welcome(p, b, false);
    if ((i === 0 || i === t.w - 1) && (j === 1 || south || j === t.d - 1))
      return (p) => pot(p, 0.378, 0.29, 0, 0.133);
    if (east && j === t.d - 4) return (p) => (f ? dispatch(p, b) : welcome(p, b, true));
    if (j === t.d - 2 && i === Math.floor(b.w / 2) + 1) return (p) => lockers(p, b, true);
    if (id === plaza && i === 2 && j === 4) return (p) => meeting(p, 0x98643f);
  } else if (s.home) {
    if (j === t.d - 1 && (i === 1 || i === t.w - 2))
      return (p) => (f % 4 === 0 ? lockers(p, b, true) : pot(p, 0.208, 0.104, 0, 0.071));
    if (id === crown && j === t.d - 2 && i === 1) return (p) => welcome(p, b, false);
  } else if (id === union) {
    if (j === 0 || (south && i > 0 && i < t.w - 1))
      return (p) => (f % 4 === 1 ? dispatch(p, b) : work(p, b, false, j === 0, false));
    if (east && j === 3) return (p) => coffee(p, b);
    if (i === 0 && j === 2) return (p) => lockers(p, b, false);
    if (i === 3 && j === 1) return (p) => meeting(p, 0xa55935);
  } else if (j === t.d - 1 && i > 0 && i < t.w - 2) {
    return (p) => (i % 3 ? welcome(p, b, false) : coffee(p, b));
  }
}

export function fixture(g: Graphics, b: Building, q: InteriorFixture, z: number, a: number) {
  // The first three floors contain real movable, damageable fixtures.
  // A broken landing, partition or workstation must not respawn in a cut.
  if (q.broken || !fixtureSupported(b, q)) return true;
  if (
    q.kind === "staircase" &&
    q.landingSupport?.some((t) => floorIndex(b).at(t.floor, t.gx, t.gy)?.state !== "intact")
  )
    return true;
  const id = b.archetypeId,
    s = style(b);
  if (q.kind === "office-desk" || q.kind === "filing-cabinet" || (!s.home && q.kind === "partition"))
    return workplace(g, b, q, z, a);
  if (q.kind === "counter" && q.floor < s.threshold && (id === crown || !s.home)) {
    return workplace(g, b, q, z, a, true);
  }
  if (id === union && q.kind === "table") return workplace(g, b, q, z, a, true);

  return homeFixture(g, b, q, z, a);
}

const plan = { floor, core: bank, fit };
export function sections(b: Building, v: DebugView, fade: LocalFade, reveal: boolean) {
  return renderSections(b, v, fade, reveal, plan);
}
