import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { partition } from './unit-shards.mjs';

const root = resolve('project');
const files = ['a', 'b', 'c', 'd', 'new', 'another', 'untimed', 'last'].map(name => ({
  moduleId: resolve(root, 'src', name + '.test.ts'),
}));
const timings = {
  'src/a.test.ts': [10000, 5000],
  'src/b.test.ts': [5000, 10000],
  // The third file leaves a 1.5 s gap, between the two OS import costs.
  'src/c.test.ts': [3500, 3500],
  'src/d.test.ts': [2000, 2000],
};

test('every discovered file runs once, even with new, removed and tied files', () => {
  const sample = files.slice(1);
  for (const windows of [false, true]) {
    for (const count of [1, 3, 4, 5, 6]) {
      const jobs = partition(sample, root, count, timings, windows);
      assert.deepEqual(jobs, partition([...sample].reverse(), root, count, timings, windows));
      assert.equal(jobs.length, count);
      assert.ok(jobs.every(job => job.files.length));
      const assigned = jobs.flatMap(job => job.files);
      assert.equal(assigned.length, sample.length);
      assert.deepEqual(new Set(assigned), new Set(sample));
    }
  }
  assert.throws(() => partition(files, root, 0, timings, false), /count/);
});

test('long suites lead their own jobs and smaller suites fill the lightest job for that OS', () => {
  const win = partition(files.slice(0, 4), root, 2, timings, true);
  const linux = partition(files.slice(0, 4), root, 2, timings, false);
  assert.deepEqual(win.map(job => job.files), [[files[0], files[3]], [files[1], files[2]]]);
  assert.deepEqual(linux.map(job => job.files), [[files[1]], [files[0], files[2], files[3]]]);
});

test('the game suites share one compiler without starving filtered shards', () => {
  const game = ['Game', 'GameChallenge', 'GameReplay', 'GameCareer']
    .map(name => ({ moduleId: resolve(root, 'src/game/' + name + '.test.ts') }));
  const all = files.concat(game);
  for (const windows of [false, true]) {
    const count = windows ? 6 : 5;
    const jobs = partition([...all].reverse(), root, count, timings, windows);
    assert.deepEqual(jobs, partition(all, root, count, timings, windows));
    assert.deepEqual(jobs[0].files.slice(0, game.length), game);
    assert.ok(jobs.every(job => job.files.length));
    assert.deepEqual(new Set(jobs.flatMap(job => job.files)), new Set(all));
    assert.equal(jobs.flatMap(job => job.files).length, all.length);
    const filtered = partition(game, root, 4, timings, windows);
    assert.ok(filtered.every(job => job.files.length === 1));
  }
});
