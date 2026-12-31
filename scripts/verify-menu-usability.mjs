import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { finishArrival, privacyTestSetup } from './privacy-test-setup.mjs';
import { assertDebugControlsReachable } from './debug-reachability.mjs';
const base = process.env.DEBUG_TEST_URL || 'http://127.0.0.1:5178';
const out = 'artifacts/menu-usability';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, hasTouch: true });
  await privacyTestSetup(page);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base + '/?mode=challenge&level=county&debug=1&controls=1');
  await page.waitForFunction(() => window.__pd?.ready());
  if (await page.locator('[data-act=begin]').isVisible()) await page.locator('[data-act=begin]').click();
  await finishArrival(page);
  await page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).click();
  await page.locator('[data-nav=settings]').click();
  const start = page.locator('[data-menu-action=debug]');
  const original = await page.evaluate(() => [location.href, window.__pd.inspect().elapsed]);
  assert.equal(await page.locator('#debug-toggle,#mobile-debug').count(), 0);
  page.once('dialog', async dialog => {
    assert.match(dialog.message(), /replaces your current run.*cannot undo/i);
    await dialog.dismiss();
  });
  await start.click();
  assert.deepEqual(await page.evaluate(() => [location.href, window.__pd.inspect().elapsed]), original);
  assert.equal(await page.locator('#debug-panel').isVisible(), false);
  page.once('dialog', dialog => dialog.accept());
  await start.click();
  await page.waitForFunction(() => window.__pd.inspect().request?.kind === 'yard' && !document.querySelector('#debug-panel').hidden);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'debug-panel', 'Keyboard focus follows the test map transition');
  await page.locator('[data-debug=freeze]').check();
  await page.waitForFunction(() => window.__pd.inspect().debug.freeze);
  const elapsed = await page.evaluate(() => window.__pd.inspect().elapsed);
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__pd.inspect().elapsed), elapsed, 'Frozen yard keeps the clock still');
  await page.locator('#debug-step').click();
  assert.ok(Math.abs(await page.evaluate(() => window.__pd.inspect().elapsed) - elapsed - 1/60) < 1e-6);
  await page.locator('#debug-close').click();
  assert.equal(await page.locator('#simulation-frozen').isVisible(), true);
  await page.locator('#resume-simulation').click();
  await page.waitForFunction(value => window.__pd.inspect().elapsed > value + 1/60, elapsed);
  assert.equal(await page.locator('#simulation-frozen').isVisible(), false);
  await page.getByRole('button', { name: 'Pause', exact: true }).filter({ visible: true }).click();
  await page.locator('[data-nav=settings]').click();
  await start.click();
  await page.locator('[data-debug=freeze]').check();
  await page.waitForFunction(() => document.querySelector('[data-assets]')?.options.length > 100);
  const snapshot = () => page.evaluate(() => {
    const s = window.__pd.inspect();
    return { seed: s.seed, elapsed: s.elapsed, request: s.request, dozer: s.dozer, url: location.href };
  });
  const cancel = async selector => {
    const before = await snapshot();
    const dialog = page.waitForEvent('dialog');
    const click = page.locator(selector).click();
    const prompt = await dialog;
    assert.match(prompt.message(), /replaces your current run.*cannot undo/i);
    await prompt.dismiss(); await click;
    assert.deepEqual(await snapshot(), before, 'Cancel must preserve the run');
  };
  await cancel('#debug-open-yard');
  await cancel('[data-test]');
  await page.getByRole('tab', { name: 'Session', exact: true }).click();
  await cancel('[data-session=sandbox]');
  await cancel('[data-level=village]');
  const dialog = page.waitForEvent('dialog');
  const click = page.locator('#debug-open-yard').click();
  await (await dialog).accept(); await click;
  await page.waitForFunction(() => window.__pd.inspect().request?.kind === 'yard');
  assert.equal(await page.locator('#debug-open-yard').innerText(), 'Open All-Assets Test Map');
  for (const size of [{ width: 1440, height: 900 }, { width: 640, height: 360 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(size);
    await page.getByRole('tab', { name: 'Assets', exact: true }).click();
    await assertDebugControlsReachable(page, '#debug-panel .debug-toolbar');
    await assertDebugControlsReachable(page, '#debug-assets');
    const fields = await page.evaluate(() => ['category', 'material', 'profile', 'assets'].map(name => {
      const matches = document.querySelectorAll('[data-' + name + ']');
      if (matches.length !== 1) throw new Error('Expected one select for ' + name);
      const el = matches[0];
      return { name, image: getComputedStyle(el).backgroundImage, labels: el.labels.length };
    }));
    for (const field of fields) {
      assert.notEqual(field.image, 'none', field.name);
      assert.ok(field.labels > 0, field.name);
    }
    await page.locator('[data-test]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/assets-${size.width}.png` });
  }
  await page.goto(base + '/?debug=1');
  // Play opens the atlas directly; conditions wait for a destination.
  assert.equal(await page.locator('[data-nav=dispatch], #dispatch-mode').count(), 0, 'No setup page stands between Play and the map');
  await page.locator('[data-menu-action=open-map]').click();
  await page.locator('.atlas-macro').waitFor();
  // The atlas arrives folded, cover up, and its flap swings open; wait for it to land.
  await page.waitForFunction(() => !document.querySelector('.atlas-flap'));
  assert.equal(await page.locator('[data-pick=season], [data-pick=trip-light], #county-weather').count(), 0);
  assert.equal(await page.locator('.atlas-macro').evaluate(el => el.classList.contains('schematic')), false, 'The road atlas loads from /atlas');
  assert.equal(await page.locator('.overworld-map [data-region-id]').count(), 63);
  assert.equal(await page.locator('#region-search, .region-list').count(), 0, 'The search sidebar is gone');
  const go = page.locator('.atlas-go').last();
  assert.equal(await go.isDisabled(), true);
  assert.equal(await go.innerText(), 'Select a State or Province');
  // A drag pans the map and never selects what it started on.
  await page.setViewportSize({ width: 1440, height: 900 });
  const map = await page.locator('.atlas-macro .atlas-viewport').boundingBox();
  const before = await page.locator('.overworld-map').getAttribute('viewBox');
  await page.locator('[data-zoom=in]').first().click();
  await page.locator('[data-zoom=in]').first().click();
  await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
  await page.mouse.down();
  await page.mouse.move(map.x + map.width / 2 + 90, map.y + map.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('.atlas-plate').style.willChange);
  assert.notEqual(await page.locator('.overworld-map').getAttribute('viewBox'), before, 'Zoom and drag move the view');
  assert.equal(await page.locator('[data-region-id][aria-pressed=true]').count(), 0, 'Dragging must not select');
  await page.locator('[data-zoom=reset]').first().click();
  assert.equal(await page.locator('.overworld-map').getAttribute('viewBox'), before);
  // Small states are clickable once zoomed in.
  await page.locator('.atlas-macro .atlas-viewport').hover({ position: { x: map.width * 0.73, y: map.height * 0.62 } });
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
  await page.waitForFunction(() => !document.querySelector('.atlas-plate').style.willChange);
  await page.locator('[data-region-id="US-RI"]').click();
  assert.equal(await go.innerText(), 'Go to Rhode Island');
  assert.equal(await page.locator('[data-atlas-bar=macro] [data-county-slot]').count(), 7);
  assert.equal(await page.locator('[data-atlas-bar=macro] [data-county-slot="7"]').getAttribute('data-county-completed'), 'false');
  await page.screenshot({ path: `${out}/atlas-macro.png` });
  await page.locator('[data-region-id="US-RI"]').dblclick();
  await page.locator('.atlas-sheet').waitFor();
  // The sheet unfolds in from the right; measure label positions only once it has settled.
  await page.waitForFunction(() => !document.querySelector('.atlas-flap') && document.querySelector('.atlas-sheet').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
  assert.equal(await page.locator('#operator-heading').innerText(), 'Rhode Island');
  assert.match(await page.locator('#atlas-sheet-title').innerText(), /RHODE ISLAND — CAPITOL: PROVIDENCE/i);
  assert.equal(await page.locator('.atlas-sheet [data-county-index]').count(), 7);
  assert.equal(await page.locator('.atlas-sheet [data-pick=mode][aria-pressed=true]').getAttribute('data-value'), 'challenge', 'Time Challenge is the default mode');
  // Compositor safety: filters, blend modes and will-change over the two stacked map SVGs made
  // Chromium bleed tiles of the continental map through the sheet. None may return.
  const layered = await page.evaluate(() => [...document.querySelectorAll('.atlas, .atlas *')].flatMap(el => ['', '::after', '::before'].map(pseudo => {
    const css = getComputedStyle(el, pseudo || null);
    return css.filter !== 'none' || css.mixBlendMode !== 'normal' || css.willChange !== 'auto' ? `${el.getAttribute('class') || el.tagName}${pseudo}: ${css.filter} ${css.mixBlendMode} ${css.willChange}` : '';
  })).filter(Boolean));
  assert.deepEqual(layered, [], 'No filter, blend mode, or will-change in the atlas stack');
  assert.equal(await page.locator('.atlas-sheet').evaluate(el => [...el.querySelectorAll('filter, feTurbulence')].length + [...document.querySelectorAll('.atlas-macro filter')].length), 0);
  for (const selector of ['.atlas-cartouche', '.atlas-macro > .atlas-bar', '.atlas-macro .atlas-zoom']) {
    assert.equal(await page.locator(selector).evaluate(el => getComputedStyle(el).visibility), 'hidden', `${selector} hides under the sheet`);
  }
  /** Click a county where the player would: on its own destination marker. */
  const pickCounty = async index => {
    const label = await page.locator(`[data-district="${index}"]`).boundingBox();
    await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
    assert.equal(await page.locator(`.atlas-sheet [data-county-index="${index}"]`).getAttribute('aria-pressed'), 'true', `County ${index} selected`);
  };
  await pickCounty(7);
  assert.equal(await go.isDisabled(), true, 'Capitol stays locked until Counties 1-6 clear');
  await pickCounty(2);
  await page.locator('[data-pick=season][data-value=winter]').click();
  assert.equal(await page.locator('[data-pick=season][aria-pressed=true]').getAttribute('data-value'), 'winter');
  await page.locator('[data-pick=trip-light][data-value=night]').click();
  assert.equal(await go.innerText(), 'Start engine');
  assert.equal(await go.getAttribute('aria-label'), 'Start engine in ' + await page.locator('#county-card-title').textContent());
  const traffic = page.locator('#county-traffic');
  assert.equal(await traffic.count(), 0);
  await page.locator('.atlas-sheet [data-pick=mode][data-value=sandbox]').click();
  await traffic.selectOption('rush');
  assert.equal(await traffic.inputValue(), 'rush');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await traffic.scrollIntoViewIfNeeded();
    const box = await traffic.boundingBox();
    assert.ok(box && box.width > 80 && box.x >= 0 && box.x + box.width <= width && box.height >= 40);
    await page.screenshot({ path: `${out}/traffic-${width}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.atlas-sheet [data-pick=mode][data-value=challenge]').click();
  assert.equal(await traffic.count(), 0);
  await page.locator('#county-weather').selectOption('storm');
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(size);
    await assertDebugControlsReachable(page, '.atlas-sheet .atlas-bar');
    await assertDebugControlsReachable(page, '.atlas-sheet .atlas-zoom');
    await page.screenshot({ path: `${out}/county-${size.width}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await go.click();
  await page.waitForFunction(() => /region=US-RI/.test(location.search) && /county=2/.test(location.search));
  const deployed = new URL(page.url()).searchParams;
  assert.equal(deployed.get('daylight'), 'night');
  assert.equal(deployed.get('traffic'), null);
  assert.equal(deployed.get('season'), 'winter');
  assert.equal(deployed.get('weather'), 'storm');
  assert.equal(deployed.get('level'), 'village');
  assert.deepEqual(errors, []);
  console.log('Menu safety, pause/freeze recovery, responsive reachability, dropdown cues, setup copy, and overworld deploy passed.');
} finally { await browser.close(); }
