import type { ForestGarnish } from './forestCanopy';

// Forest trees never move within a plan. Partition them once, then feed the
// original detailed visibility tests a conservative, painter-ordered subset.
const SIDE = 12;
const PAD = 1.6;
const WIDTH = SIDE + PAD * 2;
interface Cluster {
  x: number;
  y: number;
  height: number;
  ids: number[];
}

export class CanopyIndex {
  private readonly grid: Cluster[] = [];
  private readonly slots: number[] = [];
  private readonly visible: ForestGarnish[] = [];
  constructor(private readonly trees: readonly ForestGarnish[]) {
    const bins = new Map<string, Cluster>();
    for (let i = 0; i < trees.length; i++) {
      const tree = trees[i]!,
        x = Math.floor(tree.x / SIDE) * SIDE,
        y = Math.floor(tree.y / SIDE) * SIDE,
        key = x + ',' + y;
      let q = bins.get(key);
      if (!q) {
        q = { x: x - PAD, y: y - PAD, height: 0, ids: [] };
        bins.set(key, q);
        this.grid.push(q);
      }
      q.height = Math.max(q.height, 3.6 * tree.scale);
      q.ids.push(i);
    }
  }

  query(
    low: number,
    high: number,
    onScreen: (x: number, y: number, w: number, d: number, z0: number, z1: number) => boolean,
    casts: (x: number, y: number, w: number, d: number, height: number) => boolean,
  ) {
    const { slots, visible } = this;
    slots.length = visible.length = 0;
    // shadowLayer.visible bounds the receiver elevations around the centre.
    // Expand that range to include the entire relief even on high mesas.
    const extra = Math.max(0, high - low - WIDTH * 2);
    for (const q of this.grid) {
      if (
        !onScreen(q.x, q.y, WIDTH, WIDTH, low, high + q.height) &&
        !casts(q.x, q.y, WIDTH, WIDTH, q.height + extra)
      )
        continue;
      for (const id of q.ids) slots.push(id);
    }
    if (slots.length > this.trees.length / 2) return this.trees;
    slots.sort((a, b) => a - b);
    for (const i of slots) visible.push(this.trees[i]!);
    return visible;
  }
}
