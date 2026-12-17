import type { FrameBuffer } from './frameBuffer';
import { prepareFrames } from './roofGeometry';

self.onmessage = ({ data }: MessageEvent<{ buffer: FrameBuffer; count: number }>) => {
  prepareFrames(data.buffer, data.count);
};
