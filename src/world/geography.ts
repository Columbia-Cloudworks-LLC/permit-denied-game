import { mixSeed, Rng } from "../game/rng";
import type { BiomeProfile } from "./biomes";
import type { ClimateEnvelope } from "./climate";
import { createRelief, Grade, updateBounds, type Relief } from "./elevation";
import type { RoadNetwork } from "./roads";

export const GEOGRAPHY_VERSION = 3;
export const WATER_LEVEL = 0;

/** Cell arrays have the same origin and stride as SurfaceGrid. The vertex
 * lattice has one additional row and column. No second copy of the materials. */
export interface Geography {
  seed: number;
  relief: Relief;
  /** Distance in cardinal steps to opposite material. Zero means no interface. */
  shore: Uint16Array;
  /** Next wet cell toward the outlet, -1 on land and at the outlet. */
  downstream: Int32Array;
  /** Existing road ribbons can support travel across the water. */
  roads?: RoadNetwork;
}

type Extent = { ox: number; oy: number; cols: number; rows: number };

/** Only natural elevations are authored here. Neither streets nor vegetation
 * participate in the choice of valley, tributary, basin or water table. */
function profile(grid: Extent, seed: number, biome: BiomeProfile, climate: ClimateEnvelope) {
  // Keep the v2 climate and relief draws independent of subsequent refinements.
  const rng = new Rng(mixSeed(seed ^ 0x6037ad));
  const { landscape, geography } = climate;
  const amplitude = landscape === "alpine" ? 7 : landscape === "canyonlands" ? 5 :
    landscape === "prairie" ? 1.7 : landscape === "subtropical" ? 1.2 : 2.8 + geography.elevation / 1500;
  const phase = rng.range(0, 2 * Math.PI), bend = rng.range(0, 2 * Math.PI);
  const across = rng.chance(.5), reverse = rng.chance(.5);
  const width = across ? grid.rows : grid.cols, length = across ? grid.cols : grid.rows;
  const channel = rng.chance(biome.waterLikelihood);
  const fork = rng.chance(.62), lake = rng.chance(.96 - geography.aridity * .85);
  const margin = rng.range(.13, .27), join = length * rng.range(.46, .76);
  const basin = length * rng.range(.22, .78), bank = rng.range(.73, .88);
  const radius = rng.range(4, 7 + 4 * biome.waterLikelihood);
  // Marginal valleys, reflected watersheds and interior valleys with
  // oblique reaches. The lake can sit on either side of the main stream.
  const band = rng.next(), reflected = band >= .75, interior = band >= .5 && !reflected;
  const axis = width * (interior ? rng.range(.36, .64) : margin);
  const drift = interior ? rng.range(-.27, .27) * width : 0;
  const lakeAxis = width * (interior && axis > width / 2 ? 1 - bank : bank);
  const reach = 1.2 + biome.waterLikelihood * 1.8;
  return (x: number, y: number) => {
    const u = x - grid.ox, v = y - grid.oy;
    const s = across ? u : v, lateral = across ? v : u;
    const t = reflected ? width - lateral : lateral;
    const a = reverse ? length - s : s;
    const ridge = .5 + .5 * Math.sin(.072 * a + phase + .83 * Math.sin(t * .058));
    const ridge2 = .5 + .5 * Math.cos(.095 * t + bend + .04 * a);
    const hills = .42 + amplitude * (.12 + .56 * ridge * ridge + .32 * ridge2);
    let z = hills;
    if (channel) {
      const line = axis + drift * (a / length - .5) + 4.1 * Math.sin(.068 * a + phase) + 1.45 * Math.cos(.16 * a + bend);
      const offset = t - line;
      // Widen and deepen toward the outlet. A smaller hanging valley joins
      // from the side, tapering to a spring upstream of its confluence.
      const cut = Math.abs(offset) - reach - .6 * a / length - .43 * Math.sin(a * .29);
      const branch = Math.max(Math.abs(offset - (join - a) * .52 - Math.sin(.15 * (join - a))) - 1.34,
        a - join, join - a - Math.min(38, join));
      const d = fork ? Math.min(cut, branch) : cut;
      z = Math.min(z, .22 * d + .006 * Math.max(0, d) ** 2);
    }
    if (lake) {
      const dx = a - basin, dy = t - lakeAxis;
      const d = Math.hypot(dx * .77 + .95 * Math.sin(.45 * dy + bend), dy + Math.sin(dx * .32))
        + .7 * Math.sin(.48 * dx - .34 * dy + phase);
      z = Math.min(z, .14 * (d - radius) + .012 * Math.max(0, d - radius) ** 2);
    }
    return z;
  };
}

