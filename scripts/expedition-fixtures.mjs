// Review only. No plan registrations, simulation edits or atlas photograph writes.
// OUT=artifacts/expedition-fixtures node scripts/expedition-fixtures.mjs [marys-harbour johnstown houma]
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { CHROMIUM_ARGS, injectConsent, reservePort } from './capture/harness.mjs';

const examples = [
  { key: 'marys-harbour', id: 'gn-6067456', source: 'St. John\'s', kit: 'Painted clapboards and projecting bays', camera: [64.8, 63.8, 2.7, 1.78] },
  { key: 'johnstown', id: 'gn-5195561', source: 'Pittsburgh', kit: 'Brick frontages', camera: [92, 28, 3.3, 2] },
  { key: 'houma', id: 'gn-4328010', source: 'New Orleans', kit: 'Shaded galleries', camera: [40.4, 50.4, 2.2, 2.8] },
];
const requested = process.argv.slice(2);
const selection = requested.length ? requested.map(key => {
  const entry = examples.find(e => e.key === key);
  if (!entry) throw Error('Unknown example ' + key);
  return entry;
}) : examples;
const out = process.env.OUT || 'artifacts/expedition-fixtures';
await mkdir(out, { recursive: true });

// The two exposures use a single stopped Sandbox run. Apply the city's ordinary
// wall renderer only to existing stock near the camera. No landmark is copied.
async function expose({ id, key, camera }) {
  const game = window.studio;
  const { destinationById } = await import('/src/world/destinations.ts');
  const site = destinationById(id);
  if (!site || site.planId) throw Error('Expected a generated stop ' + id);
  await game.deployCounty({
    kind: 'sandbox', regionId: site.regionId, countyIndex: site.index, destinationId: id,
    mapSeed: site.seed, season: 'summer', weather: 'clear', effects: 'on', traffic: 'normal',
  });
  const { renderer, app, town, rules } = game;
  if (rules.destinationId !== id || town.seed !== site.seed || game.placement.cityPlan) throw Error('Incorrect dispatch');
  const { worldToScreen } = await import('/src/world/iso.ts');
  const [x, y, z, zoom] = camera;
  const focus = worldToScreen(x, y, z);
  function capture() {
    renderer.zoom = zoom;
    renderer.camX = focus.x * zoom;
    renderer.camY = focus.y * zoom;
    renderer.layout(app.renderer.width, app.renderer.height, 0, 0);
    renderer.hudOverlay.visible = renderer.landmarkPin.visible = renderer.hqPin.visible = false;
    renderer.draw(town, game.dozer, game.particles, [], 0);
    app.render();
    return app.canvas.toDataURL('image/webp', .94).split(',')[1];
  }
  const before = capture();
  const selected = town.buildings.filter(b =>
    !b.commandHq && !b.campaignLandmark && !b.cityLandmark && b.floors <= 3 &&
    Math.hypot(b.x + b.w * b.cellSize / 2 - x, b.y + b.d * b.cellSize / 2 - y) <= 16);
  if (!selected.length) throw Error('No ordinary frontages at ' + id);
  let wall;
  if (key === 'marys-harbour') wall = (await import('/src/world/cityPlans/stJohnsArt.ts')).paintedFrontage('row');
  if (key === 'johnstown') wall = (await import('/src/world/cityPlans/pittsburghArt.ts')).brickFrontage;
  if (key === 'houma') wall = (await import('/src/world/cityPlans/newOrleansArt.ts')).galleryFrontage;
  if (typeof wall !== 'function') throw Error('Missing frontage ' + key);
  for (const b of selected) {
    b.placeWall = wall;
    b.visualRevision++;
  }
  const after = capture();
  if (before === after) throw Error('No visible difference for ' + id);
  return { before, after, name: site.name, seed: site.seed, hosts: selected.map(b => b.archetypeId) };
}

const port = await reservePort();
const server = await createServer({ server: { port, host: '127.0.0.1', hmr: false, watch: null, open: false } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: CHROMIUM_ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await injectConsent(page);
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll('void boot()', 'void boot().then(g => {g.app.stop(); window.studio = g})');
    await route.fulfill({ response, body });
  });
  await page.goto('http://127.0.0.1:' + port + '/?mode=sandbox&destination=' + selection[0].id +
    '&season=summer&weather=clear&daylight=golden-hour&debug=1', { timeout: 90000 });
  await page.waitForFunction(() => !!window.studio, undefined, { timeout: 90000 });
  await page.evaluate(async () => {
    const atlas = await (await import('/src/render/terrainTiles.ts')).ensureTerrainAtlas();
    if (!atlas?.frames.size || atlas.texture.width <= 1) throw Error('Missing terrain textures');
  });
  const report = [];
  for (const entry of selection) {
    const { before, after, ...metadata } = await page.evaluate(expose, entry);
    const files = {};
    for (const [stage, data] of Object.entries({ before, after })) {
      files[stage] = entry.key + '-' + stage + '.webp';
      await writeFile(out + '/' + files[stage], Buffer.from(data, 'base64'));
    }
    report.push({ ...entry, ...metadata, files });
    console.log(entry.key, metadata);
  }
  await writeFile(out + '/fixtures.json', JSON.stringify(report, null, 2) + '\n');
} finally {
  await browser?.close();
  await server.close();
}
