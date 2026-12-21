// ATLAS_URL=http://localhost:4173 OUT=artifacts/journey node scripts/verify-living-atlas.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { hashSeed } from '../src/game/rng.ts';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const url = process.env.ATLAS_URL || 'http://localhost:4173';
const out = process.env.OUT || 'artifacts/journey';
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const stops = [
  ['Chicago', 'gn-4887398', 'challenge'],
  ['Aurora', 'gn-4883817', 'sandbox'],
  ['Joliet', 'gn-4898015', 'challenge'],
];
const errors = [];
try {
  for (const [name, id, mode] of stops) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce',
      recordVideo: { dir: 'artifacts/journey', size: { width: 1152, height: 720 } } });
    page.setDefaultTimeout(90000);
    await privacyTestSetup(page);
    await page.routeWebSocket('**/*', () => {});
    page.on('pageerror', e => errors.push(e.message));
    const shot = async part => {
      await page.waitForTimeout(350);
      await page.screenshot({ path: out + '/' + name + '-' + part + '.jpg', quality: 91 });
    };
    await page.goto(url + '/?debug=1');
    await page.click('[data-menu-action=open-map]');
    await page.locator('.find-stop:visible').click();
    await page.fill('.place-finder input', 'Chicago IL');
    await page.press('.place-finder input', 'Enter');
    if (mode === 'sandbox') await page.click('.atlas-sheet [data-value=sandbox]');
    const marker = page.locator('[data-stop-id="' + id + '"]');
    await marker.press('Enter');
    assert.equal(await page.locator('.county-card').getAttribute('data-place'), id);
    assert.equal(await page.innerText('#county-card-title'), name);
    await page.click('.keep-place');
    await page.locator('.find-stop:visible').click();
    await page.selectOption('.place-finder select', 'favorites');
    assert.equal(await page.locator('.places button').count(), 1);
    await page.click('.places button');
    assert.equal(await page.getAttribute('.county-card', 'data-place'), id);
    await page.waitForFunction(() => document.querySelector('.road-print img')?.naturalWidth > 0);
    await shot('map');
    await page.click('.see-print');
    await shot('print');
    await page.keyboard.press('Escape');
    await page.locator('.print-viewer').waitFor({ state: 'detached' });
    await page.click('.atlas-sheet .atlas-go');
    const seed = hashSeed(name === 'Chicago' ? 'US-IL#6' : id);
    await page.waitForFunction(id => window.__pd?.ready() && window.__pd.inspect().destinationId === id, id);
    const actual = await page.evaluate(() => window.__pd.inspect().seed);
    assert.equal(actual, seed);
    assert.equal(new URL(page.url()).searchParams.get('destination'), id);
    await page.waitForFunction(() => window.__pd.inspect().elapsed > 0);
    await page.keyboard.down('w');
    await page.waitForTimeout(800);
    await page.keyboard.up('w');
    await shot('run');
    await page.keyboard.press('Escape');
    await page.waitForSelector('[data-menu-action=abort-state]');
    await shot('pause');
    await page.click('[data-menu-action=abort-state]');
    await page.click('[data-menu-action=stay]');
    assert.equal(await page.isVisible('[data-menu-action=resume]'), true);
    await page.click('[data-menu-action=abort-state]');
    await page.click('[data-menu-action=leave]');
    await page.waitForSelector('.atlas-sheet .atlas-go');
    assert.equal(await page.getAttribute('.county-card', 'data-place'), id);
    assert.equal(await page.getAttribute('.atlas-sheet .atlas-go', 'data-menu-action'), 'deploy');
    const other = name === 'Chicago' ? stops[1][1] : stops[0][1];
    await page.click('[data-stop-id="' + other + '"]');
    assert.equal(await page.getAttribute('.atlas-sheet .atlas-go', 'data-menu-action'), 'deploy');
    await marker.press('Enter');
    assert.equal(await page.getAttribute('.county-card', 'data-place'), id);
    assert.equal(await page.getAttribute('.atlas-sheet .atlas-go', 'data-menu-action'), 'deploy');
    await page.close();
    await page.video().saveAs(out + '/' + name + '.webm');
    console.log(name, id, mode, seed, 'verified');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
