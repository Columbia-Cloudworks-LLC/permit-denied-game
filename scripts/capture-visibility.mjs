import { withGameCapture } from './capture/harness.mjs';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const out = process.argv[2] ?? 'artifacts/visibility';
await mkdir(out, { recursive: true });
const tests = [
  ['dust', '5550561', 'winter', 'dust'],
  ['snow', '4887398', 'winter', 'storm'],
  ['flood', '5855927', 'winter', 'storm'],
  ['fog', '4887398', 'autumn', 'fog'],
  ['monsoon', '5550561', 'summer', 'storm'],
  ['heat', '5550561', 'summer', 'heat'],
  ['squall', '5570160', 'spring', 'storm'],
  ['storm', '4533952', 'winter', 'storm'],
  ['blowing-dust', '5368361', 'summer', 'dust'],
  ['vog', '5855927', 'winter', 'fog'],
];

// Check the rendered pixels, including any obscuring DOM panels above the canvas.
async function capture(page, name) {
  const png = await page.screenshot();
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let gold = 0,
    x = 0,
    y = 0;
  for (let i = 0; i < data.length; i += 3) {
    if (data[i] === 255 && data[i + 1] === 208 && data[i + 2] === 82) {
      gold++;
      x += (i / 3) % info.width;
      y += Math.floor(i / 3 / info.width);
    }
  }
  await sharp(png)
    .jpeg({ quality: 91 })
    .toFile(out + '/' + name + '.jpg');
  console.log(
    name,
    gold,
    Math.round(x / gold),
    Math.round(y / gold),
    await page.evaluate(() => document.querySelector('#hud-landmark').textContent),
  );
  if (gold < 55) throw Error('Missing gold objective in ' + name);
  return { x: x / gold, y: y / gold, pin: gold > 180 };
}
await withGameCapture(async ({ openPage }) => {
  for (const [name, id, season, weather] of tests) {
    if (process.argv[3] && !process.argv[3].split(',').includes(name)) continue;
    const touch = !!process.env.VIS_TOUCH;
    const page = await openPage({
      query: 'mode=challenge&destination=gn-' + id + '&season=' + season + '&weather=' + weather,
      viewport: touch ? { width: 844, height: 390 } : { width: 1100, height: 680 },
      pageOptions: touch ? { hasTouch: true, isMobile: true } : {},
    });
    if (await page.evaluate(() => window.__pd.snapshot().session !== 'challenge'))
      throw Error('Expected unlocked challenge: ' + name);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () =>
        window.__pd.snapshot().elapsed > 0.35 &&
        document.querySelector('#hud-landmark').textContent.includes('/'),
      null,
      { timeout: 120000 },
    );
    let mark = await capture(page, name);
    // Read the gold pixels in the screenshot. A roof pin is about one storey
    // above the pavement. Edge arrows already point along the ground.
    const legs = touch ? 0 : name === 'dust' ? 1 : name === 'snow' ? 14 : 0;
    for (let leg = 1; leg <= legs; leg++) {
      const dx = mark.x - 550,
        dy = 2 * (mark.y + (mark.pin ? 65 : 0) - 279);
      // Take the first Chicago cross street around the tower blocking the direct bearing.
      const heading =
        name === 'snow' && leg <= 2 ? (leg === 1 ? 0 : Math.PI / 2) : Math.atan2(dy - dx, dy + dx);
      // Tick the real input loop at 60 Hz independent of software GPU speed.
      await page.evaluate(
        ([bearing, ticks]) => {
          const api = window.__pd;
          function key(type, key) {
            window.dispatchEvent(new KeyboardEvent(type, { key }));
          }
          const delta = bearing - api.dozerSnapshot().heading;
          const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
          const steer = turn > 0 ? 'd' : 'a';
          key('keydown', steer);
          for (let i = 0; i < Math.round((Math.abs(turn) * 60) / 2.85); i++) api.step(1 / 60);
          key('keyup', steer);
          key('keydown', 'w');
          key('keydown', ' ');
          for (let i = 0; i < ticks; i++) api.step(1 / 60);
          key('keyup', 'w');
          key('keyup', ' ');
          for (let i = 0; i < 35; i++) api.step(1 / 60);
        },
        [heading, name === 'dust' ? 240 : leg === 1 ? 210 : 135],
      );

      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      mark = await capture(page, name + '-leg-' + leg);
      if (await page.evaluate(() => !document.querySelector('#hud-landmark').textContent.endsWith(' · 0%')))
        break;
      if (leg === legs) throw Error('Did not reach the first objective in ' + name);
    }
    if (touch) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(2000);
      await capture(page, name + '-portrait');
    }
    await page.close();
  }
});
