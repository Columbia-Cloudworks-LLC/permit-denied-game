import { execFileSync } from 'node:child_process';
import { devNull } from 'node:os';
import { join } from 'node:path';
import { statSync } from 'node:fs';

export const movie = 'title-reel.webm';
export const poster = 'title-poster.webp';
export const limits = { width: 1152, height: 648, fps: 30, frames: 600, bytes: 2_500_000, poster: 80_000 };

export function ffmpeg(args) {
  return execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-nostdin', '-y', ...args], {
    maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'],
  });
}

export function transitions(beats) {
  const { width, height, fps } = limits;
  const seconds = n => (n / fps).toFixed(6);
  const filters = [];
  // Keep the opening pre-roll for the tail. The last decoded frame is the
  // simulation tick immediately preceding frame zero, without a repeated hold.
  const scale = 'scale=' + width + ':' + height + ':in_range=pc:in_color_matrix=bt601:out_range=pc:flags=lanczos';
  const prepare = scale + ',format=gbrp,setsar=1,settb=1/' + fps + ',setpts=N';
  const lead = beats[0].leadIn;
  filters.push('[0:v]' + prepare + ',split=2[head][tail]',
    '[head]trim=start_frame=' + lead + ',setpts=N[cut0]',
    '[tail]trim=end_frame=' + lead + ',setpts=N[in0]');
  let end = 0;
  for (let i = 0; i < beats.length; i++) {
    end += beats[i].frames;
    const next = (i + 1) % beats.length;
    if (next) filters.push('[' + next + ':v]' + prepare + '[in' + next + ']');
    const { leadIn, dissolve } = beats[next];
    filters.push('[cut' + i + '][in' + next + ']xfade=transition=fade:duration=' +
      seconds(dissolve) + ':offset=' + seconds(end - leadIn) + '[cut' + (i + 1) + ']');
  }
  filters.push('[cut4]scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+bicubic,format=yuv420p[out]');
  return filters.join(';');
}

export function encode(dir, beats, sources) {
  const { width, height, fps, frames } = limits;
  const raw = join(dir, 'cut.yuv');
  const output = join(dir, movie);
  const inputs = beats.flatMap(beat => ['-framerate', String(fps), '-start_number', '0',
    '-threads', '2', '-i', join(sources, 'reel-' + beat.slot, '%03d.jpg')]);
  ffmpeg(['-filter_complex_threads', '3', ...inputs, '-filter_complex', transitions(beats),
    '-map', '[out]', '-an', '-fps_mode', 'passthrough', '-f', 'rawvideo', raw]);
  if (statSync(raw).size !== frames * width * height * 1.5) throw Error('Incomplete four-beat cut');
  const source = ['-f', 'rawvideo', '-video_size', width + 'x' + height, '-pixel_format', 'yuv420p',
    '-framerate', String(fps), '-i', raw];
  for (const pass of ['1', '2']) {
    console.log('Encoding VP9 pass', pass);
    ffmpeg([...source, '-an', '-c:v', 'libvpx-vp9', '-b:v', '875k', '-deadline', 'good',
      '-cpu-used', pass === '1' ? '4' : '3', '-threads', '4', '-tile-columns', '1', '-row-mt', '0',
      '-g', '120', '-pass', pass, '-passlogfile', join(dir, 'reel'), '-fflags', '+bitexact',
      '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709',
      ...(pass === '1' ? ['-f', 'null', devNull] : [output])]);
  }
  ffmpeg(['-i', output, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', join(dir, poster)]);
}
