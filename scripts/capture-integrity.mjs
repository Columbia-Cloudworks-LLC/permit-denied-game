// Run against a local Vite dev server. Stages one real building at a time
// on the same village pad. The camera stays fixed throughout each sequence.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { privacyTestSetup } from "./privacy-test-setup.mjs";

const out = process.argv[3] ?? "artifacts/integrity";
await mkdir(out, {recursive: true});
const browser = await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try {
  const page = await browser.newPage({viewport:{width:960,height:700}});
  await privacyTestSetup(page);
  await page.route("**/src/main.ts*", async route => {
    const response = await route.fetch();
    await route.fulfill({response, body:(await response.text()).replace("void boot();",
      "boot().then(g => { window.lab = g; g.app.stop(); });")});
  });
  await page.goto((process.argv[2] ?? "http://localhost:5173") + "/?sandbox=1&level=village&seed=19&lab=film&season=summer");

  for (const id of ["ranch","cottage","rivertown","corner-apartments","warehouse","permit-office",
    "apartment-tower","parking-garage","grain-elevator","aloha-tower"]) {
    if (id !== "ranch") await page.reload();
    await page.waitForFunction(() => window.lab);
    const frames = await page.evaluate(async id => {
      const {createBuildingFromArchetype, applyCellDamage} = await import("/src/structure/building.ts");
      await import("/src/world/landmarkPack.ts");
      const {stepWorld} = await import("/src/sim/worldSim.ts");
      const g = window.lab, town = g.town, r = g.renderer;
      const b = createBuildingFromArchetype(id, id, 56, 38);
      town.buildings = [b];
      town.collapsedSites.length = 0;
      town.siteRevision++;
      r.invalidate();
      const height = Math.max(b.floors * 2.35, b.monument?.definition.height ?? 0, ...(b.silos ?? []).map(s => s.definition.height));
      const {width, height: viewHeight} = g.app.screen;
      const zoom = Math.min(2.7, width * .8 / ((b.w + b.d) * 26), viewHeight * .8 / (height * 14 + (b.w + b.d) * 13));
      g.lookAtWorld(b.x + b.w * b.cellSize / 2, b.y + b.d * b.cellSize / 2, 0, zoom);
      r.camY -= 7 * height * zoom;
      g.dozer.x = 51;
      g.dozer.y = 35;
      r.hqPin.visible = r.landmarkPin.visible = false;
      const ground = b.cells.filter(c => c.floor === 0).sort((a,c) => c.gx + c.gy - a.gx - a.gy);
      const frames = [];
      let removed = 0;
      for (const fraction of [0, .34, .72, 1]) {
        while (removed < Math.floor(ground.length * fraction)) {
          applyCellDamage(b, ground[removed++], 9999, -1, -1, g.particles, []);
        }
        for (let i = 0; i < (fraction === 1 ? 900 : 125); i++) stepWorld(town, g.dozer, g.particles, 1/60);
        g.particles.clear();
        r.layout(width, viewHeight, 0, 0);
        r.draw(town, g.dozer, g.particles, [], 1/30, false);
        g.app.render();
        frames.push(g.app.canvas.toDataURL("image/jpeg", .94).split(",")[1]);
      }
      return frames;
    }, id);
    for (const [i, frame] of frames.entries()) await writeFile(out + "/" + id + "-" + i + ".jpg", Buffer.from(frame, "base64"));
    console.log(id);
  }
} finally {
  await browser.close();
}
