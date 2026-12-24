// Validate a real-time run. Fixed-tick rendering, offline film and GPU queries
// are independent diagnostics and cannot pass this presentation check.
import { readFileSync } from 'node:fs';

if (process.argv.length < 3) throw Error('Usage: node scripts/perf/certify-redline.mjs path/to/live.json ...');
const metrics = [];
const args = process.argv.slice(2);
const apex = args[0] === '--apex';
const files = apex ? args.slice(1) : args;
const trials = new Map();
const recorded = new Set();
let environment;
for (const file of files) {
  const run = JSON.parse(readFileSync(file));
  const all = run.frames;
  const { meta, layout } = run;
  const city = layout?.city;
  if (city) {
    const expected = { chicago: ['overview', .1305135951473614], skyline: ['street', .42], pan: ['pan', .52] }[meta.route];
    if (!expected || expected[0] !== city || meta.seed !== 1260318023 || layout.buildings !== 61 ||
        all.some(f => f.zoom !== expected[1])) throw Error('Chicago framing or population changed in ' + file);
  }
  if (apex) {
    const key = JSON.stringify([meta.entry, meta.browser, meta.gpu, meta.cpu, meta.width, meta.height, meta.dpr]);
    environment ??= key;
    if (environment !== key || meta.build !== 'production' || !meta.recorded || recorded.has(meta.recorded) ||
        meta.width !== 1600 || meta.height !== 900 || meta.dpr !== 1 || run.retry !== 0 ||
        (meta.route === 'chicago' ? city !== 'overview' : meta.route !== 'wabush' || city ||
          layout.source !== 'farm-standpipe' || layout.pair !== 'propane-tank' || meta.seed !== 3065308642))
      throw Error('Expected distinct, matched fresh APEX runs in ' + file);
    recorded.add(meta.recorded);
    trials.set(meta.route, (trials.get(meta.route) ?? 0) + 1);
  }
  if (
    !file.endsWith('live.json') ||
    !Array.isArray(all) ||
    !all.length ||
    !run.meta?.entry ||
    run.instrumented ||
    run.glError ||
    run.disjoint ||
    run.tick < 390 ||
    (!city && (!(run.breach >= 0) || !(run.first >= 0))) ||
    !Number.isFinite(run.tick) ||
    all.some((f,i) => f.tick !== (all[i-1]?.tick ?? 0) + f.n ||
      !Number.isFinite(f.stamp) || Math.abs(f.stamp - (all[i-1]?.stamp ?? 0) - f.gap) > .001) ||
    all.at(-1).tick !== run.tick ||
    all.some((f) => !Number.isInteger(f.n) || f.n < 0 || !Number.isFinite(f.cpu) || !(f.gap > 0) || f.gpu !== undefined)
  )
    throw Error('Incomplete live run: ' + file);
  const overlap = all.filter((f) => f.wet && f.grain && (f.pools || f.hot || f.fires));
  if (run.layout.source === 'farm-standpipe' && run.layout.pair === 'propane-tank' && !overlap.length)
    throw Error('No simultaneous water, grain and fire in ' + file);
  for (const [window, frames] of [
    ['drive', all],
    ['interaction', overlap],
  ]) {
    if (!frames.length) continue;
    const seconds = frames.reduce((a, f) => a + f.gap, 0) / 1000,
      hz = frames.length / seconds;
    const percentile = (k, p) =>
      frames.map((f) => f[k]).sort((a, b) => a - b)[Math.ceil(p * frames.length) - 1];
    // Timestamps can straddle 16.6/16.7 ms. A 1.5-frame gap on this
    // 60 Hz display represents at least one missed presentation slot.
    const misses = frames.filter((f) => f.gap >= 25).length;
    const p95 = percentile('cpu', 0.95);
    // The 60 Hz qualification also needs 60 distinct simulation poses.
    // A missed tick followed by two steps can hide inside a perfect FPS average.
    const repeats = frames.filter((f) => f.n === 0).length;
    const catchUps = frames.filter((f) => f.n > 1).length;
    const steady = hz >= 59.5 && !misses && !repeats && !catchUps && run.dropped === 0 && p95 <= 1000 / 60;
    metrics.push({
      file,
      start: run.retry ? 'retry ' + run.retry : 'fresh',
      window,
      callbacks: frames.length,
      fps: +hz.toFixed(2),
      misses,
      repeats,
      catchUps,
      p95CPU: +p95.toFixed(2),
      p95Gap: +percentile('gap', 0.95).toFixed(2),
      maxGap: +percentile('gap', 1).toFixed(2),
      // Real-time input caps gaps at 50 ms before the fixed-step budget.
      // Report both sources of lost time. Either already fails the gate.
      cappedMs: +frames.reduce((s, f) => s + Math.max(0, f.gap - 50), 0).toFixed(2),
      droppedMs: +(run.dropped * 1000).toFixed(2),
      steady,
    });
    if (!steady) process.exitCode = 1;
  }
}
console.table(metrics);
if (apex) {
  if (trials.get('wabush') !== 10 || trials.get('chicago') !== 10)
    throw Error('APEX needs ten fresh Wabush and ten fresh Chicago runs on the same build');
  const drives = metrics.filter(row => row.window === 'drive');
  console.log('Steady full drives', drives.filter(row => row.steady).length, '/', drives.length);
}
