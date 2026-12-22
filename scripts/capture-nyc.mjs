// Capture the normal challenge and authored streets using a local Vite server.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/nyc' },
    port: { type: 'string', default: '5206' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
  },
});
const cameras = {
  sheds: [77, 176, 2.25, 1.5, 78, 181],
  flatiron: [77, 171, 16, .88],
  garden: [43, 143, 7, 1.37],
  penn: [46, 153, 2, 1.78],
  park: [109, 107, 48, .53],
  rays: [117, 182, 2.85, 3.2],
  bridge: [151, 220, 5, .98],
  pearl: [114, 211, 22, .76],
  heights: [177, 236, 3, 1.21],
  brownstones: [203, 231, 5, 1.49],
  terminal: [104, 123, 5, 1.9, 105, 126],
  midtown: [91, 121, 40, .31],
  map: [110, 153, 8, .132],
};
const ids = positionals.length ? positionals : Object.keys(cameras);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'challenge', destination: 'gn-5128581', season: 'summer', weather: 'clear', daylight: values.daylight,
});
await mkdir(values.out, { recursive: true });
const browser = await launch(values.edge);
try {
  const { page, errors, meta } = await openGame(browser, { origin, dev: true, revision: 'local-preview' }, query.toString());
  const shot = id => page.screenshot({ path: join(values.out, id + '.png') });
  const info = await page.evaluate(() => {
    const g = window.game, t = g.town;
    if (!t.buildings.find(b => b.archetypeId === 'nyc-garden')?.placeRoof) throw Error('Missing New York artwork');
    if (g.objectives?.required.length !== 3 || g.objectives.extras.length !== 8) throw Error('Missing city checklist');
    g.lookAtWorld(t.spawnX, t.spawnY, t.spawnHeading, 1.16);
    g.judgeCampaign(g.campaign);
    g.renderer.layout(1600, 900, 0, 0);
    for (let i = 0; i < 5; i++) g.renderer.draw(t, g.dozer, g.particles, g.birds, .16);
    g.app.render();
    g.paintHud();
    return { spawn: [t.spawnX, t.spawnY], buildings: t.buildings.length, issues: t.diagnostic.issues,
      mode: g.mode, clock: g.timeLeft, objectives: g.objectives.required.map(t => t.short) };
  });
  console.log(info);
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
  await writeFile(join(values.out, 'captures.json'), JSON.stringify({ meta, info, ids, errors }, null, 2));
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
