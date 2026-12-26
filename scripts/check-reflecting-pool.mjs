// Exercise shallow water and a real monument fall, using a stock rig in the local game.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { districtSave } from './district-save.mjs';
import { launch, openGame } from './perf/launch.mjs';

const { values } = parseArgs({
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

  await page.addStyleTag({ content: '#hud-root,body>*:not(#game-root){display:none!important}' });
  async function advance(stage) {
    const status = await page.evaluate((stage) => {
      const g = window.game,
        t = g.town,
        pool = t.shallowWater;
      const b = t.buildings.find((b) => b.archetypeId === 'dc-monument'),
        m = b.monument;
      const ticks = (n, throttle, blade, stop) => {
        g.input.setTouch({ throttle, blade, steer: 0 });
        for (let i = 0; i < n && !stop(); i++) g.step(1 / 60);
        g.input.reset();
      };
      const scars = () => [...pool.scars.values()].reduce((n, s) => n + s.size, 0);
      if (stage === 'Wake') {
        g.lookAtWorld(254, 382, Math.PI / 2, 1.63);
        ticks(220, 1, false, () => g.dozer.y >= 397);
        if (!pool.wakes.length || scars())
          throw Error(
            'Raised blade: expected wake without lining damage ' +
              JSON.stringify([g.dozer.y, g.dozer.vy, g.dozer.deckId, pool.wakes.length, scars()]),
          );
      } else if (stage === 'Lining') {
        ticks(180, 1, true, () => g.dozer.y >= 409);
        if (!pool.wakes.length || scars() < 45) throw Error('Lowered blade did not cut the lining');
      } else if (stage === 'Topple') {
        ticks(120, 1, false, () => g.dozer.y >= 418);
        if (g.dozer.y < 416 || !scars()) throw Error('Could not exit pool');
        g.lookAtWorld(446.25, 389, Math.PI / 2, 0.57);
        ticks(480, 1, true, () => m.phase !== 'standing');
        ticks(300, 0, false, () => m.progress >= 0.81);
      } else if (stage === 'Impact') {
        ticks(210, 0, false, () => pool.splash?.age >= 0.68);
      } else if (stage === 'After') {
        ticks(265, 0, false, () => !pool.splash);
        if (pool.splash || !scars()) throw Error('Spray should expire, lining damage should persist');
      }
      return {
        x: g.dozer.x,
        y: g.dozer.y,
        mode: g.mode,
        wakes: pool.wakes.length,
        scars: scars(),
        phase: m.phase,
        dx: m.dx,
        dy: m.dy,
        progress: m.progress,
        impact: pool.splash,
        cells: b.cells.filter((c) => c.state !== 'intact').map((c) => [c.gx, c.gy]),
      };
    }, stage);
    console.log(stage, JSON.stringify(status));
    if (stage === 'Topple' && status.phase !== 'falling') throw Error('Expected a falling shaft');
    if (stage === 'Impact' && !status.impact) throw Error('Expected a real pool contact');
  }
  const poses = {
    Wake: [254, 396, 1, 2.35],
    Lining: [254, 404, 1, 2.02],
    Topple: [414, 400, 24, 0.49],
    Impact: [393, 400, 11, 0.63],
    After: [399, 400, 0, 0.69],
  };
  for (const [id, pose] of Object.entries(poses)) {
    await advance(id);
    await page.evaluate(([x, y, z, zoom]) => {
      const g = window.game,
        r = g.renderer;
      r.zoom = zoom;
      r.noHud = true;
      r.landmarkTarget = r.noticeTarget = undefined;
      r.camX = (x - y) * 22 * zoom;
      r.camY = ((x + y) * 11 - 14 * z) * zoom;
      r.layout(1600, 900, 0, 0);
      for (let i = 0; i < 2; i++) r.draw(g.town, g.dozer, g.particles, g.birds, 0.016);
      g.app.render();
    }, pose);
    await shot(id);
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
