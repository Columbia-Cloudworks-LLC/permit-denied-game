// ATLAS_URL=http://localhost:4173 OUT=artifacts/atlas-home node scripts/verify-atlas-home.mjs
// Use the game menu and projected points on the printed atlas. Every visit runs in a
// private context. No clicks are dispatched directly at an SVG node.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const origin = process.env.ATLAS_URL || 'http://localhost:4173';
const out = process.env.OUT || 'artifacts/atlas-home';
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
async function open({ mobile = false, fallback = false, film = false } = {}) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const page = await browser.newPage({
    viewport, hasTouch: mobile, isMobile: mobile, reducedMotion: film ? 'no-preference' : 'reduce',
    recordVideo: film ? { dir: out, size: viewport } : undefined,
  });
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await page.routeWebSocket('**/*', () => {});
  await privacyTestSetup(page);
  if (fallback) await page.route('**/atlas/north-america-atlas.json', route => route.abort());
  await page.goto(origin);
  await page.click('[data-menu-action=open-map]');
  await page.locator('[data-atlas-home]').waitFor();
  await page.waitForFunction(() => !document.querySelector('.atlas-flap'));
  assert.equal(await page.locator('.atlas-macro.schematic').count(), Number(fallback));
  assert.equal(await page.locator('[data-region-id]').count(), 63);
  assert.equal(await page.locator('.atlas-back [data-menu-action=home-yard]').count(), 0);
  return page;
}

async function point(page, x, y, expected = 'home') {
  const p = await page.locator('.overworld-map').evaluate((svg, [x, y]) => {
    const pt = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
    const el = document.elementFromPoint(pt.x, pt.y);
    return { x: pt.x, y: pt.y, hit: el?.hasAttribute('data-atlas-home') ? 'home' : el?.getAttribute('data-region-id') ?? 'other' };
  }, [x, y]);
  assert.equal(p.hit, expected, 'Geographic hit at ' + x + ', ' + y + ' resolved to ' + p.hit);
  return [p.x, p.y];
}

async function arrive(page) {
  await page.locator('.career-strip:not([hidden]) .career-hint:not([hidden])').waitFor({ state: 'attached' });
  await page.locator('.operator-menu').waitFor({ state: 'hidden' });
  await page.waitForTimeout(750);
  assert.deepEqual(errors, []);
}

try {
  const page = await open({ film: true });
  // Texas, Baja California, Mexico City, Yucatán, both gulfs, Lake Chapala, Belize, Guatemala and Cuba.
  const texas = await point(page, 608, 797, 'US-TX');
  await point(page, 381, 779);
  await point(page, 592, 948);
  await point(page, 735, 916);
  for (const p of [[415, 817], [665, 882], [532, 936], [761, 960], [732, 1001], [839, 867]]) await point(page, ...p, 'other');
  await page.mouse.move(...texas);
  await page.waitForTimeout(480);
  const mainland = await point(page, 502, 843);
  await page.mouse.move(...mainland, { steps: 18 });
  await page.waitForSelector('.home-ink .atlas-pencil');
  await page.waitForTimeout(600);
  await page.screenshot({ path: out + '/atlas.jpg', quality: 94 });
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(550);
  await page.mouse.move(...await point(page, 557, 895), { steps: 18 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + '/atlas-detail.jpg', quality: 94 });
  await page.mouse.click(...await point(page, 557, 895));
  await arrive(page);
  await page.waitForTimeout(1800);
  await page.close();
  const video = page.video();
  await video.saveAs(out + '/atlas.webm');
  await video.delete();
  console.log('Mainland mouse entry, geographic neighbors, zoom and recording passed.');

  const phone = await open({ mobile: true });
  const baja = await point(phone, 381, 779);
  const cdp = await phone.context().newCDPSession(phone);
  const touch = (type, ...xs) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: xs.map((x, id) => ({ x, y: baja[1], id })),
  });
  await touch('touchStart', baja[0], baja[0] + 40);
  await touch('touchMove', baja[0] - 10, baja[0] + 65);
  await touch('touchEnd');
  await phone.waitForTimeout(300);
  assert.equal(await phone.locator('.atlas-macro').isVisible(), true);
  await phone.tap('[data-zoom=reset]');
  await phone.touchscreen.tap(...await point(phone, 381, 779));
  await arrive(phone);
  await phone.close();
  console.log('Mobile pinch suppression and Baja California touch entry passed.');

  const offline = await open({ fallback: true });
  await offline.locator('[data-atlas-home]').press('Enter');
  await arrive(offline);
  await offline.close();
  console.log('Offline schematic keyboard entry passed.');

  const search = await open();
  await search.click('.find-stop');
  const field = search.locator('.place-finder input');
  for (const query of ['Home', 'Home Yard', 'México', 'Mexico', 'Villa Porvenir']) {
    await field.fill(query);
    assert.match(await search.locator('.places button').first().innerText(), /Villa Porvenir/);
  }
  await field.press('Enter');
  await arrive(search);
  await search.close();
  console.log('Search aliases and Enter passed.');
} finally {
  await browser.close();
}
