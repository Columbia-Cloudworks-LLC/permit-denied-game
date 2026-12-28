import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage({ viewport: { width: 1320, height: 850 }, hasTouch: true });
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  const click = (name) => p.getByRole('button', { name, exact: true }).first().click();
  const select = (selector) => p.locator(selector).first();
  await p.goto((process.env.ASSET_TEST_URL || 'http://127.0.0.1:5173') + '/designer/');
  await click('Decline');
  await select('.ad-new [title="New Vehicle"]').click();
  await select('.ad-catalog .ad-thumb').waitFor();
  assert.equal(await p.locator('.ad-catalog .ad-thumb').count(), 59);
  assert.equal(await p.locator('.ad-catalog .dz-card').count(), 1);
  const profile = () => p.evaluate(() => localStorage.getItem('permit_denied_profile_v1'));
  const career = await profile();
  await click('Player bulldozer');
  await select('.dz-view canvas').waitFor();
  const original = await p.getByLabel('Body color').inputValue();
  await click('Timber');
  await click('Save to player');
  await p.reload();
  await select('.ad-new [title="New Vehicle"]').click();
  await click('Player bulldozer');
  assert.equal(await p.getByLabel('Body color').inputValue(), '#006660');
  assert.equal(await p.getByLabel('Roof pattern').inputValue(), 'Chevron');
  await click('Dusk');
  await click('Revert');
  assert.equal(await p.getByLabel('Body color').inputValue(), '#006660');
  await click('Use shop paint');
  await click('Save to player');
  await select('.dz-editor [title="Close"]').click();
  await click('Player bulldozer');
  assert.equal(await p.getByLabel('Body color').inputValue(), original);
  assert.equal(await profile(), career);
  await select('.dz-editor [title="Close"]').click();
  await p.locator('.ad-catalog .ad-thumb').filter({ hasText: 'Sedan' }).click();
  await select('#mode-paint').waitFor();
  assert.equal(await p.locator('.ad-panel, input[type=range]').count(), 0);
  await p.keyboard.press('e');
  assert.match(await select('.vg-turn').innerText(), /2 \/ 16/);
  await p.keyboard.press('q');
  await click('Explode');
  for (const axle of ['Front', 'Rear'])
    for (const side of ['Left', 'Right'])
      assert.equal(await p.getByRole('button', { name: axle + ' ' + side + ' Wheel', exact: true }).count(), 1);
  await click('Sculpt');
  await click('Fleet');
  await click('County Sheriff');
  await p.getByLabel('Fleet model').selectOption('pickup');
  await p.getByLabel('Copies', { exact: true }).selectOption('2');
  await click('Add numbered copies');
  await select('.ad-toast').filter({ hasText: 'Saved 2 numbered vehicles' }).waitFor({ timeout: 60000 });
  await p.keyboard.press('Escape');
  await click('Paint');
  await p.getByLabel('Paint view').selectOption('left');
  await click('Text');
  await select('.ad-overlay').tap({ position: { x: 635, y: 360 } });
  await p.getByLabel('Text', { exact: true }).fill('FLEET {unit}');
  await p.keyboard.press('Enter');
  assert.match(await select('.vg-meter').innerText(), /5\/64/);
  await click('Undo');
  await click('Redo');
  await p.keyboard.press('Escape');
  await click('Erase');
  await p.getByLabel('Erase filter').selectOption('text');
  await select('.ad-overlay').tap({ position: { x: 635, y: 360 } });
  assert.match(await select('.vg-meter').innerText(), /4\/64/);
  await click('Undo');
  assert.match(await select('.vg-meter').innerText(), /5\/64/);
  await click('Layers');
  const logo = select('input[type=file][accept*=png]');
  const upload = (svg) =>
    logo.setInputFiles({
      name: 'mark.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' + svg + '</svg>'),
    });
  await upload('<use href="#unknown"/>');
  await select('.ad-toast').filter({ hasText: 'static SVG' }).waitFor();
  await upload('<circle cx="16" cy="16" r="12" fill="red"/>');
  await select('.vg-meter').filter({ hasText: '6/64' }).waitFor();
  await p.keyboard.press('Escape');
  await click('Wreck');
  await select('.wr-dock [aria-label=Effects]').click();
  await click('Engine block');
  await select('.wr-dock [aria-label=Impact]').click();
  await click('Head-on ram');
  await p.waitForFunction(() => +document.querySelector('[aria-label="Replay frame"]').value >= 40);
  await p.keyboard.press('Space');
  await p.getByLabel('Replay frame').fill('63');
  await select('.wr-count').filter({ hasText: '063' }).waitFor();
  assert.ok(await p.locator('.wr-mark').count());
  await select('.wr-dock [aria-label=Fracture]').click();
  await p.getByLabel('Sector', { exact: true }).selectOption('rear');
  await p.getByLabel('Softness', { exact: true }).selectOption('stiff');
  await select('#mode-shape').click();
  await click('Derby');
  await p.getByRole('button', { name: 'Save to catalog', exact: true }).click();
  await select('.ad-toast').filter({ hasText: 'Saved to catalog' }).waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await select('#mode-paint').tap();
  await p.getByLabel('Paint view').selectOption('right');
  await select('#mode-shape').tap();
  assert.deepEqual(errors, []);
  await p.setViewportSize({ width: 1320, height: 850 });
  const card = (name) => p.locator('.ad-catalog .ad-thumb').filter({ hasText: name }).first();
  for (const [name, version, expected] of [
    [/fire engine/i, '2', '#d52a21'],
    [/indoor kart/i, '1', '#0fa7df'],
  ]) {
    await p.reload();
    await select('.ad-new [title="New Vehicle"]').click();
    await card(name).click();
    await click('Details');
    await p.getByLabel('Version', { exact: true }).selectOption(version);
    assert.equal(await p.getByLabel('Custom color', { exact: true }).inputValue(), expected);
    const detail = p.getByLabel('Detail color 1', { exact: true });
    await detail.fill('#90aacc');
    await detail.dispatchEvent('change');
    await p.keyboard.press('Escape');
    await click('Save to catalog');
    await select('.ad-toast').filter({ hasText: 'Saved to catalog' }).waitFor();
    await p.reload();
    await click('My assets');
    await card(name).click();
    await click('Details');
    assert.equal(await p.getByLabel('Version', { exact: true }).inputValue(), version);
    assert.equal(await detail.inputValue(), '#90aacc');
    assert.equal(await p.getByLabel('Custom color', { exact: true }).inputValue(), expected);
    await p.keyboard.press('Escape');
    await click('Wreck');
    await select('.wr-dock [aria-label=Impact]').waitFor();
    await select('#mode-shape').click();
    await click('Test Smash');
    await click('Stop');
  }
  assert.deepEqual(errors, []);
  console.log('Player paint, garage, touch, lettering, logos, Wreck and catalog reloads passed');
} finally {
  await browser.close();
}
