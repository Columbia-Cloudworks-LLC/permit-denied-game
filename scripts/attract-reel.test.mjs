import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { frameName, frameRange, joinWide, wideRanges } from './attract/parts.mjs';
import { checkShot, manifest, pinned, resolveBeat, selectBeats, timeline } from './attract/plan.mjs';
import { checkMetadata, checkPictures } from './attract/verify.mjs';
import { transitions } from './attract/encode.mjs';

const version = '2.1.3';
const site = { id: 'gn-100', seed: 99, label: 'SAMPLE / CITY', updated: version };
const sites = [site, ...pinned().slice(1).map(({ destination: id, seed }) => ({ id, seed }))];
const release = fields => ({ ...manifest, releases: { [version]: fields } });

test('the permanent four slots and title cues match the approved edit', () => {
  const plan = selectBeats('9.9.9', sites);
  assert.ok(plan.every(choice => !choice.pick));
  const beats = plan.map(choice => choice.pin);
  assert.deepEqual(beats.map(b => b.id), ['yard', 'austin', 'boost', 'hancock']);
  assert.deepEqual(timeline(beats).map(cue => cue.frame), [589, 130, 295, 460]);
  assert.deepEqual(timeline(beats).map(cue => cue.label), [
    'HOME YARD / PROVING GROUND', 'HOME YARD / HEAVY SHOP',
    'AUSTIN / JATO + SHAPED-CHARGE BLADE', 'CHICAGO / ILLINOIS',
  ]);
  const featured = selectBeats(version, sites).map(({ pick, pin }) => pick ?? pin);
  assert.equal(featured[1].destination, site.id);
  assert.equal(timeline(featured)[1].label, 'HOME YARD / HEAVY SHOP');
  const filter = transitions(beats);
  assert.equal(filter.match(/xfade=/g).length, 4);
  assert.match(filter, /trim=end_frame=18/);
  assert.match(filter, /duration=0.466667:offset=19.400000/);
  assert.throws(() => pinned({ ...manifest, replays: {} }), /Missing pin/);
});

test('priority is new destination, newly authored plan, then edit with a stable ID tie-break', () => {
  const authored = { ...site, id: 'gn-200', firstPlan: version };
  const another = { ...authored, id: 'gn-30' };
  const fresh = { ...site, id: 'gn-333', introduced: version };
  const wide = list => selectBeats(version, list)[1].pick.id;
  assert.equal(wide([site]), site.id);
  assert.equal(wide([site, authored]), authored.id);
  assert.equal(wide([authored, another, site]), another.id);
  assert.equal(wide([another, site, authored]), another.id);
  assert.equal(wide([site, authored, fresh]), fresh.id);
});

test('release picks can change the city and both action slots without reordering or leaking into the next version', () => {
  const config = release({ featuredCity: site.id, featuredGimmick: 'hancock', featuredPayoff: 'boost' });
  const cities = [...sites, { ...site, id: 'gn-9', introduced: version }];
  const plan = selectBeats(version, cities, config);
  assert.deepEqual(plan.map(({ pin, pick }) => (pick ?? pin).id), ['yard', site.id, 'hancock', 'boost']);
  assert.deepEqual(plan.map(({ pin, pick }) => (pick ?? pin).frames), [135, 165, 165, 135]);
  assert.ok(selectBeats('2.1.4', cities, config).every(x => !x.pick));
});

test('bad pointers and missed impacts retry their own pin, while broken pins fail closed', async () => {
  const plan = selectBeats(version, sites, release({ featuredCity: 'absent', featuredGimmick: 'hancock', featuredPayoff: 'yard' }));
  assert.match(plan[1].reason, /absent/);
  assert.match(plan[3].reason, /yard/);
  const attempts = [];
  const shot = await resolveBeat(plan[2], async beat => {
    attempts.push(beat.id);
    if (beat.id === 'hancock') throw Error('missed impact');
    return 'ok';
  });
  assert.deepEqual(attempts, ['hancock', 'boost']);
  assert.equal(shot.evidence, 'ok');
  assert.match(shot.reason, /missed impact/);
  await assert.rejects(resolveBeat(plan[0], async () => { throw Error('bad pin'); }), /bad pin/);
});

test('assembly rejects shots from another release, commit or slot', () => {
  const plan = selectBeats(version, sites);
  const buildId = { version, commit: 'same' };
  const input = { buildId, shot: { beat: plan[1].pick } };
  assert.equal(checkShot(input, buildId, plan[1]), input.shot);
  assert.throws(() => checkShot(input, { ...buildId, version: '2.1.2' }, plan[1]), /Mismatched/);
  assert.throws(() => checkShot(input, { ...buildId, commit: 'other' }, plan[1]), /Mismatched/);
  assert.throws(() => checkShot(input, buildId, plan[0]), /Mismatched/);
});

