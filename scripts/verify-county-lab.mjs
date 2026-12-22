// Run against npm run dev. All saves below live in a disposable browser context.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const url = process.env.LAB_URL ?? 'http://localhost:5173';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(90000);
  await privacyTestSetup(page);
  await page.routeWebSocket('**/*', () => {});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url + '/privacy/');
  const saved = await page.evaluate(() => {
    localStorage.setItem('permit_denied_profile_v1', '{"version":1,"walletBalance":4321}');
    localStorage.setItem('permit-denied.records.v1', '{"version":2}');
    return JSON.stringify(localStorage);
  });
  const open = async search => {
    await page.goto(url + '/?lab=1&mode=challenge&season=summer&weather=clear&' + search);
    await page.waitForFunction(() => !!window.countyLab);
    await page.evaluate(() => document.querySelector('.airlift.arrival button')?.click());
    await page.locator('.airlift.arrival').waitFor({ state: 'hidden' });
  };
  await open('destination=gn-4243951&profile=max&contract=chain');
  assert.equal(await page.locator('#work-order').count(), 0);
  assert.equal(await page.evaluate(() => window.countyLab.sample().job), 'standard');
  assert.equal(await page.evaluate(() => window.countyLab.sample().exhibit), undefined);
  await open('destination=gn-4243951&profile=max');
  await page.waitForFunction(() => window.countyLab.sample().exhibit === 'cow');
  const drive = page.locator('.touch-stick');
  await drive.waitFor({ state: 'visible' });
  const box = await drive.boundingBox();
  const session = await page.context().newCDPSession(page);
  const contact = { x: box.x + box.width / 2, y: box.y + 12 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [contact] });
  await page.waitForFunction(() => window.countyLab.sample().speed > .1);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.tap('#mobile-pause');
  await page.waitForFunction(() => window.countyLab.sample().mode === 'pause');
  await open('destination=gn-4235980&contract=overtime&profile=mid');
  await page.waitForFunction(() => window.countyLab.sample().mode === 'play');
  await page.evaluate(() => {
    for (let n = 0; n < 4; n++) window.countyLab.step(1200);
  });
  await page.waitForSelector('.county-receipt');
  assert.equal(await page.evaluate(() => window.countyLab.sample().death), 'COUNTY CLOCK');
  await page.tap('[data-act=retry]');
  await page.waitForFunction(() => window.countyLab.sample().mode === 'play');
  assert.equal(await page.evaluate(() => window.countyLab.sample().job), 'overtime');
  await page.goto(url + '/privacy/');
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), saved);
  assert.deepEqual(errors, []);
  console.log('Touch drive, pause, unsupported order, refit, failure, retry, profile and future-save isolation passed.');
} finally {
  await browser.close();
}
