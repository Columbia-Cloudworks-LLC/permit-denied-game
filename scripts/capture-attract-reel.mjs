import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { withGameCapture } from './capture/harness.mjs';
import { atlas, selectBeats, resolveBeat } from './attract/plan.mjs';
import { frameRange, joinWide, loadShot, wideRanges } from './attract/parts.mjs';
import { captureBeat } from './attract/capture.mjs';
import { encode, movie, poster } from './attract/encode.mjs';
import { verify } from './attract/verify.mjs';

const { values } = parseArgs({ options: {
  'split-wide': { type: 'boolean' },
  plan: { type: 'boolean' }, built: { type: 'boolean' }, edge: { type: 'boolean' }, slot: { type: 'string' }, stitch: { type: 'boolean' },
} });
assert.ok(!values['split-wide'] || values.stitch, '--split-wide requires --stitch');
const json = async file => JSON.parse(await readFile(file, 'utf8'));
const { version } = await json('package.json');
const buildId = { version, commit: process.env.DEPLOY_SHA || 'local' };
const plan = selectBeats(version, await atlas());
const parts = 'artifacts/attract-shots';
const out = 'artifacts/attract-reel';

async function record(choices, dir) {
  // Production chunk boundaries let openGame install the capture hook in
  // this browser only. The bootstrap build is never uploaded for deployment.
  if (!values.built) await build();
  assert.deepEqual(await json('dist/build.json'), buildId);
  return withGameCapture(async session => {
    const results = [];
    for (const choice of choices) {
      const start = performance.now();
      const worker = values.slot ?? choice.pin.slot;
      const shot = await resolveBeat(choice, beat =>
        captureBeat(session, join(dir, 'reel-' + worker), beat, frameRange(worker, choice, beat)));
      const captureMs = Math.round(performance.now() - start);
      console.log(shot.beat.slot, { captureMs, renderMs: shot.evidence.renderMs });
      results.push({ ...shot, captureMs });
    }
    return results;
  }, { edge: values.edge });
}

async function assemble() {
  await mkdir(out, { recursive: true });
  const dir = await mkdtemp(join(out, 'capture-'));
  try {
    const inputs = plan.map(({ pin }) => join(values.stitch ? parts : dir, 'reel-' + pin.slot));
    const shots = values.stitch ? await Promise.all(plan.map((choice, i) => {
      if (values['split-wide'] && choice.pin.slot === 'wide') {
        inputs[i] = join(dir, 'reel-wide');
        return joinWide(parts, inputs[i], buildId, choice);
      }
      return loadShot(inputs[i], buildId, choice);
    })) : await record(plan, dir);
    const beats = shots.map(shot => shot.beat);
    const start = performance.now();
    encode(dir, beats, inputs);
    const encoded = performance.now();
    const metrics = verify(dir, beats);
    const encodeMs = Math.round(encoded - start);
    const verifyMs = Math.round(performance.now() - encoded);
    const report = { ...buildId, shots, metrics, encodeMs, verifyMs };
    console.log({ encodeMs, verifyMs });
    await writeFile(join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    // Keep the previous good cut until all four shots and both files pass.
    // Install the report last. Packaging verifies both media digests.
    for (const file of [movie, poster, 'report.json']) await rename(join(dir, file), join(out, file));
    for (const { beat, reason } of shots) console.log(beat.slot, beat.source, beat.id, beat.label, reason ?? '');
    console.log('Verified', version, metrics);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

console.log('Attract reel for', version);
for (const { pin, pick, reason } of plan) {
  const shot = pick ?? pin;
  console.log(pin.slot, shot.source, shot.id, shot.label, 'fallback', pin.id, reason ?? '');
}
if (values.slot !== undefined) {
  const slot = wideRanges.has(values.slot) ? 'wide' : values.slot;
  const choice = plan.find(item => item.pin.slot === slot);
  assert.ok(choice && !values.stitch && !values.plan, 'Select a single valid slot to record');
  const [shot] = await record([choice], parts);
  await writeFile(join(parts, 'reel-' + values.slot, 'shot.json'), JSON.stringify({ buildId, shot }));
} else if (!values.plan) {
  await assemble();
}
