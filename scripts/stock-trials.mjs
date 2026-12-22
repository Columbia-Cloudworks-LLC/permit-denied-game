// From repo root: node scripts/stock-trials.mjs --workers=4 > trials.jsonl
// Optional: --ids=gn-4887398,gn-5128581 --policy=careful --seconds=90
import { build } from 'vite';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { availableParallelism } from 'node:os';

const {
  values: { workers, ids, seconds, policy, weather },
} = parseArgs({
  options: {
    weather: { type: 'string', default: 'clear' },
    workers: { type: 'string', default: '1' },
    ids: { type: 'string', default: '' },
    seconds: { type: 'string', default: '600' },
    policy: { type: 'string', default: 'direct' },
  },
});
if (!['clear', 'worst', 'storm', 'heat', 'dust'].includes(weather)) throw Error('Unknown weather suite');
if (
  !Number.isInteger(+workers) ||
  +workers < 1 ||
  +workers > availableParallelism() ||
  !Number.isFinite(+seconds) ||
  +seconds <= 0 ||
  !['direct', 'careful', 'landmark', 'gentle'].includes(policy)
)
  throw Error(
    'Expected a positive time, one worker per available CPU at most, and direct, careful, landmark or gentle policy.',
  );

const outDir = 'node_modules/.stock-engine';
await build({
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  build: {
    ssr: 'scripts/stock-driver.mjs',
    outDir,
    emptyOutDir: false,
    rollupOptions: { output: { entryFileNames: 'run.mjs' } },
  },
});
const runs = Array.from(
  { length: +workers },
  (_, i) =>
    new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [outDir + '/run.mjs', String(i), workers, seconds, ids, policy, weather],
        {
          stdio: ['ignore', 'inherit', 'inherit'],
        },
      );
      child.on('error', reject);
      child.on('exit', (code) => {
        if (code !== 0) process.exitCode = 1;
        resolve();
      });
    }),
);
await Promise.all(runs);
