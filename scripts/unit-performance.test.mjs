import assert from 'node:assert/strict';
import test from 'node:test';
import { boundedReport, combine, compare, readShard, report } from './unit-performance.mjs';

const log = (name, cases, shard = '1/1') => [
  'Unit shard ' + shard + ': 1 files, 2300 estimated worker ms',
  ' ✓  unit  ' + name + ' (' + (cases.length + 1) + ' tests) 4500ms',
  ...cases.map(([title, ms]) => '    ✓ ' + title + '  ' + ms + 'ms'),
  ' Test Files  1 passed (1)',
  '      Tests  ' + (cases.length + 1) + ' passed (' + (cases.length + 1) + ')',
  '   Duration  5.16s',
].join('\n');
const suite = cases => combine([readShard(log('src/world.test.ts', cases))]);
const run = (number, windows, linux) => ({
  number, html_url: 'https://github.com/org/repo/actions/runs/' + number, windows, linux,
});

test('counts printed cases, including rounded 300 ms, independently of file duration and runner formatting', () => {
  const raw = log('src\\world.test.ts', [['dispatch > orders a truck', 300]])
    .replaceAll('✓', '\x1b[32m✓\x1b[39m')
    .split('\n').map(line => '2026-12-29T12:00:00.1234567Z ' + line).join('\r\n');
  const parsed = readShard(raw);
  assert.equal(parsed.count, 2);
  assert.deepEqual(readShard(raw.replace(' unit ', ' |unit| ')), parsed);
  assert.deepEqual([...parsed.slow.values()], [{ file: 'src/world.test.ts', name: 'dispatch > orders a truck', ms: 300 }]);
  assert.equal(suite([]).slow.size, 0);
  assert.throws(() => suite([['unexpected', 299]]), /Unexpected/);
});

test('identifies new slow cases by file and suite even when totals fall and files move shards', () => {
  const old = combine([
    readShard(log('a.test.ts', [['x > shared', 800], ['y > shared', 620]], '1/2')),
    readShard(log('b.test.ts', [['unique', 330]], '2/2')),
  ]);
  const current = combine([
    readShard(log('a.test.ts', [['x > shared', 801]], '2/2')),
    readShard(log('b.test.ts', [['y > shared', 602]], '1/2')),
  ]);
  const { added, cleared } = compare(current, [old]);
  assert.equal(cleared, 2);
  assert.deepEqual(added, [{ file: 'b.test.ts', name: 'y > shared', ms: 602, hits: 0 }]);
});

test('incomplete, repeated or miscounted results cannot look like a speedup', () => {
  const raw = log('a.test.ts', [], '1/2');
  const part = readShard(raw);
  assert.throws(() => readShard(raw.split('Test Files')[0]), /Missing/);
  assert.throws(() => readShard(raw.replace('1 tests', '2 tests')), /Incomplete/);
  assert.throws(() => readShard(raw.replace('1 passed (1)', '1 passed (2)')), /Missing/);
  assert.throws(() => combine([]), /No unit/);
  assert.throws(() => combine([part]), /shard/);
  assert.throws(() => combine([part, part]), /shard/);
  assert.throws(() => combine([part, readShard(raw.replace('1/2', '2/2'))]), /multiple shards/);
});

test('newly slow is relative to each OS, with an independent warning history and three-run median', () => {
  const now = suite([['new on Windows', 640], ['longer', 1000]]);
  const prior = [910, 490, 700].map((ms, i) => run(10 - i,
    suite(i === 1 ? [['new on Windows', 410], ['longer', ms]] : [['longer', ms]]), now));
  const body = report(run(11, now, now), prior);
  assert.match(body, /Windows \| 3 \| 2 \| 1 \| 0/);
  assert.match(body, /Linux \| 3 \| 2 \| 0 \| 0/);
  assert.match(body, /640 ms \| 1\/3/);
  assert.match(body, /700 ms \| 1000 ms \| \+300 ms/);
  assert.match(body, /2\*\* slow on both/);
  assert.equal(body.match(/new on Windows/g)?.length, 1);
});

test('a cold start gives counts without labelling all existing warnings as regressions', () => {
  const body = report(run(1, suite([['old', 320]]), suite([])), []);
  assert.match(body, /No comparable successful main run/);
  assert.match(body, /Windows \| 2 \| 1 \| — \| —/);
  assert.doesNotMatch(body, /#### Windows/);
});

test('renders names as text and links a bounded PR preview to the complete list', () => {
  const cases = Array.from({ length: 15 }, (_, i) => ['seed ' + i + ' | run', 380 + i]);
  cases.push(['</code> @user `job` & <tag>', 800]);
  const current = run(8, suite(cases), suite([]));
  const history = [run(7, suite([]), suite([]))];
  const preview = boundedReport(current, history, true);
  assert.match(preview, /Showing the slowest 10 of 16/);
  assert.match(preview, /seed 14 &#124; run/);
  assert.match(preview, /&lt;\/code&gt; &#64;user &#96;job&#96; &amp; &lt;tag&gt;/);
  assert.doesNotMatch(preview, /seed 0 /);
  assert.match(boundedReport(current, history), /seed 0 /);
});
