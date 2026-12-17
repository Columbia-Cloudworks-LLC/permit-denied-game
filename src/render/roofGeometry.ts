import { ISO_W, ISO_H, ISO_Z } from '../game/constants';
import { frameBeamsAtPose } from '../structure/roof';
import { beamFaces } from './beamFaces';
import { convexOrder } from './faceOrder';
import { PAL } from './palette';
import { INPUT, OUTPUT, type FrameBuffer } from './frameBuffer';

// Publish only complete frames. Degenerate or nonconvex faces use the original
// Earcut path on the render thread, as do any jobs still in flight at paint time.
export function prepareFrames({ input, output, state }: FrameBuffer, count: number) {
  const colors = new Uint32Array(output.buffer);
  const points = new Array<number>(8);
  for (let i = 0; i < count; i++) {
    const start = i * INPUT;
    const pose = [];
    for (let j = start; j < start + 12; j += 3) {
      pose.push({ x: input[j], y: input[j+1], z: input[j+2] });
    }
    const bay = !!input[start+12], steel = !!input[start+13];
    const top = steel ? PAL.roofMetal : PAL.woodTop;
    const side = steel ? PAL.metalDark : PAL.woodDark;
    const y = input[start+15];
    let at = i * OUTPUT;
    for (const beam of frameBeamsAtPose(bay, pose)) {
      beamFaces((face, rgb, alpha) => {
        let k = 0;
        for (const v of face) {
          points[k++] = (v.x-v.y)*ISO_W;
          points[k++] = (v.x+v.y)*ISO_H-v.z*ISO_Z;
        }
        const order = convexOrder(points);
        if (!order) return;
        const color = ((alpha*255)<<24) | ((rgb&255)<<16) | (rgb&65280) | (rgb>>>16);
        for (const index of order) {
          output[at++] = points[index*2];
          output[at++] = points[index*2+1] + y;
          colors[at++] = color;
        }
      }, beam.a, beam.b, beam.kind === 'plate' ? .055 : .045, top, side, input[start+14]);
    }
    if (at === (i+1)*OUTPUT) Atomics.store(state, i+1, 1);
  }
  Atomics.store(state, 0, 0);
}