test('wide workers preserve all 175 source frames in order, including pre-roll', async t => {
  const { parts, output, write, choice, buildId } = await wideFixture(t);
  for (const name of wideRanges.keys()) await write(name);
  const shot = await joinWide(parts, output, buildId, choice);
  assert.equal(shot.evidence.sourceFrames, 175);
  assert.equal(shot.evidence.first.index, 0);
  assert.equal(shot.evidence.last.index, 174);
  assert.equal(shot.captureMs, 87);
  assert.equal(shot.workers.length, 4);
  for (let i = 0; i < 175; i++) {
    assert.equal(await readFile(join(output, frameName(i)), 'utf8'), choice.pick.id + i);
  }
  await write('wide-2', false, 1);
  await assert.rejects(joinWide(parts, output, buildId, choice), /Wrong start/);
  await assert.rejects(joinWide(parts, output, { ...buildId, commit: 'other' }, choice), /Mismatched release/);
});

test('a single failed wide segment replaces the entire city with its pin', async t => {
  const { parts, output, write, choice, buildId } = await wideFixture(t);
  for (const name of wideRanges.keys()) await write(name, name === 'wide-3');
  const shot = await joinWide(parts, output, buildId, choice);
  assert.equal(shot.beat.id, 'austin');
  assert.match(shot.reason, /failed/);
  assert.equal(shot.evidence.sourceFrames, 175);
  for (const i of [0, 86, 87, 127, 128, 153, 154, 174]) {
    assert.equal(await readFile(join(output, frameName(i)), 'utf8'), 'austin' + i);
  }
});

async function wideFixture(t) {
  const parts = await mkdtemp(join(tmpdir(), 'wide-'));
  t.after(() => rm(parts, { recursive: true, force: true }));
  const choice = selectBeats(version, sites)[1];
  const buildId = { version, commit: 'fixture' };
  async function write(name, failed = false, shift = 0) {
    const beat = failed ? choice.pin : choice.pick;
    const [from, to] = frameRange(name, choice, beat);
    const folder = join(parts, 'reel-' + name);
    await mkdir(folder, { recursive: true });
    const shot = {
      beat, reason: failed ? 'city failed' : undefined, captureMs: to - from,
      evidence: { from: from + shift, sourceFrames: to - from, first: { index: from }, last: { index: to - 1 } },
    };
    await writeFile(join(folder, 'shot.json'), JSON.stringify({ buildId, shot }));
    for (let i = from; i < to; i++) await writeFile(join(folder, frameName(i)), beat.id + i);
  }
  return { parts, output: join(parts, 'joined'), write, choice, buildId };
}

test('the media guard rejects incorrect durations, frame counts, sound and over-budget files', () => {
  const stream = { codec_type: 'video', codec_name: 'vp9', width: 1152, height: 648,
    r_frame_rate: '30/1', pix_fmt: 'yuv420p', nb_read_frames: '600' };
  const valid = { streams: [stream], format: { duration: '20.00000' } };
  checkMetadata(valid, 2_200_000, 33_000);
  for (const duration of ['0', '19.967', '21']) {
    assert.throws(() => checkMetadata({ ...valid, format: { duration } }, 100, 100), /duration/);
  }
  assert.throws(() => checkMetadata({ ...valid, streams: [{ ...stream, nb_read_frames: '599' }] }, 1, 1), /frame count/);
  assert.throws(() => checkMetadata({ ...valid, streams: [stream, {}] }, 1, 1), /no audio/);
  assert.throws(() => checkMetadata(valid, 2_500_001, 100), /budget/);
  assert.throws(() => checkMetadata(valid, 100, 80_001), /budget/);
});

test('decoded pixels catch a still clip, a mismatched poster and a visible wrap', () => {
  const size = 128 * 72, pixels = Buffer.alloc(600 * size), poster = Buffer.alloc(size);
  const check = () => checkPictures(pixels, poster, pinned());
  assert.throws(check, /No action/);
  for (let i = 0; i < 600; i++) pixels.fill(i % 2, i * size, (i + 1) * size);
  assert.equal(check().seam, 1);
  pixels.fill(200, 599 * size);
  assert.throws(check, /loop boundary/);
  poster.fill(100);
  assert.throws(check, /Poster/);
});
