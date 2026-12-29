import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ffmpeg, limits, movie, poster } from './encode.mjs';

export function checkMetadata({ streams, format }, bytes, posterBytes) {
  const [video] = streams;
  assert.equal(streams.length, 1, 'Expected exactly one stream and no audio');
  assert.equal(video.codec_type, 'video');
  assert.equal(video.codec_name, 'vp9');
  assert.equal(video.pix_fmt, 'yuv420p');
  assert.equal(video.width, limits.width);
  assert.equal(video.height, limits.height);
  assert.equal(video.r_frame_rate, limits.fps + '/1');
  assert.equal(Number(video.nb_read_frames), limits.frames, 'Wrong decoded frame count');
  assert.equal(Number(format.duration), limits.frames / limits.fps, 'Wrong duration');
  assert.ok(bytes > 0 && bytes <= limits.bytes, 'WebM size outside budget: ' + bytes);
  assert.ok(posterBytes > 0 && posterBytes <= limits.poster, 'Poster size outside budget: ' + posterBytes);
}

function digest(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// Sample every frame at low resolution. Mean luma differences are measured
// on the right half, where the player actually sees the action.
const width = 128, height = 72;
function samples(file) {
  return ffmpeg(['-i', file, '-vf', 'scale=128:72:flags=area,format=gray',
    '-fps_mode', 'passthrough', '-f', 'rawvideo', 'pipe:1']);
}

function distance(a, b) {
  let delta = 0;
  for (let y = 0; y < height; y++) for (let x = width / 2; x < width; x++) {
    const i = y * width + x;
    delta += Math.abs(a[i] - b[i]);
  }
  return delta / (width * height / 2);
}

export function checkPictures(moviePixels, still, beats) {
  const size = width * height;
  assert.equal(moviePixels.length, size * limits.frames);
  assert.equal(still.length, size, 'Expected a single poster');
  const frame = i => moviePixels.subarray(i * size, (i + 1) * size);
  const seam = distance(frame(599), frame(0));
  const match = distance(still, frame(0));
  assert.ok(match < 4, 'Poster differs from the first frame: ' + match);
  assert.ok(seam < 6, 'Visible cut at the loop boundary: ' + seam);
  let offset = 0;
  const motion = beats.map(({ slot, frames }, index) => {
    const end = offset + frames - beats[(index + 1) % 4].leadIn;
    let delta = 0;
    for (let i = offset + 1; i < end; i++) delta += distance(frame(i - 1), frame(i));
    const mean = delta / (end - offset - 1);
    assert.ok(mean > .45, 'No action in ' + slot + ': ' + mean);
    offset += frames;
    return +mean.toFixed(3);
  });
  return { seam: +seam.toFixed(3), posterDifference: +match.toFixed(3), motion };
}

export function verify(dir, beats) {
  const video = join(dir, movie), still = join(dir, poster);
  const probe = file => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames',
    '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  const bytes = statSync(video).size, posterBytes = statSync(still).size;
  const metadata = probe(video);
  checkMetadata(metadata, bytes, posterBytes);
  const [image] = probe(still).streams;
  assert.ok(image?.codec_name === 'webp' && image.width === limits.width && image.height === limits.height,
    'Invalid WebP poster');
  const pictures = checkPictures(samples(video), samples(still), beats);
  return { bytes, posterBytes, frames: Number(metadata.streams[0].nb_read_frames),
    seconds: Number(metadata.format.duration), ...pictures, sha256: { [movie]: digest(video), [poster]: digest(still) } };
}
