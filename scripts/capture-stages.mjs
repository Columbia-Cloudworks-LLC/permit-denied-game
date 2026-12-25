import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const dir = process.env.PD_DESTRUCTION_DIR ?? 'artifacts/destruction';
const set = process.argv[2] ?? 'stages';
const only = process.argv.slice(3);
if (!['stages', 'entrances', 'presets'].includes(set)) throw Error('Expected stages, entrances or presets');
const folder = dir + '/' + set;
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function open() {
  const page = await browser.newPage({ viewport: { width: 1150, height: 780 } });
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(pathToFileURL(dir + '/Inspector.html').href + '?capture');
  await page.waitForFunction(() => window.__destruction);
  return page;
}

// Each stage continues the last. Use one line of attack per building, even on a multi-building site.
function inspect({ id, mode, size }) {
  const { studio: s } = window.__destruction;
  if (mode === 'presets') {
    const { stages, preset } = window.__destruction;
    const strip = stages.map(stage => preset(id, stage, size));
    return { id, name: s.run.asset.name, strip };
  }
  s.load(id);
  const { run } = s;
  const strip = [];
  const shot = (title) => {
    s.draw();
    const { standing, notes, rubble, targets: status } = run.snapshot();
    const shape = run.lot.town.buildings.map(b => [b.archetypeId, +b.fullyDown, b.cells.filter(c => c.state !== 'gone').length,
      b.roofs.filter(r => r.state !== 'gone').length, b.fixtures.filter(f => !f.broken).length]);
    const m = { title, frame: run.time, standing, rubble, notes, shape, image: s.image(size) };
    if (mode === 'entrances') m.target = status[primary];
    const baseZoom = s.view.world.zoom / s.view.camera.scale;
    if (mode === 'stages' && strip.length <= 7) {
      const wide = s.view.camera;
      s.view.focus(s.target);
      m.focus = s.view.camera;
      s.draw();
      m.close = s.image(size);
      s.view.camera = wide;
    }
    // Tall monuments can tip or roll well outside the pad. Keep the normal
    // framing for comparisons, and save the wider landing area separately.
    if (mode === 'stages' && run.lot.town.buildings.some(b => b.monument || b.elevatedTank)) {
      const camera = s.view.camera;
      const scale = .43;
      m.overview = { x: 0, y: .42 * s.view.app.screen.height / baseZoom, scale };
      s.view.camera = m.overview;
      s.draw();
      m.wide = s.image(size);
      s.view.camera = camera;
    }
    strip.push(m);
  };
  const primary = s.index;
  const cells = run.all.filter(t => t.kind === 'cell');
  const targets = [], rows = [], sections = [], flanks = [];
  for (const b of run.lot.town.buildings) {
    const parts = cells.filter(t => t.b === b);
    if (!parts.length) continue;
    const sorted = parts.slice().sort((a, c) => c.c.gy - a.c.gy || a.c.gx - c.c.gx);
    const exposed = sorted.filter(t => t.c.exterior.south);
    const front = exposed.length ? exposed : sorted;
    const line = front.filter(t => t.c.gy === front[0].c.gy);
    const center = parts.find(t => t.index === primary && t.c.exterior.south) ?? line[line.length >> 1];
    s.select(center.index, 'wall', 'south');
    const wall = center.c.exterior.south ? s.selection : line.map(t => t.index);
    const mid = wall.indexOf(center.index);
    targets.push(center.index);
    rows.push(...wall);
    sections.push(...wall.slice(Math.max(0, mid - 1), mid + 2));
    const right = Math.max(...parts.map(t => t.c.gx));
    flanks.push(...parts.filter(t => t.c.exterior.east || t.c.exterior.south || t.c.gx === right).map(t => t.index));
  }
  if (!targets.length) throw Error('No structural targets ' + id);
  s.selectCut(targets, 'south');
  const hit = (indices, force, frames, side = 'south') =>
    run.append({ kind: 'hit', indices: [...new Set(indices)], force, frames, side });
  const wait = frames => run.append({ kind: 'wait', frames });
  if (mode === 'entrances') {
    s.select(primary);
    s.view.player = false;
    s.draw(true);
    s.view.focus(s.target);
    s.view.camera.scale = Math.min(12, s.view.camera.scale * 1.24);
    shot('Intact');
    for (let i = 1; i <= 4; i++) {
      run.append({ kind: 'pass', index: primary, frames: 44, blade: true, side: s.side, offset: 0 });
      shot('Pass ' + i);
    }
    wait(52); shot('Falling');
    wait(120); shot('After');
  } else {
    shot('Intact');
    hit(targets, 25, 12); shot('25% load');
    hit(targets, 35, 12); shot('60% load');
    hit(targets, 40, 1); shot('Breach');
    wait(57); shot('Falling');
    wait(76); shot('Gap');
    hit(sections, 100, 125); shot('Section');
    hit(rows, 100, 125); shot('Whole wall');
    hit(flanks, 100, 80, 'east'); shot('Two faces');
    hit(cells.map(t => t.index), 100, 8); shot('Supports out');
    wait(60); shot('Collapse');
    // The tallest cores can still be warning at the 60-frame check.
    const remaining = run.lot.town.buildings.map(({ coreCollapse: c }) => {
      if (!c || c.phase === 'settled') return 0;
      const warning = c.phase === 'warning' ? c.definition.warningDuration : 0;
      return (warning + .65 * c.definition.duration - c.elapsed) * 60;
    });
    const delta = Math.min(419, Math.max(36, Math.round(Math.max(...remaining))));
    wait(delta); shot('Late fall');
    wait(420 - delta); shot('After');
    if (strip.at(-1).standing) throw Error('Still standing ' + id);
  }
  return { id, name: run.asset.name, replay: s.replay(), strip };
}
try {
  const page = await open();
  const catalog = await page.evaluate(() => window.__destruction.catalog);
  const schools = a => /^(building:)(high-school|elementary-school)(-|$)/.test(a.id);
  const jobs = catalog.filter(a => /^(building|site):/.test(a.id) && (!only.length || only.includes(a.id)) &&
    (set !== 'entrances' || schools(a))).sort((a, b) => Number(schools(b)) - Number(schools(a)));
  if (!jobs.length || only.some(id => !jobs.some(job => job.id === id))) throw Error('No matching asset');
  const paths = jobs.map(a => a.id.replace(':','-') + '.json');
  if (!only.length) writeFileSync(folder + '/index.json', JSON.stringify(paths));
  let done = 0;
  async function work(tab) {
    while (jobs.length) {
      const { id } = jobs.shift();
      const path = folder + '/' + id.replace(':','-') + '.json';
      const result = await tab.evaluate(inspect, { id, mode: set, size: +(process.env.SIZE ?? 480) });
      writeFileSync(path, JSON.stringify(result));
      if (++done % 10 === 0) console.log(done, id);
    }
  }
  await Promise.all([work(page), ...Array.from({ length: Math.min(+(process.env.JOBS ?? 3) - 1, jobs.length) }, () => open().then(work))]);
  console.log({ done, errors });
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
