import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base = process.env.MAP_TEST_URL || 'http://127.0.0.1:5173';
const out = process.argv[2] || 'artifacts/map-history';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1360, height: 820 }, hasTouch: true });
context.setDefaultTimeout(30000);
const errors = [];
const start = async (ctx = context) => {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/designer/?tab=map');
  await p.locator('.me-rail').waitFor();
  if (await p.locator('.privacy-dialog[open]').count())
    await p.locator('.privacy-dialog').getByText('Decline', { exact: true }).click();
  return p;
};
const named = (p, name) => p.getByRole('button', { name, exact: true }).first();
const click = (p, name) => named(p, name).click();
const shot = (p, name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 93, animations: 'disabled' });
const modal = (p) => p.locator('.ml-dialog');
const closed = (p) => modal(p).waitFor({ state: 'hidden' });
async function download(p, action) {
  const next = p.waitForEvent('download');
  await click(p, action);
  return readFile(await (await next).path(), 'utf8');
}
async function canvas(p) {
  await click(p, 'Export');
  const raw = await download(p, 'Download JSON');
  await click(p, 'Close');
  return raw;
}
async function timeline(p, name = 'Foundry County') {
  await click(p, 'Library');
  await click(p, 'Version history for ' + name);
  await p.locator('.vh-strip button').first().waitFor();
}
async function paint(p, type, x, y, dx, dy) {
  await click(p, 'Terrain');
  await p.getByLabel('Surface', { exact: true }).selectOption(type);
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(dx, dy, { steps: 9 });
  await p.mouse.up();
}
async function label(p, text) {
  await click(p, 'Add label');
  await p.getByLabel('Milestone label').fill(text);
  await click(p, 'Save label');
  await p.getByText('Milestone saved', { exact: true }).waitFor();
}
async function verifySame(p, raw, reason) {
  assert.ok((await canvas(p)) === raw, reason);
}
async function verifyAreas() {
  const isolated = await browser.newContext({ viewport: { width: 1360, height: 820 }, hasTouch: true });
  const p = await start(isolated);
  const history = () => timeline(p, 'West Fork');
  const field = (name) => p.locator('.ra-fields').getByLabel(name, { exact: true });
  const enter = async (name, n) => {
    await field(name).fill(String(n));
    await field(name).press('Tab');
  };
  const shape = async () =>
    Promise.all(['Column', 'Row', 'Width', 'Height'].map(async (name) => Number(await field(name).inputValue())));
  const overlays = p.locator('.vh-stage canvas.vh-ink');
  const pixels = async () =>
    overlays.evaluateAll((nodes) =>
      nodes.map((canvas) => {
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let count = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]) count++;
        return count;
      }),
    );
  try {
    await click(p, 'Save');
    await p.getByLabel('Map name').fill('West Fork');
    await click(modal(p), 'Save map');
    await closed(p);
    const first = JSON.parse(await canvas(p));
    await click(p, 'Erase');
    await p.mouse.click(735, 349);
    await paint(p, 'water', 450, 426, 805, 254);
    await p.locator('.me-town').click();
    const cash = p.getByLabel('Cash target', { exact: true });
    await cash.fill('2800');
    await cash.press('Tab');
    await click(p, 'Close');
    await p.keyboard.press('Control+s');
    await p.locator('.me-notice', { hasText: 'Updated West Fork' }).waitFor();
    const second = await canvas(p);
    assert.ok(!JSON.parse(second).objects.mill);
    await paint(p, 'sand', 803, 393, 625, 532);
    const draft = await canvas(p);
    assert.notEqual(draft.length, second.length);
    await history();
    await click(p, 'Select version 1');
    await named(p, 'Restore whole V1').waitFor();
    await overlays.first().waitFor();
    assert.equal(await overlays.count(), 2);
    await shot(p, 'Changes');
    const all = await pixels();
    await modal(p).getByLabel('Terrain', { exact: true }).uncheck();
    const footprints = await pixels();
    assert.ok(footprints[0] > 0 && footprints[0] < all[0] && footprints[1] === 0);
    await modal(p).getByLabel('Objects', { exact: true }).uncheck();
    const pins = await pixels();
    assert.ok(pins[0] > 0 && pins[0] < footprints[0]);
    await click(p, 'Show changes');
    assert.equal(await overlays.count(), 0);
    await click(p, 'Show changes');
    await modal(p).getByLabel('Terrain', { exact: true }).check();
    await modal(p).getByLabel('Objects', { exact: true }).check();
    await click(p, 'Slider');
    await p.getByLabel('Comparison divider').press('ArrowRight');
    assert.equal(await overlays.count(), 2);
    await click(p, 'Show changes');
    assert.equal(await p.getByLabel('Comparison divider').inputValue(), '51');
    await click(p, 'Show changes');
    await click(p, 'Swap versions');
    await p.locator('.vh-picked', { hasText: 'Working draft' }).waitFor();
    assert.deepEqual(await pixels(), all.slice().reverse());
    await shot(p, 'ChangeSlider');
    await click(p, 'Swap versions');
    await named(p, 'Restore whole V1').waitFor();
    await click(p, 'Side by side');
    // Viewing V2 must still merge into the working draft.
    await p.getByLabel('Compare with', { exact: true }).selectOption('2');
    await p.locator('.vh-badge', { hasText: 'V2' }).waitFor();
    await click(p, 'Restore neighborhood');
    const board = p.locator('.ra-draw');
    await board.waitFor();
    await p.locator('.ra-question', { hasText: 'Working draft' }).waitFor();
    await shot(p, 'SelectNeighborhood');
    const box = await board.boundingBox();
    await p.mouse.move(box.x + box.width * 0.51, box.y + box.height * 0.32);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.51, box.y + box.height * 0.5, { steps: 8 });
    await p.mouse.up();
    assert.ok((await shape())[2] > 1);
    await board.focus();
    const prior = await shape();
    await p.keyboard.press('Shift+ArrowRight');
    assert.equal((await shape())[2], prior[2] + 1);
    for (const [field, n] of [
      ['Column', 14],
      ['Row', 11],
      ['Width', 1],
      ['Height', 1],
    ])
      await enter(field, n);
    assert.ok(await named(p, 'Preview restore').isDisabled());
    await shot(p, 'NeighborhoodBoundary');
    await click(p, 'Fit whole change');
    assert.deepEqual(await shape(), [13, 10, 4, 3]);
    await click(p, 'Preview restore');
    await p.locator('.ra-review').waitFor();
    await shot(p, 'RestorePreview');
    await click(p, 'Show changes');
    assert.equal(await p.locator('.ra-review .vh-ink.after').isVisible(), false);
    await click(p, 'Show changes');
    await click(p, 'Edit selection');
    assert.deepEqual(await shape(), [13, 10, 4, 3]);
    await click(p, 'Cancel');
    await click(p, 'Close library');
    await verifySame(p, draft, 'Cancel touched current work');
    console.log('Verified overlays, layer filters, slider and swap, selection, fit, preview and cancel.');
    await history();
    await click(p, 'Select version 1');
    await click(p, 'Restore neighborhood');
    await p.setViewportSize({ width: 390, height: 844 });
    await board.waitFor();
    await named(p, 'Next change').tap();
    const r = await board.boundingBox();
    await p.touchscreen.tap(r.x + r.width * 0.38, r.y + r.height * 0.43);
    assert.deepEqual((await shape()).slice(2), [1, 1]);
    for (const [field, n] of [
      ['Column', 12],
      ['Row', 9],
      ['Width', 5],
      ['Height', 5],
    ])
      await enter(field, n);
    assert.ok(await modal(p).evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await shot(p, 'NeighborhoodPhone');
    await named(p, 'Preview restore').tap();
    await p.locator('.ra-review').waitFor();
    assert.ok(await modal(p).evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await named(p, 'Confirm neighborhood restore').tap();
    await closed(p);
    await p.setViewportSize({ width: 1360, height: 820 });
    const merged = await canvas(p);
    const expected = JSON.parse(draft);
    expected.objects.mill = first.objects.mill;
    expected.pins.target = first.pins.target;
    for (let x = 11; x < 16; x++)
      for (let y = 8; y < 13; y++) {
        const k = x + ',' + y;
        if (first.tiles[k]) expected.tiles[k] = first.tiles[k];
        else delete expected.tiles[k];
      }
    assert.deepEqual(JSON.parse(merged), expected, 'Neighborhood restore changed outside edits, rules or pins');
    await p.keyboard.press('Control+z');
    await verifySame(p, draft, 'Undo did not return to the full draft');
    await p.keyboard.press('Control+y');
    await verifySame(p, merged, 'Redo failed');
    await p.locator('.me-save', { hasText: 'Saved to library' }).waitFor();
    await p.reload();
    await click(p, 'Resume draft');
    await verifySame(p, merged, 'Partial restore lost on reload');
    await history();
    assert.equal(await p.locator('.vh-tile').count(), 4);
    await p.locator('.vh-tile', { hasText: 'Area from V1' }).waitFor();
    assert.ok((await download(p, 'Export JSON')) === draft, 'Pre-restore checkpoint did not match the draft');
    await click(p, 'Select version 2');
    await named(p, 'Restore whole V2').waitFor();
    assert.ok((await download(p, 'Export JSON')) === second, 'Saved design was lost');
    await shot(p, 'AreaHistory');
    console.log(
      'Verified touch select, exact neighborhood merge, pre-restore checkpoint, undo, redo, reload and history.',
    );
  } catch (err) {
    console.error((await p.locator('body').innerText()).slice(-600));
    throw err;
  } finally {
    await isolated.close();
  }
}
async function verifyHistory() {
  const p = await start();
  await click(p, 'Save');
  await p.getByLabel('Map name').fill('Foundry County');
  await click(modal(p), 'Save map');
  await closed(p);
  const first = await canvas(p);
  await click(p, 'File');
  await click(p, 'Version history');
  await p.getByText('First available version', { exact: true }).waitFor();
  const milestone = 'Original mill before the river diversion';
  await label(p, milestone);
  await click(p, 'Close library');
  await click(p, 'Close');
  await paint(p, 'water', 450, 426, 805, 254);
  await click(p, 'Erase');
  await p.mouse.click(735, 349);
  await p.locator('.me-town').click();
  const cash = p.getByLabel('Cash target', { exact: true });
  await cash.fill('2800');
  await cash.press('Tab');
  await click(p, 'Close');
  await p.keyboard.press('Control+s');
  await p.locator('.me-notice', { hasText: 'Updated Foundry County' }).waitFor();
  const second = await canvas(p);
  assert.ok(second !== first);
  await timeline(p);
  assert.equal(await p.locator('.vh-tile').count(), 2);
  await p.locator('.vh-diff', { hasText: 'Target' }).waitFor();
  await click(p, 'Swap versions');
  await label(p, 'River diversion');
  await click(p, 'Close library');
  await paint(p, 'sand', 803, 393, 625, 532);
  const draft = await canvas(p);
  assert.ok(draft !== second);
  await timeline(p);
  assert.equal(await p.locator('.vh-tile').count(), 3);
  await click(p, 'Select version 1');
  await named(p, 'Restore whole V1').waitFor();
  await p
    .locator('.vh-frame img')
    .first()
    .evaluate((i) => i.decode());
  assert.equal(await p.getByLabel('Compare with', { exact: true }).inputValue(), '0');
  await shot(p, 'History');
  await click(p, 'Slider');
  const divider = p.getByLabel('Comparison divider');
  await divider.waitFor();
  const box = await divider.boundingBox();
  await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await p.mouse.down();
  await p.mouse.move(box.x + box.width * 0.36, box.y + box.height * 0.5, { steps: 6 });
  await p.mouse.up();
  assert.ok(Number(await divider.inputValue()) < 43, 'Divider did not move');
  await shot(p, 'HistorySlider');
  await click(p, 'Side by side');
  await p.getByLabel('Compare with', { exact: true }).selectOption('2');
  await p.locator('.vh-diff', { hasText: 'Target' }).waitFor();
  assert.ok((await download(p, 'Export JSON')) === first);
  await click(p, 'Restore whole V1');
  await shot(p, 'HistoryConfirm');
  await click(p, 'Cancel');
  await click(p, 'Close library');
  await verifySame(p, draft, 'Cancel changed the working draft');
  console.log('Verified two saved versions and a live draft, labels, comparison, slider, export and cancel.');
  // Fail the last archive write, after the checkpoint and new save have been queued.
  await timeline(p);
  await click(p, 'Select version 1');
  await click(p, 'Restore whole V1');
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const key = args[1];
      if (typeof key === 'string' && key.startsWith('snapshots/') && key.endsWith('/2')) {
        IDBObjectStore.prototype.add = add;
        this.transaction.abort();
        return;
      }
      return add.apply(this, args);
    };
  });
  await click(p, 'Confirm restore');
  await p.locator('.ml-error', { hasText: 'last save is intact' }).waitFor();
  await click(p, 'Close library');
  await verifySame(p, draft, 'Failed transaction replaced the working map');
  await timeline(p);
  assert.equal(await p.locator('.vh-tile').count(), 3, 'Failed transaction added a version');
  assert.ok((await download(p, 'Export JSON')) === second, 'Failed transaction overwrote the current save');
  await click(p, 'Close library');
  console.log('Verified rollback when storage fails midway through a restore.');
  await timeline(p);
  await click(p, 'Select version 1');
  await click(p, 'Restore whole V1');
  await click(p, 'Confirm restore');
  await closed(p);
  await verifySame(p, first, 'Restore failed');
  await p.keyboard.press('Control+z');
  await verifySame(p, draft, 'Undo did not restore the exact previous working copy');
  await p.keyboard.press('Control+y');
  await verifySame(p, first, 'Redo failed');
  await p.locator('.me-save', { hasText: 'Saved to library' }).waitFor();
  await p.reload();
  await click(p, 'Resume draft');
  await verifySame(p, first, 'Restored design was lost after reload');
  await timeline(p);
  assert.equal(await p.locator('.vh-tile').count(), 4);
  await p.getByText('Before restore', { exact: true }).first().waitFor();
  await p.locator('.vh-strip').getByText(milestone, { exact: true }).waitFor();
  await p.locator('.vh-strip').getByText('River diversion', { exact: true }).waitFor();
  assert.ok((await download(p, 'Export JSON')) === draft, 'Safety version did not match the unsaved draft');
  await click(p, 'Select version 2');
  await named(p, 'Restore whole V2').waitFor();
  assert.ok((await download(p, 'Export JSON')) === second, 'Saved head was lost');
  await shot(p, 'HistoryAfter');
  await click(p, 'Save as copy');
  await p.getByLabel('Map name').fill('East Branch');
  await click(p, 'Save copy');
  await named(p, 'Open East Branch').waitFor();
  await click(p, 'Close library');
  await verifySame(p, first, 'Copy replaced the current map');
  console.log('Verified atomic restoration, unsaved backup, undo, redo, reload and independent copy.');
  await click(p, 'Library');
  await click(p, 'Open East Branch');
  await closed(p);
  assert.equal(JSON.parse(await canvas(p)).name, 'East Branch');
  await paint(p, 'dirt', 569, 375, 723, 435);
  const unrelated = await canvas(p);
  await timeline(p);
  await click(p, 'Select version 2');
  await click(p, 'Restore whole V2');
  await click(p, 'Confirm restore');
  await p.locator('.vh-status', { hasText: 'Open canvas unchanged' }).waitFor();
  assert.equal(await p.locator('.vh-tile').count(), 5);
  await click(p, 'Close library');
  await verifySame(p, unrelated, 'Restoring another map replaced this draft');
  await timeline(p);
  await p.setViewportSize({ width: 390, height: 844 });
  await named(p, 'Slider').tap();
  await divider.waitFor();
  const rect = await divider.boundingBox();
  await p.touchscreen.tap(rect.x + rect.width * 0.8, rect.y + rect.height * 0.5);
  assert.ok(Number(await divider.inputValue()) > 70);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.getByLabel('Compare with', { exact: true }).focus();
    assert.ok(
      await modal(p).evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Version menus overflow the ' + width + 'px history dialog',
    );
  }
  await shot(p, 'HistoryPhone');
  await p.setViewportSize({ width: 1360, height: 820 });
  console.log('Verified another open map is untouched, and a touch divider on a phone viewport.');
  await p.locator('.me-save', { hasText: 'Draft saved' }).waitFor({ state: 'attached' });
  const sibling = await start();
  if (await named(sibling, 'Download draft').isVisible()) await click(sibling, 'Resume draft');
  await click(sibling, 'Library');
  await click(sibling, 'Open Foundry County');
  await sibling.locator('.ml-dialog .ml-decide').waitFor();
  await click(sibling, 'Discard and open');
  await closed(sibling);
  await click(sibling, 'Save');
  await sibling.locator('.me-notice', { hasText: 'Updated Foundry County' }).waitFor();
  await p.bringToFront();
  await click(p, 'Restore whole V4');
  await click(p, 'Confirm restore');
  await p.locator('.ml-error', { hasText: 'another tab' }).waitFor();
  await click(p, 'Close library');
  await verifySame(p, unrelated, 'Stale restore touched the active map');
  await sibling.close();
  await click(p, 'Library');
  await click(p, 'Manage Foundry County');
  await click(p, 'Delete');
  await click(p, 'Delete permanently');
  await named(p, 'Open East Branch').waitFor();
  const left = await p.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('permit-denied-designer');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const keys = await new Promise((resolve, reject) => {
      const req = db.transaction('work').objectStore('work').getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return keys;
  });
  assert.ok(!left.some((key) => key.startsWith('versions/') || key.startsWith('snapshots/')));
  assert.deepEqual(errors, []);
  console.log('Verified stale restore rejection and history cleanup after permanent deletion.');
}
try {
  await verifyAreas();
  if (!process.argv.includes('--areas-only')) await verifyHistory();
  assert.deepEqual(errors, []);
} catch (err) {
  for (const page of context.pages())
    console.log(
      (
        await page
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(-420),
    );
  if (errors.length) console.error(errors.slice(0, 3));
  throw err;
} finally {
  await browser.close();
}
