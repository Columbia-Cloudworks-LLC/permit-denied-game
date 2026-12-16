import { cellPresent } from "../../structure/types";
import type { DebugView } from "../../debug/view";
import { FLOOR_Z as H } from "../../game/constants";
import type { Building, InteriorFixture } from "../../structure/types";
import { DETAILED_FLOORS } from "../../structure/coreCollapse";
import { floorIndex } from "../../structure/floorIndex";
import { planInteriors, roofCoversCell } from "../../structure/interior";
import { depthKey } from "../../world/iso";
import { DetailPen as Pen } from "../facadeDetails";
import { drawInteriorFixture, type InteriorCmd, type LocalFade } from "../interiorDraw";
import { drawIsoBox } from "../drawIso";
import { floor } from "./rooms";
import { bounds, core, finishOf, gold, graphite, ink, pale, steel, white } from "./style";

// A high roof does not replace an intervening landing.
export function hasLanding(b: Building, x: number, y: number, f: number) {
  const upper = floorIndex(b).at(f + 1, x, y);
  return upper ? upper.state === "intact" : roofCoversCell(b, x, y, f);
}

function exposedEdge(p: Pen, salt: number) {
  p.box(0, 0.91, -0.112, 1, 0.137, 0.286, steel);
  p.rect(0.006, -0.093, 0.987, 0.159, graphite, 1.051);
  p.rect(0.013, 0.116, 0.981, 0.072, 0xb0a798, 1.053);
  const u = 0.22 + (salt % 4) * 0.133;
  p.poly(
    [
      [u - 0.092, 0.213],
      [u - 0.059, 0.004],
      [u + 0.047, -0.083],
      [u + 0.218, 0.207],
      [u + 0.084, 0.122],
    ],
    0x534943,
    1.055,
  );
  // Tie ends and the thin return of the suspended ceiling channel.
  for (let j = 0; j < 3; j++)
    p.box(u - 0.036 + j * 0.06, 1.037, 0.013, 0.021, 0.088 + ((salt + j) % 4) * 0.043, 0.034, 0x855238);
  p.box(0.025, 0.424, -0.186, 0.949, 0.058, 0.074, 0xb2b8b5);
  p.box(0.082, 0.166, -0.164, 0.052, 0.737, 0.057, graphite);
  if (salt % 3 === 1)
    p.poly(
      [
        [0.259, -0.08],
        [0.303, -0.08],
        [0.528, -0.734],
        [0.431, -0.652],
      ],
      steel,
      1.014,
    );
}

const plans = new WeakMap<Building, Map<number, InteriorFixture[]>>();
function tenants(b: Building, f: number) {
  let cache = plans.get(b);
  if (!cache) plans.set(b, (cache = new Map()));
  let fixtures = cache.get(f);
  if (!fixtures) cache.set(f, (fixtures = planInteriors(b, f, f + 1)));
  return fixtures;
}

