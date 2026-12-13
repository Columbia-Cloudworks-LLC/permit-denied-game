import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const out = process.env.OUT || 'artifacts/atlas';
const base = process.env.DEBUG_TEST_URL || 'http://localhost:5197';
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1040, height: 640 }, reducedMotion: 'reduce' });
  await privacyTestSetup(page);
  await page.routeWebSocket('**/*', () => {});
  page.on('pageerror', e => console.log(e.message));
  await page.goto(base);
  await page.locator('[data-menu-action=open-map]').click();
  await page.waitForSelector('[data-region-id="US-CA"]');
  const all = await page.locator('[data-region-id]').evaluateAll(paths=>paths.map(p=>p.getAttribute('data-region-id')).sort());
  const width=240, height=186, columns=7;
  const tiles = [];
  await page.mouse.move(0,0);
  const rect = await page.locator('.atlas-viewport').boundingBox();
  const clip={ x:Math.round(rect.x+(rect.width-width)/2), y:Math.round(rect.y+(rect.height-height)/2),width,height };
  for(const [i,id] of all.entries()) {
    // Centre each genuine in-game stroke for inspection, preserving aspect and capping zoom.
    await page.evaluate(id => {
      const shape=document.querySelector('[data-region-id="'+id+'"]');
      shape.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));
      if(document.querySelectorAll('.atlas-pencil').length!==1) throw Error('Stale pencil');
      const box=document.querySelector('.atlas-pencil').getBBox();
      const svg=document.querySelector('.overworld-map');
      const scale=Math.min(194/box.width,134/box.height,12);
      const w=svg.clientWidth/scale,h=svg.clientHeight/scale;
      const view=[box.x+(box.width-w)/2,box.y+(box.height-h)/2,w,h].join(' ');
      svg.setAttribute('viewBox',view);
      svg.style.setProperty('--label-scale',String(Math.pow(1024/w,-0.6)));
      document.querySelector('.atlas-ink').style.setProperty('--pen', String(3.1 / scale));
      document.querySelector('.atlas-ink').setAttribute('viewBox',view);
    },id);
    const left=i%columns*width,top=Math.floor(i/columns)*height;
    tiles.push({input:await page.screenshot({clip}),left,top});
    tiles.push({input:Buffer.from(`<svg width="240" height="186"><rect width="240" height="186" stroke="#ede3cb" stroke-width="8" fill="none"/><rect x="4" y="4" width="60" height="19" fill="#21352f"/><text x="10" y="18" fill="#fff6d7" font-family="monospace" font-size="13">${id}</text></svg>`),left,top});
  }
  await sharp({create:{width:width*columns,height:height*9,channels:3,background:'#ede3cb'}}).composite(tiles).jpeg({quality:93}).toFile(out+'/pencil.jpg');
} finally { await browser.close(); }
