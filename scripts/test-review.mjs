import { strict as assert } from 'node:assert';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const url = pathToFileURL(process.argv[2] ?? 'artifacts/destruction/Review.html').href;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({viewport:{width:1360,height:920}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()); });
  const wait = async (asset, count) => {
    await page.waitForFunction(([id, n]) =>
      document.querySelector('#subtitle').textContent.includes(id) &&
      document.querySelectorAll('#film button').length === n &&
      [...document.querySelectorAll('img')].every(i => i.complete && i.naturalWidth > 0), [asset,count]);
  };
  await page.goto(url);
  await wait('high-school-atlas',7);
  assert.match(await page.textContent('#position'), /Pass 2/);
  assert.match(await page.textContent('#state'), /18.7\/49 HP/);
  await page.screenshot({ path:'artifacts/destruction/desktop-review.png', fullPage:true });
  await page.click('#forward');
  await page.click('#compare');
  assert.equal(await page.textContent('#reference'), 'Intact reference');
  await page.click('#compare');
  await page.selectOption('#group','priority');
  const priority = await page.locator('#asset option').count();
  assert.ok(priority >= 1);
  await page.selectOption('#group','all');
  await page.fill('#search','library podium');
  await wait('library-podium',13);
  await page.locator('#film button').nth(10).click();
  const link = await page.locator('#replay').getAttribute('href');
  const replay = await browser.newPage({ viewport:{width:1150,height:780} });
  await replay.goto(new URL(link,url).href);
  await replay.waitForSelector('#loading',{state:'hidden'});
  const snap = await replay.evaluate(() => window.__destruction.snapshot());
  assert.equal(snap.asset, 'building:library-podium');
  assert.equal(snap.frame, 556);
  await replay.close();
  await page.click('[data-mode="close"]');
  await wait('library-podium',8);
  const cutaway = JSON.parse(decodeURIComponent((await page.getAttribute('#cutaway', 'href')).split('#')[1]));
  assert.equal(cutaway.layers.roofs, false);
  assert.equal(cutaway.layers.maxFloor, 0);
  assert.equal(cutaway.markers, true);
  await page.click('[data-mode="presets"]');
  await wait('library-podium',6);
  assert.ok(await page.isHidden('#replay'));
  await page.fill('#search', 'zzzzzzzz');
  assert.ok(await page.isVisible('#failure'));
  await page.fill('#search', '');
  await page.selectOption('#asset','site:suburban-block');
  await wait('site:suburban-block',6);
  await page.click('a[href*="desert-orb-arena"]');
  await wait('desert-orb-arena',13);
  assert.equal(await page.getAttribute('[data-mode="wide"]','aria-pressed'),'true');
  assert.equal(JSON.parse(decodeURIComponent((await page.getAttribute('#replay','href')).split('#')[1])).camera.scale,.43);
  await page.click('a[href*="high-school-atlas"]');
  await wait('high-school-atlas',7);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'artifacts/destruction/mobile-review.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('Offline review, stock HP, filters, close-ups, presets, linked simulation, sites and phone layout passed.', {priority});
} finally {
  await browser.close();
}