function elevator(p: Pen, b: Building, f: number) {
  const s = finishOf(b);
  p.box(0.003, 0.019, 0.231, 0.995, 0.739, 2.119, s.face);
  p.box(0.039, 0.748, 0.244, 0.883, 0.081, 1.976, ink);
  for (let j = 0; j < 2; j++) {
    p.rect(0.082 + 0.392 * j, 0.272, 0.378, 1.641, steel, 0.842);
    p.rect(0.117 + 0.392 * j, 0.276, 0.033, 1.633, white, 0.851);
  }
  p.rect(0.29, 1.977, 0.382, 0.183, b.powerOut ? graphite : gold, 0.849);
  p.rect(0.922, 0.906, 0.066, 0.327, ink, 0.856);
  p.rect(0.938, 1.123, 0.036, 0.049, pale, 0.866);
  p.box(0.019, 0.769, 0.233, 0.948, 0.176, 0.038, steel);
  p.box(0.012, 0.021, 2.284, 0.978, 0.729, 0.061, s.frame);
  p.plane((u, h, d) => p.point(0.478 + u, h, d), 0.5).label(String(f + 1), 0.925, 0.346, pale, 0.883);
}
function stair(p: Pen, connected: boolean) {
  p.box(0.022, 0.039, 0.235, 0.922, 0.909, 0.061, graphite);
  if (!connected) return;
  // Switchback, landing and the rail at the slab opening.
  for (let i = 0; i < 7; i++) {
    p.box(0.039, 0.841 - i * 0.11, 0.295 + i * 0.139, 0.411, 0.116, 0.151, white);
    p.box(0.513, 0.163 + i * 0.11, 1.292 + i * 0.126, 0.416, 0.113, 0.139, steel);
  }
  p.box(0.037, 0.037, 1.188, 0.883, 0.162, 0.101, white);
  const side = p.plane((u, h, v = 0) => p.point(v, h, u), 1);
  for (let i = 0; i < 4; i++) p.box(0.89, 0.196 + 0.21 * i, 1.37 + 0.224 * i, 0.035, 0.043, 0.355, ink);
  side.poly(
    [
      [0.177, 1.721],
      [0.927, 2.496],
      [0.927, 2.552],
      [0.177, 1.777],
    ],
    ink,
    0.936,
  );
}
function post(p: Pen, b: Building) {
  p.box(0.38, 0.38, 0.231, 0.24, 0.24, 0.316, graphite);
  p.box(0.409, 0.409, 0.545, 0.182, 0.182, 1.567, finishOf(b).frame);
  p.box(0.355, 0.355, 2.094, 0.29, 0.29, 0.139, steel);
  p.box(0.02, 0.363, 2.223, 0.96, 0.274, 0.128, graphite);
}

