import type { footpaths } from '../world/footpaths';
import type { Town } from '../world/town';
import { heightAt } from '../world/elevation';

// One local field for the whole encounter. Its outer ring stays closed, so
// four-way flood fills never wrap around corners or leave the play area.
export const FIELD_SIDE = 81;
export const FIELD_STEP = 0.72;
const N = FIELD_SIDE,
  middle = (N - 1) / 2,
  cells = N * N,
  size = FIELD_STEP;
const sides = [1, -1, N, -N];
const rows = [N, -N];
const unseen = 65535;

export class EncounterField {
  private readonly floor = new Float32Array(cells);
  private readonly base = new Uint8Array(cells);
  private readonly open = new Uint8Array(cells);
  private readonly queue = new Uint16Array(cells);
  private readonly distance = new Uint16Array(cells);
  private readonly startX: number;
  private readonly startY: number;
  private revision = -1;
  target = -1;

  constructor(town: Town, clear: ReturnType<typeof footpaths>['clear'], radius: number, origin?: { x: number; y: number }) {
    this.startX = (origin?.x ?? town.spawnX) - middle * size;
    this.startY = (origin?.y ?? town.spawnY) - middle * size;
    for (let v = 1; v < N - 1; v++)
      for (let u = 1; u < N - 1; u++) {
        const i = v * N + u,
          x = this.x(i),
          y = this.y(i);
        if (
          !clear(x, y, true) || (radius > 0 && (
          !clear(x - radius, y - radius, true) ||
          !clear(x + radius, y - radius, true) ||
          !clear(x - radius, y + radius, true) ||
          !clear(x + radius, y + radius, true)))
        )
          continue;
        this.base[i] = 1;
        this.floor[i] = town.network.grade ? heightAt(town.network.grade, x, y) : 0;
      }
    this.route(town, origin?.x ?? town.spawnX, origin?.y ?? town.spawnY);
  }

  x(i: number) {
    return this.startX + (i % N) * size;
  }
  y(i: number) {
    return this.startY + Math.floor(i / N) * size;
  }
  cell(x: number, y: number) {
    const u = Math.round((x - this.startX) / size),
      v = Math.round((y - this.startY) / size);
    return u <= 0 || v <= 0 || u >= N - 1 || v >= N - 1 ? 0 : v * N + u;
  }
  reachable(i: number) {
    return this.distance[i] !== unseen;
  }
  height(i: number) {
    return this.floor[i];
  }
  canStep(a: number, b: number) {
    return !!this.open[b] && Math.abs(this.floor[a] - this.floor[b]) < 0.44;
  }

  // Reuse the preceding reachability result to snap destinations out of walls,
  // across rubble and back inside the connected part of this neighborhood.
  route(town: Town, x: number, y: number) {
    const changed = this.revision !== town.pile.revision;
    const at = this.cell(x, y);
    if (!changed && at && at === this.target) return;
    if (changed) {
      this.revision = town.pile.revision;
      for (let i = 0; i < cells; i++)
        if (this.base[i]) this.open[i] = town.pile.heightAt(this.x(i), this.y(i)) < 0.45 ? 1 : 0;
    }
    let root = -1,
      best = Infinity;
    for (let i = 0; i < cells; i++) {
      if (!this.open[i] || this.distance[i] === unseen) continue;
      const d = (this.x(i) - x) ** 2 + (this.y(i) - y) ** 2;
      if (d < best) {
        best = d;
        root = i;
      }
    }
    this.target = root;
    this.distance.fill(unseen);
    if (root < 0) return;
    this.distance[root] = 0;
    this.queue[0] = root;
    let count = 1;
    for (let k = 0; k < count; k++) {
      const i = this.queue[k];
      for (const d of sides) {
        const j = i + d;
        if (this.distance[j] === unseen && this.canStep(i, j)) {
          this.distance[j] = this.distance[i] + 1;
          this.queue[count++] = j;
        }
      }
    }
  }

  // Rank a compact patch ahead of the driver. All spawn positions have a
  // traversable route to the player. Wildlife prefers the verge.
  formation(
    town: Town,
    clear: ReturnType<typeof footpaths>['clear'],
    number: number,
    spacing: number,
    wild: boolean,
    heading = town.spawnHeading,
  ) {
    const sx = town.spawnX,
      sy = town.spawnY;
    const dx = Math.cos(heading),
      dy = Math.sin(heading);
    const spots: { i: number; score: number }[] = [];
    const along = wild ? 10.5 : 13;
    for (let i = 0; i < cells; i++) {
      if (this.distance[i] === unseen || this.distance[i] > 38) continue;
      const x = this.x(i),
        y = this.y(i),
        u = x - sx,
        v = y - sy;
      if (
        u * u + v * v < (wild ? 7.6 : 9) ** 2 ||
        town.vehicles.some((car) => (car.x - x) ** 2 + (car.y - y) ** 2 < 3.6)
      )
        continue;
      const score =
        (u * dx + v * dy - along) ** 2 +
        (u * dy - v * dx - (wild ? 2.25 : 0)) ** 2 +
        (wild && !clear(x, y) ? 9 : 0) +
        this.distance[i] * 0.18;
      spots.push({ i, score });
    }
    spots.sort((a, b) => a.score - b.score);
    const result: number[] = [];
    for (const { i } of spots) {
      if (result.length && (this.x(result[0]) - this.x(i)) ** 2 + (this.y(result[0]) - this.y(i)) ** 2 > 64)
        continue;
      if (result.some((j) => (this.x(j) - this.x(i)) ** 2 + (this.y(j) - this.y(i)) ** 2 < spacing ** 2))
        continue;
      result.push(i);
      if (result.length === number) break;
    }
    return result;
  }

  // Diagonals are safe only if both adjacent cardinal cells are free.
  next(i: number) {
    let best = i;
    for (const d of sides) {
      const j = i + d;
      if (!this.canStep(i, j)) continue;
      if (this.distance[j] < this.distance[best]) best = j;
      if (Math.abs(d) !== 1) continue;
      for (const n of rows) {
        const k = j + n;
        if (this.distance[k] < this.distance[best] && this.canStep(i, i + n) && this.canStep(i, k)) best = k;
      }
    }
    return best;
  }
}
