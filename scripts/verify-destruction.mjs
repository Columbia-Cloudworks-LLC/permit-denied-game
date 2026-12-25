import { build } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const dir = 'artifacts/destruction';
const entry = pathToFileURL(resolve(dir, 'verify.mjs')).href;

if (isMainThread) {
  await mkdir(dir, { recursive: true });
  await build({
    configFile: false, publicDir: false, logLevel: 'warn',
    build: {
      outDir: dir, emptyOutDir: false, target: 'node22', minify: false, ssr: 'src/destruction/verify.ts',
      rollupOptions: { output: { entryFileNames: 'verify.mjs', inlineDynamicImports: true } },
    },
  });
  const { assets } = await import(entry);
  const ids = process.argv.slice(2);
  for (const id of ids) if (!assets.some(a => a.id === id)) throw Error('Unknown asset ' + id);
  const queue = assets.flatMap((a, i) => !ids.length || ids.includes(a.id) ? [i] : []);
  const total = queue.length;
  const results = [];
  await Promise.all(Array.from({ length: Math.min(total, 6, availableParallelism()) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: queue.shift() });
    worker.on('error', fail).on('exit', code => code ? fail(Error('Worker stopped ' + code)) : done());
    worker.on('message', record => {
      results.push(record);
      if (record.issues.length) console.error(record.id, record.issues.slice(0, 3));
      if (results.length % 20 === 0) console.log(`${results.length}/${total} · ${record.id}`);
      worker.postMessage(queue.shift());
    });
  })));
  results.sort((a, b) => a.id.localeCompare(b.id));
  const counts = Object.fromEntries(['variants', 'cells', 'targets', 'groups', 'samples'].map(key =>
    [key, results.reduce((sum, row) => sum + row[key], 0)]));
  const summary = { assets: total, ...counts, flagged: results.filter(r => r.issues.length).length };
  const path = dir + (ids.length ? '/subset.json' : '/coverage.json');
  await writeFile(path, JSON.stringify({ summary, results }, null, 2));
  console.log(summary, path);
  if (summary.flagged) process.exitCode = 1;
} else {
  const { verify } = await import(entry);
  const job = index => {
    if (index === undefined) parentPort.close();
    else parentPort.postMessage(verify(index));
  };
  parentPort.on('message', job);
  job(workerData);
}
