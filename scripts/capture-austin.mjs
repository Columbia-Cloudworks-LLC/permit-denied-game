// Review from a local Vite server. Use fixed cameras and freeze daylight and traffic.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/austin' },
    port: { type: 'string', default: '5197' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
  },
});
const cameras = {
  boots:[119,246,3,2.55],holly:[209,46,3,2.35],truck:[85,270,3,1.7],
  lamar:[59,47,3,1.68], hyde:[132,50,3,1.99], campusWest:[79,73,7,1.69],
  east:[213,126,3,2.45], bbq:[189,103,3,1.58], interstate:[177,150,5,1.26],
  south:[118,244,4,1.68], lake:[109,194,2,1.45], golf:[39,241,2,1.78],
  north:[61,26,3,1.52],
  skyline: [110,163,69,.235], independent:[85,150,70,.34],
  spoke:[59,262,5,1.08], chilis:[55,19,2,1.7], civic:[107,177,6,1.32],
  mopac:[15,148,3,1.8], river:[123,208,9,.55], campus:[140,75,12,.58],
  map:[114,147,6,.13]
};
const ids = positionals.length ? positionals : Object.keys(cameras);
for (const id of ids) if (!Object.hasOwn(cameras, id)) throw Error('Unknown camera ' + id);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'sandbox', region: 'US-TX', county: '6', season: 'summer', weather: 'clear', daylight: values.daylight,
});
await mkdir(values.out, {recursive: true});
const browser = await launch(values.edge);
try {
  const {page, errors, meta} = await openGame(browser, { origin, dev:true, revision: 'local-preview' }, query.toString());
  await page.addStyleTag({content:'#hud-root,body>*:not(#game-root){display:none!important}'});
  const captures = {};
  for (const id of ids) {
    const pose = cameras[id];
    const data = await page.evaluate(([x, y, z, zoom]) => {
      const g = window.game, r = g.renderer, t = g.town;
      if (!t.buildings.some(b => b.archetypeId === 'atx-independent')) throw Error('Missing Austin');
      g.lookAtWorld(t.spawnX, t.spawnY, Math.PI / 2, zoom);
      r.camX = (x-y)*22*zoom;
      r.camY = ((x+y)*11-14*z)*zoom;
      r.layout(1600, 900, 0, 0);
      for (let i = 0; i < 5; i++) r.draw(t, g.dozer, g.particles, g.birds, .16);
      g.app.render();
      return {spawn:[t.spawnX,t.spawnY], buildings:t.buildings.length, issues:t.diagnostic.issues};
    }, pose);
    console.log(id, data);
    captures[id] = { pose, ...data };
    await page.screenshot({path: join(values.out, id + '.png')});
  }
  await writeFile(join(values.out, 'captures.json'), JSON.stringify({meta, captures, errors}, null, 2));
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
