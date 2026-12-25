import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.MAP_TEST_URL || 'http://127.0.0.1:5173';
const out = process.argv[2] || 'artifacts/map-library';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
const start = async (options) => {
  const context = await browser.newContext({ viewport: { width: 1360, height: 820 }, ...options });
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(30000);
  await p.goto(base + '/designer/?tab=map');
  await p.locator('.me-rail').waitFor();
  if (await p.locator('.privacy-dialog[open]').count())
    await p.locator('.privacy-dialog').getByText('Decline', { exact: true }).click();
  return p;
};
const shot = (p, name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 90 });
const named = (p, name) => p.getByRole('button', { name, exact: true }).first();
const click = (p, name) => named(p, name).click();
const download = async (p, name) => {
  const got = p.waitForEvent('download');
  await click(p, name);
  const file = await got;
  return readFile(await file.path(), 'utf8');
};
async function exportMap(p) {
  await click(p, 'Export');
  const raw = await download(p, 'Download JSON');
  await click(p, 'Close');
  return JSON.parse(raw);
}
async function nameItem(p, name, action) {
  const field = p.locator('.ml-form input[name=name]');
  await field.fill(name);
  await click(p.locator('.ml-form'), action);
}
async function drag(p, a, b) {
  await p.mouse.move(...a);
  await p.mouse.down();
  await p.mouse.move(...b, { steps: 8 });
  await p.mouse.up();
}
async function neighborhood(p) {
  await click(p, 'Library');
  await click(p, 'Neighborhoods');
}
async function blankMap(p) {
  await click(p, 'File');
  await click(p, 'New map');
  await click(p, 'Blank map');
  if (await named(p, 'Discard and open').isVisible()) await click(p, 'Discard and open');
}
try {
  const p = await start();
  // Simulate the pre-library version's string-only recovery slot before creating any named saves.
  const legacy = await exportMap(p);
  await p.evaluate(async (raw) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('permit-denied-designer');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('work', 'readwrite');
      tx.objectStore('work').put(raw, 'draft');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, JSON.stringify(legacy));
  await p.reload();
  await click(p, 'Resume draft');
  assert.ok(JSON.stringify(await exportMap(p)) === JSON.stringify(legacy), 'Legacy autosave changed');
  await p.keyboard.press('Control+s');
  await nameItem(p, 'Foundry District', 'Save map');
  await p.locator('.ml-dialog').waitFor({ state: 'hidden' });
  await p.keyboard.press('Control+Shift+s');
  await nameItem(p, 'foundry district', 'Save copy');
  await p.getByText('That name is taken.', { exact: false }).waitFor();
  await nameItem(p, 'North Bank', 'Save copy');
  await p.locator('.ml-dialog').waitFor({ state: 'hidden' });
  await click(p, 'Library');
  await click(p, 'Favorite Foundry District');
  await click(p, '★ Favorites');
  assert.equal(await p.locator('.ml-card').count(), 1);
  await click(p, '★ Favorites');
  await p.getByLabel('Search maps').fill('north');
  await click(p, 'Manage North Bank');
  await click(p, 'Rename');
  await nameItem(p, 'Harbor Heights', 'Rename');
  await named(p, 'Open Harbor Heights').waitFor();
  await click(p, 'Manage Harbor Heights');
  await click(p, 'Duplicate');
  await nameItem(p, 'West Village', 'Save copy');
  await named(p, 'Open West Village').waitFor();
  assert.ok(
    await p
      .locator('.ml-photo')
      .first()
      .evaluate((i) => i.naturalWidth >= 500),
  );
  await shot(p, 'Library');
  await click(p, 'Manage West Village');
  const west = await download(p, 'Export JSON');
  assert.equal(JSON.parse(west).name, 'West Village');
  await click(p, 'Delete');
  await click(p, 'Delete permanently');
  await named(p, 'Open Harbor Heights').waitFor();
  assert.equal(await named(p, 'Open West Village').count(), 0);
  await p
    .locator('.ml-controls input[type=file]')
    .setInputFiles({ name: 'west.json', mimeType: 'application/json', buffer: Buffer.from(west) });
  await named(p, 'Open West Village').waitFor();
  await click(p, 'Open Foundry District');
  await p.locator('.ml-dialog').waitFor({ state: 'hidden' });
  assert.equal((await exportMap(p)).name, 'Foundry District');
  console.log('Named copies, duplicate checks, management, search, favorites and import passed.');
  await click(p, 'Terrain');
  await p.getByLabel('Surface', { exact: true }).selectOption('sand');
  await p.mouse.click(730, 210);
  await click(p, 'Save');
  await p.locator('.me-notice', { hasText: 'Updated Foundry District' }).waitFor();
  const saved = await exportMap(p);
  await click(p, 'Terrain');
  await p.getByLabel('Surface', { exact: true }).selectOption('water');
  await p.mouse.click(730, 210);
  await p.locator('.me-save', { hasText: 'Draft saved' }).waitFor();
  await p.reload();
  await click(p, 'Resume draft');
  const draft = await exportMap(p);
  assert.ok(JSON.stringify(draft) !== JSON.stringify(saved));
  await click(p, 'Library');
  await click(p, 'Open Foundry District');
  await click(p, 'Discard and open');
  await p.locator('.me-save', { hasText: 'Saved to library' }).waitFor();
  assert.ok(JSON.stringify(await exportMap(p)) === JSON.stringify(saved), 'The recovery draft overwrote a named save');
  console.log('Saved snapshots stay independent of recovered edits.');
  const sibling = await p.context().newPage();
  sibling.on('pageerror', (e) => errors.push(e.message));
  await sibling.goto(base + '/designer/?tab=map');
  await named(sibling, 'Library').waitFor();
  if (await named(sibling, 'Download draft').isVisible()) await click(sibling, 'Resume draft');
  await click(sibling, 'Library');
  await click(sibling, 'Open Foundry District');
  if (await named(sibling, 'Discard and open').isVisible()) await click(sibling, 'Discard and open');
  await sibling.locator('.ml-dialog').waitFor({ state: 'hidden' });
  await p.bringToFront();
  await click(p, 'Save');
  await p.locator('.me-notice', { hasText: 'Updated Foundry District' }).waitFor();
  await sibling.bringToFront();
  await click(sibling, 'Save');
  await sibling.locator('.me-notice', { hasText: 'another tab' }).waitFor();
  await sibling.close();
  console.log('Concurrent edits cannot replace a newer save.');
  await neighborhood(p);
  await named(p, 'Place Creek Crossing').waitFor();
  await shot(p, 'Neighborhoods');
  await click(p, '+ Capture neighborhood');
  await drag(p, [733, 290], [733, 416]);
  await p.locator('.ml-form input[type=checkbox]').check();
  await p.getByLabel('Neighborhood name').fill('Foundry Lane');
  await shot(p, 'Capture');
  await click(p, 'Save neighborhood');
  await click(p, 'Manage Foundry Lane');
  const raw = await download(p, 'Export JSON');
  const b = JSON.parse(raw);
  assert.equal(b.kind, 'neighborhood');
  assert.ok(b.objects.mill);
  await writeFile(out + '/foundry-lane.neighborhood.json', raw);
  assert.ok(Object.values(b.pins).some((pin) => pin.target === 'mill'));
  assert.ok(!Object.values(b.pins).some((pin) => pin.kind === 'spawn'));
  await click(p, 'Delete');
  await click(p, 'Delete permanently');
  await named(p, 'Place Creek Crossing').waitFor();
  await p
    .locator('.ml-controls input[type=file]')
    .setInputFiles({ name: 'district.neighborhood.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
  await click(p, 'Place Foundry Lane');
  await p.locator('.me-pill button[title="Rotate block (R)"]').waitFor();
  await p.mouse.click(733, 350);
  console.log('Blocked placement', await p.locator('.me-notice').textContent());
  await p.locator('.me-notice', { hasText: 'open land' }).waitFor();
  await p.keyboard.press('Escape');
  await blankMap(p);
  const before = await exportMap(p);
  await neighborhood(p);
  await click(p, 'Place Foundry Lane');
  await p.locator('.me-pill button[title="Rotate block (R)"]').waitFor();
  await p.mouse.move(680, 315);
  await p.keyboard.press('r');
  await p.locator('.me-notice').waitFor({ state: 'hidden' });
  await shot(p, 'Place');
  await p.mouse.click(680, 315);
  const after = await exportMap(p);
  assert.ok(Object.keys(after.objects).length > 0);
  const pin = Object.values(after.pins).find((p) => p.kind === 'demolish');
  assert.equal(after.objects[pin.target].turn, 1);
  assert.equal(after.objects[pin.target].assetId, b.objects.mill.assetId);
  assert.equal(after.pins.start.x, before.pins.start.x);
  await p.keyboard.press('Control+z');
  assert.ok(JSON.stringify(await exportMap(p)) === JSON.stringify(before), 'Undo left a partial neighborhood');
  await p.keyboard.press('Control+y');
  assert.ok(JSON.stringify(await exportMap(p)) === JSON.stringify(after), 'Redo changed IDs');
  await p.reload();
  await click(p, 'Resume draft');
  await neighborhood(p);
  await named(p, 'Place Foundry Lane').waitFor();
  await p.close();
  console.log('Block capture, objective relinking, blocked stamps, import, rotation, undo and redo passed.');
  const t = await start({ hasTouch: true, viewport: { width: 390, height: 844 } });
  await blankMap(t);
  await named(t, 'Library').tap();
  await named(t, 'Neighborhoods').tap();
  await named(t, 'Place Creek Crossing').waitFor();
  assert.ok(await t.locator('.ml-dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
  await shot(t, 'MobileLibrary');
  await named(t, 'Place Creek Crossing').tap();
  await t.locator('.me-pill button[title="Rotate block (R)"]').waitFor();
  await t.touchscreen.tap(190, 385);
  await t.locator('.me-pill button[title="Rotate block (R)"]').tap();
  await named(t, 'Place').tap();
  const touch = await exportMap(t);
  assert.ok(Object.values(touch.tiles).some((t) => t.road && t.cover === 'water'));
  await named(t, 'Save').tap();
  await nameItem(t, 'Bridgeport', 'Save map');
  await t.locator('.ml-dialog').waitFor({ state: 'hidden' });
  await named(t, 'Library').tap();
  await named(t, 'Open Bridgeport').waitFor();
  await t.close();
  assert.deepEqual(errors, []);
  console.log('Phone placement and saving passed.');
} finally {
  if (errors.length) console.error(errors);
  for (const c of browser.contexts())
    for (const p of c.pages())
      console.log(
        (
          await p
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-540),
      );
  await browser.close();
}
