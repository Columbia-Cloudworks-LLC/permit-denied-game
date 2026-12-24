import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const gate = fileURLToPath(new URL('./perf/certify-redline.mjs', import.meta.url));
function trial(city, serial) {
  return {
    meta: {
      route: city ? 'chicago' : 'wabush', seed: city ? 1260318023 : 3065308642,
      recorded: new Date(serial * 1000).toISOString(), entry: 'fixture', build: 'production',
      width: 1600, height: 900, dpr: 1,
    },
    layout: city ? { city: 'overview', buildings: 61 } : { source: 'farm-standpipe', pair: 'propane-tank' },
    frames: Array.from({ length: 390 }, (_, i) => ({
      tick: i + 1, n: 1, cpu: 9, gap: 1000/60, stamp: (i+1)*1000/60,
      zoom: city ? .1305135951473614 : 1.15, wet: !city, grain: !city, fires: !city,
    })),
    tick: 390, first: city ? -1 : 34, breach: city ? -1 : 69, retry: 0, dropped: 0,
    glError: 0, disjoint: false, instrumented: false,
  };
}

test('APEX requires two independent ten-launch sets at the original framing and uninterrupted physics', t => {
  const root = mkdtempSync(join(tmpdir(), 'apex-gate-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = Array.from({ length: 20 }, (_, i) => {
    const dir = join(root, String(i));
    mkdirSync(dir);
    const file = join(dir, 'live.json');
    writeFileSync(file, JSON.stringify(trial(i % 2, i)));
    return file;
  });
  function run(list = files) {
    const result = spawnSync(process.execPath, [gate, '--apex', ...list], { encoding: 'utf8' });
    if (result.error) throw result.error;
    return result;
  }
  assert.equal(run().status, 0);
  assert.match(run(files.slice(1)).stderr, /ten fresh/);
  assert.match(run([files[2], ...files.slice(1)]).stderr, /distinct/);
  const city = trial(true, 1);
  city.frames[10].zoom = .52;
  writeFileSync(files[1], JSON.stringify(city));
  assert.match(run().stderr, /framing/);
  writeFileSync(files[1], JSON.stringify(trial(true, 1)));
  const cold = trial(false, 0);
  cold.frames[0].n = cold.frames[0].tick = 0;
  cold.frames[1].n = 2;
  writeFileSync(files[0], JSON.stringify(cold));
  assert.match(run().stdout, /19 \/ 20/);
  assert.equal(run().status, 1);
  const noOverlap = trial(false, 0);
  for (const frame of noOverlap.frames) frame.fires = false;
  writeFileSync(files[0], JSON.stringify(noOverlap));
  assert.match(run().stderr, /No simultaneous/);
});
