/** Bounded scratch for a compact patch of a world grid (stride 65536).
 * Never owns simulation state. Rebuild before each synchronous pass. A
 * second distant front, a large river or a tiny spill uses the sparse map.
 * Leave a one-cell halo so all eight neighbours are ordinary array reads. */
export const PITCH = 128;
export class LocalGrid<T> {
  readonly values = new Array<T | undefined>(PITCH * PITCH);
  readonly mask = new Uint8Array(PITCH * PITCH);
  private origin = 0;

  index(key: number) {
    const d = key - this.origin;
    const y = Math.floor((d + 32768) / 65536);
    const x = d - y * 65536;
    return x >= 0 && x < PITCH && y >= 0 && y < PITCH ? y * PITCH + x : -1;
  }

  prepare(cells: Map<number, T>, walls?: Set<number>): boolean {
    if (cells.size < 80) return false;
    this.origin = cells.keys().next().value! - 64 * 65537;
    this.mask.fill(0);
    this.values.fill(undefined);
    for (const [key, cell] of cells) {
      const p = this.index(key);
      if (p < PITCH || p >= PITCH * (PITCH - 1) || p % PITCH === 0 || p % PITCH === PITCH - 1) return false;
      this.values[p] = cell;
    }
    if (walls) for (const key of walls) {
      const p = this.index(key);
      if (p >= 0) this.mask[p] = 1;
    }
    return true;
  }
}
