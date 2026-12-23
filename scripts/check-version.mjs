import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function checkVersion(previous, current, lock) {
  const valid = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
  if (![previous,current].every(v => valid.test(v))) throw Error('Use major.minor.patch versions');
  const [a,b,c] = previous.split('.').map(Number);
  const next = [`${a}.${b}.${c+1}`, `${a}.${b+1}.0`, `${a+1}.0.0`];
  if (!next.includes(current)) throw Error(`Release after ${previous} must be one of ${next.join(', ')}`);
  if (lock.version !== current || lock.packages[''].version !== current) throw Error('Run npm version to sync the lockfile');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const base = process.argv[2] ?? 'origin/main';
  const previous = JSON.parse(execFileSync('git', ['show', base + ':package.json'], { encoding: 'utf8' }));
  const read = name => JSON.parse(readFileSync(name, 'utf8'));
  checkVersion(previous.version, read('package.json').version, read('package-lock.json'));
}
