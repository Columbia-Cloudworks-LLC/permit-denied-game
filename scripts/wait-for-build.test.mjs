import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waitForBuild } from './wait-for-build.mjs';

const completed = { name: 'build', status: 'completed', conclusion: 'success' };

test('browser setup waits for the Linux artifact producer, including its final checks', async () => {
  const polls = [
    [{ ...completed, name: 'windows-build' }],
    [{ name: 'build', status: 'queued' }],
    [{ name: 'build', status: 'in_progress' }],
    [completed],
  ];
  let waits = 0;
  await waitForBuild(async () => polls.shift(), async () => { waits++; });
  assert.equal(waits, 3);
  assert.equal(polls.length, 0);
});

test('a finished build needs no delay and an unsuccessful one blocks the browser', async () => {
  const noWait = () => assert.fail('unexpected delay');
  await waitForBuild(async () => [completed], noWait);
  for (const conclusion of ['cancelled', 'failure', 'skipped', 'timed_out']) {
    await assert.rejects(waitForBuild(async () => [{ ...completed, conclusion }], noWait),
      new RegExp('Game build ended with ' + conclusion));
  }
  await assert.rejects(waitForBuild(async () => [], async () => {}), /Timed out/);
});
