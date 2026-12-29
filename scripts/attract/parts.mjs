import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkShot } from './plan.mjs';

// Source indices include the incoming dissolve. The skyline gets much
// more expensive as the camera pulls back, so give later workers less.
export const wideRanges = new Map([
  ['wide-1', [0, 87]],
  ['wide-2', [87, 128]],
  ['wide-3', [128, 154]],
  ['wide-4', [154, 175]],
]);

export function frameRange(worker, choice, beat) {
  // A failed feature can affect just one worker. Have that worker record
  // the entire pin so the stitcher never mixes two different cities.
  const range = wideRanges.get(worker);
  if (range && (!choice.pick || beat.id === choice.pick.id)) return range;
  return [0, beat.frames + beat.leadIn];
}

export const frameName = index => String(index).padStart(3, '0') + '.jpg';

export async function loadShot(folder, buildId, choice) {
  const input = JSON.parse(await readFile(join(folder, 'shot.json'), 'utf8'));
  return checkShot(input, buildId, choice);
}

export async function joinWide(parts, dest, buildId, choice) {
  const workers = await Promise.all([...wideRanges.keys()].map(async name => {
    const folder = join(parts, 'reel-' + name);
    const shot = await loadShot(folder, buildId, choice);
    const [from, to] = frameRange(name, choice, shot.beat);
    assert.equal(shot.evidence.from, from, 'Wrong start for ' + name);
    assert.equal(shot.evidence.sourceFrames, to - from, 'Wrong frame count for ' + name);
    return { name, folder, shot, from, to };
  }));

  const fallback = choice.pick && workers.find(w => w.shot.reason);
  const selected = fallback ? [fallback] : workers;
  const first = selected[0].shot;
  const last = selected.at(-1).shot;
  await mkdir(dest, { recursive: true });
  let index = 0;
  for (const { from, to, folder, shot } of selected) {
    assert.deepEqual(shot.beat, first.beat, 'Mixed wide replays');
    assert.equal(from, index, 'Missing or overlapping wide frames');
    for (; index < to; index++) {
      const file = frameName(index);
      await copyFile(join(folder, file), join(dest, file));
    }
  }
  assert.equal(index, first.beat.frames + first.beat.leadIn, 'Incomplete wide shot');
  const timings = workers.map(({ name, from, to, shot }) => ({
    name, from, to, captureMs: shot.captureMs, renderMs: shot.evidence.renderMs,
  }));
  return {
    ...first, workers: timings, captureMs: Math.max(...timings.map(w => w.captureMs)),
    evidence: { first: first.evidence.first, last: last.evidence.last,
      sourceFrames: index, renderMs: Math.max(...timings.map(w => w.renderMs)) },
  };
}