/** Mean bed height over the two equal-area triangles, before construction.
 * NW and SE each belong to both triangles. */
export function bedHeight(f: Relief, i: number): number {
  const k = i + Math.floor(i / (f.cols - 1)), h = f.natural;
  return (2 * (h[k] + h[k + f.cols + 1]) + h[k + 1] + h[k + f.cols]) / 6;
}

function adjacent(i: number, w: number, n: number, visit: (j: number) => void) {
  if (i >= w) visit(i - w);
  if (i % w) visit(i - 1);
  if ((i + 1) % w) visit(i + 1);
  if (i + w < n) visit(i + w);
}

/** Static backwaters share a level. Within each connected component, route
 * to its lowest boundary sill or, for a closed basin, the deepest sink.
 * The second flood assigns parents in discovery order, including on flats. */
function drainage(f: Relief, wet: Uint8Array) {
  const n = wet.length, w = f.cols - 1;
  const queue = new Int32Array(n), downstream = new Int32Array(n).fill(-1);
  const seen = new Uint8Array(n), shore = new Uint16Array(n);
  const edge = (i: number) => i < w || i >= n - w || !(i % w) || !((i + 1) % w);
  for (let start = 0; start < n; start++) {
    if (!wet[start] || seen[start]) continue;
    let outlet = start, size = 1;
    seen[start] = 1;
    queue[0] = start;
    for (let k = 0; k < size; k++) {
      const i = queue[k];
      if (edge(i) !== edge(outlet) ? edge(i) : bedHeight(f, i) < bedHeight(f, outlet)) outlet = i;
      adjacent(i, w, n, j => {
        if (!wet[j] || seen[j]) return;
        seen[j] = 1;
        queue[size++] = j;
      });
    }
    size = 1;
    seen[outlet] = 2;
    queue[0] = outlet;
    for (let k = 0; k < size; k++) {
      const i = queue[k];
      adjacent(i, w, n, j => {
        if (seen[j] !== 1) return;
        seen[j] = 2;
        downstream[j] = i;
        queue[size++] = j;
      });
    }
  }
  // Sweep out from both sides of every bank once, with no query-time searches.
  let size = 0;
  for (let i = 0; i < n; i++) {
    if (!wet[i]) continue;
    adjacent(i, w, n, j => {
      if (wet[j]) return;
      if (!shore[i]) queue[size++] = i;
      if (!shore[j]) queue[size++] = j;
      shore[i] = shore[j] = 1;
    });
  }
  for (let k = 0; k < size; k++) {
    const i = queue[k];
    adjacent(i, w, n, j => {
      if (shore[j]) return;
      shore[j] = shore[i] + 1;
      queue[size++] = j;
    });
  }
  return { downstream, shore };
}

/** The callback publishes directly into the material grid. The temporary
 * flood mask dies here. An offline bare-earth sampler can replace profile. */
export function survey(grid: Extent, seed: number, biome: BiomeProfile, climate: ClimateEnvelope,
  markWater: (i: number) => void, source = profile(grid, seed, biome, climate)): Geography {
  const { ox, oy, cols, rows } = grid;
  const f = createRelief(ox, oy, cols, rows, source);
  const wet = new Uint8Array(cols * rows);
  for (let i = 0; i < wet.length; i++) {
    if (bedHeight(f, i) >= WATER_LEVEL) continue;
    markWater(i);
    wet[i] = 1;
  }
  restoreSurface(f, i => !!wet[i]);
  updateBounds(f);
  return { seed, relief: f, ...drainage(f, wet) };
}

/** Restore an ungraded construction surface from the original bed and mask.
 * A fresh exhibit can change the pad dimensions before the first frame. */
export function restoreSurface(f: Relief, wet: (i: number) => boolean) {
  const cols = f.cols - 1;
  f.grade.fill(Grade.Natural);
  for (let i = 0; i < f.height.length; i++) f.height[i] = Math.max(WATER_LEVEL, f.natural[i]);
  for (let i = 0; i < cols * (f.rows - 1); i++) {
    if (!wet(i)) continue;
    const k = i + Math.floor(i / cols);
    for (const v of [k, k + 1, k + f.cols, k + f.cols + 1]) {
      f.height[v] = WATER_LEVEL;
      f.grade[v] = Grade.Water;
    }
  }
}
