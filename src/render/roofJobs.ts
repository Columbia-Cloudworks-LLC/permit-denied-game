import { frameBuffer, INPUT, LIMIT, OUTPUT } from './frameBuffer';
import type { FaceGraphics } from './solidFace';
import type { RoofVertex } from '../structure/types';

export class RoofJobs {
  private readonly buffer = frameBuffer();
  private readonly worker = new Worker(new URL('./roof.worker.ts', import.meta.url), { type: 'module' });
  private count = 0;
  private frame = 0;
  private available = false;
  private failed = false;
  queued = 0;
  used = 0;

  static create() {
    if (!globalThis.crossOriginIsolated || typeof Worker === 'undefined') return;
    try { return new RoofJobs(); } catch { return undefined; }
  }

  private constructor() {
    this.worker.onerror = () => this.destroy();
  }

  destroy() {
    this.failed = true;
    this.worker.terminate();
  }

  begin() {
    // The main thread never waits. Skip a batch if the previous one still
    // owns the shared storage. No previous-frame indices survive begin().
    this.available = !this.failed && !Atomics.load(this.buffer.state, 0);
    this.frame++;
    this.count = 0;
  }

  queue(pose: RoofVertex[], bay: boolean, steel: boolean, alpha: number, y: number) {
    if (!this.available || pose.length !== 4 || this.count >= LIMIT) return;
    const frame = this.frame;
    const i = this.count++;
    let at = i * INPUT;
    const { input, state } = this.buffer;
    Atomics.store(state, i+1, 0);
    for (const v of pose) {
      input[at++] = v.x;
      input[at++] = v.y;
      input[at++] = v.z;
    }
    input[at++] = +bay;
    input[at++] = +steel;
    input[at++] = alpha;
    input[at] = y;
    return (g: FaceGraphics) => {
      if (this.failed || frame !== this.frame || !g.overviewFaces || !Atomics.load(state, i+1)) return false;
      const data = this.buffer.output.subarray(i*OUTPUT, (i+1)*OUTPUT);
      if (!g.overviewFaces.appendFrame(data, y)) return false;
      this.used++;
      return true;
    };
  }

  dispatch() {
    if (!this.count) return;
    this.queued += this.count;
    Atomics.store(this.buffer.state, 0, 1);
    try { this.worker.postMessage({ buffer: this.buffer, count: this.count }); }
    catch { this.destroy(); }
  }
}
