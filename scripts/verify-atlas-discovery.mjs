// Browser test against a local preview. Use normal controls with the geographic fetch blocked.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await privacyTestSetup(page);
  await page.route('**/atlas/north-america-atlas.json', route => route.abort());
  await page.routeWebSocket('**/*', () => {});
  const origin = process.env.ATLAS_URL || 'http://localhost:4173';
  await page.goto(origin);
  await page.tap('[data-menu-action=open-map]');
  await page.locator('.atlas-macro.schematic').waitFor();
  const open = () => page.locator('.find-stop:visible').tap();
  const search = page.locator('.place-finder input');
  await open();
  await search.fill('no match anywhere');
  await search.press('Escape');
  await page.locator('.place-finder').waitFor({ state: 'detached' });
  await open();
  await page.tap('[data-random]');
  await page.waitForSelector('.county-card');
  assert.equal(await page.locator('.atlas-sheet .atlas-go').isEnabled(), true);
  await open();
  await search.fill('NYC');
  await search.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#county-card-title').innerText(), 'New York City');
  assert.equal(await page.locator('.road-print figcaption').textContent(), 'On location');
  await open();
  await search.fill('Hamilton OH');
  await search.press('Enter');
  assert.match(await page.locator('.road-print figcaption').textContent(), /Generated/);
  await page.tap('.atlas-sheet .atlas-go');
  await page.waitForSelector('#hud-menu:visible, #mobile-pause:visible');
  await page.goto(origin);
  await page.tap('[data-menu-action=revisit]');
  assert.equal(await page.locator('#county-card-title').innerText(), 'Hamilton');
  await open();
  assert.match(await page.locator('.places button').first().innerText(), /Hamilton/);
  assert.deepEqual(errors, []);
  console.log('Discovery, fallback, recent stop, cancellation, surprise and deployment passed.');
} finally {
  await browser.close();
}
