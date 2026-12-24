// Launch each route in its own browser process. Keep every result, including failures.
// node scripts/perf/apex.mjs --edge --dist=dist --tag=apex
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const tag = args.find(a => a.startsWith('--tag='))?.slice(6) ?? 'apex';
if (!/^[\w-]+$/.test(tag) || args.some(a => !/^--(tag=|dist=|edge$)/.test(a))) throw Error('Use --edge --dist=... --tag=...');
const common = args.filter(a => !a.startsWith('--tag='));
const files = [];
const run = (script, flags) => {
  const path = fileURLToPath(new URL(script, import.meta.url));
  const child = spawnSync(process.execPath, [path, ...flags], { stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
};
for (let i = 1; i <= 10; i++) {
  const id = tag + '-' + String(i).padStart(2, '0');
  if (existsSync(join('artifacts/redline', id))) throw Error('Choose a new tag to preserve all trials');
  for (const name of ['wabush', 'chicago']) {
    run('./redline.mjs', [...common, '--live', '--routes=' + name, '--tag=' + id]);
    files.push(join('artifacts/redline', id, name, 'live.json'));
  }
}
run('./certify-redline.mjs', ['--apex', ...files]);
