import type { Particle } from '../structure/types';
import type { ParticleStream } from './particleStream';
import type { SpeckPackets } from './speckPackets';

// One page covers neighbouring pool indices. A landing does not need an
// individual draw, string key, cache entry, buffer and two typed views.
// The stream ranks still include this chip, even on a depth tie with dust.
const PAGE = 1024;
class Chips {
  readonly kind = new Array<Particle['kind']>(PAGE);
  readonly stamp = new Float64Array(PAGE*8);
  readonly words = new Uint32Array(PAGE*5);
}
const landings = new WeakMap<SpeckPackets, Chips[]>();

/** Preserve the exact centimetre pose and 32-step fade of ParticleDraw.
 * Keep the first float32 geometry and packed tint within each step. A
 * terrain change can move the chip even if its local pose stays fixed. */
export function landChip(stream: ParticleStream, p: Particle, slot: number, commands: number, depth: number, shift: number) {
  const packets = stream.packets!;
  let pages = landings.get(packets);
  if (!pages) landings.set(packets,pages=[]);
  const page = pages[slot >>> 10] ??= new Chips();
  const i = slot & (PAGE-1), a = i*8, k = i*5, stamps = page.stamp;
  const x = Math.round(p.x*100), y = Math.round(p.y*100), z = Math.round(p.z*100);
  const rot = Math.round(p.rot*100), fade = Math.round(Math.min(1,p.life/p.maxLife)*32);
  const tint = p.tint ?? -1;
  const draw = stream.record(p,commands,depth,shift);
  const words = packets.colors, saved = page.words, dest = draw*5;
  if (page.kind[i] !== p.kind || stamps[a] !== x || stamps[a+1] !== y || stamps[a+2] !== z ||
      stamps[a+3] !== rot || stamps[a+4] !== fade || stamps[a+5] !== p.size ||
      stamps[a+6] !== tint || stamps[a+7] !== shift) {
    page.kind[i] = p.kind;
    stamps[a] = x; stamps[a+1] = y; stamps[a+2] = z; stamps[a+3] = rot;
    stamps[a+4] = fade; stamps[a+5] = p.size; stamps[a+6] = tint; stamps[a+7] = shift;
    packets.write(draw,p,shift);
    for (let j=0; j<5; j++) saved[k+j] = words[dest+j];
  } else {
    for (let j=0; j<5; j++) words[dest+j] = saved[k+j];
  }
}
