import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = process.argv[2] || 'artifacts/asset-editor';
const base = process.env.ASSET_TEST_URL || 'http://127.0.0.1:5173';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
async function page(options = {}) {
  const p = await browser.newPage({ viewport: { width: 1360, height: 820 }, ...options });
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => {
    errors.push(e.stack);
    console.error(e.stack);
  });
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Image unavailable')) console.log('console', m.text().slice(0, 450));
  });
  await p.goto(base + '/designer/');
  await p.locator('.ad-home').waitFor();
  if (await p.locator('.privacy-dialog[open]').count())
    await p.locator('.privacy-dialog').getByText('Decline', { exact: true }).click();
  return p;
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
const shot = async (p, name) => {
  await p.waitForTimeout(350);
  await p.screenshot({ path: out + '/' + name + '.jpg', quality: 91 });
};
async function download(p, name) {
  const [file] = await Promise.all([p.waitForEvent('download'), click(p, name)]);
  return readFile(await file.path());
}
async function raw(p) {
  await p.locator('#draft-title').click();
  const text = await p.getByLabel('Asset JSON').inputValue();
  await click(p, 'Close');
  return text;
}
async function sweep(p, x, y, ex, ey) {
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(ex, ey, { steps: 12 });
  await p.mouse.up();
}
async function noInspector(p) {
  assert.equal(await p.locator('.ad-inspector, .ad input:is([type=range],[type=number]), .ad textarea').count(), 0);
}
async function checkPhone() {
  const p = await page({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await p.getByRole('button', { name: 'Building', exact: true }).tap();
  await p.locator('.ad-overlay').waitFor();
  await p.waitForTimeout(350);
  await p.touchscreen.tap(198, 465);
  await p.locator('.ad-inspector').waitFor();
  await shot(p, 'Phone');
  await p.getByRole('button', { name: 'Close', exact: true }).tap();
  await noInspector(p);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [
    [120, 420],
    [256, 420],
  ]);
  await touch('touchMove', [
    [85, 385],
    [285, 385],
  ]);
  await touch('touchEnd', []);
  await noInspector(p);
  await click(p, 'Test Smash');
  await p.locator('.ad-drive').waitFor();
  await shot(p, 'TouchSmash');
  await click(p, 'Stop');
  for (const [width, height] of [
    [320, 660],
    [390, 844],
    [844, 390],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(100);
    const outside = await p.locator('.ad-top button:visible,.ad-tools button:visible').evaluateAll((nodes) =>
      nodes
        .filter((n) => {
          const b = n.getBoundingClientRect();
          return b.x < -0.5 || b.right > innerWidth + 0.5 || b.y < -0.5 || b.bottom > innerHeight + 0.5;
        })
        .map((n) => n.title),
    );
    assert.deepEqual(outside, [], 'Controls clipped at ' + width + ' px: ' + outside.join(', '));
  }
  await p.close();
}
const p = await page();
try {
  await p.waitForFunction(() => [...document.querySelectorAll('.ad-art')].every((img) => img.naturalWidth > 0));
  await shot(p, 'Welcome');
  await click(p, 'Clone built-in asset');
  await p.locator('.ad-catalog input').fill('ranch');
  await p.locator('.ad-thumb img[src]').first().waitFor();
  await shot(p, 'Catalog');
  await click(p, 'Close');
  await click(p, 'Building');
  await p.locator('.ad-overlay').waitFor();
  await noInspector(p);
  await shot(p, 'Blank');
  await sweep(p, 590, 407, 784, 504);
  await p.locator('.ad-inspector').waitFor();
  await click(p, 'Brick');
  const slider = await p.getByLabel('Sturdiness').boundingBox();
  await sweep(p, slider.x + slider.width * 0.5, slider.y + 10, slider.x + slider.width * 0.96, slider.y + 10);
  assert.equal(await p.getByLabel('Sturdiness').inputValue(), '5');
  await p.keyboard.press('Control+z');
  assert.equal(await p.getByLabel('Sturdiness').inputValue(), '3');
  await p.keyboard.press('Control+y');
  await shot(p, 'Workshop');
  await p.keyboard.press('Escape');
  await noInspector(p);
  await click(p, 'Paint');
  await click(p, 'Glass');
  await p.mouse.click(708, 435);
  await noInspector(p);
  const painted = await raw(p);
  assert.equal(JSON.parse(painted).files['main.building.json'].blockPlan.blocks[0].material, 'glass');
  await click(p, 'Erase');
  await p.mouse.click(708, 435);
  await p.locator('.ad-status', { hasText: '0 parts' }).waitFor();
  await p.keyboard.press('Control+z');
  assert.equal(await raw(p), painted);
  await p.locator('.ad-save', { hasText: 'Draft saved' }).waitFor();
  await p.reload();
  await click(p, 'Resume draft');
  assert.equal(await raw(p), painted, 'Crash recovery changed the asset');
  await click(p, 'Components');
  await p.getByPlaceholder('Search parts, rooms or materials').fill('Glass');
  await p.locator('.ad-tree details button').first().click();
  await click(p, 'Test Smash');
  await p.keyboard.down('w');
  await p.waitForFunction(() => /^\$[1-9]/.test(document.querySelector('.ad-hud')?.textContent));
  await p.keyboard.up('w');
  await click(p, 'Freeze');
  await shot(p, 'Smash');
  const time = async () => parseFloat((await p.locator('.ad-hud').innerText()).split('·')[1]);
  const before = await time();
  await click(p, 'Step frame');
  await p.waitForTimeout(550);
  const delta = (await time()) - before;
  assert.ok(delta > 0.009 && delta < 0.021, 'Expected exactly one tick while frozen, got ' + delta);
  await click(p, 'Reset');
  await p.keyboard.press('Escape');
  await p.locator('.ad-inspector h2', { hasText: 'Wall' }).waitFor();
  assert.equal(await raw(p), painted, 'The sandbox mutated the authored file');
  await click(p, 'Export');
  assert.equal((await download(p, 'Download JSON')).toString(), painted);
  assert.match((await download(p, 'Author script')).toString(), /main.building.json/);
  assert.deepEqual([...(await download(p, 'Thumbnail PNG')).slice(0, 4)], [137, 80, 78, 71]);
  await click(p, 'Close');
  await click(p, 'Save to catalog');
  await p.locator('.ad-save', { hasText: 'Saved to catalog' }).waitFor();
  await p.reload();
  await p.locator('.ad-quick img[src]').first().waitFor();
  await click(p, 'New building');
  assert.equal(await raw(p), painted);
  await click(p, 'Asset Editor');
  await click(p, 'Remix');
  await p.locator('.ad-overlay').waitFor();
  await shot(p, 'Remix');
  await p.getByLabel('Floor cutaway').selectOption('0');
  await click(p, 'Layers');
  await p.getByText('Walls & partitions', { exact: true }).click();
  await click(p, 'Close');
  await shot(p, 'Cutaway');
  await click(p, 'Preview');
  await p.getByLabel('Season', { exact: true }).selectOption('winter');
  await p.getByLabel('Damage', { exact: true }).selectOption({ index: 1 });
  await click(p, 'Restore intact');
  await click(p, 'Close');
  await checkPhone();
  assert.deepEqual(errors, []);
  console.log('Asset workshop desktop and touch checks passed.');
} catch (err) {
  console.error((await p.locator('body').innerText()).slice(0, 900));
  await shot(p, 'Last');
  throw err;
} finally {
  await browser.close();
}
