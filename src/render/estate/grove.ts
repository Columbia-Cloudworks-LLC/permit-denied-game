import type { ForestGarnish, ForestMass } from '../forestCanopy';
import type { RenderFrame } from '../renderFrame';
import { Rng, mixSeed } from '../../game/rng';
import type { Town } from '../../world/town';
import { residence } from './residences';
import { distanceToGround } from '../../world/estateGround';
import { villaYards } from './villaGardens';
import { estateOrigin } from './grounds';

// Use the same decorative canopy layer and shadow receiver as the forests.
// These borders give way under the tracks without adding solid obstructions,
// debris, cash, or objectives. The original site trees remain physical props.
const groves = new WeakMap<Town, ForestGarnish[]>();
export function plant(town: Town, trees: ForestGarnish[] = []) {
  for (const yard of villaYards(town)) trees.push(...yard.trees);
  const site = estateOrigin(town);
  if (!site) {
    if (trees.length) groves.set(town, trees);
    else groves.delete(town);
    return;
  }
  const { x, y, key } = site;
  const plan = residence(town);
  const palms =
    plan &&
    (plan.form === 'riviera' || plan.form === 'hacienda' || (plan.form === 'modern' && plan.garden === 'terrace'));
  const xeric = plan && (plan.form === 'pueblo' || plan.garden === 'cloister');
  const rng = new Rng(mixSeed(town.seed ^ 0x6732));
  function put(u: number, v: number, s: number, small = false) {
    const seed = 0x100000000 + trees.length;
    const needle = key === 'alpine' || key === 'villa' || (key === 'atlantic' && trees.length % 3 !== 0);
    trees.push({
      x: x + u,
      y: y + v,
      seed,
      scale: s * rng.range(0.83, 1.2),
      heading: rng.range(-0.4, 0.4),
      species: small
        ? 'oak-shrub'
        : palms && trees.length % 3 !== 0
          ? 'jungle-palm'
          : xeric
            ? 'scrub'
            : key === 'villa' && trees.length % 4 === 0
              ? 'jungle-palm'
              : needle
                ? 'pine'
                : 'oak',
      tint: trees.length % 3,
      form: small ? 'understory' : 'edge',
      phenology: town.look,
    });
  }
  if (plan && town.estatePlan) {
    const s = town.estatePlan;
    const { axis, garden, landscape, n } = s;
    // Plant in clusters on the outside of the long walks. Reject a whole
    // crown around buildings and the garden, including a driveway margin.
    const open = (u: number, v: number) =>
      !(Math.abs(u - garden.x - 8) < 9.3 && Math.abs(v - garden.y - 4) < 5.5) &&
      !(Math.abs(u - axis) < 12 && v > 11 && v < 45) &&
      !(Math.abs(u - 35) < 9 && v >= 44) &&
      !landscape.lanes.some((l) => l.points.some((q) => Math.hypot(q.x - u, q.y - v) < l.width * 0.5 + 1.5)) &&
      !town.buildings.some(
        (b) =>
          u > b.x - x - 1.5 &&
          u < b.x - x + b.w * b.cellSize + 1.5 &&
          v > b.y - y - 1.6 &&
          v < b.y - y + b.d * b.cellSize + 2.3,
      ) &&
      distanceToGround(s, x + u, y + v) < -1;
    // Clusters thin out where the hill falls away from the estate.
    for (let i = 0; i < landscape.edge.length; i += 4) {
      if ((i / 4 + n) % 5 === 1) continue;
      const [px, py] = landscape.edge[i];
      const { center } = landscape;
      const density = landscape.land === 'pass' ? 10 : xeric ? 4 : 7;
      for (let j = 0; j < density; j++) {
        const f = rng.range(0.65, 0.97);
        const u = center.x + f * (px - center.x) + rng.range(-2.8, 2.8);
        const v = center.y + f * (py - center.y) + rng.range(-2.8, 2.8);
        if (open(u, v)) put(u, v, (palms ? 1.59 : 1.38) - j * 0.06, j > 4);
      }
    }
    groves.set(town, trees);
    return;
  }
  for (let i = 0; i < 2; i++) {
    const u = i ? 67.7 : 3.3;
    for (let j = 0; j < 16; j++) {
      if (j === 8) continue;
      const v = 3 + j * 3.04;
      put(u + rng.range(-1, 1), v + rng.range(-0.53, 0.53), key === 'alpine' ? 1.6 : 1.24);
      if (j % 3 !== 0) put(u + (i ? -2.1 : 2.1), v + 1.3, 0.93, j % 2 === 1);
    }
    for (let j = 0; j < 7; j++) {
      const t = (i ? 42.7 : 5.7) + j * 3.48;
      put(t, 2.63 + rng.range(-0.32, 0.32), 1.24);
      if (j % 3 !== 1) put(t, 50.91, 0.84);
    }
    const walk = i ? 43.6 : 22.8;
    for (let j = 0; j < 3; j++) put(walk, 15.9 + 3.7 * j, 0.86);
    for (let j = 0; j < 3; j++) put(i ? 39.8 : 29.99, 42.3 + 3.8 * j, 0.74);
    put(i ? 46.75 : 18.73, 34.6, 1.04);
    put(i ? 47.8 : 19.43, 37.3, 0.65, true);
  }
  groves.set(town, trees);
}
const flattened = new WeakMap<Town, Set<number>>();
export function borders({ town, dozer, showPlayer }: RenderFrame, submit: (tree: ForestGarnish) => void) {
  const trees = groves.get(town);
  if (!trees) return;
  let tracks = flattened.get(town);
  for (const tree of trees) {
    if (tracks?.has(tree.seed)) continue;
    if (showPlayer && Math.abs(dozer.x - tree.x) < 1.08 && Math.abs(dozer.y - tree.y) < 1.08) {
      if (!tracks) flattened.set(town, (tracks = new Set()));
      tracks.add(tree.seed);
      continue;
    }
    submit(tree);
  }
}
// Once per terrain rebuild, carve the cultivated area out of the visual
// forest. Keep real prop trees and clip merged overview strips at the edge.
export function clearGarden(town: Town, trees: ForestGarnish[], masses: ForestMass[]) {
  const site = estateOrigin(town);
  if (!site) return;
  const { x, y } = site,
    l = x + 1,
    r = x + 70,
    t = y + 1,
    b = y + 53;
  let n = 0;
  const plan = town.estatePlan;
  for (const tree of trees) {
    const keep = plan
      ? distanceToGround(plan, tree.x, tree.y) > 1
      : tree.x < l || tree.x > r || tree.y < t || tree.y > b;
    if (keep) trees[n++] = tree;
  }
  trees.length = n;
  const clipped: ForestMass[] = [];
  for (const m of masses) {
    if (plan) {
      if (distanceToGround(plan, m.x + m.w / 2, m.y + m.d / 2) > Math.hypot(m.w, m.d) / 2) clipped.push(m);
      continue;
    }
    const left = Math.max(m.x, l),
      top = Math.max(m.y, t),
      right = Math.min(m.x + m.w, r),
      bottom = Math.min(m.y + m.d, b);
    if (left >= right || top >= bottom) {
      clipped.push(m);
      continue;
    }
    if (m.y < top) clipped.push({ ...m, d: top - m.y });
    if (bottom < m.y + m.d) clipped.push({ ...m, y: bottom, d: m.y + m.d - bottom });
    if (m.x < left) clipped.push({ ...m, y: top, d: bottom - top, w: left - m.x });
    if (right < m.x + m.w)
      clipped.push({
        ...m,
        x: right,
        y: top,
        d: bottom - top,
        w: m.x + m.w - right,
      });
  }
  masses.length = 0;
  for (const m of clipped) masses.push(m);
}
