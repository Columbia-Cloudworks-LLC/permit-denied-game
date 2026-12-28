// Serve two real builds at one origin, like a production cutover. Use a
// separate browser profile. The server serves only files in the two builds.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readdir, readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { chromium } from 'playwright';
import { finishArrival, privacyTestSetup } from './privacy-test-setup.mjs';

const [from, to = 'dist', mode] = process.argv.slice(2);
if (!from) throw Error('Pass a previous dist directory, the new dist directory and optionally --legacy');
const legacy = mode === '--legacy';
async function build(dir) {
  const files = new Set((await readdir(dir, { recursive: true })).map(f => f.split(sep).join('/')));
  const html = await readFile(join(dir, 'index.html'), 'utf8');
  const entry = html.match(/<script[^>]*src="([^"]+\.js)"/)?.[1];
  assert.ok(entry && files.has('sw.js'));
  return { dir, files, entry, info: JSON.parse(await readFile(join(dir, 'build.json'))) };
}
const a = await build(from), b = await build(to);
assert.notEqual(a.entry, b.entry, 'Use builds with distinct DEPLOY_SHA or package versions');
const types = { js:'application/javascript', css:'text/css', html:'text/html', json:'application/json',
  png:'image/png', webp:'image/webp', webmanifest:'application/manifest+json', ico:'image/x-icon' };
let live = a;
let outage = false;
const server = createServer(async (req, res) => {
  const source = live;
  const path = new URL(req.url,'http://localhost').pathname.slice(1);
  const file = path.endsWith('/') || !path ? path + 'index.html' : path;
  if(process.env.UPDATE_TRACE && ['index.html','sw.js','build.json'].includes(file))console.log('network',req.url,source.info.commit);
  if (outage && file === 'index.html') return res.writeHead(503).end();
  if (!source.files.has(file)) return res.writeHead(404).end();
  try {
    const data = await readFile(join(source.dir, file));
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] || 'application/octet-stream', 'Cache-Control':'no-store' });
    res.end(data);
  } catch { res.writeHead(500).end(); }
});
const browser = await chromium.launch({ args:['--enable-unsafe-swiftshader'] });
try {
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const context = await browser.newContext({ viewport:{width:960,height:640}, reducedMotion:'reduce' });
  await privacyTestSetup(context);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  if(process.env.UPDATE_TRACE) {
    page.on('response', r => { if (/^(?:\/build.json|\/(?:\?.*)?|\/sw.js|\/index.html)(?:\?.*)?$/.test(new URL(r.url()).pathname))console.log('browser',r.status(),r.url().split('/').pop().slice(0,62),r.fromServiceWorker()); });
    context.on('serviceworker',w=>console.log('worker',w.url()));
    page.on('framenavigated', f=>console.log('document',f.url()));
    page.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,170))})
  }
  page.on('pageerror', e => errors.push(e.message));
  const title = () => page.locator('.operator-menu.title-open:not([hidden]) [data-nav=about]').first().waitFor();
  const entry = () => page.locator('script[type=module][src]').first().getAttribute('src');
  const go = async (path = '/') => {
    await page.goto(origin + path, { waitUntil:'domcontentloaded' });
    await title();
  };
  async function installed(info) {
    const until = Date.now() + 90000;
    do {
      const active = await page.evaluate(async () => {
        const r = await navigator.serviceWorker.getRegistration();
        if (r?.active?.state !== 'activated' || r.waiting || r.installing || navigator.serviceWorker.controller !== r.active) return null;
        return (await fetch('/build.json')).json();
      });
      if (active?.version === info.version && active?.commit === info.commit) return;
      await page.waitForTimeout(300);
    } while (Date.now() < until);
    throw Error('No active service worker for ' + info.commit);
  }

  await go();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.evaluate(() => localStorage.setItem('pd-upgrade-test','retained'));
  await go();
  await installed(a.info);
  await context.setOffline(true);
  await go('/?from=installed');
  assert.equal(await entry(), a.entry);
  console.log('Offline deep link booted', a.info);

  live = b;
  await context.setOffline(false);
  if (legacy) {
    // Simulate returning to the foreground in the shipped manual-update app.
    // Its own visibility listener calls update(). Do not click its old prompt.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await installed(b.info);
    await go();
  } else {
    // A resumed title must switch builds without user input.
    await page.waitForFunction(expected => document.querySelector('script[type=module][src]')?.getAttribute('src') === expected, b.entry);
    await title();
    await installed(b.info);
  }
  assert.equal(await entry(), b.entry);
  assert.equal(await page.evaluate(() => localStorage.getItem('pd-upgrade-test')), 'retained');
  assert.equal(await page.locator('[data-menu-action=pwa-update]').count(), 0);
  console.log('Automatic activation and saved data verified', b.info);

  outage = true;
  await go('/index.html');
  assert.equal(await entry(), b.entry);
  outage = false;
  await context.setOffline(true);
  await go();
  assert.equal(await entry(), b.entry);
  await context.setOffline(false);
  console.log('New offline shell and server-error fallback verified');

  if (!legacy) {
    // Switch the server back while a county is running. The game document
    // must survive activation and still be able to import its pause pages.
    await page.goto(origin + '/?mode=sandbox&level=county&seed=7&debug=1');
    await page.waitForFunction(() => window.__pd?.ready());
    if (await page.locator('[data-act=begin]').isVisible()) await page.locator('[data-act=begin]').click();
    await finishArrival(page);
    const before = await page.evaluate(() => performance.timeOrigin);
    live = a;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await installed(a.info);
    await page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible:true }).click();
    await page.locator('[data-nav=about]').click();
    await page.locator('[data-nav=cities]').waitFor();
    assert.equal(await page.evaluate(() => performance.timeOrigin), before);
    assert.equal(await entry(), b.entry);
    console.log('Active county survived activation, pause menu and late module imports');

    // A *new* launch should use live HTML even while the worker still has A.
    live = b;
    const response = await page.goto(origin + '/?launch=direct');
    assert.ok((await response.text()).includes(b.entry));
    await title();
    assert.equal(await entry(), b.entry);
    console.log('First online navigation served the new shell');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
