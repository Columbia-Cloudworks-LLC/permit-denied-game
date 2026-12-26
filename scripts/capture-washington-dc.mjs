// Capture the normal challenge and authored streets using a local Vite server.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { districtSave } from './district-save.mjs';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/washington-dc' },
    port: { type: 'string', default: '5297' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
    preview: { type: 'boolean' },
    season: { type: 'string', default: 'summer' },
  },
});
const cameras = {
  WhiteHouse: [430, 261, 6, 0.44, 393, 271.7],
  WestWing: [391, 262, 2, 1.24, 394, 271.7],
  EastWing: [465, 256, 2, 1.12, 468, 267.5],
  ExecutiveResidence: [430, 256, 4, 1.22, 429, 268.5],
  OvalOffice: [391.8, 266.2, 2, 2.02, 394, 270.95],
  Capitol: [881, 400, 15, 0.255, 911.3, 400],
  Mall: [604, 400, 8, 0.066, 509, 397],
  Monument: [450, 400, 34, 0.46, 457.9, 406.8],
  Park: [823, 646, 6, 0.238, 880, 705],
  Bridge: [888, 741, 6, 0.52, 888, 740],
  Shaw: [705, 47, 3, 0.8],
  HStreet: [1062, 153, 3, 0.68, 1070, 163],
  Anacostia: [1034, 816, 3, 1, 1036, 812],
  Plaza: [669, 515, 3, 0.52, 665, 516],
  Lincoln: [78, 399, 6, 0.88, 92.5, 399],
  Castle: [594, 432, 9, 0.5, 590, 449.8],
  Station: [865, 251, 8, 0.305, 865, 285],
  Downtown: [710, 163, 4, 0.66, 710, 163],
  Market: [1012, 450, 3, 0.63, 1022, 456],
  District: [560, 434, 3, 0.0307],
  Overview: [560, 434, 3, 0.0614],
  WashingtonChannel: [635, 612, 4, 0.57, 618, 582],
  CapitolHill: [1007, 271, 4, 0.45, 1011, 258],
  Waterfront: [712, 657, 5, 0.308, 720, 652],
  Marina: [955, 646, 6, 0.32, 965, 666],
  Pool: [263, 400, 11, 0.156, 107, 379],
  Waterline: [248, 399, 2, 1.06, 264, 400],
  Rowhouses: [1042, 374, 4, 0.62, 1036, 380],
  River: [658, 668, 2, 0.105, 730, 710],
  Northwest: [251, 146, 6, 0.171, 220, 163],
  Arlington: [198, 619, 4, 0.104, 100, 500],
  Basin: [436, 497, 4, 0.23, 450, 532],
  Union: [991, 400, 6, 0.205, 990, 400],
  NavyYard: [962, 558, 7, 0.345, 946, 568],
  Hoover: [629, 247, 9, 0.3, 645, 294],
};
const ids = positionals.length ? positionals : Object.keys(cameras);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'challenge',
  destination: 'gn-4140963',
  season: values.season,
  weather: 'clear',
  daylight: values.daylight,
});
await mkdir(values.out, { recursive: true });
const browser = await launch(values.edge);
try {
  const { page, errors } = await openGame(
    browser,
    { origin, dev: !values.preview, revision: 'local-preview', prepare: districtSave },
    query.toString(),
  );
  const shot = (id) => page.screenshot({ timeout: 120000, path: join(values.out, id + '.png') });
  const info = await page.evaluate(() => {
    const g = window.game,
      t = g.town;
    if (g.objectives?.required.length !== 4 || g.objectives.extras.length !== 10) throw Error('Missing city checklist');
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

  if (!positionals.length || positionals.includes('Shaw')) {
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
