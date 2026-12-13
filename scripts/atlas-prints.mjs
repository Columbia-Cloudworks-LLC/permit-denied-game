// Run against a local production preview. The seven district plates are representative.
// Authored locations get their own capture. Never build a town on hover.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const output = process.env.PRINTS || 'public/atlas/prints';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const plates = ['KS', 'AZ', 'MI', 'FL', 'CO', 'MN', 'OR'].map((state, i) => [state, i + 1, 'district-' + (i + 1)]);
  for (const state of ['CA', 'IL', 'NE', 'NV', 'NY', 'TX', 'WA', 'WI']) plates.push([state, 6, 'US-' + state + '-6']);
  for (let i = 1; i <= 7; i++) plates.push(['HI', i, 'US-HI-' + i]);
  for (const [state, index, key] of plates.reverse()) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await privacyTestSetup(page);
    await page.goto((process.env.ATLAS_URL || 'http://localhost:4173') + '/?debug=1&mode=sandbox&season=summer&weather=clear&region=US-' + state + '&county=' + index);
    await page.waitForFunction(() => window.__pd?.ready());
    await page.addStyleTag({ content: 'body > *:not(#game-root), #game-root > *:not(canvas) { display:none !important }' });
    await page.evaluate(() => { window.__pd.lookAtTown('street'); window.__pd.frameDozer(0.49); });
    await page.waitForTimeout(950);
    await sharp(await page.screenshot()).resize(480, 218).webp({ quality: 76 }).toFile(output + '/' + key + '.webp');
    console.log(key);
    await page.close();
  }
} finally {
  await browser.close();
}
