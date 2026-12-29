import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  assert.deepEqual(beats.map(b => b.id), ['yard', 'austin', 'congress', 'hancock']);
  assert.deepEqual(timeline(beats).map(cue => cue.frame), [589, 130, 295, 460]);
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
  const config = release({ featuredCity: site.id, featuredGimmick: 'hancock', featuredPayoff: 'congress' });
  const cities = [...sites, { ...site, id: 'gn-9', introduced: version }];
  const plan = selectBeats(version, cities, config);
  assert.deepEqual(plan.map(({ pin, pick }) => (pick ?? pin).id), ['yard', site.id, 'hancock', 'congress']);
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
  assert.deepEqual(attempts, ['hancock', 'congress']);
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
