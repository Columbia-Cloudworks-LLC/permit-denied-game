// Capture the normal challenge and authored streets using a local Vite server.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/seattle' },
    port: { type: 'string', default: '5286' },
    daylight: { type: 'string', default: 'midday' },
    drive: { type: 'boolean' },
    edge: { type: 'boolean' },
    preview: { type: 'boolean' },
  },
});
const cameras = {
  map:[90,108,5,.193], plaza:[98,149,39,.52], ship:[70,185,7,1.18],
  process:[96,180,12,1,119,200], climate:[122,96,6,1.45], mercer:[144,14,3,1.1],
  pike:[48,130,4,1.15],
};
const ids = positionals.length ? positionals : Object.keys(cameras);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'challenge', destination: 'gn-5809844', season: 'summer', weather: 'clear', daylight: values.daylight,
});
await mkdir(values.out, { recursive: true });
const browser = await launch(values.edge);
try {
  const { page, errors } = await openGame(browser, { origin, dev: !values.preview, revision: 'local-preview' }, query.toString());
  const shot = id => page.screenshot({ path: join(values.out, id + '.png') });
  const info = await page.evaluate(() => {
    const g = window.game, t = g.town;
    if (!t.buildings.find(b => b.archetypeId === 'sea-sphere')?.placeRoof) throw Error('Missing Seattle artwork');
    g.lookAtWorld(t.spawnX, t.spawnY, t.spawnHeading, 1.16);
    g.judgeCampaign(g.campaign);
    g.renderer.layout(1600, 900, 0, 0);
    for (let i = 0; i < 5; i++) g.renderer.draw(t, g.dozer, g.particles, g.birds, .16);
    g.app.render();
    g.paintHud();
    return { climate: t.climate.id, biome: t.biome.id, spawn: [t.spawnX, t.spawnY], buildings: t.buildings.length, issues: t.diagnostic.issues,
      mode: g.mode, clock: g.timeLeft, objectives: g.objectives.required.map(t => t.short) };
  });
  console.log(info);
  if (info.issues.length) throw Error(JSON.stringify(info.issues));
  if (!positionals.length) {
    await shot('challenge');
    await page.evaluate(() => { window.game.mode = 'pause'; window.game.paintHud(); });
    await page.locator('.my-list').waitFor({ state: 'visible' });
    await shot('objectives');
  }
  const hidden = await page.addStyleTag({ content: '#hud-root,body>*:not(#game-root){display:none!important}' });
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
  if (!positionals.length) {
    await hidden.evaluate(style => style.remove());
    await page.evaluate(() => window.game.hud.menu.show('pause'));
    await page.locator('[data-nav="about"]').click();
    await page.locator('[data-nav="cities"]').click();
    await page.locator('.city-search input').fill('Seattle');
    await page.locator('[data-city-id="gn-5809844"]').waitFor();
    await shot('index');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot('index-mobile');
  }
  // Each approach starts at the adjacent street with the stock loadout.
  if (values.drive) for (const key of ['standard','process','climate','ship','mercer']) {
    const stats = await page.evaluate(job => {
      const g = window.game;
      g.rules.contract = job === 'standard' ? undefined : job;
      g.reset('new');
      g.campaign.briefing = false;
      g.mode = 'play';
      const mission=g.projects;
      if(g.arcade.job!==job) throw Error('Job mismatch '+g.arcade.job);
      const parts=mission.projects.flatMap(p=>p.parts).reverse();
      const result=[];
      for (const part of parts) {
        const b=part.building;
        if(part.done) continue;
        const north=b.archetypeId==='sea-barrier';
        const center=b.x+b.cellSize*b.w/2;
        const y=north?14:b.y+b.d*b.cellSize+4;
        for(const dx of job === 'standard' ? [0,-1.05,1.05] : [0,-.8,.8]) {
          if(part.done || g.mode!=='play') break;
          if(job==='process') g.lookAtWorld(86,b.y+b.d*b.cellSize/2+dx,0);
          else g.lookAtWorld(center+dx,y,north?Math.PI/2:-Math.PI/2);
          g.applyLoadout();
          g.input.setTouch({throttle:1,steer:0,blade:true});
          for(let i=0;i<630 && !part.done && g.mode==='play';i++){
            if(b.coreCollapse?.phase!=='standing')g.input.reset();
            g.step(1/60);
          }
          g.input.reset();
        }
        result.push([b.archetypeId,b.x,part.done,Math.round(part.progress*100),g.mode,g.death]);
      }
      return {job,won:g.campaign.complete,elapsed:g.elapsed,result};
    }, key);
    console.log(stats);
    if (!stats.won || stats.result.some(row => !row[2])) throw Error('Failed stock approach for ' + key);
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
