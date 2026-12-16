// Production-only smoke for the debug panel and a surveyed public crossing.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { preview } from "vite";
import { reservePort } from "../capture/harness.mjs";
import { launch, openGame } from "./launch.mjs";

const out = process.env.OUT ?? "artifacts/geography/check";
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await preview({ preview: { host: "127.0.0.1", port, strictPort: true } });
const browser = await launch(false);
try {
  const options = { origin: "http://127.0.0.1:" + port, dev: false };
  const session = "mode=sandbox&district=d10&topology=county&season=summer&daylight=late-afternoon&weather=clear&traffic=normal&debug=1";
  const { page, errors } = await openGame(browser, options, session + "&seed=19&geo=drainage&unrelated=omit");
  const select = page.getByLabel("Geography layer");
  const panel = page.locator("details").filter({ has: select });
  const map = panel.locator("canvas");
  const read = () => map.evaluate(c => c.toDataURL().split(",")[1]);
  const original = await read();
  const layers = new Set();
  for (const layer of ["elevation","slope","water","constraints","collision","access","rejected","drainage"]) {
    await select.selectOption(layer);
    const frame = await read();
    layers.add(frame);
    await writeFile(out + "/" + layer + ".png", Buffer.from(frame, "base64"));
  }
  assert.equal(layers.size, 8);
  await page.evaluate(() => window.game.reset("same"));
  assert.ok(original === await read(), "drainage changed on retry");
  await map.hover();
  await panel.screenshot({ path: out + "/panel.png" });
  const hudBottom = await page.locator("#hud-root > .top, #hud-root .mobile-hud")
    .evaluateAll(nodes => Math.max(0, ...nodes.map(n => n.getBoundingClientRect().bottom)));
  assert.ok(hudBottom > 0 && (await panel.boundingBox()).y > hudBottom, "panel overlaps HUD");
  await page.evaluate(() => window.game.reset("new"));
  assert.ok(original !== await read(), "new layout did not update the map");
  const pending = page.waitForEvent("download");
  await panel.getByText("Save survey details").click();
  const download = await pending;
  const saved = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(saved.seed, await page.evaluate(() => window.game.town.seed));
  assert.equal(saved.layer, "drainage");
  const query = new URLSearchParams(saved.query);
  assert.equal(query.get("seed"), String(saved.seed));
  assert.equal(query.has("unrelated"), false);
  await download.saveAs(out + "/survey-details.json");
  assert.deepEqual(errors, []);
  await page.close();

  const run = await openGame(browser, options, session + "&seed=42");
  const drive = await run.page.evaluate(() => {
    const game = window.game;
    game.lookAtWorld(79, 13.85, 0);
    const { town, dozer: d, renderer: r, app } = game;
    const grid = town.surface;
    const sample = () => ({
      x: d.x, y: d.y, z: d.elev,
      wet: grid.surface[Math.floor(d.y - grid.oy) * grid.cols + Math.floor(d.x - grid.ox)] === 11,
    });
    const start = sample();
    let crossing, image;
    game.input.setTouch({ throttle: .68, steer: 0, blade: true });
    for (let i = 0; i < 300; i++) {
      game.step(1/60);
      if (!crossing && d.x > 92 && sample().wet) {
        crossing = sample();
        game.frameDozer(1.65);
        r.layout(1600, 900, 0, 0);
        r.draw(town, d, game.particles, game.birds, 1/60);
        app.render();
        image = app.canvas.toDataURL().split(",")[1];
      }
    }
    return { start, crossing, end: sample(), image, mode: game.mode };
  });
  assert.equal(drive.mode, "play");
  assert.ok(!drive.start.wet && drive.crossing?.wet && !drive.end.wet);
  assert.ok(Math.abs(drive.crossing.z) < .01 && drive.end.x > 100);
  assert.deepEqual(run.errors, []);
  await writeFile(out + "/crossing.png", Buffer.from(drive.image, "base64"));
  delete drive.image;
  console.log(drive);
} finally {
  await browser.close();
  await server.close();
}
