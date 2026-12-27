import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const out = process.argv[2] ?? 'artifacts/wreck';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
const p = await browser.newPage({ hasTouch: true, viewport: { width: 1360, height: 820 } });
p.setDefaultTimeout(16000);
p.on('pageerror', (error) => {
  console.error(error.stack);
  errors.push(error.message);
});
const click = async (name) => p.getByRole('button', { name, exact: true }).first().click();
const shot = async (name) => {
  await p.waitForTimeout(220);
  await p.screenshot({ path: out + '/' + name + '.jpg', quality: 92 });
};
const select = async (name, value) => p.getByLabel(name, { exact: true }).first().selectOption(value);
const frame = async (n) => {
  await p.getByLabel('Replay frame').fill(String(n));
  await p
    .locator('.wr-count')
    .filter({ hasText: 'F ' + String(n).padStart(3, '0') + ' /' })
    .waitFor();
};
try {
  await p.goto((process.env.ASSET_TEST_URL || 'http://127.0.0.1:5173') + '/designer/');
  await p.locator('.ad-home').waitFor({ timeout: 45000 });
  if (await p.locator('.privacy-dialog[open]').count())
    await p.locator('.privacy-dialog').getByText('Decline', { exact: true }).click();
  if (process.argv[4]) {
    await p.locator('#file-input').setInputFiles(process.argv[4]);
    await click('Wreck');
    await click('Sequence');
    await shot('demo-ready');
    await frame(195);
    const actual = await p.locator('.wr-play select[aria-label="Jump to event"] option').allTextContents();
    assert.ok(
      actual.some((t) => /Hit/.test(t)),
      actual.join(', '),
    );
    assert.ok(
      actual.some((t) => /Lean/.test(t)) && actual.filter((t) => /Dust/.test(t)).length >= 2,
      actual.join(', '),
    );
    const impact = Number(actual.find((t) => /Hit/.test(t)).match(/F(\d+)/)[1]);
    await frame(impact + 17);
    await shot('demo-impact');
    await frame(impact + 61);
    await shot('demo-collapse');
    await frame(impact + 116);
    await shot('demo-aftermath');
    console.log('Demo hit at frame', impact, 'and both linked plumes fired.');
    await p.reload();
    await p.locator('.ad-home').waitFor();
  }
  if (process.argv[3]) await p.locator('#file-input').setInputFiles(process.argv[3]);
  else {
    await click('Building');
    await p.locator('.ad-overlay').waitFor();
    await p.waitForTimeout(350);
    await p.mouse.move(590, 407);
    await p.mouse.down();
    await p.mouse.move(784, 504, { steps: 12 });
    await p.mouse.up();
    await p.locator('.ad-inspector').waitFor();
    await p.keyboard.press('Escape');
  }
  await click('Wreck');
  await shot('overview');
  await click('Fracture');
  const id = process.argv[3] ? 'part-5' : 'part-1';
  if (process.argv[3]) {
    // Paint the sample roof and panel in one stroke, then undo it.
    await p.waitForTimeout(200);
    await p.mouse.move(458, 360);
    await p.mouse.down();
    await p.mouse.move(616, 358, { steps: 10 });
    await p.mouse.up();
    assert.ok(await p.getByLabel('Target', { exact: true }).inputValue());
    await click('Undo');
    await click('Fracture');
  }
  await select('Target', id);
  await select('Seam', 'hinge');
  await select('Direction', 'east');
  await shot('fracture');
  await p.getByLabel('Break strength').fill('1.4');
  assert.equal(await p.getByLabel('Break strength').inputValue(), '1.4');
  await click('Undo');
  assert.equal(await p.getByLabel('Break strength').inputValue(), '1');
  await click('Redo');
  await click('Debris');
  await click('Glass shards');
  await select('Aftermath', 'cracks');
  await click('Effects');
  await select('Stamp', 'sparks');
  await click('Add to target');
  if (process.argv[3]) {
    await p.mouse.click(508, 393);
    await p.getByLabel('Action', { exact: true }).waitFor();
    await click('Undo');
  }
  await click('Sequence');
  await click('Park dozer');
  await frame(24);
  await click('At frame');
  await shot('sequence');
  const diamond = p.locator('.wr-key[data-cue="cue-2"]');
  const xy = await diamond.boundingBox();
  assert.ok(xy);
  await p.mouse.move(xy.x + 10, xy.y + 10);
  await p.mouse.down();
  await p.mouse.move(xy.x + 60, xy.y + 10, { steps: 10 });
  await p.mouse.up();
  const timing = p.getByLabel('Cue frames');
  const moved = Number(await timing.inputValue());
  assert.ok(moved > 24, 'Dragging a diamond retimes the cue');
  await p.locator('.wr-key[data-cue="cue-2"]').click();
  await click('Park dozer');
  await frame(58);
  await click('Previous frame');
  await p.locator('.wr-count').filter({ hasText: '057' }).waitFor();
  await click('Next frame');
  await p.locator('.wr-count').filter({ hasText: '058' }).waitFor();
  await click('Follow break');
  await timing.fill(String(moved + 5));
  await timing.press('Tab');
  await p.locator('.wr-count').filter({ hasText: '063' }).waitFor();
  await click('Stay on frame');
  await timing.fill(String(moved + 2));
  await timing.press('Tab');
  await p.locator('.wr-count').filter({ hasText: '063' }).waitFor();
  await shot('paused');
  await click('Compare');
  await p.locator('.wr-before').waitFor();
  await click('Show edits');
  await click('Impact');
  await select('Approach', 'west');
  await click('Save default hit');
  await click('Record drive');
  await p.keyboard.down('w');
  await p.waitForTimeout(650);
  await p.keyboard.up('w');
  await click('Stop recording');
  await click('Impact');
  assert.match(await p.locator('.wr-inspector').innerText(), /Replay drive · [1-9]/);
  await click('Auto-ram');
  await p.waitForTimeout(550);
  await click('Pause');
  await click('Review');
  await click('Pin current settings');
  await click('Compare');
  await p.locator('.wr-before', { hasText: 'Pinned settings' }).waitFor();
  await click('Show edits');
  await click('Clear reference');
  await click('Test all 8 directions');
  await p.locator('.wr-gallery img').nth(7).waitFor({ timeout: 100000 });
  await p.getByRole('button', { name: 'Test all 8 directions' }).waitFor();
  await shot('review');
  await p.locator('.wr-gallery button').first().click();
  await click('Sequence');
  await click('Stage a collapse');
  await shot('stages');
  await click('Undo');
  await click('Redo');
  await click('Save to catalog');
  await p.locator('.ad-save', { hasText: 'Saved to catalog' }).waitFor({ state: 'attached' });
  await click('Build mode');
  await p.locator('#draft-title').click();
  const json = JSON.parse(await p.getByLabel('Asset JSON').inputValue());
  const asset = Object.values(json.files).find((f) => f.destruction);
  assert.ok(asset.destruction.cues.length >= 5);
  assert.equal(asset.destruction.preview.side, 'west');
  assert.equal(asset.destruction.rules.find((r) => r.target === id).debris, 'glass');
  assert.equal(asset.destruction.rules.find((r) => r.target === id).strength, 1.4);
  assert.ok(asset.blockPlan.blocks.some((b) => b.id === id));
  await click('Close');
  await click('Wreck');
  await click('Sequence');
  await p.locator('.ad-toast').waitFor({ state: 'hidden' });
  for (const [width, height] of [
    [390, 844],
    [320, 660],
    [844, 390],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height });
    await shot('mobile-' + width);
    if (width === 390) {
      await p.getByRole('button', { name: 'Impact', exact: true }).tap();
      await p.getByRole('button', { name: 'Record drive' }).tap();
      await p.locator('.wr-drive button').nth(1).tap();
      await p.getByRole('button', { name: 'Stop', exact: true }).tap();
      await p.getByRole('button', { name: 'Sequence', exact: true }).tap();
    }
    const clipped = await p
      .locator('.ad-top button:visible,.ad-tools>div button:visible,.ad-status button:visible')
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => {
            const r = n.getBoundingClientRect();
            return r.x < -0.5 || r.right > innerWidth + 0.5 || r.y < -0.5 || r.bottom > innerHeight + 0.5;
          })
          .map((n) => n.title),
      );
    assert.deepEqual(clipped, [], 'Controls outside ' + width + 'px: ' + clipped.join(', '));
  }
  assert.deepEqual(errors, []);
  console.log('Wreck editor authoring, timeline, drive, comparison, 8 approaches, history, save and layout passed.');
} catch (error) {
  console.log((await p.locator('body').innerText()).slice(-1200));
  await shot('failure');
  throw error;
} finally {
  await browser.close();
}
