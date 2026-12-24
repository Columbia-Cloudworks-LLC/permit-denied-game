// Reproduce the specialty contracts on a local production build. Step the game
// with its normal controls and compare the same ticks and cameras across builds.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { preview } from 'vite';
import { reservePort } from '../capture/harness.mjs';
import { launch, openGame } from './launch.mjs';

const out = process.env.OUT ?? 'artifacts/geography/exhibits';
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await launch(false);
const options = { origin: 'http://127.0.0.1:' + port, dev: false };
const rows = [];
try {
  for (const [kind, id, job] of [
    ['cow', 'gn-4243951', 'big'], ['fair', 'gn-4915703', 'sweep'],
    ['grain', 'gn-4235980', 'big'], ['mall', 'gn-4233813', 'sweep'],
    ['office', 'gn-4250542', 'finale'],
  ]) {
    const query = 'mode=challenge&destination=' + id + '&season=summer&weather=clear&daylight=late-afternoon&traffic=normal&debug=1';
    const { page, errors, meta } = await openGame(browser, options, query);
    if (kind === 'office') {
      // The capital opens after six clears. Seed only this disposable browser profile.
      await page.evaluate(async destinationId => {
        const game = window.game;
        for (let i = 1; i <= 6; i++) game.countyProgress.markCleared('US-IL', i);
        await game.deployCounty({ regionId: 'US-IL', countyIndex: 7, destinationId,
          kind: 'challenge', season: 'summer', weather: 'clear', effects: 'normal' });
      }, id);
    }
    const shots = await page.evaluate(({ kind, job }) => {
      const game = window.game;
      // Use the powered pass from exhibit.test.ts to knock the cow off its canopy.
      if (kind === 'cow') Object.assign(game.career.profile.coreUpgrades,
        { drivetrain: 10, ballast: 10, hydraulics: 10, salvage: 10 });
      if (game.arcade?.job !== job) throw Error('Expected map job ' + job);
      if (kind === 'cow') {
        game.loadout = game.career.loadout();
        game.applyLoadout();
      }
      game.renderer.airlift?.landForRecording();
      const { town, renderer, app, dozer } = game;
      const e = town.exhibit;
      if (e?.kind !== kind) throw Error('Missing contract ' + kind);
      const p = e.statue, b = e.targets[0], link = e.links[0];
      const x = p.x, y = p.y, z = b.elev;
      const frames = [];
      let tick = 0;
      function capture(name, cx, cy, cz, zoom) {
        renderer.zoom = zoom;
        renderer.camX = (cx - cy) * 22 * zoom;
        renderer.camY = ((cx + cy) * 11 - cz * 14) * zoom;
        renderer.layout(1600, 900, 0, 0);
        // These views jump several seconds without rendering. Let the bin
        // cutaway catch up at this fixed pose before taking the still.
        if (kind === 'grain') {
          for (let i = 0; i < 6; i++) renderer.draw(town, dozer, game.particles, game.birds, .1);
        }
        renderer.draw(town, dozer, game.particles, game.birds, 1 / 60);
        app.render();
        frames.push({
          name, tick, view: [cx, cy, cz, zoom], pads: e.targets.map(t => t.elev),
          statue: [p.x, p.y, p.z, p.spin], dozer: [dozer.x, dozer.y, dozer.elev],
          fall: link?.fall, outlets: town.loose?.sources.length, samples: town.loose?.cells.size,
          image: app.canvas.toDataURL().split(',')[1],
        });
      }
      game.input.setTouch({ throttle: 1, steer: 0, blade: true });
      function advance(until) {
        while (!until()) {
          if (++tick > 660 || game.mode !== 'play') throw Error('Missed ' + kind + ' at tick ' + tick);
          game.step(1 / 60);
        }
      }
      if (kind === 'cow' || kind === 'fair') {
        capture(kind, x, y, z + 5, kind === 'cow' ? 2.4 : 2);
        advance(() => e.ages[0] >= .25);
        capture(kind + '-flight', p.x, p.y, z + 5, 2);
        advance(() => e.ages[0] >= 2 && !p.z);
        capture(kind + '-landed', p.x, p.y, z + 3, 1.85);
      } else if (kind === 'grain') {
        advance(() => e.ages[0] >= .8);
        capture('spill', x, y, z + 3, 1.95);
        advance(() => tick >= 540);
        capture('grain', x, y, z + 2, 1.53);
        if (!town.loose?.cells.size) throw Error('No grain reached the apron');
      } else if (kind === 'mall') {
        const span = name => capture(name, link.x + link.dx / 2, link.y + link.dy / 2, z + 4, 1.43);
        span('mall');
        capture('mount', link.x + link.dx * .9, link.y + link.dy * .9, link.b.elev + 3, 2.3);
        advance(() => link.fall >= .7);
        span('fall');
        advance(() => link.fall === 1);
        span('dropped');
      } else {
        capture('office', x, y, z + 3, 1.15);
      }
      return frames;
    }, { kind, job });
    assert.deepEqual(errors, []);
    for (const { image, ...shot } of shots) {
      await writeFile(out + '/' + shot.name + '.png', Buffer.from(image, 'base64'));
      console.log(shot.name, meta.seed, shot.tick, shot.pads[0], shot.statue[2], shot.fall, shot.outlets, shot.samples);
      rows.push({ kind, job, query, meta, ...shot });
    }
    await page.close();
  }
  await writeFile(out + '/exhibits.json', JSON.stringify(rows, null, 2));
} finally {
  await browser.close();
  await server.close();
}
