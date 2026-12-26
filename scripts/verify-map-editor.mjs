import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.MAP_TEST_URL || 'http://127.0.0.1:5173';
const out = process.argv[2] || 'artifacts/map-editor';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function start(options = {}) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 820 }, ...options });
  page.on('pageerror', (error) => errors.push(error.stack));
  page.setDefaultTimeout(20000);
  await page.goto(base + '/designer/?tab=map');
  await page.locator('.map-editor .me-rail').waitFor();
  if (await page.locator('.privacy-dialog[open]').count())
    await page.locator('.privacy-dialog').getByText('Decline', { exact: true }).click();
  return page;
}
const named = (p, name) => p.getByRole('button', { name, exact: true }).first();
const click = (p, name) => named(p, name).click();
const shot = (p, name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 91 });
async function exported(p) {
  await click(p, 'Export');
  const download = p.waitForEvent('download');
  await click(p, 'Download JSON');
  const raw = await readFile(await (await download).path(), 'utf8');
  await click(p, 'Close');
  return raw;
}
async function drag(page, x, y, ex, ey) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(ex, ey, { steps: 8 });
  await page.mouse.up();
}
try {
  const p = await start();
  assert.equal(await p.locator('input[type="range"],input[type="number"]').count(), 0);
  await shot(p, 'Editor');
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [740, 360],
    [844, 390],
    [820, 1180],
    [1024, 768],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    const clipped = await p.evaluate(() =>
      Array.from(document.querySelectorAll('.me-top button,.me-foot button,.me-view button,.me-rail button'))
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return (
            !!r.width &&
            (r.x < 0 ||
              r.right > innerWidth + 1 ||
              r.bottom > innerHeight + 1 ||
              !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          );
        })
        .map((b) => b.title || b.innerText),
    );
    assert.deepEqual(clipped, [], width + 'px has unreachable toolbar controls');
    assert.ok(await p.locator('.me-save').isVisible(), 'Save status hidden at ' + width);
    if (width === 320) await shot(p, 'SmallPhone');
  }
  await p.setViewportSize({ width: 1360, height: 820 });
  await p.locator('.me-town').focus();
  await p.keyboard.press('Space');
  await p.getByLabel('Town name').waitFor();
  await p.keyboard.press('Escape');
  await click(p, 'Assets');
  await p.getByRole('searchbox').fill('ranch');
  await p.keyboard.press('Escape');
  assert.ok(!(await p.locator('.me-drawer').isVisible()));
  console.log('Verified keyboard activation, Escape in search, save status and touch targets across eight layouts.');
  await click(p, 'File');
  const link = p.locator('a.me-link[href$="?map=mill-creek"]');
  assert.equal(await link.getAttribute('href'), new URL('/?map=mill-creek', base).href);
  const copy = p.locator('.me-actions').filter({ has: link }).getByRole('button', { name: 'Copy link' });
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await copy.click();
  await p.getByText('Game link copied.', { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), new URL('/?map=mill-creek', base).href);
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }));
  await copy.click();
  assert.equal(await p.getByLabel('Game link for mill-creek').inputValue(), new URL('/?map=mill-creek', base).href);
  await click(p, 'Close');
  const pristine = await exported(p);
  assert.equal(JSON.parse(pristine).name, 'Mill Creek');
  await p.mouse.click(723, 350);
  await p.locator('.me-body input[type=range]').first().waitFor();
  assert.match(await p.locator('.me-drawer').innerText(), /STEEL WORKSHOP/);
  await p.keyboard.press('r');
  await shot(p, 'Inspect');
  await p.keyboard.press('Control+z');
  const beforePlay = await p.locator('.me-drawer').innerText();
  await p.locator('.me-play').click();
  await p.locator('.map-game strong').waitFor();
  await p.keyboard.down('w');
  await p.keyboard.down('Space');
  await p.keyboard.press('Shift');
  await p.waitForFunction(() => document.querySelector('.map-game strong')?.textContent.includes('Turbo BURN'));
  await p.keyboard.up('w');
  await p.keyboard.up('Space');
  await shot(p, 'Play');
  await p.keyboard.press('Escape');
  await p.locator('.map-game').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.me-drawer').innerText(), beforePlay);
  assert.equal(await exported(p), pristine, 'Playtest changed the authored map');
  await p.keyboard.press('Control+y');
  assert.equal(JSON.parse(await exported(p)).objects.mill.turn, 1);
  await p.keyboard.press('Control+z');
  await click(p, 'Assets');
  await p.locator('.me-card canvas').first().waitFor();
  await p.waitForTimeout(1400);
  await shot(p, 'Catalog');
  await p.getByRole('searchbox').fill('ranch');
  await p.locator('button[title="building:ranch"]').click();
  await p.mouse.move(600, 422);
  await shot(p, 'Blocked');
  await p.mouse.click(600, 422);
  assert.match(await p.locator('.me-notice').textContent(), /Overlaps/);
  await click(p, 'File');
  await click(p, 'New map');
  await click(p, 'Blank map');
  const empty = await exported(p);
  await click(p, 'Assets');
  await p.getByRole('searchbox').fill('ranch');
  await p
    .locator('button[title="building:ranch"]')
    .dragTo(p.getByLabel('Town map'), { targetPosition: { x: 645, y: 335 } });
  assert.equal(Object.values(JSON.parse(await exported(p)).objects)[0]?.assetId, 'building:ranch');
  await p.keyboard.press('Control+z');
  assert.equal(await exported(p), empty);
  await click(p, 'Terrain');
  await p.getByLabel('Surface', { exact: true }).selectOption('water');
  await drag(p, 500, 394, 805, 497);
  const painted = await exported(p);
  assert.ok(Object.keys(JSON.parse(painted).tiles).length > 15);
  await p.keyboard.press('Control+z');
  assert.equal(await exported(p), empty);
  await p.keyboard.press('Control+y');
  assert.equal(await exported(p), painted);
  await click(p, 'Routes');
  await drag(p, 654, 298, 420, 482);
  assert.ok(Object.values(JSON.parse(await exported(p)).tiles).some((t) => t.road));
  await click(p, 'Assets');
  await p.getByRole('searchbox').fill('ranch');
  await p.locator('button[title="building:ranch"]').click();
  await p.mouse.move(811, 357);
  await shot(p, 'Stamp');
  await p.mouse.click(811, 357);
  await p.locator('.me-body input[type=range]').first().waitFor();
  const slider = p.locator('.me-body input[type=range]').first();
  const rect = await slider.boundingBox();
  await drag(
    p,
    rect.x + rect.width * 0.34,
    rect.y + rect.height / 2,
    rect.x + rect.width * 0.84,
    rect.y + rect.height / 2,
  );
  const changed = await exported(p);
  assert.ok(Object.values(JSON.parse(changed).objects)[0].salvage > 2);
  await p.keyboard.press('Control+z');
  assert.equal(Object.values(JSON.parse(await exported(p)).objects)[0].salvage, undefined);
  await p.keyboard.press('Control+y');
  await p.locator('.me-save', { hasText: 'Draft saved' }).waitFor();
  await p.reload();
  await click(p, 'Resume draft');
  assert.equal(await exported(p), changed, 'Draft lost on reload');
  await click(p, 'Asset Editor');
  await click(p, 'Remix');
  await p.locator('#draft-title').click();
  await p.locator('summary', { hasText: 'Save a copy' }).click();
  await p.locator('#clone-id').fill('map-example');
  await p.locator('#clone-draft').click();
  await p.locator('#draft-title', { hasText: 'copy' }).waitFor();
  await click(p, 'File');
  await p.locator('#save-to-map').click();
  await click(p, 'Assets');
  await p.getByLabel('Category', { exact: true }).selectOption('Custom');
  assert.ok(await p.locator('button[title="building:map-example"]').count());
  await p.locator('button[title="building:map-example"]').click();
  await p.mouse.click(625, 270);
  const embedded = await exported(p);
  assert.ok(JSON.parse(embedded).assets?.['building:map-example']);
  await click(p, 'File');
  await click(p, 'New map');
  await click(p, 'Generate town');
  await named(p, 'Save and open').waitFor();
  await shot(p, 'ProtectDraft');
  await click(p, 'Cancel');
  assert.equal(await exported(p), embedded, 'Canceling new map lost the working design');
  await click(p, 'File');
  await click(p, 'Edit');
  await click(p, 'Cancel');
  await click(p, 'Close');
  assert.equal(await exported(p), embedded, 'A bundled example replaced unsaved edits');
  await click(p, 'File');
  await p
    .locator('.me-body input[type=file]')
    .setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(pristine) });
  await click(p, 'Cancel');
  await click(p, 'Close');
  assert.equal(await exported(p), embedded, 'Canceled JSON import changed the draft');
  await click(p, 'File');
  await click(p, 'New map');
  await click(p, 'Generate town');
  await click(p, 'Save and open');
  await p.getByLabel('Map name').fill('Safety copy');
  await click(p.locator('.ml-dialog'), 'Save map');
  await p.locator('.ml-dialog').waitFor({ state: 'hidden' });
  await click(p, 'Library');
  await named(p, 'Open Safety copy').waitFor();
  await click(p, 'Close library');
  console.log('Verified cancel on new map, bundled edit and JSON open, plus save-and-open preservation.');
  await shot(p, 'Generated');
  const seed = JSON.parse(await exported(p));
  assert.ok(Number.isInteger(seed.baseSeed) && !Object.keys(seed.objects).length);
  await p.close();
  const t = await start({ hasTouch: true, viewport: { width: 820, height: 720 } });
  const before = await exported(t);
  await named(t, 'Terrain').tap();
  await t.getByLabel('Surface', { exact: true }).selectOption('dirt');
  const client = await t.context().newCDPSession(t);
  const fingers = (type, ps) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: ps.map(([x, y], id) => ({ x, y, id })) });
  await fingers('touchStart', [[340, 300]]);
  await fingers('touchStart', [
    [340, 300],
    [480, 320],
  ]);
  await fingers('touchMove', [
    [295, 310],
    [515, 320],
  ]);
  await fingers('touchEnd', []);
  assert.equal(await exported(t), before, 'Pinch left paint');
  await named(t, 'Terrain').tap();
  await t.touchscreen.tap(370, 330);
  assert.notEqual(await exported(t), before, 'Tap did not paint');
  await named(t, 'Undo').tap();
  assert.equal(await exported(t), before);
  await named(t, 'Frame').tap();
  await shot(t, 'Tablet');
  await t.setViewportSize({ width: 390, height: 844 });
  await named(t, 'Frame').tap();
  await shot(t, 'Phone');
  await t.locator('.me-play').tap();
  await t.locator('.run-controls button').first().waitFor();
  await named(t, '■ Stop').tap();
  await t.close();
  const game = await browser.newPage();
  game.on('pageerror', (err) => errors.push(err.stack));
  await game.goto(base + '/?map=mill-creek');
  await game.locator('.map-game strong', { hasText: 'targets' }).waitFor();
  assert.equal(await game.locator('.map-editor').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Verified editing, history, isolated play, recovery, custom assets, generation, touch and game link.');
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
