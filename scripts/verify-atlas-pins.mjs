/**
 * Start a local game server, then run DEBUG_TEST_URL=http://127.0.0.1:5173 node scripts/verify-atlas-pins.mjs.
 * --before exercises the original noninteractive SVG dots for comparison, permitting known failures.
 * --touch uses an emulated phone. --launch dispatches the coastal regression cases.
 * --launch-all starts the whole selection in Sandbox. REGIONS=US-NY,US-HI limits both passes.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { privacyTestSetup } from './privacy-test-setup.mjs';
import { PLACES } from '../src/world/places.ts';
import { hashSeed } from '../src/game/rng.ts';

const before = process.argv.includes('--before');
const touch = process.argv.includes('--touch');
const all = process.argv.includes('--launch-all');
const launch = all || process.argv.includes('--launch');
const subset = process.env.REGIONS?.split(',');
const places = PLACES.filter(row => (!before || row[11]) && (!subset || subset.includes(row[2])));
assert(places.length, 'No matching places');
assert(!(before && launch), 'Launch checks require the new interactive markers');
const base = process.env.DEBUG_TEST_URL || 'http://127.0.0.1:5173';
const out = process.env.OUT || 'artifacts/pins';
const label = (before ? 'before' : 'after') + (touch ? '-touch' : '');
const coastal = new Set([5922111, 6943610, 6324729, 5967230, 5920288, 6325494, 5554072, 5847768, 4347242, 5128581]);
const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const browser = await chromium.launch();
const results = [], errors = [];
await mkdir(out, { recursive: true });

async function openAtlas(inspect = false) {
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(e.message));
  await privacyTestSetup(page);
  await page.routeWebSocket('**/*', () => {});
  await page.goto(inspect ? base + '/?debug=0' : base);
  await page.locator('[data-menu-action=open-map]').click();
  await page.waitForSelector('[data-region-id="US-CA"]');
  return page;
}

async function sheet(page, region) {
  const shape = page.locator('[data-region-id="' + region + '"]');
  await shape.press('Enter');
  if (!await page.locator('.atlas-sheet').count()) await shape.press('Enter');
  await page.waitForSelector('[data-region-sheet="' + region + '"] .county-map');
  // Reduced motion skips the fold. Wait for the resize observer to settle as the sheet mounts.
  await page.waitForFunction(() => !document.querySelector('.atlas-flap'));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function select(page, row) {
  const [number, name, region, index] = row;
  const primary = row[11];
  const id = 'gn-' + number;
  const marker = before ? page.locator('.atlas-sheet .stop-pin').nth(index - 1) :
    page.locator('.atlas-sheet button[data-stop-id="' + id + '"]');
  const info = await marker.evaluate(el => {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, width: box.width, height: box.height,
      hit: hit?.closest('[data-stop-id]')?.dataset.stopId ?? hit?.getAttribute('class') ?? hit?.tagName ?? 'none',
      caption: el.querySelector('.stop-text')?.textContent,
      previous: document.querySelector('.atlas-sheet [aria-pressed=true][data-county-index]')?.dataset.countyIndex };
  });
  if (touch) await page.touchscreen.tap(info.x, info.y);
  else await page.mouse.click(info.x, info.y);
  const actual = await page.evaluate(() => ({
    index: Number(document.querySelector('.atlas-sheet [data-county-index][aria-pressed=true]')?.dataset.countyIndex),
    pin: document.querySelector('.atlas-sheet button[data-stop-id][aria-pressed=true]')?.dataset.stopId,
    title: document.querySelector('#county-card-title')?.textContent,
    card: document.querySelector('.county-card')?.dataset.place,
  }));
  const pass = info.width > 0 && info.height > 0 && !!actual.title &&
    (before ? actual.index === index && info.previous !== String(index) : actual.pin === id && info.hit === id && actual.title === info.caption && actual.card === id);
  return { id, name, region, index, primary, coastal: coastal.has(number), ...info, actual, pass };
}

try {
  const page = await openAtlas();
  for (const [region, rows] of Map.groupBy(places, row => row[2])) {
    await sheet(page, region);
    // Reproduce Star Lake -> NYC, not an already selected NYC giving a false positive.
    if (region === 'US-NY') {
      const rank = row => row[0] === 5128581 ? 1 : row[3] === 1 && row[11] ? 0 : 2;
      rows.sort((a, b) => rank(a) - rank(b));
    }
    // Separate the neighboring Honolulu markers, so a miss cannot preselect the next target.
    if (region === 'US-HI') rows.unshift(...rows.splice(6, 1));
    for (const row of rows) {
      const result = await select(page, row);
      results.push(result);
      if (!result.pass) console.log('Miss', region, row[1], result.hit, result.actual.title);
      if (result.coastal) await page.screenshot({ path: out + '/pin-' + region + '-' + label + '.jpg', quality: 87 });
    }
    await page.locator('.atlas-sheet [data-nav=back]').click();
    assert.equal(await page.locator('.atlas-sheet').count(), 0);
  }
  await page.close();
  const coasts = results.filter(r => r.coastal);
  console.log(label, 'Selected', results.filter(r => r.pass).length, '/', results.length,
    'Coastal', coasts.filter(r => r.pass).length, '/', coasts.length);
  assert.equal(results.length, places.length);
  if (!subset) assert.equal(coasts.length, coastal.size);
  if (launch) {
    for (const row of places.filter(r => all || coastal.has(r[0]))) {
      const page = await openAtlas(true);
      await sheet(page, row[2]);
      await page.locator('.atlas-sheet [data-pick=mode][data-value=sandbox]').click();
      const picked = await select(page, row);
      assert(picked.pass, picked.name);
      await page.locator('.atlas-sheet .atlas-go').click();
      await page.waitForFunction(() => new URLSearchParams(location.search).has('county'));
      const params = new URL(page.url()).searchParams;
      assert.equal(params.get('region'), row[2]);
      assert.equal(params.get('county'), String(row[3]));
      if (!picked.primary || params.has('destination')) assert.equal(params.get('destination'), picked.id);
      const expected = hashSeed(picked.primary ? row[2] + '#' + row[3] : picked.id);
      assert.equal(params.get('seed'), String(expected));
      await page.waitForFunction(seed => window.__pd?.ready() && window.__pd.inspect().seed === seed, expected, { timeout: 60000 });
      assert.equal(await page.evaluate(() => window.__pd.inspect().destinationId), picked.id);
      results.find(result => result.id === picked.id).launchedSeed = expected;
      console.log('Launched', row[1], expected);
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
  if (!before) assert.equal(results.filter(r => !r.pass).length, 0, 'Destination miss');
} finally {
  const suffix = subset ? '-' + subset.join('-') : '';
  await writeFile(out + '/pins-' + label + suffix + '.json', JSON.stringify({ viewport, results, errors }, null, 2));
  await browser.close();
}
