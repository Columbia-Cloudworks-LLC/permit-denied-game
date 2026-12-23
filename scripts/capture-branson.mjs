// Capture the normal challenge and authored streets using a local Vite server.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/branson' },
    port: { type: 'string', default: '5293' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
    preview: { type: 'boolean' },
    check: { type: 'string' },
    only: { type: 'string' },
  },
});
const cameras = {
  palace: [103,65,6,1.42], strip: [132,78,5,.48], landing: [224,87,4,.65],
  tickets: [61,72,5,.86], work: [25,74,5,.84], map: [130,77,5,.153], attractions: [144,85,6,.78], precinct: [65,35,4,1.2],
};
const ids = positionals.length ? positionals : Object.keys(cameras);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'challenge', destination: 'gn-4378219', season: 'summer', weather: 'clear', daylight: values.daylight,
});
await mkdir(values.out, { recursive: true });
const browser = await launch(values.edge);
try {
  const { page, errors, meta } = await openGame(browser, { origin, dev: !values.preview, revision: 'local-preview' }, query.toString());
  const shot = id => page.screenshot({ path: join(values.out, id + '.png') });
  const info = await page.evaluate(() => {
    const g = window.game, t = g.town;
    if (!t.buildings.find(b => b.archetypeId === 'bmo-palace')?.placeRoof) throw Error('Missing Branson artwork');
    if (g.objectives?.required.length !== 5 || g.objectives.extras.length !== 6) throw Error('Missing city checklist');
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
  await page.addStyleTag({ content: '#hud-root,body>*:not(#game-root){display:none!important}' });
  async function capture(id,pose) {
    await page.evaluate(([x, y, z, zoom, focusX, focusY]) => {
      const g = window.game, r = g.renderer, t = g.town;
      g.lookAtWorld(focusX ?? t.spawnX, focusY ?? t.spawnY, t.spawnHeading, zoom);
      r.landmarkTarget = r.noticeTarget = undefined;
      r.camX = (x-y)*22*zoom;
      r.camY = ((x+y)*11-14*z)*zoom;
      r.layout(1600, 900, 0, 0);
      for (let i = 0; i < 5; i++) r.draw(t, g.dozer, g.particles, g.birds, .16);
      g.app.render();
    }, pose);
    await shot(id);
  }
  for (const id of ids) {
    if (!Object.hasOwn(cameras, id)) throw Error('Unknown camera ' + id);
    await capture(id,cameras[id]);
    console.log(id);
  }
  const drive = await page.evaluate(() => {
    const g = window.game;
    g.mode = 'play';
    g.input.setTouch({ throttle: 1, steer: 0, blade: true });
    for (let i = 0; i < 760 && g.dozer.x < 36; i++) g.step(1/60);
    g.input.reset();
    return [g.dozer.x,g.dozer.y,g.projects.projects[0].detail];
  });
  console.log(drive);
  const palace = await page.evaluate(() => {
    const g = window.game;
    g.lookAtWorld(95.3,76,-Math.PI/2);
    g.applyLoadout();
    const b = g.projects.projects[2].parts[0].building;
    g.input.setTouch({throttle:1,steer:0,blade:true});
    for (let j=0;j<1200 && !b.fullyDown && !b.retired;j++) g.step(1/60);
    g.input.reset();
    for (let j=0;j<180;j++) g.step(1/60);
    return [b.fullyDown,g.projects.extras[0].detail(),g.mode];
  });
  console.log('Palace', palace);
  await capture('preserved',cameras.palace);
  if (!palace[0] || palace[1] !== 'Intact' || drive[2].includes('barriers')) throw Error('Stock approach failed');
  const breaches = [];
  // Reposition between stock-blade approaches. Each hit still uses normal play physics.
  const groups = values.check ? values.check.split(',').map(Number) : positionals.length ? [] : [0,1,3,4];
  for (const i of groups) {
    const result = await page.evaluate(([index,only]) => {
      const g = window.game;
      return g.projects.projects[index].parts.filter(p=>!only || only.includes(p.building.archetypeId.slice(4))).map(part => {
        const b = part.building;
        const w=b.w*b.cellSize, d=b.d*b.cellSize;
        const lanes = [
          [w/2,d+5.5,-Math.PI/2],[.18*w,d+5.5,-Math.PI/2],[.82*w,d+5.5,-Math.PI/2],
          [-5,.5,0],[-5,d-.5,0],[w/2,-5,Math.PI/2],[w+5,.5,Math.PI],
        ];
        // Stay off the control house immediately south of the Landing.
        if (b.archetypeId === 'bmo-shop') lanes.splice(0,3,[-5,.5,0],[-5,d-.5,0],[w+5,d/2,Math.PI]);
        for (let pass=0;pass<lanes.length+5;pass++) {
          // On cleanup, sight along the surviving edge from the open end.
          const standing = b.cells.filter(c=>!c.floor && c.state!=='gone' && c.state!=='falling');
          const c = standing[pass%standing.length];
          const cleanup = () => {
            const x=(c.gx+.5)*b.cellSize,y=(c.gy+.5)*b.cellSize;
            if (c.gy===0 || c.gy===b.d-1) return pass%2 ? [w+4,y,Math.PI] : [-4,y,0];
            return pass%2 || b.archetypeId==='bmo-shop' ? [x,-4,Math.PI/2] : [x,d+4,-Math.PI/2];
          };
          const [dx,dy,heading] = lanes[pass] ?? (c ? cleanup() : lanes[0]);
          if (part.done || g.mode !== 'play') break;
          g.lookAtWorld(b.x+dx,b.y+dy,heading);
          g.applyLoadout();
          g.input.setTouch({throttle:1, steer:0, blade:true});
          for (let j=0;j<420 && !part.done && g.mode==='play' ;j++) {
            g.step(1/60);
            if (Math.hypot(g.dozer.x-b.x-dx,g.dozer.y-b.y-dy)>7+(heading%Math.PI ? d : w)) break;
          }
          g.input.reset();
          for (let j=0;j<60 && !part.done;j++) g.step(1/60);
        }
        return {name:b.name,down:part.done,progress:part.progress,mode:g.mode,clock:g.timeLeft,standing:b.cells.filter(c=>c.state!=='gone').map(c=>[c.gx,c.gy])};
      });
    },[i,values.only?.split(',')]);
    console.log(result);
    breaches.push(...result);
  }
  console.log(await page.evaluate(() => window.game.projects.extras.map(e => [e.text,e.detail()])));
  await writeFile(join(values.out, 'captures.json'), JSON.stringify({ meta, info, drive, breaches, ids, errors }, null, 2));
  if (breaches.some(b=>!b.down)) throw Error('Stock blade checks incomplete');
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
