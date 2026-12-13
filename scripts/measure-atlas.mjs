import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { privacyTestSetup } from './privacy-test-setup.mjs';

const out = process.env.OUT || 'artifacts/atlas';
const label = process.argv[2] || 'after';
await mkdir(out, {recursive:true});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await privacyTestSetup(page);
  page.on("pageerror",e=>console.log(e.message));
  await page.routeWebSocket("**/*", () => {}); // Keep local Vite hot updates out of the sample.
  await page.goto(process.env.DEBUG_TEST_URL || 'http://localhost:5197');
  await page.locator('[data-menu-action=open-map]').click();
  await page.waitForSelector('[data-region-id="US-CA"]');
  await page.waitForFunction(() => !document.querySelector('.atlas-flap'));
  await page.waitForTimeout(600);
  await page.screenshot({path:out+'/continental-'+label+'.png'});
  const cdp = await page.context().newCDPSession(page);
  const report = [];
  for (const rate of [1,4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    for (const kind of ['wheel','pan']) {
      await page.locator('[data-zoom=reset]').first().click();
      if (kind==='pan') for(let n=0;n<3;n++) await page.locator('[data-zoom=in]').first().click();
      await page.waitForTimeout(350);
      const result = await page.evaluate(async kind => {
        const svg = document.querySelector('.overworld-map');
        const target = svg.closest('.atlas-viewport');
        let writes=0, input=0;
        const observer = new MutationObserver(records => writes+=records.length);
        observer.observe(svg,{attributes:true, attributeFilter:['viewBox']});
        const intervals=[];
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const pointer=(type,x)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true, pointerId:1,clientX:x,clientY:400}));
        if(kind==='pan') pointer('pointerdown',720);
        let last=await frame();
        for(let i=0;i<40;i++) {
          const start=performance.now();
          for(let k=0;k<4;k++) {
            if(kind==='wheel') target.dispatchEvent(new WheelEvent('wheel',{clientX:820,clientY:470,deltaY:i%40<20?-12:12,bubbles:true,cancelable:true}));
            else pointer('pointermove',720+Math.sin((i*4+k)*Math.PI/80)*220);
          }
          input+=performance.now()-start;
          const now=await frame();
          intervals.push(now-last);
          last=now;
        }
        if(kind==='pan') pointer('pointerup',720);
        await frame();
        observer.disconnect();
        intervals.sort((a,b)=>a-b);
        const mean = intervals.reduce((a,b)=>a+b,0)/intervals.length;
        return {fps:+(1000/mean).toFixed(1), p95ms:+intervals[37].toFixed(1), inputMs:+input.toFixed(1), writes, framesOver50:intervals.filter(t=>t>50).length};
      },kind);
      report.push({rate,kind,...result});
      console.log(report.at(-1));
      await writeFile(out+'/camera-'+label+'.json',JSON.stringify(report,null,2));
    }
  }
} finally {
  await browser.close();
}
