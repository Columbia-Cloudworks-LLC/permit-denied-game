// Four displaced xyz corners, bay flag, steel flag, opacity and screen elevation.
export const INPUT = 16;
export const LIMIT = 512;
// Five beams with four quads each, six vertices per quad, three words per vertex.
export const OUTPUT = 5 * 4 * 6 * 3;

export function frameBuffer() {
  return {
    state: new Int32Array(new SharedArrayBuffer(4 * (LIMIT + 1))),
    input: new Float64Array(new SharedArrayBuffer(8 * INPUT * LIMIT)),
    output: new Float32Array(new SharedArrayBuffer(4 * OUTPUT * LIMIT)),
  };
}
export type FrameBuffer = ReturnType<typeof frameBuffer>;
