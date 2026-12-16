// Production capture through the same isolated boot hook used by the performance lab.
import { mkdir, writeFile } from 'node:fs/promises';
import { preview } from 'vite';
import { launch, openGame } from './launch.mjs';
import { reservePort } from '../capture/harness.mjs';

const out = process.env.OUT ?? 'artifacts/geography/current';
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await launch(false);
try {
  for (const [id, query, view] of [
    ['county', 'district=d10&topology=county&seed=19', [46, 28, .85]],
    ['river', 'district=d10&topology=county&seed=600', [23, 21, 1.12]],
    ['north', 'region=US-MN&county=1', [41, 27, .86]],
    ['city', 'region=US-IL&county=6', [49, 33, 1.25]],
  ]) {
    const { page, errors, meta } = await openGame(browser, { origin: 'http://127.0.0.1:' + port, dev: false },
      'mode=sandbox&season=summer&weather=clear&daylight=late-afternoon&traffic=normal&debug=1&' + query);
    const session = await page.context().newCDPSession(page);
    const result = await page.evaluate(([x, y, zoom]) => {
      const game = window.game;
      const resets = [], frames = [], simulation = [];
      for (let i = -1; i < 5; i++) {
        const start = performance.now();
        game.reset('same');
        if (i >= 0) resets.push(performance.now() - start);
      }
      const { renderer: r, town: t, app, dozer } = game;
      r.zoom = zoom;
      r.camX = (x - y) * 22 * zoom;
      r.camY = (x + y) * 11 * zoom;
      r.layout(1600, 900, 0, 0);
      const gl = app.renderer.gl;
      const pixel = new Uint8Array(4);
      const draw = () => {
        r.draw(t, dozer, game.particles, game.birds, 1/60);
        app.render();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      };
      draw();
      const image = app.canvas.toDataURL('image/png').split(',')[1];
      const from = [dozer.x, dozer.y];
      game.input.setTouch({ throttle: 1, steer: 0, blade: true });
      for (let i = -6; i < 24; i++) {
        const start = performance.now();
        for (let j = 0; j < 4; j++) game.step(1/60);
        const submit = performance.now();
        draw();
        if (i >= 0) {
          simulation.push((submit - start) / 4);
          frames.push(performance.now() - submit);
        }
      }
      const g = t.surface;
      const wet = g.surface.reduce((sum, v) => sum + Number(v === 11), 0);
      return { image, resets, frames, simulation, from, to: [dozer.x, dozer.y], wet, mode: game.mode,
        district: t.district, topology: t.topology, biome: t.biome.id, size: [g.cols, g.rows], relief: !!t.network.grade };
    }, view);
    await session.send('HeapProfiler.collectGarbage');
    const memory = await session.send('Runtime.getHeapUsage');
    if (Math.hypot(result.to[0]-result.from[0], result.to[1]-result.from[1]) < .5) throw Error("Drive did not move");
    if (errors.length || result.mode !== 'play') throw Error(JSON.stringify({errors,mode:result.mode}));
    await writeFile(out + '/' + id + '.png', Buffer.from(result.image, 'base64'));
    delete result.image;
    await writeFile(out + '/' + id + '.json', JSON.stringify({meta, view, ...result, memory}, null, 2));
    console.log(id, meta.seed, result.district, result.topology, result.wet, result.from, result.to, result.relief);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
