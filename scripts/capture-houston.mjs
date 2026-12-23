// Capture the normal challenge and authored streets using a local Vite server.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/houston' },
    port: { type: 'string', default: '5237' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
    preview: { type: 'boolean' },
  },
});
const cameras = {
  park: [105,249,7,.98],
  dome: [114,249,9,1.46],
  towers: [165,114,43,.36],
  bayou: [114,98,4,.63],
  generator: [10,51,3,1.42],
  hotel: [175,140,33,.69],
  bridge: [132,52,3,1.6],
  port: [271,154,3,.48],
  channel: [288,144,3,1.15],
  map: [162,143,8,.113],
};
const ids = positionals.length ? positionals : Object.keys(cameras);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'challenge', destination: 'gn-4699066', season: 'summer', weather: 'clear', daylight: values.daylight,
});
await mkdir(values.out, { recursive: true });
const browser = await launch(values.edge);
try {
  const { page, errors, meta } = await openGame(browser, { origin, dev: !values.preview, revision: 'local-preview' }, query.toString());
  const shot = id => page.screenshot({ path: join(values.out, id + '.png') });
  const info = await page.evaluate(() => {
    const g = window.game, t = g.town;
    if (!t.buildings.find(b => b.archetypeId === 'htx-astrodome')?.placeRoof) throw Error('Missing Houston artwork');
    if (g.objectives?.required.length !== 3 || g.objectives.extras.length !== 8) throw Error('Missing city checklist');
    g.lookAtWorld(t.spawnX, t.spawnY, t.spawnHeading, 1.16);
    g.judgeCampaign(g.campaign);
    g.renderer.layout(1600, 900, 0, 0);
    for (let i = 0; i < 5; i++) g.renderer.draw(t, g.dozer, g.particles, g.birds, .16);
    g.app.render();
    g.paintHud();
    return { climate: t.climate.id, biome: t.biome.id, spawn: [t.spawnX, t.spawnY], buildings: t.buildings.length, issues: t.diagnostic.issues,
      mode: g.mode, clock: g.timeLeft, objectives: g.objectives.required.map(t => t.short) };
  });
  console.log(info);
  if (info.issues.length) throw Error(JSON.stringify(info.issues));
  if (!positionals.length) {
    await shot('challenge');
    await page.evaluate(() => { window.game.mode = 'pause'; window.game.paintHud(); });
    await page.locator('.my-list').waitFor({ state: 'visible' });
    await shot('objectives');
  }
  await page.addStyleTag({ content: '#hud-root,body>*:not(#game-root){display:none!important}' });
  for (const id of ids) {
    if (!Object.hasOwn(cameras, id)) throw Error('Unknown camera ' + id);
    await page.evaluate(([x, y, z, zoom, focusX, focusY]) => {
      const g = window.game, r = g.renderer, t = g.town;
      g.lookAtWorld(focusX ?? t.spawnX, focusY ?? t.spawnY, t.spawnHeading, zoom);
      r.landmarkTarget = undefined;
      r.camX = (x-y)*22*zoom;
      r.camY = ((x+y)*11-14*z)*zoom;
      r.layout(1600, 900, 0, 0);
      for (let i = 0; i < 5; i++) r.draw(t, g.dozer, g.particles, g.birds, .16);
      g.app.render();
    }, cameras[id]);
    await shot(id);
    console.log(id);
  }
  // The initial approach must work with the stock blade, from a cold start.
  const drive = await page.evaluate(() => {
    const g = window.game;
    g.mode = 'play';
    g.input.setTouch({ throttle: 1, steer: 0, blade: true });
    for (let i = 0; i < 240; i++) g.step(1/60);
    g.input.reset();
    const yard = g.town.buildings.find(b => b.archetypeId === 'htx-yard');
    return { y: g.dozer.y, damaged: yard.cells.filter(c => c.hp < c.maxHp || c.state === 'gone').length };
  });
  if (!drive.damaged) throw Error('Stock blade missed the yard ' + JSON.stringify(drive));
  console.log(drive);
  // Structural damage tests can pass even when the blade stalls on a
  // single entrance panel. Drive through each core with the stock loadout.
  const breaches = await page.evaluate(() => {
    const g = window.game;
    return [['hotel',174.8,151], ['astrodome',114.8,263]].map(([name,x,y]) => {
      g.lookAtWorld(x,y,-Math.PI/2);
      g.applyLoadout();
      const b = g.town.buildings.find(b => b.archetypeId === 'htx-'+name);
      g.input.setTouch({ throttle: 1, steer: 0, blade: true });
      for (let i=0; i<1200 && !b.fullyDown && !b.retired; i++) g.step(1/60);
      g.input.reset();
      return { name, down: !!(b.fullyDown || b.retired), y: g.dozer.y, mode: g.mode };
    });
  });
  console.log(breaches);
  if (breaches.some(b => !b.down)) throw Error('Stock blade failed to clear a project');

  await writeFile(join(values.out, 'captures.json'), JSON.stringify({ meta, info, drive, breaches, ids, errors }, null, 2));
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
