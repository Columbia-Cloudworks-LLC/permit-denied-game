import { stripVTControlCharacters } from 'node:util';

// Use the same signal developers see. On a passing shard Vitest prints
// individual cases only above slowTestThreshold, *before* rounding to ms.
// File totals, worker overhead and the integration project are not cases.
export function readShard(log) {
  const text = stripVTControlCharacters(log).replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z[ \t]/gm, '');
  const header = /^Unit shard (\d+)\/(\d+): (\d+) files,/m.exec(text);
  const totals = /^\s*Test Files\s+(\d+) passed \(\1\)\s+Tests\s+(\d+) passed \(\2\)/m.exec(text);
  if (!header || !totals || header.index >= totals.index) throw Error('Missing Vitest shard or results');
  const files = new Map();
  const slow = new Map();
  let file = '';
  for (const line of text.slice(header.index, totals.index).split(/\r?\n/)) {
    const suite = line.match(/^\s*✓\s+\|?unit\|?\s+(.+?\.test\.ts) \((\d+) tests?\) \d+ms\s*$/);
    if (suite) {
      file = suite[1].replaceAll('\\', '/');
      if (files.has(file)) throw Error('Repeated unit file');
      files.set(file, Number(suite[2]));
      continue;
    }
    const test = line.match(/^\s*✓\s+(.+?)\s+(\d+)ms\s*$/);
    if (!test) continue;
    const key = JSON.stringify([file, test[1]]);
    if (!file || slow.has(key) || Number(test[2]) < 300) throw Error('Unexpected Vitest case output');
    slow.set(key, { file, name: test[1], ms: Number(test[2]) });
  }
  const count = [...files.values()].reduce((sum, n) => sum + n, 0);
  if (files.size !== Number(header[3]) || files.size !== Number(totals[1]) || count !== Number(totals[2]) || slow.size > count) {
    throw Error('Incomplete Vitest shard');
  }
  return { index: Number(header[1]), total: Number(header[2]), files, slow, count };
}

// Shards change as estimates change. Compare whole OS inventories by
// relative path and full test name, never by shard or by duration alone.
export function combine(shards) {
  const files = new Set();
  const slow = new Map();
  let count = 0;
  if (!shards.length) throw Error('No unit shards');
  for (const [i, shard] of shards.toSorted((a, b) => a.index - b.index).entries()) {
    if (shard.index !== i + 1 || shard.total !== shards.length) throw Error('Missing or repeated unit shard');
    for (const file of shard.files.keys()) {
      if (files.has(file)) throw Error('Unit file ran on multiple shards');
      files.add(file);
    }
    for (const [key, value] of shard.slow) slow.set(key, value);
    count += shard.count;
  }
  return { count, slow };
}

export function compare(current, history) {
  const recent = history[0];
  const added = [], longer = [];
  for (const [key, test] of current.slow) {
    const times = history.flatMap(run => run.slow.has(key) ? [run.slow.get(key).ms] : []);
    if (recent && !recent.slow.has(key)) added.push({ ...test, hits: times.length });
    // Only report a timing delta when every sample is known. A fast
    // (unprinted) case has no measured duration in these reports.
    if (times.length === 3) {
      const median = times.sort((a, b) => a - b)[1];
      if (test.ms > median) longer.push({ ...test, median, delta: test.ms - median });
    }
  }
  return {
    added: added.sort((a, b) => b.ms - a.ms),
    longer: longer.sort((a, b) => b.delta - a.delta),
    cleared: recent && [...recent.slow.keys()].filter(key => !current.slow.has(key)).length,
  };
}

// Keep all file and case names literal in GitHub Markdown, even on forks.
function literal(value) {
  const text = value.replace(/[\x00-\x1f]/g, ' ').slice(0, 600)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;').replaceAll('@', '&#64;').replaceAll('`', '&#96;');
  return '<code>' + text + '</code>';
}

export function report(run, history, limit = Infinity, preview = false) {
  const platforms = ['windows', 'linux'];
  const link = r => '[#' + r.number + '](' + r.html_url + ')';
  const rows = platforms.map(os => ({
    os, label: os === 'windows' ? 'Windows' : 'Linux',
    ...compare(run[os], history.map(r => r[os])),
  }));
  const lines = [
    '### Unit test performance · 300 ms',
    '',
    history.length
      ? 'Newly slow in ' + link(run) + ' means flagged by Vitest on this OS and absent from the warning list on main ' + link(history[0]) + '. Includes new and renamed tests.'
      : 'No comparable successful main run is available for ' + link(run) + '. Showing current warnings only.',
    '',
    '| OS | Tests | Slow | Newly slow | No longer flagged |',
    '| --- | ---: | ---: | ---: | ---: |',
  ];
  for (const { os, label, added, cleared } of rows) {
    const { count, slow } = run[os];
    lines.push('| ' + [label, count, slow.size, history.length ? added.length : '—', cleared ?? '—'].join(' | ') + ' |');
  }
  const shared = [...run.windows.slow.keys()].filter(key => run.linux.slow.has(key)).length;
  lines.push('', '**' + shared + '** slow on both platforms. Warnings are advisory.');
  if (!history.length) return lines.join('\n');
  lines.push('', 'History counts warnings on the same OS in successful main runs ' + history.map(link).join(', ') + '.');
  for (const { label, added, longer } of rows) {
    lines.push('', '#### ' + label + ' · ' + added.length + ' newly slow');
    if (added.length) {
      lines.push('', '| Time | History | File | Test |', '| ---: | ---: | --- | --- |');
      for (const t of added.slice(0, limit)) {
        lines.push('| ' + t.ms + ' ms | ' + t.hits + '/' + history.length + ' | ' + literal(t.file) + ' | ' + literal(t.name) + ' |');
      }
      if (added.length > limit) lines.push('', 'Showing the slowest ' + limit + ' of ' + added.length + '. See the [run ' + (preview ? 'summary' : 'logs') + '](' + run.html_url + ').');
    }
    if (longer.length) {
      lines.push('', '<details><summary>Largest increases among tests slow in all three main runs</summary>', '',
        '| Median | Current | Change | File | Test |', '| ---: | ---: | ---: | --- | --- |');
      for (const t of longer.slice(0, 5)) {
        lines.push('| ' + t.median + ' ms | ' + t.ms + ' ms | +' + t.delta + ' ms | ' + literal(t.file) + ' | ' + literal(t.name) + ' |');
      }
      lines.push('', '</details>');
    }
  }
  return lines.join('\n');
}

// Leave room for GitHub's summary, comment and job output limits. Keep
// the counts and both platforms even on an unusually noisy run.
export function boundedReport(run, history, preview = false) {
  const budget = preview ? 55000 : 975000;
  let limit = preview ? 10 : Math.max(run.windows.slow.size, run.linux.slow.size);
  while (limit >= 0) {
    const body = report(run, history, limit, preview);
    if (Buffer.byteLength(body) <= budget) return body;
    if (!limit) break;
    limit = Math.floor(limit / 2);
  }
  throw Error('Timing summary exceeds GitHub limit');
}