// In a real breach, expand only the open storeys. The first three already
// have simulated fixtures. A higher cut uses the same room package and
// requires every supporting tile before emitting an office suite.
interface SectionPlan {
  floor: typeof floor;
  core: (b: Building, floor: number) => { x: number; y: number };
  fit?: (b: Building, floor: number, gx: number, gy: number) => ((p: Pen) => void) | undefined;
}
export function sections(
  b: Building,
  view: DebugView,
  fade: LocalFade,
  reveal: boolean,
  plan: SectionPlan = { floor, core },
) {
  const cmds: InteriorCmd[] = [];
  if (b.fullyDown || b.coreCollapse?.phase === "falling" || b.coreCollapse?.phase === "settled") return cmds;
  const index = floorIndex(b),
    cs = b.cellSize;
  const max = Math.min(b.floors - 1, view.maxFloor);
  const exposed = new Set<number>();
  if (reveal) exposed.add(max);
  for (const c of b.cells)
    if (c.floor <= max && (c.state === "gone" || c.state === "breached" || c.state === "falling"))
      exposed.add(c.floor);
  for (const f of exposed) {
    if (f < 0) continue;
    const z = f * H,
      r = bounds(b, f),
      center = plan.core(b, f),
      upper = f >= DETAILED_FLOORS;
    // Reserve the planned footprint even after a fixture breaks. Extra
    // casework belongs only to empty tiles, never to the new hole.
    const occupied = new Set<number>();
    let hasStairs = false;
    if (plan.fit)
      for (const q of upper ? tenants(b, f) : b.fixtures) {
        if (q.floor !== f) continue;
        if (q.kind === "staircase") hasStairs = true;
        for (const { gx, gy } of q.support) occupied.add(gy * b.w + gx);
      }
    for (const t of index.byFloor[f]) {
      if (t.state !== "intact") continue;
      const { gx, gy } = t;
      const x = b.x + gx * cs,
        y = b.y + gy * cs;
      const free = !plan.fit || (!b.grid[f]?.[gx]?.[gy]?.coreSupport && !occupied.has(gy * b.w + gx));
      const lift = free && gx === center.x && gy === center.y,
        stairs = !hasStairs && free && gx === center.x - 1 && gy === center.y;
      const col = free && (gx === r.x || gx === r.x + r.w - 1) && (gy === r.y + 1 || gy === r.y + r.d - 2);
      // Paint the edge on the exposed slab, never on the missing wall.
      // The front and side of a corner can disappear independently.
      const south = gy === r.y + r.d - 1,
        east = gx === r.x + r.w - 1;
      if (f && view.floors && (south || east) && exposed.has(f - 1)) {
        const below = b.grid[f - 1]?.[gx]?.[gy];
        if (below && !cellPresent(below)) {
          const opacity = fade("soffit:" + f + ":" + gx + ":" + gy, x, y, cs, cs, z - 0.67, z + 0.23);
          cmds.push({
            kind: "floor",
            floor: f,
            paintAlpha: opacity,
            depth: depthKey(x + cs * 0.81, y + cs * 0.81, z + 0.211),
            run(g) {
              const p = new Pen(g, (u, h, v = 0) => ({ x: x + cs * u, y: y + cs * v, z: z + h }), opacity, 1);
              if (south) exposedEdge(p, gx + f);
              if (east)
                exposedEdge(
                  p.plane((u, h, v = 0) => p.point(v, h, u), 1),
                  gy + f,
                );
            },
          });
        }
      }
      const fit = free && view.contents && !lift && !stairs && !col && plan.fit?.(b, f, gx, gy);
      if (!upper && !lift && !stairs && !col && !fit) continue;
      const alpha = fade("office:" + f + ":" + gx + ":" + gy, x, y, cs, cs, z, z + H);
      if (upper && view.floors) {
        cmds.push({
          kind: "floor",
          floor: f,
          depth: depthKey(x, y, z + 0.23),
          paintAlpha: alpha,
          run(g) {
            drawIsoBox(g, x, y, cs + 0.013, cs + 0.013, z, 0.23, 0xc5bbb1, 0x5c5b55, 0x8a877e, alpha);
            plan.floor(g, b, gx, gy, f, z + 0.23, alpha, "concrete");
          },
        });
      }
      if (fit)
        cmds.push({
          kind: "fixture",
          floor: f,
          paintAlpha: alpha,
          depth: depthKey(x + cs * 0.4, y + cs * 0.4, z + 0.57),
          run: (g) =>
            fit(new Pen(g, (u, h, v = 0) => ({ x: x + u * cs, y: y + v * cs, z: z + 0.23 + h }), alpha, 1)),
        });
      if (!view.walls || (!lift && !stairs && !col)) continue;
      const ceiling = hasLanding(b, gx, gy, f);
      if (col && (!ceiling || b.grid[f]?.[gx]?.[gy]?.state !== "intact")) continue;
      cmds.push({
        kind: "stub",
        paintAlpha: alpha,
        floor: f,
        depth: depthKey(x + cs * 0.389, y + cs * 0.389, z + 0.6),
        run(g) {
          const p = new Pen(g, (u, h, v = 0) => ({ x: x + u * cs, y: y + v * cs, z: z + h }), alpha, 1);
          if (lift) elevator(p, b, f);
          else if (stairs) stair(p, ceiling);
          else post(p, b);
        },
      });
    }
    if (!upper) continue;
    for (const q of tenants(b, f)) {
      const wall = q.kind === "partition";
      if (
        !(wall ? view.walls : view.contents) ||
        !q.support.length ||
        q.support.some((v) => index.at(f, v.gx, v.gy)?.state !== "intact")
      )
        continue;
      const depth = Math.max(...q.support.map((v) => depthKey(b.x + v.gx * cs, b.y + v.gy * cs, z + 0.61)));
      const alpha = fade("suite:" + f + ":" + q.id, q.x, q.y, q.w, q.d, z, z + q.h);
      cmds.push({
        floor: f,
        kind: wall ? "partition" : "fixture",
        depth,
        paintAlpha: alpha,
        run: (g) => drawInteriorFixture(g, b, q, alpha, true),
      });
    }
  }
  return cmds;
}
