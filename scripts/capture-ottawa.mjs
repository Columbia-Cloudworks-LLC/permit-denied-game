// Capture the normal challenge and authored streets using a local Vite server.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ottawaSave } from './ottawa-save.mjs';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/ottawa' },
    port: { type: 'string', default: '5360' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
    preview: { type: 'boolean' },
    season: { type: 'string', default: 'summer' },
  },
});
const cameras = {
  Parliament: [486, 635, 24, 0.405, 486, 654],
  Hill: [486, 650, 20, 0.218, 486, 658],
  PeaceTower: [486.7, 643, 34, 0.93, 488, 652],
  Locks: [597, 668, 9, 1.27, 594, 673],
  Canal: [600, 633, 10, 0.295, 594, 682],
  Market: [815, 642, 8, 0.54, 821, 651],
  Gatineau: [331, 202, 9, 0.31, 391, 182],
  Alexandra: [550, 362, 7, 0.23, 550, 365],
  Overview: [520, 500, 4, 0.062],
  City: [561, 637, 17, 0.126],
  Gallery: [670, 441, 9, 0.4, 694, 478],
};
const ids = positionals.length ? positionals : Object.keys(cameras);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'challenge',
  destination: 'gn-6094817',
  season: values.season,
  weather: 'clear',
  daylight: values.daylight,
});
await mkdir(values.out, { recursive: true });
const browser = await launch(values.edge);
try {
  const { page, errors } = await openGame(
    browser,
    { origin, dev: !values.preview, revision: 'local-preview', prepare: ottawaSave },
    query.toString(),
  );
  const shot = (id) => page.screenshot({ timeout: 120000, path: join(values.out, id + '.png') });
  const info = await page.evaluate(() => {
    const g = window.game,
      t = g.town;
    if (g.objectives?.required.length !== 4 || g.objectives.extras.length !== 4) throw Error('Missing city checklist');
    g.lookAtWorld(t.spawnX, t.spawnY, t.spawnHeading, 1.16);
    g.judgeCampaign(g.campaign);
    g.renderer.layout(1600, 900, 0, 0);
    for (let i = 0; i < 2; i++) g.renderer.draw(t, g.dozer, g.particles, g.birds, 0.16);
    g.app.render();
    g.paintHud();
    return {
      climate: t.climate.id,
      biome: t.biome.id,
      spawn: [t.spawnX, t.spawnY],
      buildings: t.buildings.length,
      issues: t.diagnostic.issues,
      mode: g.mode,
      clock: g.timeLeft,
      objectives: g.objectives.required.map((t) => t.short),
    };
  });
  console.log(info);
  if (info.issues.length) throw Error(JSON.stringify(info.issues));

  if (!positionals.length || positionals.includes('Hill')) {
    await shot('challenge');
    await page.evaluate(() => {
      window.game.mode = 'pause';
      window.game.paintHud();
    });
    await page.locator('.my-list').waitFor({ state: 'visible' });
    await shot('objectives');
  }
  await page.addStyleTag({ content: '#hud-root,body>*:not(#game-root){display:none!important}' });
  async function capture(id, pose) {
    const size = id === 'Overview' ? { width: 3200, height: 1800 } : { width: 1600, height: 900 };
    if (page.viewportSize().width !== size.width) await page.setViewportSize(size);
    const frame = await page.evaluate(([x, y, z, zoom, focusX, focusY]) => {
      const g = window.game,
        r = g.renderer,
        t = g.town;
      g.app.resize();
      g.lookAtWorld(focusX ?? t.spawnX, focusY ?? t.spawnY, t.spawnHeading, zoom);
      r.noHud = true;
      r.landmarkTarget = r.noticeTarget = undefined;
      r.camX = (x - y) * 22 * zoom;
      r.camY = ((x + y) * 11 - 14 * z) * zoom;
      r.layout(innerWidth, innerHeight, 0, 0);
      for (let i = 0; i < 2; i++) r.draw(t, g.dozer, g.particles, g.birds, 0.16);
      g.app.render();
      // Read the rendered frame before the browser swaps WebGL buffers. This also
      // avoids a second compositing pass over the whole map in software rendering.
      return g.app.canvas.toDataURL('image/png');
    }, pose);
    const png = Buffer.from(frame.split(',')[1], 'base64');
    if (png.readUInt32BE(16) !== size.width || png.readUInt32BE(20) !== size.height)
      throw Error('Unexpected frame size: ' + id);
    await writeFile(join(values.out, id + '.png'), png);
  }
  for (const id of ids) {
    if (!Object.hasOwn(cameras, id)) throw Error('Unknown camera ' + id);
    await capture(id, cameras[id]);
    console.log(id);
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
