import { launch, instrumentBoot } from './perf/launch.mjs';
import { injectConsent } from './capture/harness.mjs';
import { districtSave } from './district-save.mjs';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = process.env.OUT || 'artifacts/washington-dc';
await mkdir(out, { recursive: true });
const browser = await launch(false);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(90000);
  await page.route('**/src/main.ts*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: instrumentBoot(await response.text(), true) });
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await injectConsent(page);
  const origin = 'http://127.0.0.1:' + (process.env.PORT || 5297);
  const click = (s) => page.locator(s).first().click({ timeout: 30000 });
  const capture = async (name) => {
    console.log('Capture', name);
    await page.waitForTimeout(450);
    await page.screenshot({ path: out + '/' + name + '.png' });
  };
  const phone = async () => page.setViewportSize({ width: 390, height: 844 });
  const desktop = async () => page.setViewportSize({ width: 1440, height: 900 });
  for (const mode of ['challenge', 'sandbox']) {
    await page.goto(origin + '/?destination=gn-4140963&mode=' + mode, { timeout: 120000 });
    await page.locator('.dc-application').waitFor({ timeout: 65000 });
    const list = page.locator('.dc-checklist');
    await list.waitFor();
    assert.equal(await list.getByText('Not visited', { exact: true }).count(), 4);
    assert.match(await list.innerText(), /condemn 1 state in each of the 4 time zones/);
    assert.match(await list.innerText(), /all 7 counties in that state/);
    assert.equal(await page.locator('.dc-sheet [data-menu-action=deploy]:visible').count(), 0);
    if (mode === 'challenge') await capture('Locked');
  }
  await click('.atlas-sheet [data-nav=back]');
  await capture('Atlas');
  assert.equal(await page.locator('.overworld-map [data-marker]').count(), 441);
  await click('[data-capital]');
  await page.locator('.dc-preview').waitFor();
  await click('.dc-attempt');
  await page.locator('.dc-checklist').waitFor();
  await phone();
  await capture('Locked-mobile');
  await desktop();
  await districtSave(page);
  await page.goto(origin, { timeout: 120000 });
  await page.waitForFunction(() => !!window.game?.town);
  await page.evaluate(() => window.game.paintHud());
  await click('[data-nav=about]');
  await click('[data-nav=cities]');
  const search = page.locator('input[placeholder="City or region"]');
  await search.fill('Washington DC');
  const city = page.locator('[data-city-id=gn-4140963]');
  await city.waitFor();
  console.log(await city.innerText());
  await capture('Index');
  await phone();
  await capture('Index-mobile');
  await desktop();
  await click('.menu-heading [data-nav=back]');
  await click('.menu-heading [data-nav=back]');
  await click('[data-menu-action=open-map]');
  await click('[data-capital]');
  await page.locator('.dc-sheet .verified').first().waitFor();
  assert.equal(await page.locator('.verified').count(), 4);
  await capture('Application');
  await phone();
  await capture('Application-mobile');
  await desktop();
  await click('[data-pick=mode][data-value=sandbox]');
  await click('[data-menu-action=deploy]');
  await page.locator('.dc-application').waitFor({ state: 'hidden', timeout: 60000 });
  await page.waitForFunction(
    () => window.game.rules.regionId === 'US-DC' && window.game.town.seed === window.game.rules.seed,
  );
  await page.evaluate(() => {
    const g = window.game;
    g.paintHud();
    g.app.resize();
    for (let i = 0; i < 3; i++) g.draw(1 / 60);
    g.app.render();
    if (g.mode !== 'play' || g.campaign || g.rules.kind !== 'sandbox') throw Error('Sandbox deployment failed');
    if (!g.town.buildings.find((b) => b.archetypeId === 'dc-capitol')?.placeModel) throw Error('Capitol art missing');
  });
  assert.equal(await page.evaluate(() => window.game.rules.regionId), 'US-DC');
  await capture('Sandbox');
  assert.deepEqual(errors, []);
} catch (err) {
  const page = browser.contexts()[0].pages()[0];
  console.error(err.message);
  await page.screenshot({ path: out + '/Check.png', timeout: 30000 }).catch(() => {});
  console.log((await page.locator('body').innerText()).slice(0, 400));
  throw err;
} finally {
  await browser.close();
}
