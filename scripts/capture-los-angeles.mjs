// Offline review from a production preview. Keep the south camera locked for
// the fade comparison and don't advance traffic or the daylight between takes.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { launch, openGame } from './perf/launch.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'artifacts/los-angeles' },
    port: { type: 'string', default: '4173' },
    daylight: { type: 'string', default: 'midday' },
    edge: { type: 'boolean' },
    roads: { type: 'boolean' },
  },
});
// Use the same fixed cameras for side-by-side pavement reviews at
// street, interchange and neighbourhood scales.
const roadCameras = {
  portal:[16,198,2.4,2], eastEnd:[77,198,1.6,1.85], nose:[44,168,2,1.65], rampWest:[30,199,3.85,2.5], rampEast:[57,198,4,2.4],
  throat:[44,182,2,2.2], southExit:[43,213,2,2.42], gate:[44,226,1.8,1.74],
  freeway:[106,198,1.4,1.49], channel:[166,198,1.4,1.56], bridge:[166,168,1.4,1.92],
  mainSt:[44,115,2,.97],vine:[77,115,2.4,1.55],walk:[16,140,2.4,1.24], lanes:[108,88,2.9,1.47],interior:[28,156,2.4,1.2],
  service:[185,60,1.5,1.47],backStreet:[214,88,1.5,1.67], village:[69,76,5,1.51], foothill:[38,60,10,1.25],
  westGate:[0,198,2.5,1.58], eastGate:[228,198,1.4,1.7],gridGate:[228,115,1.4,1.4],top:[77,0,12,1.4],harborRoad:[40,197,4,.72],

  hillside: [106,66,4,1.8],
  hillsideEast: [136,66,4,1.8],
  quietBridge: [166,88,1.4,2.05],
  arterialBridge: [166,140,1.4,1.95],
  studioBridge: [166,115,1.4,1.95],
  stadium: [214,60,1.4,1.6],
  lowerCanyon: [77,87,3,1.72],
  harborApproach: [85,198,2,1.22],
};
const cityCameras = {
  wide: [114, 115, 8, .144],
  core: [104, 147, 34, .277],
  towers: [111, 150, 39, .42],
  civic: [135, 125, 12, .98],
  crown: [114, 149, 72, 1.35],
  cinema: [92, 105, 8, 1.03],
  shops: [29, 105, 6, 1.48],
  lot: [146, 152, 4, 1.42],
  river: [167, 159, 3, .9],
  freight: [199, 83, 5, 1.08],
  coast: [-49, 141, 1, .41],
  north: [77, 0, 10, .7, 77, 2.1],
  west: [3, 140, 3, .73, 2.1, 140],
  east: [228, 168, 1, .77, 225.9, 168],
  interchange: [44, 198, 4, .832],
  flyover: [54, 206, 4, 1.16],
  viaduct: [44, 198, 4, 1.18, 44, 198, 1],
  underpass: [44, 198, 4, 1.18, 44, 198, 0],
  transition: [43, 226, 2, .61],
  far: [44, 207, 2, .85, 44, 183],
  approach: [44, 207, 2, .85, 44, 207],
  border: [44, 207, 2, .85, 44, 223.900857],
  corner: [6, 221, 2, .66, 2.1, 223.9],
};
const cameras = {...cityCameras, ...roadCameras};
const ids = positionals.length ? positionals : Object.keys(values.roads ? roadCameras : cityCameras);
for (const id of ids) if (!Object.hasOwn(cameras, id)) throw Error('Unknown camera ' + id);
const origin = 'http://127.0.0.1:' + Number(values.port);
const query = new URLSearchParams({
  mode: 'sandbox', region: 'US-CA', county: '6', season: 'summer', weather: 'clear', daylight: values.daylight,
});
await mkdir(values.out, {recursive: true});
const browser = await launch(values.edge);
try {
  const {page, errors, meta} = await openGame(browser, { origin, revision: 'local-preview' }, query.toString());
  await page.addStyleTag({content:'#hud-root,body>*:not(#game-root){display:none!important}'});
  const captures = {};
  for (const id of ids) {
    const pose = cameras[id];
    const data = await page.evaluate(([x, y, z, zoom, dx, dy, level]) => {
      const g = window.game, r = g.renderer, t = g.town;
      if (!t.perimeter || !t.buildings.some(b => b.archetypeId === 'bunker-hill-tower')) throw Error('Missing LA dispatch');
      g.lookAtWorld(dx ?? t.spawnX, dy ?? t.spawnY, level ? 0 : Math.PI / 2, zoom);
      if (level !== undefined) {
        const network = t.network;
        const road = network.segments.find(s => s.layer === level && s.width > 5 && s.points.some(p => p.x === dx && p.y === dy));
        if (!road) throw Error('Missing freeway span');
        network.interchange.ride(g.dozer, road.id);
        if ((g.dozer.layer ?? 0) !== level) throw Error('Wrong road height');
      }
      r.camX = (x-y)*22*zoom;
      r.camY = ((x+y)*11-14*z)*zoom;
      r.layout(1600, 900, 0, 0);
      for (let i = 0; i < 5; i++) r.draw(t, g.dozer, g.particles, g.birds, .16);
      g.app.render();
      const stripes = r.tape.context.instructions;
      return {
        player: [g.dozer.x, g.dozer.y], roadLayer: g.dozer.layer ?? 0, buildings: t.buildings.length, props: t.props.length,
        stripes: stripes.length, alpha: Math.max(0, ...stripes.map(i => i.data.style.alpha)),
      };
    }, pose);
    if (['wide','core','transition','far'].includes(id) && data.stripes) throw Error('Distant tape in ' + id);
    if (id === 'approach' && !(data.alpha > .2 && data.alpha < .4)) throw Error('Fade in ' + id);
    if (id === 'border' && !(data.alpha > .59 && data.alpha <= .6)) throw Error('Peak alpha in ' + id);
    console.log(id, data.stripes, data.alpha.toFixed(3));
    captures[id] = { pose, ...data };
    await page.screenshot({path: join(values.out, id + '.png')});
  }
  await writeFile(join(values.out, 'captures.json'), JSON.stringify({meta, captures, errors}, null, 2));
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
