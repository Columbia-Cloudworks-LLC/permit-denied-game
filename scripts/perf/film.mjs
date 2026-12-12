// Capture the actual WebGL canvas after submission. Two fixed steps per
// image. No HUD, post-production motion, frame interpolation or FPS claims.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openGame, launch } from './launch.mjs';
import { scenario } from './scenes.mjs';
import { setup } from './setup.mjs';
import { sample } from './sample.mjs';

const scouting = process.argv.includes('--scout');
const shots = JSON.parse(process.env.SHOTS ?? '[{"id":"rush","seconds":60}]');
const dir = process.env.OUT ?? 'artifacts/film';
const browser = await launch(process.argv.includes('--edge'));
try {
  for (const { id, name = id, seconds, skip = 0, views, ...overrides } of shots) {
    const out = join(dir, name);
    await mkdir(out, { recursive: true });
    const scene = scenario(id, overrides);
    const config = { scene, origin: 'http://127.0.0.1:' + (process.env.PORT ?? 5173),
      dev: true, revision: process.env.REVISION, fixed: (seconds + skip) * 60,
      warmup: 3, film: true, stride: 2, seconds, diagnostic: false };
    const { page, meta, errors } = await openGame(browser, config, scene.query);
    try {
      const workload = await page.evaluate(setup, config);
      await page.evaluate(sample, config);
      const state = await page.evaluate(() => {
        const g = window.game;
        window.captureFrame = (view, thumb) => {
          if (view) {
            const [x,y,z,zoom] = view;
            const r = g.renderer;
            r.zoom = zoom;
            r.camX = (x-y)*22*zoom;
            r.camY = ((x+y)*11-z*14)*zoom;
            r.layout(1600, 900, 0, 0);
            r.draw(g.town, g.dozer, g.particles, g.birds, 0);
            g.app.render();
          }
          if (thumb) {
            const target = document.createElement('canvas');
            target.width = 592;
            target.height = 333;
            target.getContext('2d').drawImage(g.app.canvas,0,0,target.width,target.height);
            return target.toDataURL('image/jpeg', .9).split(',')[1];
          }
          return g.app.canvas.toDataURL('image/jpeg', .958).split(',')[1];
        };
        return { start: [g.dozer.x, g.dozer.y], traffic: g.town.traffic?.config };
      });
      if (scouting) {
        const results = await page.evaluate(({ seconds, views }) => {
          const g = window.game;
          // Fast forward only the scout. Repaint from the same authoritative state.
          for (let k=0;k<seconds*60;k++) g.step(1/60);
          window.film.step(1000/30);
          return [null, ...(views ?? [])].map(view => ({
            view, jpg: window.captureFrame(view, true), counts: {...g.renderer.ambient.counts},
          }));
        }, { seconds, views });
        for (const [i,item] of results.entries()) {
          await writeFile(join(out, i + '.jpg'), Buffer.from(item.jpg, 'base64'));
          delete item.jpg;
        }
        console.log(id, JSON.stringify({state, results}));
      } else {
        if (!Number.isInteger(seconds) || !Number.isInteger(skip) || seconds < 1 || skip < 0)
          throw Error('Use whole seconds');
        const frames = (seconds + skip) * 30;
        for (let i=0;i<frames;i+=5) {
          const images = await page.evaluate(({ n, take }) => {
            const out = [];
            for (let j=0;j<n;j++) {
              window.film.step(1000/30);
              if (take) out.push(window.captureFrame());
            }
            return out;
          }, { n: Math.min(5,frames-i), take: i >= skip * 30 });
          if (i === 0 && await page.evaluate(() => window.game.mode !== 'play')) throw Error('Unexpected game mode');
          await Promise.all(images.map((jpg,j) => writeFile(join(out,
            String(i+j-skip*30).padStart(5,'0') + '.jpg'), Buffer.from(jpg, 'base64'))));
        }
        const result = await page.evaluate(() => window.film.finish());
        if (result.ticks !== frames * 2) throw Error('Tick mismatch ' + result.ticks + ' vs ' + frames*2);
        await writeFile(join(out, 'film.json'), JSON.stringify({ meta, config, skip, workload, state, result, errors }));
        console.log(name, result.ticks, result.traffic, result.state.dozer, result.targets);
      }
      if (errors.length) throw Error(errors.join('\n'));
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
