// Test the built game through the public controls. Count unique JS requested
// by the page, including dynamic imports, separately from PWA installation.
import assert from 'node:assert/strict';
import { withGameCapture, injectConsent } from './capture/harness.mjs';
import { assertBundleBudget, measureScripts } from './analyze-bundle.mjs';

await withGameCapture(async ({ browser, origin }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce',
  });
  context.setDefaultTimeout(60_000);
  await injectConsent(context);
  const movies = [];
  context.on('request', request => {
    if (request.url().endsWith('/atlas/title-reel.webm')) movies.push(request.url());
  });
  // Install without opening the atlas, decoding audio or playing a county.
  const install = await context.newPage();
  await install.goto(origin);
  await install.evaluate(() => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Offline installation timed out')), 90_000);
    navigator.serviceWorker.ready.then(registration => {
      const worker = registration.active;
      function checkState() {
        if (worker.state !== 'activated') return;
        clearTimeout(timeout);
        resolve();
      }
      worker.addEventListener('statechange', checkState);
      checkState();
    });
  }));
  assert.deepEqual(movies, [], 'Reduced motion and offline installation must skip the reel');
  await install.close();
  await context.setOffline(true);
  const page = await context.newPage();
  const files = new Set();
  const errors = [];
  context.on('weberror', event => errors.push(event.error().message));
  context.on('request', req => {
    const { pathname } = new URL(req.url());
    if (pathname.startsWith('/assets/')) files.add(pathname);
  });
  context.on('response', response => {
    if (new URL(response.url()).pathname.startsWith('/assets/') && !response.ok()) errors.push(response.url());
  });
  const banks = () => [...files].filter(file => file.endsWith('.mp3'));
  async function check(phase) {
    await page.waitForLoadState('networkidle');
    const js = [...files].filter(file => file.endsWith('.js'));
    const report = await measureScripts('dist', js);
    const bytes = report.initialBytes;
    console.log(phase, bytes, 'bytes,', js.length, 'scripts,', banks().length, 'banks');
    assert.ok(bytes > 0);
    assertBundleBudget(report, phase);
    assert.deepEqual(errors, []);
  }

  // Exercise offline playback policy independently of the reduced-motion preference.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const doc = await page.goto(origin);
  assert.ok(doc?.fromServiceWorker(), 'Title must open from the installed worker');
  const settings = page.locator('[data-nav="settings"]:visible').first();
  await settings.waitFor();
  await page.locator('.title-open img.title-backdrop').evaluate(poster => poster.decode());
  await check('title');
  assert.deepEqual(movies, [], 'The offline title should only show the cached poster');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(banks().length, 0);
  await settings.click();
  await page.locator('.sound-desk summary').click();
  const radio = page.getByRole('combobox', { name: 'Dispatch radio' });
  assert.equal(await radio.inputValue(), 'on');
  await check('settings');
  assert.equal(banks().length, 1);
  assert.equal(await page.locator('[data-bus="voice"]').inputValue(), '86');
  await page.locator('[data-sample]').selectOption({ label: 'Dispatch voice' });
  await page.locator('[data-test-sound]').click();
  await page.getByRole('button', { name: 'Stop sample' }).waitFor();
  await page.getByRole('button', { name: 'Play sample' }).waitFor();
  assert.doesNotMatch(await page.locator('.mix-note').textContent(), /unavailable/i);
  await radio.selectOption('off');
  await check('settings');
  assert.equal(banks().length, 2);
  await page.locator('[data-nav="back"]:visible').first().click();
  await page.locator('[data-menu-action="open-map"]:visible').first().click();
  await page.locator('.atlas-macro').waitFor();
  await page.locator('.atlas-flap').waitFor({ state: 'hidden' });
  await page.locator('[data-region-id="US-IL"]').click();
  const go = page.locator('.atlas-go').last();
  await go.click();
  await page.locator('.atlas-sheet').waitFor();
  await page.waitForFunction(() => !document.querySelector('.atlas-flap') &&
    document.querySelector('.atlas-sheet').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
  await page.locator('.atlas-sheet [data-district="1"]').click();
  await check('atlas');
  assert.equal(await page.locator('#game-root canvas').count(), 0);
  await go.click();
  await page.waitForFunction(() => document.querySelector('.airlift button') ||
    document.querySelector('#hud-menu')?.getClientRects().length || document.querySelector('.travel-cover[role=alert]'));
  assert.equal(await page.locator('.travel-cover[role=alert]').count(), 0, 'County boot failed');
  await page.locator('.travel-cover').waitFor({ state: 'hidden' });
  await page.evaluate(() => document.querySelector('.airlift button')?.click());
  const pause = page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).first();
  await pause.waitFor();
  await page.keyboard.down('w');
  await page.waitForTimeout(400);
  await page.keyboard.up('w');
  await pause.click();
  await page.getByRole('button', { name: 'Resume', exact: true }).first().waitFor();
  await check('gameplay');
  assert.equal(banks().length, 4);
  assert.ok([...files].some(file => file.startsWith('/assets/WebGLRenderer-')), 'Expected WebGL');
  assert.ok(![...files].some(file => /\/(WebGPU|Canvas)Renderer-/.test(file)), 'WebGL should skip other backends');
  await settings.click();
  await page.locator('.sound-desk summary').click();
  assert.equal(await radio.inputValue(), 'off', 'Keep the mix across the trip');
  assert.deepEqual(errors, []);
  // A different region must still start with a cold module graph and no network.
  const requested = name => [...files].some(file => file.startsWith('/assets/' + name + '-'));
  for (const name of ['dubuqueMission', 'installUrban']) assert.ok(!requested(name), 'Farm loaded ' + name);
  // Release the farm's WebGL context before the cold urban boot. Keep
  // the installed service worker and offline state in this browser context.
  await page.close();
  const city = await context.newPage();
  const authored = await city.goto(origin + '/?mode=challenge&destination=gn-4854529');
  assert.ok(authored?.fromServiceWorker(), 'Authored destination must open offline');
  // The HUD is mounted before the county and its mission are ready.
  await city.locator('#game-root canvas').waitFor();
  await city.locator('.travel-cover').waitFor({ state: 'hidden' });
  for (const name of ['dubuqueMission', 'installUrban']) assert.ok(requested(name), 'Dubuque missed ' + name);
  assert.deepEqual(errors, []);
  console.log('Offline title, sound check, atlas, deployment, controls, saved dispatch and authored destination passed.');
  await context.close();
});
