import type { SpeckPackets } from './speckPackets';
import type { Particle } from '../structure/types';

// A particle's original slot interleaves it with bird, smoke and vehicle
// commands at exactly equal depth. Keep the payload in contiguous columns
// and expand into Graphics commands only if WebGL rejects a material.
export class ParticleStream {
  readonly items: Particle[] = [];
  ranks = new Uint32Array(0);
  depths = new Float64Array(0);
  shifts = new Float64Array(0);
  count = 0;
  enabled = false;
  packets?: SpeckPackets;

  begin(capacity: number, packets?: SpeckPackets) {
    this.packets = packets;
    this.count = 0;
    this.enabled = !!packets || capacity >= 4096;
    if (!this.enabled || capacity <= this.ranks.length) return;
    const n = Math.max(capacity,this.ranks.length*2);
    // Grow the reference column with its numeric peers, before release.
    // Only count entries are live. No repeated push/reallocation on a burst.
    this.items.length = n;
    this.ranks = new Uint32Array(n);
    this.depths = new Float64Array(n);
    this.shifts = new Float64Array(n);
  }

  clear() {
    this.begin(0);
    this.items.length = 0;
  }

  record(p: Particle, commands: number, depth: number, shift: number) {
    const i = this.count++;
    this.items[i] = p;
    this.ranks[i] = commands+i;
    this.depths[i] = depth === 0 ? 0 : depth;
    this.shifts[i] = shift;
    return i;
  }

  append(p: Particle, commands: number, depth: number, shift: number) {
    const i = this.record(p,commands,depth,shift);
    this.packets?.write(i,p,shift);
  }

  restore<T>(commands: T[], expand: (particle: Particle, depth: number, shift: number) => T) {
    let effect = this.count-1, piece = commands.length-1;
    commands.length += this.count;
    for (let i=commands.length-1; effect >= 0; i--) {
      if (this.ranks[effect] === i) {
        commands[i] = expand(this.items[effect],this.depths[effect],this.shifts[effect]);
        effect--;
      } else commands[i] = commands[piece--];
    }
    this.count = 0;
  }
}
