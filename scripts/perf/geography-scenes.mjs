// Matched cameras from the Phase 1 review. Capture the rendered game and the
// debug plan through the production boot hook, without instrumenting the bundle.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { preview } from 'vite';
import { reservePort } from '../capture/harness.mjs';
import { launch, openGame } from './launch.mjs';

const out = process.env.OUT ?? 'artifacts/geography/scenes';
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await launch(false);
const options = { origin: 'http://127.0.0.1:' + port, dev: false };
const shots = [];
const write = (name, image) => writeFile(out + '/' + name + '.png', Buffer.from(image, 'base64'));
try {
  for (const [name, query, view] of [
    ['walk', 'region=US-AL&county=4', [35.21231, 88.44551, 2.25, 0]],
    ['northwest', 'region=CA-NT&county=1', [51, 37, .64, 1]],
    ['frozen', 'region=CA-NT&county=1&season=winter', [51, 37, .64, 1]],
    ['alpine', 'region=US-CA&county=1', [37, 15, 1.26, 3.8]],
    ['bank', 'district=d10&topology=county&seed=600', [23, 21, 1.86, 0]],
    ['desert', 'region=US-AZ&county=1', [61, 36, .69, 1]],
    ['panel', 'region=US-AL&county=4&geo=collision', [35.21231, 88.44551, 1, 0]],
  ]) {
    const settings = 'mode=sandbox&daylight=late-afternoon&weather=clear&traffic=normal&debug=1&';
    const { page, errors } = await openGame(browser, options, settings + query + (name === 'frozen' ? '' : '&season=summer'));
    const { image, after, ...state } = await page.evaluate(({ view, name }) => {
      const [x, y, zoom, z] = view;
      const game = window.game, { town, renderer: r, app } = game;
      const frame = () => {
        r.zoom = zoom;
        r.camX = (x - y) * 22 * zoom;
        r.camY = ((x + y) * 11 - z * 14) * zoom;
        r.layout(1600, 900, 0, 0);
        r.draw(town, game.dozer, game.particles, game.birds, 1 / 60);
        app.render();
        return app.canvas.toDataURL().split(',')[1];
      };
      const data = {
        seed: town.seed, biome: town.biome.id, season: town.season, frozen: town.frozen,
        spawn: [town.spawnX, town.spawnY], count: town.buildings.length, diagnostic: town.diagnostic,
        landmarks: town.buildings.filter(b => b.campaignLandmark).length,
        hq: town.buildings.filter(b => b.commandHq).length, mode: game.mode, image: frame(),
      };
      if (name !== 'walk') return data;
      // Start on the public lane and drive toward its unsupported bank.
      game.lookAtWorld(x, 84.82551160519942, Math.PI / 2, zoom);
      const sample = () => [game.dozer.x, game.dozer.y, game.dozer.elev, game.mode];
      const steps = [sample()];
      game.input.setTouch({ throttle: .65, steer: 0, blade: true });
      for (let k = 1; k <= 180; k++) {
        game.step(1 / 60);
        if (k % 15 === 0) steps.push(sample());
      }
      return { ...data, steps, after: frame() };
    }, { view, name });
    await write(name, image);
    if (after) await write('drive', after);
    if (name === 'panel') await page.screenshot({ path: out + '/panel-hud.png' });
    assert.deepEqual(errors, []);
    assert.equal(state.mode, 'play');
    assert.deepEqual(state.diagnostic.issues, []);
    if (name === 'walk') {
      const [x, y] = state.steps.at(-1);
      assert.ok(Math.abs(x - view[0]) < .1 && y > 86 && y < 87, "the dozer must stop on the supported side");
      assert.ok(state.steps.every(p => p[3] === 'play'));
    }
    if (name === 'northwest' || name === 'frozen') {
      assert.equal(state.seed, 2974009361);
      assert.equal(state.count, 13);
      assert.equal(state.landmarks, 1);
      assert.equal(state.hq, 1);
      assert.equal(state.frozen, name === 'frozen');
    }
    shots.push({ name, query, view, ...state });
    console.log(name, state.seed, state.count, state.steps?.at(-1) ?? '');
    await page.close();
  }
  await writeFile(out + '/scenes.json', JSON.stringify(shots, null, 2));
} finally {
  await browser.close();
  await server.close();
}
