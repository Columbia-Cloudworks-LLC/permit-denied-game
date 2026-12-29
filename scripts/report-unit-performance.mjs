import { execFile } from 'node:child_process';
import { appendFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { boundedReport, combine, readShard } from './unit-performance.mjs';

const exec = promisify(execFile);
const { GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_STEP_SUMMARY, GITHUB_OUTPUT } = process.env;
const base = 'repos/' + GITHUB_REPOSITORY + '/actions/';

// Newer gh refuses ANSI in a redirected response unless explicitly
// requested. Older clients do not recognize the option. Only logs need
// it, and readShard strips control codes before inspecting any text.
const help = await exec('gh', ['api', '--help']);
const logFlags = help.stdout.includes('--allow-escape-sequences') ? ['--allow-escape-sequences'] : [];

// Only fetch logs for the finished unit jobs. No reporter, artifact upload
// or additional test execution on the critical path.
async function api(path) {
  const args = ['api', base + path];
  if (path.endsWith('/logs')) args.push(...logFlags);
  const { stdout } = await exec('gh', args, { maxBuffer: 8 * 1024 * 1024, timeout: 30000 });
  return stdout;
}

async function readJob(id) {
  // GitHub can finish a worker just before publishing its log.
  for (let attempt = 0; ; attempt++) {
    try {
      return readShard(await api('jobs/' + id + '/logs'));
    } catch (error) {
      if (attempt === 2) throw error;
      await delay(1000 * (attempt + 1));
    }
  }
}

async function collect(id, number) {
  const { jobs } = JSON.parse(await api('runs/' + id + '/jobs?filter=latest&per_page=100'));
  const unit = jobs.filter(j => /^(windows|linux)-unit \(\d+\)$/.test(j.name));
  if (!unit.length) return; // Before the two-platform shard workflow.
  if (unit.some(job => job.conclusion !== 'success')) throw Error('Incomplete unit jobs');
  const entries = await Promise.all(unit.map(job => readJob(job.id)));
  const platform = os => combine(entries.filter((_, i) => unit[i].name.startsWith(os + '-')));
  return {
    number, html_url: 'https://github.com/' + GITHUB_REPOSITORY + '/actions/runs/' + id,
    windows: platform('windows'), linux: platform('linux'),
  };
}

async function main() {
  if (!GITHUB_REPOSITORY || !GITHUB_RUN_ID || !GITHUB_STEP_SUMMARY || !GITHUB_OUTPUT) {
    throw Error('Expected a GitHub Actions run and summary paths');
  }
  const { run_number } = JSON.parse(await api('runs/' + GITHUB_RUN_ID));
  const current = await collect(GITHUB_RUN_ID, run_number);
  if (!current) throw Error('No sharded unit results');
  const { workflow_runs } = JSON.parse(await api('workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=10'));
  const history = [];
  for (const run of workflow_runs) {
    if (run.run_number >= run_number) continue;
    const sample = await collect(run.id, run.run_number);
    if (!sample) break;
    history.push(sample);
    if (history.length === 3) break;
  }

  // Bound both outputs, including Markdown markup and multi-byte names.
  // The pull request gets a compact preview and a link to the full table.
  const summary = boundedReport(current, history);
  await appendFile(GITHUB_STEP_SUMMARY, summary + '\n');
  const preview = boundedReport(current, history, true);
  await appendFile(GITHUB_OUTPUT, 'preview=' + JSON.stringify(preview) + '\n');
  console.log(preview.split('####')[0]);
}

await main();
