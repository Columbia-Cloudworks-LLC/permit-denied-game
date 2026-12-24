import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const [base, change, ...towns] = process.argv.slice(2);
if (!base || !change) throw Error('Usage: node scripts/perf/compare-redline.mjs BEFORE AFTER [route ...]');
const folder = (id, town) => join('artifacts/redline', id, town);
const read = (id, town) => readFile(join(folder(id, town), 'checks.json'), 'utf8').then(JSON.parse);
for (const town of towns.length ? towns : ['wabush']) {
  const [a, b] = await Promise.all([read(base, town), read(change, town)]);
  if (!a.length || a.length !== b.length) throw Error('Missing samples');
  let worst = 0,
    total = 0;
  for (const [i, { mark, state }] of a.entries()) {
    const mismatch = b[i].mark.tick !== mark.tick || JSON.stringify(b[i].state) !== JSON.stringify(state);
    if (mismatch) process.exitCode = 1;
    const load = (id) =>
      sharp(join(folder(id, town), 'checks', mark.tick + '.png'))
        .removeAlpha()
        .raw()
        .toBuffer();
    const [x, y] = await Promise.all([load(base), load(change)]);
    if (x.length !== y.length) throw Error('Image size mismatch');
    let sum = 0,
      touched = 0,
      visible = 0;
    for (let p = 0; p < x.length; p += 3) {
      const r = Math.abs(x[p] - y[p]),
        g = Math.abs(x[p + 1] - y[p + 1]),
        b = Math.abs(x[p + 2] - y[p + 2]);
      sum += r + g + b;
      if (r + g + b) touched++;
      if (Math.max(r, g, b) > 8) visible++;
    }
    const mae = sum / x.length;
    // Allow 8-bit colour rounding. Reject a missing effect or shifted scene.
    const imageDiff = mae > 0.15 || visible > (x.length / 3) * 0.005;
    if (imageDiff) process.exitCode = 1;
    total += mae;
    worst = Math.max(worst, visible);
    console.log(
      mark.tick,
      mismatch ? 'STATE DIFF' : imageDiff ? 'IMAGE DIFF' : 'ok',
      mae.toFixed(4),
      touched,
      visible,
    );
  }
  console.log(
    town,
    change,
    'samples',
    a.length,
    'mean RGB absolute error',
    (total / a.length).toFixed(5),
    'worst pixels >8',
    worst,
  );
}
