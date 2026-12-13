// Render the actual Home Yard on a stopped ticker. The title never loads a yard or simulates a shift.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import sharp from 'sharp';
import { CHROMIUM_ARGS, injectConsent, reservePort } from './capture/harness.mjs';

const port = await reservePort();
const server = await createServer({server: {port, host:'127.0.0.1', hmr:false, open:false}});
await server.listen();
const browser = await chromium.launch({args: CHROMIUM_ARGS});
try {
  const page = await browser.newPage({viewport: {width:1920,height:1152}});
  await injectConsent(page);
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('void boot()', 'void boot().then(g => {g.app.stop(); window.game = g})');
    await route.fulfill({response,body});
  });
  await page.goto('http://127.0.0.1:' + port + '/?home=1&debug=1&daylight=golden-hour');
  await page.waitForFunction(() => window.game?.town.home);
  await page.addStyleTag({content:'#game-root{inset:0!important}body > *:not(#game-root),#game-root > *:not(canvas){display:none!important}'});
  await page.evaluate(async ({x,y,heading,zoom}) => {
    const g = window.game;
    const {app,renderer,town,particles} = g;
    app.resize();
    for (const pad of town.home.pads) pad.label = '';
    // Stage a few of the yard's own gate barrels along the apron for the print.
    const {spawnAsset} = await import('/src/world/catalog.ts');
    for (const [x,y] of [[13,17],[13,19],[13,21],[22,17],[22,19],[22,21]]) {
      town.props.push(spawnAsset('traffic-barrel',x,y));
    }
    town.visualRevision++;
    g.lookAtWorld(x,y,heading,zoom);
    renderer.camX -= 408;
    renderer.camY -= 66;
    renderer.layout(1920,1152,0,0);
    renderer.draw(town,g.dozer,particles,[],0);
    renderer.draw(town,g.dozer,particles,[],0);
    app.render();
  },{x:17,y:20,heading:1.57,zoom:4.25});
  await sharp(await page.screenshot()).webp({quality:89}).toFile('public/atlas/home-yard.webp');
} finally {
  await browser.close();
  await server.close();
}
