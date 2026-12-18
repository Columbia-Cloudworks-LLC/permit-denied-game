// Build with npm run build:dist, then run node scripts/capture-breach.mjs LABEL.
// One frame per 64 ms of game time. Hold the blade down and drive straight for 5.44 s.
import { withGameCapture, injectConsent, gameUrl, waitForGame } from "./capture/harness.mjs";
import { mkdir } from "node:fs/promises";

const dir = "artifacts/breach-" + (process.argv[2] ?? "run");
await mkdir(dir,{recursive:true});
await withGameCapture(async ({browser,origin})=>{
  const page=await browser.newPage({viewport:{width:960,height:600}});
  page.on("pageerror",e=>console.error(e));
  await injectConsent(page);
  await page.clock.install({time:new Date("2026-01-01T12:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T12:00:02Z"));
  await page.goto(gameUrl(origin,"testAsset=building:colonial&seed=19"),{waitUntil:"networkidle"});
  for(let i=0;i<40 && !await page.evaluate(()=>window.__pd?.ready());i++) await page.clock.runFor(100);
  await waitForGame(page);
  await page.addStyleTag({content:"body > *:not(#game-root), #game-root > *:not(canvas){display:none!important}"});
  await page.evaluate(()=>window.__pd.frameDozer(1.65));
  await page.locator("#game-root canvas").focus();
  await page.keyboard.down("Space");
  await page.keyboard.down("w");
  for(let i=0;i<=140;i++){
    if(i===85){await page.keyboard.up("w");await page.keyboard.up("Space");}
    await page.clock.runFor(64);
    if(i%10===0) console.log(i,JSON.stringify(await page.evaluate(()=>window.__pd.snapshot())));
    await page.screenshot({path:dir+"/"+String(i).padStart(3,"0")+".png"});
  }
});
