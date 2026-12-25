/** Regression set from the exterior review. No PNG baselines. Check the actual
 * rendered pixels near a hit with a fixed camera, first bare, then with effects. */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const covered = [
  'ccgt-condenser', 'courtyard-apartment', 'courtyard-midrise', 'creole-court',
  'garden-apartment-block', 'la-palazzo', 'mega-beaver-travel-plaza',
];
const entries = [
  'boarding-house', 'branch-library', 'city-hall', 'civic', 'civic-records-tower',
  'clock-hall', 'community-hall', 'farmhouse-rear-wing', 'hollywood-movie-palace',
  'library-beaux-arts', 'library-bermed', 'library-brutalist', 'library-carnegie',
  'library-formalist', 'library-georgian', 'library-gothic', 'library-mill',
  'library-net-zero', 'library-podium', 'library-postmodern', 'library-prairie',
  'library-pueblo', 'library-romanesque', 'library-suburban', 'library-timber',
  'neighborhood-clinic', 'neighborhood-theater', 'pabst-theater-hall', 'permit-office',
  'police-headquarters', 'post-office', 'river-mart', 'school-classroom-wing',
  'synagogue-classical', 'village-hall',
];
const queue = [...covered, ...entries].map(id => 'building:' + id).concat('site:civic-block', 'site:school-grounds');
const total = queue.length;
const url = pathToFileURL(process.argv[2] ?? 'artifacts/destruction/Inspector.html').href;
const errors = [];

function inspect({ id, sweep }) {
  const s = window.__destruction.studio, v = s.view;
  s.load(id);
  // For multi-building lots reproduce the first member of the selected cut.
  if (id.startsWith('site:')) {
    const host = id === 'site:civic-block' ? 'permit-office' : 'school-classroom-wing';
    const b = s.run.lot.town.buildings.find(b => b.archetypeId === host);
    const middle = Math.floor(b.w / 2);
    s.select(s.run.all.find(t => t.kind === 'cell' && t.b === b && t.c.gx === middle && t.c.gy === b.d - 1).index);
  }
  const { run, target } = s;
  s.draw(true);
  const unit = v.world.zoom;
  v.focus(target);
  const region = document.createElement('canvas');
  region.width = 160;
  region.height = 128;
  const ctx = region.getContext('2d', { willReadFrequently: true });
  function pixels(zoom, effects, noHud = false) {
    v.layers.effects = effects;
    v.world.noHud = noHud;
    v.camera.scale = zoom / unit;
    s.draw();
    const canvas = v.app.canvas;
    ctx.drawImage(canvas, Math.floor(canvas.width / 2) - 80, Math.floor(canvas.height / 2) - 64, 160, 128, 0, 0, 160, 128);
    return ctx.getImageData(0, 0, 160, 128).data;
  }
  function changed(a, b) {
    let count = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i+1] - b[i+1]), Math.abs(a[i+2] - b[i+2])) >= 34) count++;
    }
    return count;
  }
  const wear = [], hits = [], chips = [];
  const zooms = [1.15, .88], previous = zooms.map(z => pixels(z, true));
  const intact = zooms.map(z => pixels(z, false, true));
  const bare = [...intact];
  for (const force of [25, 35, 40]) {
    run.append({ kind: 'hit', indices: [target.index], side: 'south', force, frames: force === 40 ? 1 : 12 });
    for (const [i, zoom] of zooms.entries()) {
      const next = pixels(zoom, false, true);
      wear.push(changed(bare[i], next));
      bare[i] = next;
      const current = pixels(zoom, true);
      hits.push(changed(previous[i], current));
      previous[i] = current;
      // The impact layer may draw splinters only. Compare the same tick
      // with that layer hidden so unrelated dust cannot satisfy this check.
      if (v.world.contacts.context.instructions.some(i => i.action !== 'stroke'))
        throw Error('Unexpected impact overlay on ' + id);
      chips.push(changed(current, pixels(zoom, true, true)));
    }
  }
  run.append({ kind: 'wait', frames: 72 });
  const gap = zooms.map((z, i) => changed(intact[i], pixels(z, false, true)));
  const row = { id, cell: [target.c.gx, target.c.gy], wear, hits, chips, gap, hp: target.c.hp, bays: [] };
  if (sweep) {
    // Derive the expected bays from the authored footprint, independently of
    // the renderer. Compare two light hits with the same cutaway already open.
    for (const t of run.all) {
      if (t.kind !== 'cell') continue;
      const { b, c } = t;
      const east = c.exterior.east && c.gx < b.w - 1;
      if (!b.canopy && !east && !(c.exterior.south && c.gy < b.d - 1)) continue;
      run.seek(0);
      s.select(t.index);
      v.focus(s.target);
      const clean = zooms.map(z => pixels(z, false, true));
      let last = clean, minPixels = Infinity;
      for (const force of [1, 24, 25, 25, 25]) {
        run.append({ kind: 'hit', indices: [t.index], side: east ? 'east' : 'south', force, frames: 2 });
        const next = zooms.map(z => pixels(z, false, true));
        for (const [i, image] of next.entries()) minPixels = Math.min(minPixels, changed(last[i], image));
        last = next;
      }
      run.append({ kind: 'wait', frames: 72 });
      for (const [i, z] of zooms.entries()) minPixels = Math.min(minPixels, changed(clean[i], pixels(z, false, true)));
      row.bays.push({ cell: [c.gx, c.gy], minPixels, hp: s.target.c.hp });
    }
  }
  v.world.noHud = false;
  return row;
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  let bays = 0;
  async function worker() {
    const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url + '?capture');
    await page.waitForFunction(() => window.__destruction);
    while (queue.length) {
      const id = queue.shift();
      const row = await page.evaluate(inspect, { id, sweep: covered.includes(id.split(':')[1]) });
      bays += row.bays.length;
      for (const bay of row.bays) if (bay.hp !== 0 || bay.minPixels < 12) errors.push({ id, ...bay });
      if (row.hp !== 0 || Math.min(...row.hits, ...row.chips, ...row.wear, ...row.gap) < 12) errors.push(row);
      console.log(id, row.cell.join(','), 'wear', row.wear.join('/'), 'gap', row.gap.join('/'), 'chips', row.chips.join('/'));
    }
  }
  await Promise.all([worker(), worker()]);
  assert.deepEqual(errors, []);
  assert.equal(bays, 66, 'Recheck the recessed faces and post count after a footprint change.');
  console.log(total, 'targets passed at 1.15x and 0.88x including', bays, 'recessed wall sections and canopy posts.');
} finally {
  await browser.close();
}
